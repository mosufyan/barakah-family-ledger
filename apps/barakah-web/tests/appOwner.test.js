import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { GET as canBecome, POST as become } from "../api/console/become.js";
import { POST as login } from "../api/console/login.js";
import { POST as logout } from "../api/console/logout.js";
import { GET as me } from "../api/console/me.js";
import { GET as ledger } from "../api/ledger.js";
import { createSession, hashPassword, newId } from "../lib/auth.js";
import { appOwnerRow, requireAppOwner } from "../lib/appOwner.js";
import { sql } from "../lib/db.js";
import { createHousehold } from "../lib/households.js";
import { generateTotpSecret } from "../lib/totp.js";
import { codeFor } from "./helpers/totp.js";
import { hashExtra } from "../lib/rateLimit.js";

// Requests find their household, or none, by themselves.
globalThis.ownHouseholds = true;

const ORIGIN = "http://localhost";
const post = (handler, path, body, cookie = "", ip = "10.0.0.1") =>
  handler(new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, cookie, "x-forwarded-for": ip },
    body: JSON.stringify(body),
  }));
const get = (handler, path, cookie = "") => handler(new Request(`${ORIGIN}${path}`, { headers: { cookie } }));
const cookieOf = (res, name) => (res.headers.get("set-cookie") || "").split(/,(?=\s*\w+=)/).map((c) => c.trim()).find((c) => c.startsWith(`${name}=`)) || "";

async function person(household, role) {
  const id = newId();
  const secret = generateTotpSecret();
  await sql(
    `insert into household_members (id, email, name, password_hash, role, household_id, totp_secret, totp_enabled_at)
     values ($1, $2, 'Made-up', $3, $4, $5, $6, now())`,
    [id, `${id}@example.test`, hashPassword("made-up-password-1"), role, household, secret]
  );
  return { id, email: `${id}@example.test`, secret, cookie: (await createSession(id)).cookie.split(";")[0] };
}

const APP_PASSWORD = "a long made-up console password";

// A code is never taken twice, so each sign-in below happens 30 seconds after the one before.
let clock = Date.now();
const tick = () => vi.setSystemTime((clock += 30_000));
beforeAll(() => vi.useFakeTimers({ toFake: ["Date"], now: clock }));
afterAll(() => vi.useRealTimers());

describe("the Barakah admin's sign-in", () => {
  let owner;
  let editor;

  it("only the founding owner may become the Barakah admin, once, with a fresh code and a long password", async () => {
    owner = await person("home-1", "owner");
    editor = await person("home-1", "editor");
    const other = await person(await createHousehold({ name: "Made-up other" }), "owner");
    expect((await post(become, "/api/console/become", { password: APP_PASSWORD, code: codeFor(editor.secret) }, editor.cookie)).status).toBe(403);
    expect((await post(become, "/api/console/become", { password: APP_PASSWORD, code: codeFor(other.secret) }, other.cookie)).status).toBe(403);
    expect((await post(become, "/api/console/become", { password: "too short", code: codeFor(owner.secret) }, owner.cookie)).status).toBe(400);
    expect((await post(become, "/api/console/become", { password: APP_PASSWORD, code: "000000" }, owner.cookie)).status).toBe(401);
    expect(await (await get(canBecome, "/api/console/become", owner.cookie)).json()).toMatchObject({ available: true, console: false });
    expect(await (await get(canBecome, "/api/console/become", other.cookie)).json()).toMatchObject({ available: false, console: false });
    expect((await post(become, "/api/console/become", { password: APP_PASSWORD, code: codeFor(owner.secret) }, owner.cookie)).status).toBe(200);
    // Now the Barakah admin's phone can offer the console; nobody else's does.
    expect(await (await get(canBecome, "/api/console/become", owner.cookie)).json()).toMatchObject({ available: false, console: true });
    expect(await (await get(canBecome, "/api/console/become", other.cookie)).json()).toMatchObject({ available: false, console: false });
    expect((await post(become, "/api/console/become", { password: APP_PASSWORD, code: codeFor(owner.secret) }, owner.cookie)).status).toBe(409);
    const row = await appOwnerRow();
    expect(row.email).toBe(owner.email);
    // Stored sealed: the row itself does not hold the address.
    expect(JSON.stringify(await sql(`select to_jsonb(o) as row from app_owners o`))).not.toContain(owner.email);
    expect(row.password_hash).not.toContain(APP_PASSWORD);
    expect((await sql(`select action from app_console_log where action = 'became_app_owner'`)).length).toBe(1);
  });

  it("asks for the email, the password and a code every time, and never takes a code twice", async () => {
    tick();
    expect((await post(login, "/api/console/login", { email: owner.email, password: APP_PASSWORD })).status).toBe(400);
    expect((await post(login, "/api/console/login", { email: owner.email, password: "made-up-password-1", code: codeFor(owner.secret) }, "", "10.0.0.2")).status).toBe(401);
    expect((await post(login, "/api/console/login", { email: "nobody@example.test", password: APP_PASSWORD, code: codeFor(owner.secret) }, "", "10.0.0.3")).status).toBe(401);
    const code = codeFor(owner.secret);
    const res = await post(login, "/api/console/login", { email: owner.email.toUpperCase(), password: APP_PASSWORD, code }, "", "10.0.0.4");
    expect(res.status).toBe(200);
    const cookie = cookieOf(res, "fl_app");
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Max-Age=900/);
    expect((await post(login, "/api/console/login", { email: owner.email, password: APP_PASSWORD, code }, "", "10.0.0.5")).status).toBe(401);
    const session = cookie.split(";")[0];
    const mine = await get(me, "/api/console/me", session);
    expect(mine.status).toBe(200);
    expect(await mine.json()).toMatchObject({ ok: true });
    expect((await sql(`select action from app_console_log where action = 'signed_in'`)).length).toBe(1);
  });

  it("keeps the two sign-ins apart: a household session is not the console's, nor the other way", async () => {
    expect((await get(me, "/api/console/me", owner.cookie)).status).toBe(401);
    tick();
    const res = await post(login, "/api/console/login", { email: owner.email, password: APP_PASSWORD, code: codeFor(owner.secret) }, "", "10.0.0.6");
    const app = cookieOf(res, "fl_app").split(";")[0].replace("fl_app=", "");
    expect((await get(ledger, "/api/ledger", `fl_session=${app}`)).status).toBe(401);
    expect(await requireAppOwner(new Request(ORIGIN, { headers: { cookie: owner.cookie.replace("fl_session=", "fl_app=") } }))).toHaveProperty("error");
  });

  it("ends after 15 minutes, and on sign-out", async () => {
    tick();
    const res = await post(login, "/api/console/login", { email: owner.email, password: APP_PASSWORD, code: codeFor(owner.secret) }, "", "10.0.0.7");
    expect(res.status).toBe(200);
    const session = cookieOf(res, "fl_app").split(";")[0];
    await sql(`update app_owner_sessions set expires_at = now() - interval '1 second'`);
    expect((await get(me, "/api/console/me", session)).status).toBe(401);
    tick();
    const again = await post(login, "/api/console/login", { email: owner.email, password: APP_PASSWORD, code: codeFor(owner.secret) }, "", "10.0.0.8");
    const fresh = cookieOf(again, "fl_app").split(";")[0];
    expect((await post(logout, "/api/console/logout", {}, fresh)).status).toBe(200);
    expect((await get(me, "/api/console/me", fresh)).status).toBe(401);
  });

  it("stops guessing after 5 tries in 15 minutes, from one address or at one email", async () => {
    const fromOne = [];
    for (let i = 0; i < 6; i += 1) fromOne.push((await post(login, "/api/console/login", { email: "guess@example.test", password: "wrong made-up password", code: "123456" }, "", "10.0.0.9")).status);
    expect(fromOne).toEqual([401, 401, 401, 401, 401, 429]);
    const atOne = [];
    for (let i = 0; i < 6; i += 1) atOne.push((await post(login, "/api/console/login", { email: owner.email, password: "wrong made-up password", code: "123456" }, "", `10.0.1.${i}`)).status);
    // Wrong passwords never lock the Barakah admin out: anyone could send those.
    expect(atOne).toEqual([401, 401, 401, 401, 401, 401]);
    expect((await sql(`select 1 from app_console_log where action = 'sign_in_failed' and detail->>'email' <> $1`, [hashExtra(owner.email)])).length).toBe(0);
    tick();
    expect((await post(login, "/api/console/login", { email: owner.email, password: APP_PASSWORD, code: codeFor(owner.secret) }, "", "10.0.2.1")).status).toBe(200);
  });

  it("locks after 5 wrong codes given with the right password, from any address", async () => {
    const tries = [];
    for (let i = 0; i < 5; i += 1) tries.push((await post(login, "/api/console/login", { email: owner.email, password: APP_PASSWORD, code: "000000" }, "", `10.0.3.${i}`)).status);
    // One earlier test used a code twice, which already counts as one wrong code.
    expect(tries).toEqual([401, 401, 401, 401, 429]);
    tick();
    expect((await post(login, "/api/console/login", { email: owner.email, password: APP_PASSWORD, code: codeFor(owner.secret) }, "", "10.0.3.9")).status).toBe(429);
  });
});
