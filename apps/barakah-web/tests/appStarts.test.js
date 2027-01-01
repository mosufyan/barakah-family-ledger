import { describe, expect, it } from "vitest";
import { GET as homeRequests } from "../api/access-request.js";
import { GET as consoleRequests, POST as answerRequest } from "../api/console/requests.js";
import { DELETE as withdraw, GET as listStarts, POST as makeStart } from "../api/console/starts.js";
import { GET as checkStart, POST as useStart } from "../api/start.js";
import { createSession, hashPassword, newId } from "../lib/auth.js";
import { createAppSession } from "../lib/appOwner.js";
import { sql } from "../lib/db.js";
import { FOUNDING } from "../lib/households.js";
import { emailIndex, seal } from "../lib/personal.js";

// Requests find their household, or none, by themselves.
globalThis.ownHouseholds = true;

const ORIGIN = "http://localhost";
const call = (handler, path, { method = "GET", body, cookie = "" } = {}) =>
  handler(new Request(`${ORIGIN}${path}`, {
    method,
    headers: { "content-type": "application/json", origin: ORIGIN, cookie, "x-real-ip": `10.1.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }));

let appCookie;
let homeOwner;
async function setUp() {
  if (appCookie) return;
  await sql(`insert into app_owners (id, email, password_hash, totp_secret) values (1, 'app@example.test', 'x', 'x') on conflict do nothing`);
  appCookie = (await createAppSession()).cookie.split(";")[0];
  const id = newId();
  await sql(`insert into household_members (id, email, name, password_hash, role, household_id) values ($1, $2, 'Made-up owner', $3, 'owner', $4)`, [id, `${id}@example.test`, hashPassword("made-up-password-1"), FOUNDING]);
  homeOwner = (await createSession(id)).cookie.split(";")[0];
}
async function start(email = `new-${newId()}@example.test`) {
  const res = await call(makeStart, "/api/console/starts", { method: "POST", body: { email, householdName: "Made-up Rivera" }, cookie: appCookie });
  expect(res.status).toBe(200);
  const { link, id } = await res.json();
  return { email, id, token: decodeURIComponent(link.split("#start=")[1]) };
}
const join = (token, email, extra = {}) =>
  call(useStart, "/api/start", { method: "POST", body: { token, email, name: "Made-up Ana", password: "made-up-password-1", ...extra } });

describe("start links for new households", () => {
  it("only the Barakah admin can make them, and the link is shown once", async () => {
    await setUp();
    expect((await call(makeStart, "/api/console/starts", { method: "POST", body: { email: "a@example.test", householdName: "X" }, cookie: homeOwner })).status).toBe(401);
    expect((await call(makeStart, "/api/console/starts", { method: "POST", body: { email: "a@example.test", householdName: "X" } })).status).toBe(401);
    const made = await start();
    const list = await (await call(listStarts, "/api/console/starts", { cookie: appCookie })).json();
    const row = list.starts.find((s) => s.id === made.id);
    expect(row).toMatchObject({ status: "waiting" });
    expect(JSON.stringify(list)).not.toContain(made.token);
    expect((await sql(`select token_hash from app_starts where id = $1`, [made.id]))[0].token_hash).not.toContain(made.token);
  });

  it("starts a new household, not the first one, and works once", async () => {
    await setUp();
    const made = await start();
    expect((await call(checkStart, `/api/start?token=${encodeURIComponent(made.token)}`)).status).toBe(200);
    const res = await join(made.token, made.email.toUpperCase());
    expect(res.status).toBe(201);
    expect(res.headers.get("set-cookie")).toMatch(/fl_session=/);
    const [owner] = await sql(`select role, household_id from household_members where email_index = $1`, [emailIndex(made.email)]);
    expect(owner.role).toBe("owner");
    expect(owner.household_id).not.toBe(FOUNDING);
    expect((await sql(`select name from households where id = $1`, [owner.household_id]))[0].name).toBe("Made-up Rivera");
    expect((await join(made.token, made.email)).status).toBe(410);
    expect((await call(checkStart, `/api/start?token=${encodeURIComponent(made.token)}`)).status).toBe(410);
    expect((await sql(`select action from app_console_log where action in ('start_made', 'start_used') and detail->>'start' = $1`, [made.id])).length).toBe(2);
  });

  it("needs the email it was made for, and is not used up by a wrong one", async () => {
    await setUp();
    const made = await start();
    expect((await join(made.token, "someone-else@example.test")).status).toBe(400);
    expect((await join(made.token, made.email)).status).toBe(201);
  });

  it("refuses an old, withdrawn or made-up link, and an email that already has an account", async () => {
    await setUp();
    const old = await start();
    await sql(`update app_starts set expires_at = now() - interval '1 day', created_at = now() - interval '8 days' where id = $1`, [old.id]);
    expect((await join(old.token, old.email)).status).toBe(410);
    const gone = await start();
    expect((await call(withdraw, `/api/console/starts?id=${gone.id}`, { method: "DELETE", cookie: appCookie })).status).toBe(200);
    expect((await join(gone.token, gone.email)).status).toBe(410);
    expect((await join("a".repeat(48), "x@example.test")).status).toBe(410);
    const taken = await start();
    const [{ email }] = await sql(`select email from household_members where household_id = $1 limit 1`, [FOUNDING]);
    await sql(`update app_starts set personal = $1 where id = $2`, [(await seal("start", { id: taken.id }, { email })).personal, taken.id]);
    expect((await join(taken.token, email)).status).toBe(409);
  });

  it("sends requests from the public page to the Barakah admin, not to the first household", async () => {
    await setUp();
    const id = newId();
    await sql(`insert into access_requests (id, first_name, last_name, email, reason) values ($1, 'Made-up', 'Visitor', 'visitor@example.test', 'A family')`, [id]);
    const home = await (await call(homeRequests, "/api/access-request", { cookie: homeOwner })).json();
    expect(home.requests.map((r) => r.id)).not.toContain(id);
    const seen = await (await call(consoleRequests, "/api/console/requests", { cookie: appCookie })).json();
    expect(seen.requests.map((r) => r.id)).toContain(id);
    const answered = await call(answerRequest, "/api/console/requests", { method: "POST", body: { id, action: "start", householdName: "Made-up Visitor" }, cookie: appCookie });
    expect(answered.status).toBe(200);
    expect((await answered.json()).link).toMatch(/#start=/);
    expect((await sql(`select status from access_requests where id = $1`, [id]))[0].status).toBe("invited");
  });
});
