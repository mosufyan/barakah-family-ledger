/** The public "ask to join" form, sent the way the page sends it and in every way it must not be. Made-up people. */
import { randomBytes } from "node:crypto";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ACCESS_REQUEST_LIMITS, POST as send } from "../api/access-request.js";
import { POST as challenge } from "../api/access-request/challenge.js";
import { sql } from "../lib/db.js";
import { withDetails } from "../lib/personal.js";
import { makeTwoHouseholds } from "./helpers/households.js";
import { INTERNALS } from "./helpers/routeTable.js";

globalThis.ownHouseholds = true;
const THANKS = { ok: true, saved: true, message: "Request sent. The owner will review it shortly." };
const SITE = "http://localhost", LIVE = "https://barakah.mohammedsufyan.com";
const newIp = () => randomBytes(4).join(".");
let a, mails, bot;

async function post(handler, body, { raw, origin = SITE, at = SITE, ip = newIp(), cookie = "", csrf = "" } = {}) {
  const headers = { "content-type": "application/json", "x-real-ip": ip, ...(origin ? { origin } : {}), ...(cookie ? { cookie } : {}), ...(csrf ? { "x-fl-csrf": csrf } : {}) };
  const res = await handler(new Request(`${at}/api/access-request`, { method: "POST", headers, body: raw ?? JSON.stringify(body ?? {}) }));
  const body_ = await res.json();
  return { status: res.status, body: body_, error: body_.error, retry: res.headers.get("retry-after"), cookies: res.headers.getSetCookie() };
}
/** A question from the page, with its right answer and everything needed to send the form. */
async function ask(where = {}) {
  const r = await post(challenge, {}, where);
  expect(r.status, r.error).toBe(200);
  const cookie = r.cookies.find((c) => c.includes("fl_access_csrf=")).split(";")[0];
  const sum = (r.body.prompt.match(/\d+/g) || []).reduce((s, n) => s + Number(n), 0);
  return { cookie, csrf: cookie.split("=")[1], id: r.body.challengeId, answer: String(sum), kind: r.body.botCheck };
}
const person = (n = randomBytes(3).toString("hex")) => ({ firstName: `Mina${n}`, lastName: `Madeup${n}`, email: `mina-${n}@example.test`, reason: `Made-up reason ${n} to join` });
async function submit(who, { ip = newIp(), q, ...change } = {}) {
  const c = q || await ask();
  return post(send, { ...who, challengeId: c.id, challengeAnswer: c.answer, ...change }, { ip, cookie: c.cookie, csrf: c.csrf });
}
const stored = async () => (await sql(`select * from access_requests order by created_at`)).map((r) => withDetails("request", r));

beforeAll(async () => { ({ a } = await makeTwoHouseholds()); }, 120_000);
beforeEach(async () => {
  await sql("delete from rate_limit_buckets");
  await sql("delete from access_requests");
  mails = [];
  bot = { success: true };
  vi.stubEnv("RESEND_API_KEY", "made-up-resend-key");
  vi.stubEnv("OWNER_NOTIFY_EMAIL", "admin@example.test");
  vi.stubEnv("TURNSTILE_SITE_KEY", "");
  vi.stubEnv("TURNSTILE_SECRET_KEY", "");
  // Nothing reaches the internet: letters are kept here, and the bot check answers what a test says.
  vi.stubGlobal("fetch", async (url, init) => {
    if (String(url).includes("resend.com")) { mails.push(String(init.body)); return Response.json({ id: "made-up" }); }
    if (String(url).includes("turnstile")) { bot.sent = String(init.body); return Response.json(bot); }
    throw new Error("no network in tests");
  });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("asking to join", () => {
  it("needs no sign-in, keeps the request, and tells the admin without the person's own words", async () => {
    const who = person();
    const r = await submit({ ...who, email: ` ${who.email.toUpperCase()} ` });
    expect([r.status, r.body]).toEqual([200, THANKS]);
    expect(r.cookies.some((c) => /fl_access_csrf=;.*Max-Age=0/.test(c))).toBe(true);
    const [row, ...more] = await stored();
    expect(more).toEqual([]);
    expect(row).toMatchObject({ first_name: who.firstName, last_name: who.lastName, email: who.email, reason: who.reason, status: "pending", household_id: null });
    await vi.waitFor(() => expect(mails).toHaveLength(1));
    expect(mails[0]).toContain("admin@example.test");
    for (const word of [who.firstName, who.lastName, who.email, who.reason]) expect(mails[0]).not.toContain(word);
  });

  it("answers the same for an address with an account, with an open invite, and for a bot that filled the hidden field, and keeps none of them", async () => {
    const known = await sql(`select email from household_members where id = $1`, [a.people.viewer]);
    for (const [who, more] of [[{ ...person(), email: known[0].email }, {}], [{ ...person(), email: `new-${a.mark.toLowerCase()}@example.test` }, {}], [person(), { website: "https://spam.example" }], [person(), { company: "Spam" }]]) {
      const r = await submit(who, more);
      expect([r.status, r.body]).toEqual([200, THANKS]);
    }
    expect(await stored()).toEqual([]);
    expect(mails).toEqual([]);
  });

  it("takes the place of the same address's request still waiting, with one letter in all", async () => {
    const who = person();
    await submit(who);
    const [first] = await stored();
    await submit({ ...who, reason: "A second made-up reason" });
    const rows = await stored();
    expect(rows.map((r) => [r.id, r.reason])).toEqual([[first.id, "A second made-up reason"]]);
    await vi.waitFor(() => expect(mails).toHaveLength(1));
  });

  it("gives a signed-in household nothing: the request still belongs to no household", async () => {
    const who = person(), q = await ask();
    const r = await submit({ ...who, household_id: a.id, householdId: a.id, status: "approved", role: "owner" }, { q: { ...q, cookie: `${q.cookie}; ${await a.cookie("owner")}` } });
    expect(r.status).toBe(200);
    expect((await stored()).map((x) => [x.email, x.household_id, x.status])).toEqual([[who.email, null, "pending"]]);
  });
});

describe("refused, with nothing kept and no letter", () => {
  afterEach(async () => {
    expect(await stored()).toEqual([]);
    expect(mails).toEqual([]);
  });

  it("from another site, a look-alike, or no site at all", async () => {
    const q = await ask();
    for (const origin of ["https://evil.example", "http://localhost.evil.example", "null", ""]) {
      const r = await post(send, { ...person(), challengeId: q.id, challengeAnswer: q.answer }, { origin, cookie: q.cookie, csrf: q.csrf });
      expect(r.status, origin).toBe(403);
    }
  });

  it("with a body that cannot be read, or is far too large", async () => {
    const q = await ask();
    const big = JSON.stringify({ ...person(), challengeId: q.id, challengeAnswer: q.answer, more: "x".repeat(70_000) });
    for (const raw of ["", "{not json", "null", "7", big]) expect((await post(send, null, { raw, cookie: q.cookie, csrf: q.csrf })).status, raw.slice(0, 12)).toBe(400);
  });

  it.each([
    ["no first name", { firstName: "  " }], ["a very long first name", { firstName: "x".repeat(81) }], ["no last name", { lastName: "" }], ["a very long last name", { lastName: "x".repeat(81) }],
    ["no email", { email: "" }], ["a broken email", { email: "mina at example" }], ["two emails", { email: "a@example.test, b@example.test" }], ["a line break in the email", { email: "a@example.test\nBcc: b@example.test" }],
    ["no reason", { reason: "" }], ["a reason of nine letters", { reason: "ninechars" }], ["a very long reason", { reason: "x".repeat(1001) }],
  ])("with %s", async (_, change) => {
    const r = await submit({ ...person(), ...change });
    expect(r.status).toBe(400);
    expect(r.error).not.toMatch(INTERNALS);
  });

  it("with a wrong answer, or a security check that is missing, made up, someone else's or too old", async () => {
    const q = await ask(), other = await ask(), late = await ask();
    await sql(`update form_challenges set expires_at = now() - interval '1 second' where id = $1`, [late.id]);
    const tries = {
      "a wrong answer": { ...q, answer: "99" }, "no answer": { ...q, answer: "" }, "the word a bot check stores": { ...q, answer: "turnstile" }, "no question": { ...q, id: "" }, "a made-up question": { ...q, id: "made-up" },
      "no header": { ...q, csrf: "" }, "no cookie": { ...q, cookie: "" }, "a header that is not the cookie": { ...q, csrf: other.csrf }, "someone else's question": { ...q, id: other.id, answer: other.answer }, "an old question": late,
    };
    for (const [what, used] of Object.entries(tries)) expect((await submit(person(), { q: used })).status, what).toBe(403);
  });

  it("on the real site when its bot check is not set up", async () => {
    const q = await ask();
    vi.stubEnv("CURSOR_APP_ID", "made-up");
    vi.stubEnv("DATA_ENCRYPTION_KEY", "made-up-data-key-for-these-tests-only");
    const r = await post(send, { ...person(), challengeId: q.id, challengeAnswer: q.answer }, { at: LIVE, origin: LIVE, cookie: `__Host-${q.cookie}`, csrf: q.csrf });
    expect([r.status, r.error]).toEqual([503, "This isn't available yet. Ask the Barakah admin."]);
  });
});

describe("the same security check again", () => {
  it("works once, even for two sent at the same moment", async () => {
    const q = await ask();
    const both = await Promise.all([submit(person(), { q }), submit(person(), { q })]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 403]);
    expect((await submit(person(), { q })).status).toBe(403);
    expect(await stored()).toHaveLength(1);
  });
});

describe("with the bot check on", () => {
  beforeEach(() => { vi.stubEnv("TURNSTILE_SITE_KEY", "made-up-site"); vi.stubEnv("TURNSTILE_SECRET_KEY", "made-up-secret"); });

  it("lets a person through once, and never shows the secret", async () => {
    const q = await ask(), who = person();
    expect(q.kind).toBe("turnstile");
    const used = { q, turnstileToken: "made-up-token", challengeAnswer: undefined };
    const r = await submit(who, used);
    expect([r.status, r.body]).toEqual([200, THANKS]);
    expect(bot.sent).toContain("response=made-up-token");
    expect(JSON.stringify(r)).not.toContain("made-up-secret");
    expect((await submit(person(), used)).status).toBe(403);
    expect(await stored()).toHaveLength(1);
  });

  it("refuses no token, a very long one, and one the check does not accept", async () => {
    const q = await ask();
    for (const turnstileToken of [undefined, "", "x".repeat(2049)]) expect((await submit(person(), { q, turnstileToken, challengeAnswer: undefined })).status).toBe(403);
    expect(bot.sent).toBeUndefined();
    bot = { success: false };
    expect((await submit(person(), { q, turnstileToken: "made-up-token", challengeAnswer: undefined })).status).toBe(403);
    expect(await stored()).toEqual([]);
  });
});

describe("the limits", () => {
  it("let three requests an hour through from one address, whoever they are for", async () => {
    const ip = newIp();
    for (let i = 0; i < ACCESS_REQUEST_LIMITS.perVisitorPerHour; i++) expect((await submit(person(), { ip })).status).toBe(200);
    const r = await submit(person(), { ip });
    expect(r.status).toBe(429);
    expect(Number(r.retry)).toBeGreaterThan(0);
    expect(await stored()).toHaveLength(3);
    expect((await submit(person())).status).toBe(200);
  });

  it("stop the letters after six an hour, while every request is still kept and answered the same", async () => {
    for (let i = 0; i < ACCESS_REQUEST_LIMITS.mailPerHour + 2; i++) expect((await submit(person())).body).toEqual(THANKS);
    expect(await stored()).toHaveLength(ACCESS_REQUEST_LIMITS.mailPerHour + 2);
    await new Promise((done) => setTimeout(done, 50));
    expect(mails).toHaveLength(ACCESS_REQUEST_LIMITS.mailPerHour);
  });
});
