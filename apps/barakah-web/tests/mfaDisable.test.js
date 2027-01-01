/** Turning the authenticator off: only the person themselves, with their password and a code never used before. */
import { randomBytes } from "node:crypto";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as disable } from "../api/auth/mfa/disable.js";
import { POST as newCodes } from "../api/auth/mfa/recovery-codes.js";
import { createSession } from "../lib/auth.js";
import { memberPlace, secretToStore } from "../lib/authenticatorSecret.js";
import { sql, withHousehold } from "../lib/db.js";
import { generateRecoveryCodes, generateTotpSecret, hashRecoveryCodes } from "../lib/totp.js";
import { makeTwoHouseholds } from "./helpers/households.js";
import { codeFor } from "./helpers/totp.js";

globalThis.ownHouseholds = true;
vi.stubGlobal("fetch", async () => { throw new Error("no network in tests"); });

const PASSWORD = "made-up-password-1", LIVE = "https://barakah.mohammedsufyan.com";
let a, b;
const secrets = {}, codes = {};

async function call(handler, cookie, body, { raw, origin = "http://localhost", at = "http://localhost", ip = randomBytes(4).join(".") } = {}) {
  const headers = { "content-type": "application/json", "x-real-ip": ip, ...(cookie ? { cookie } : {}), ...(origin ? { origin } : {}) };
  const res = await handler(new Request(`${at}/api/x`, { method: "POST", headers, body: raw ?? JSON.stringify(body ?? {}) }));
  const text = await res.text();
  return { status: res.status, text, retry: res.headers.get("retry-after"), ...JSON.parse(text) };
}
/** Turns a person's authenticator on, as after setting it up. */
async function turnOn(home, role) {
  const id = home.people[role], secret = generateTotpSecret(), saved = generateRecoveryCodes(3);
  const stored = await withHousehold(home.id, () => secretToStore(memberPlace({ id, household_id: home.id }), secret, home.id));
  await sql(`update household_members set totp_secret = $1, totp_enabled_at = now(), totp_last_step = null, totp_recovery_hashes = $2::jsonb where id = $3`, [stored, JSON.stringify(hashRecoveryCodes(saved)), id]);
  secrets[id] = secret;
  codes[id] = saved;
}
const row = async (id) => (await sql(`select totp_secret, totp_enabled_at, totp_recovery_hashes from household_members where id = $1`, [id]))[0];
const isOn = async (id) => { const r = await row(id); return Boolean(r.totp_secret && r.totp_enabled_at); };
const now = (id, stepOffset = 0) => codeFor(secrets[id], { stepOffset });
/** Never a code that happens to be right now. */
const wrongCode = (id) => { const right = [-1, 0, 1, 2].map((n) => now(id, n)); return ["000000", "111111", "222222", "333333", "444444"].find((c) => !right.includes(c)); };

/** The real site does not start without its keys. */
const keys = () => { vi.stubEnv("TOTP_ENCRYPTION_KEY", "made-up-totp-key-for-these-tests-only"); vi.stubEnv("DATA_ENCRYPTION_KEY", "made-up-data-key-for-these-tests-only"); };
beforeAll(async () => { keys(); ({ a, b } = await makeTwoHouseholds()); }, 120_000);
beforeEach(async () => {
  keys();
  await sql("delete from rate_limit_buckets");
  for (const home of [a, b]) for (const role of Object.keys(home.people)) await turnOn(home, role);
});
afterEach(() => vi.unstubAllEnvs());

describe("turning the authenticator off", () => {
  it.each(["editor", "contributor", "viewer"])("works for a %s with the password and a code, for them alone", async (role) => {
    const id = a.people[role];
    const r = await call(disable, await a.cookie(role), { password: PASSWORD, code: now(id) });
    expect(r).toMatchObject({ status: 200, ok: true, mfaEnabled: false });
    expect(await row(id)).toEqual({ totp_secret: null, totp_enabled_at: null, totp_recovery_hashes: [] });
    for (const home of [a, b]) for (const other of Object.values(home.people)) if (other !== id) expect(await isOn(other)).toBe(true);
    // Asking again is no error, and needs nothing more.
    expect(await call(disable, await a.cookie(role), {})).toMatchObject({ status: 200, message: "Authenticator was already off." });
  });

  it("takes a backup code in place of the authenticator, and none that is made up", async () => {
    const id = a.people.viewer, cookie = await a.cookie("viewer");
    expect((await call(disable, cookie, { password: PASSWORD, code: codes[a.people.editor][0] })).status).toBe(401);
    expect(await isOn(id)).toBe(true);
    expect((await call(disable, cookie, { password: PASSWORD, code: codes[id][0] })).status).toBe(200);
    expect(await isOn(id)).toBe(false);
  });

  it("ignores another person named in the request", async () => {
    const id = a.people.editor;
    const aim = { id: b.people.editor, memberId: b.people.editor, member: b.people.editor };
    expect((await call(disable, await a.cookie("editor"), { password: PASSWORD, code: now(id), ...aim })).status).toBe(200);
    expect([await isOn(id), await isOn(b.people.editor)]).toEqual([false, true]);
  });
});

describe("it stays on", () => {
  it("without a sign-in, or with one that ended", async () => {
    const id = a.people.editor, cookie = (await createSession(id)).cookie.split(";")[0], body = { password: PASSWORD, code: now(id) };
    await sql(`delete from household_sessions where member_id = $1`, [id]);
    for (const c of ["", "fl_session=made-up", cookie]) expect((await call(disable, c, body)).status).toBe(401);
    expect(await isOn(id)).toBe(true);
  });

  it.each([["another site", "https://evil.example"], ["a look-alike", "http://localhost.evil.example"], ["no origin", ""]])("when the request is from %s", async (_, origin) => {
    const id = a.people.editor;
    expect((await call(disable, await a.cookie("editor"), { password: PASSWORD, code: now(id) }, { origin })).status).toBe(403);
    expect(await isOn(id)).toBe(true);
  });

  it("with a wrong or missing password or code, and the right code still works after", async () => {
    const id = a.people.editor, cookie = await a.cookie("editor"), code = now(id);
    const tries = [
      [{}, /password/i], [{ code }, /password/i], [{ password: "not-the-password", code }, /password/i], [{ password: [PASSWORD, "x"], code }, /password/i],
      [{ password: PASSWORD }, /code/i], [{ password: PASSWORD, code: wrongCode(id) }, /code/i], [{ password: PASSWORD, code: now(a.people.viewer) === code ? "x" : now(a.people.viewer) }, /code/i],
      [{ password: PASSWORD, code: now(id, -20) }, /code/i], [{ password: PASSWORD, code: { $gt: "" } }, /code/i],
    ];
    for (const [body, why] of tries) {
      const r = await call(disable, cookie, body);
      expect([r.status, r.ok], JSON.stringify(body)).toEqual([401, false]);
      expect(r.error).toMatch(why);
      expect(r.text).not.toContain(secrets[id]);
    }
    expect(await isOn(id)).toBe(true);
    expect((await call(disable, cookie, { password: PASSWORD, code: now(id) })).status).toBe(200);
  });

  it("when the body is broken or far too large", async () => {
    const id = a.people.editor, cookie = await a.cookie("editor");
    const big = JSON.stringify({ password: PASSWORD, code: now(id), more: "x".repeat(70_000) });
    for (const raw of ["", "{not json", "null", "\"text\"", big]) expect((await call(disable, cookie, null, { raw })).status, raw.slice(0, 20)).toBe(400);
    expect(await isOn(id)).toBe(true);
  });

  it("when the code was already used for something else", async () => {
    const id = a.people.editor, cookie = await a.cookie("editor"), code = now(id);
    expect((await call(newCodes, cookie, { password: PASSWORD, code })).status).toBe(200);
    expect((await call(disable, cookie, { password: PASSWORD, code })).status).toBe(401);
    expect(await isOn(id)).toBe(true);
    // The next code is new, so it is the use that was refused.
    expect((await call(disable, cookie, { password: PASSWORD, code: now(id, 1) })).status).toBe(200);
  });

  it("with a backup code that was used before", async () => {
    const id = a.people.viewer, [used] = codes[id];
    expect((await call(disable, await a.cookie("viewer"), { password: PASSWORD, code: used })).status).toBe(200);
    await turnOn(a, "viewer");
    expect((await call(disable, await a.cookie("viewer"), { password: PASSWORD, code: used })).status).toBe(401);
    expect(await isOn(id)).toBe(true);
  });
});

describe("the limits", () => {
  it("stop code guessing after 10 wrong ones, from any address, even for the right code", async () => {
    const id = a.people.editor, cookie = await a.cookie("editor");
    for (let i = 0; i < 10; i++) expect((await call(disable, cookie, { password: PASSWORD, code: wrongCode(id) })).status).toBe(401);
    const r = await call(disable, cookie, { password: PASSWORD, code: now(id) });
    expect(r.status).toBe(429);
    expect(Number(r.retry)).toBeGreaterThan(0);
    expect(await isOn(id)).toBe(true);
    // Someone else is not held up.
    expect((await call(disable, await a.cookie("viewer"), { password: PASSWORD, code: now(a.people.viewer) })).status).toBe(200);
  });

  it("stop password guessing after 20 wrong ones, from any address, even for the right password", async () => {
    const id = a.people.editor, cookie = await a.cookie("editor");
    for (let i = 0; i < 20; i++) expect((await call(disable, cookie, { password: `wrong-${i}`, code: now(id) })).status).toBe(401);
    expect((await call(disable, cookie, { password: PASSWORD, code: now(id) })).status).toBe(429);
    expect(await isOn(id)).toBe(true);
  });

  it("stop the 11th try in an hour from one address", async () => {
    const cookie = await a.cookie("editor"), one = { ip: "10.44.0.1" };
    for (let i = 0; i < 10; i++) expect((await call(disable, cookie, null, { ...one, raw: "{" })).status).toBe(400);
    expect((await call(disable, cookie, { password: PASSWORD, code: now(a.people.editor) }, one)).status).toBe(429);
    expect(await isOn(a.people.editor)).toBe(true);
  });
});

describe("the owner's authenticator on the real site", () => {
  const live = { origin: LIVE, at: LIVE };
  it("cannot be turned off, even with the right password and code", async () => {
    vi.stubEnv("CURSOR_APP_ID", "made-up");
    const id = a.people.owner, cookie = await a.cookie("owner");
    for (const code of [now(id), codes[id][0]]) {
      const r = await call(disable, cookie, { password: PASSWORD, code }, live);
      expect([r.status, r.error]).toEqual([403, "The household Owner must keep the authenticator on."]);
    }
    expect(await isOn(id)).toBe(true);
    expect((await row(id)).totp_recovery_hashes).toHaveLength(3);
  });
  it("is still theirs to need: an owner without one is sent to set it up", async () => {
    vi.stubEnv("CURSOR_APP_ID", "made-up");
    await sql(`update household_members set totp_secret = null, totp_enabled_at = null where id = $1`, [a.people.owner]);
    expect(await call(disable, await a.cookie("owner"), { password: PASSWORD }, live)).toMatchObject({ status: 403, error: "Set up the authenticator app to continue." });
  });
  it("is the owner's rule alone: an editor there may turn theirs off", async () => {
    vi.stubEnv("CURSOR_APP_ID", "made-up");
    expect((await call(disable, await a.cookie("editor"), { password: PASSWORD, code: now(a.people.editor) }, live)).status).toBe(200);
  });
});
