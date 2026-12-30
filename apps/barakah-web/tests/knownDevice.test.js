/**
 * A stranger who knows an email can use up that account's sign-in tries. A device that has already
 * signed in to the account keeps a "known device" cookie, so its owner can still get in; the cookie
 * has a small limit of its own, works for one member only, and ends with the password.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { POST as changePassword } from "../api/auth/change-password.js";
import { POST as login } from "../api/auth/login.js";
import { POST as logoutAll } from "../api/auth/logout-all.js";
import { POST as verify } from "../api/auth/mfa/verify.js";
import { consumePasswordReset, createPasswordReset, hashPassword, hashToken, newId } from "../lib/auth.js";
import { sql } from "../lib/db.js";
import { createHousehold } from "../lib/households.js";
import { DEVICE_COOKIE, DEVICE_DAYS, DEVICE_TRIES, rememberDevice } from "../lib/knownDevice.js";
import { generateTotpSecret } from "../lib/totp.js";
import { asOwner } from "./helpers/owner.js";
import { codeFor } from "./helpers/totp.js";

// Requests find their household, or none, by themselves.
globalThis.ownHouseholds = true;
// Each test checks some twenty passwords, and every check is slow on purpose.
vi.setConfig({ testTimeout: 90_000 });

const ORIGIN = "http://localhost";
const PASSWORD = "made-up-password-1";
let address = 0;
/** Every call comes from a new address, so only the per-email and per-device limits are in play. */
const post = (handler, path, body, cookie = "") =>
  handler(new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, cookie, "x-real-ip": `10.${(address >> 16) & 255}.${(address >> 8) & 255}.${address++ & 255}` },
    body: JSON.stringify(body),
  }));
const cookies = (res) => res.headers.getSetCookie();
const cookieOf = (res, name) => cookies(res).find((c) => c.startsWith(`${name}=`)) || "";
const pair = (setCookie) => setCookie.split(";")[0];
const signIn = (who, cookie = "", password = PASSWORD) => post(login, "/api/auth/login", { email: who.email, password }, cookie);

let home;
async function person({ mfa = false } = {}) {
  const id = newId();
  const secret = mfa ? generateTotpSecret() : null;
  await sql(
    `insert into household_members (id, email, name, password_hash, role, household_id, totp_secret, totp_enabled_at)
     values ($1, $2, 'Made-up', $3, 'editor', $4, $5, $6)`,
    [id, `${id}@example.test`, hashPassword(PASSWORD), home, secret, mfa ? new Date().toISOString() : null]
  );
  return { id, email: `${id}@example.test`, secret };
}
/** What a stranger who only knows the email does: uses up every try the account has. */
async function strangerLocks(who) {
  // The account has 20 tries in 15 minutes; its owner's own sign-ins from new devices count too.
  let wrong = 0;
  while (wrong < 25 && (await signIn(who, "", "a wrong guess")).status === 401) wrong++;
  expect(wrong).toBeGreaterThanOrEqual(15);
  expect(wrong).toBeLessThanOrEqual(20);
  expect((await signIn(who)).status).toBe(429);
}
/** A full sign-in; returns the device cookie it left ("name=value"). */
async function knownDevice(who) {
  const res = await signIn(who);
  expect(res.status).toBe(200);
  return pair(cookieOf(res, DEVICE_COOKIE));
}

beforeAll(async () => {
  home = await createHousehold({ name: "Made-up devices" });
});

describe("a device that has signed in before", () => {
  it("is given a long-lived cookie that pages cannot read, and the server keeps only its hash", async () => {
    const who = await person();
    const res = await signIn(who);
    const cookie = cookieOf(res, DEVICE_COOKIE);
    expect(cookie).toMatch(new RegExp(`^${DEVICE_COOKIE}=[a-f0-9]{64}; `));
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Strict");
    expect(cookie).toContain(`Max-Age=${DEVICE_DAYS * 24 * 60 * 60}`);
    const token = pair(cookie).split("=")[1];
    const rows = await sql(`select token_hash, expires_at from known_devices where member_id = $1`, [who.id]);
    expect(rows).toHaveLength(1);
    expect(rows[0].token_hash).toBe(hashToken(token));
    expect(JSON.stringify(rows)).not.toContain(token);
    const days = (new Date(rows[0].expires_at) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(DEVICE_DAYS - 1);
    expect(days).toBeLessThanOrEqual(DEVICE_DAYS);
    expect(JSON.stringify(await res.json())).not.toContain(token);
  });

  it("is on the live site sent over HTTPS only, to this exact site only", async () => {
    const who = await person();
    const before = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const cookie = await rememberDevice(new Request(`${ORIGIN}/api/auth/login`), who.id);
      expect(cookie).toMatch(new RegExp(`^__Host-${DEVICE_COOKIE}=[a-f0-9]{64}; `));
      expect(cookie).toContain("Secure");
      expect(cookie).toContain("HttpOnly");
      expect(cookie).toContain("SameSite=Strict");
      expect(cookie).toContain("Path=/");
      expect(cookie).not.toMatch(/domain=/i);
    } finally {
      process.env.NODE_ENV = before;
    }
  });

  it("is not known after the password alone, when the account has an authenticator: only after the code", async () => {
    const who = await person({ mfa: true });
    const first = await signIn(who);
    const step = await first.json();
    expect(step.mfaRequired).toBe(true);
    expect(cookieOf(first, DEVICE_COOKIE)).toBe("");
    expect(await sql(`select 1 from known_devices where member_id = $1`, [who.id])).toEqual([]);
    const wrong = await post(verify, "/api/auth/mfa/verify", { mfaToken: step.mfaToken, code: "000000" });
    expect(wrong.status).toBe(401);
    expect(cookieOf(wrong, DEVICE_COOKIE)).toBe("");
    const done = await post(verify, "/api/auth/mfa/verify", { mfaToken: step.mfaToken, code: codeFor(who.secret) });
    expect(done.status).toBe(200);
    expect(cookieOf(done, DEVICE_COOKIE)).toMatch(/=[a-f0-9]{64};/);
    expect(await sql(`select 1 from known_devices where member_id = $1`, [who.id])).toHaveLength(1);
  });

  it("is not made by a wrong password", async () => {
    const who = await person();
    const res = await signIn(who, "", "a wrong guess");
    expect(res.status).toBe(401);
    expect(cookieOf(res, DEVICE_COOKIE)).toBe("");
    expect(await sql(`select 1 from known_devices where member_id = $1`, [who.id])).toEqual([]);
  });

  it("still signs in after a stranger has used up the account's tries, while unknown devices wait", async () => {
    const who = await person();
    const device = await knownDevice(who);
    await strangerLocks(who);
    // A device nobody has seen, with the right password, waits like before.
    expect((await signIn(who)).status).toBe(429);
    // A made-up cookie is no better.
    expect((await signIn(who, `${DEVICE_COOKIE}=${"ab".repeat(32)}`)).status).toBe(429);
    const res = await signIn(who, device);
    expect(res.status).toBe(200);
    expect((await res.json()).member.id).toBe(who.id);
  });

  it("gets a new token each time it signs in, and the old one stops working", async () => {
    const who = await person();
    const old = await knownDevice(who);
    const res = await signIn(who, old);
    const next = pair(cookieOf(res, DEVICE_COOKIE));
    expect(next).not.toBe(old);
    expect(await sql(`select 1 from known_devices where member_id = $1`, [who.id])).toHaveLength(1);
    await strangerLocks(who);
    expect((await signIn(who, old)).status).toBe(429);
    expect((await signIn(who, next)).status).toBe(200);
  });

  it("cannot be used for another member", async () => {
    const mine = await person();
    const theirs = await person();
    const device = await knownDevice(mine);
    await strangerLocks(theirs);
    expect((await signIn(theirs, device)).status).toBe(429);
    // And a sign-in to their account does not make my cookie theirs.
    expect(await sql(`select 1 from known_devices where member_id = $1`, [theirs.id])).toEqual([]);
  });

  it("stops being known when it runs out", async () => {
    const who = await person();
    const device = await knownDevice(who);
    // The app never edits a known device, so it has no right to: the test ages it as the database's owner.
    await asOwner(`update known_devices set expires_at = now() - interval '1 minute' where member_id = $1`, [who.id]);
    await strangerLocks(who);
    expect((await signIn(who, device)).status).toBe(429);
  });

  it("stops being known after a password reset", async () => {
    const who = await person();
    const device = await knownDevice(who);
    const reset = await createPasswordReset(who.id);
    expect(await consumePasswordReset(reset.token, "another-made-up-password-2")).toBeTruthy();
    expect(await sql(`select 1 from known_devices where member_id = $1`, [who.id])).toEqual([]);
    await strangerLocks(who);
    expect((await signIn(who, device, "another-made-up-password-2")).status).toBe(429);
  });

  it("stops being known after a password change, except the device that made the change", async () => {
    const who = await person();
    const other = await knownDevice(who);
    const res = await signIn(who);
    const here = pair(cookieOf(res, DEVICE_COOKIE));
    const session = pair(cookieOf(res, "fl_session"));
    const changed = await post(changePassword, "/api/auth/change-password", { currentPassword: PASSWORD, newPassword: "another-made-up-password-2" }, `${session}; ${here}`);
    expect(changed.status).toBe(200);
    const fresh = pair(cookieOf(changed, DEVICE_COOKIE));
    expect(fresh).toMatch(/=[a-f0-9]{64}$/);
    expect(fresh).not.toBe(here);
    expect(await sql(`select 1 from known_devices where member_id = $1`, [who.id])).toHaveLength(1);
    await strangerLocks(who);
    expect((await signIn(who, other, "another-made-up-password-2")).status).toBe(429);
    expect((await signIn(who, here, "another-made-up-password-2")).status).toBe(429);
    expect((await signIn(who, fresh, "another-made-up-password-2")).status).toBe(200);
  });

  it("stops being known after signing out everywhere, and that clears the cookie", async () => {
    const who = await person();
    const res = await signIn(who);
    const device = pair(cookieOf(res, DEVICE_COOKIE));
    const out = await post(logoutAll, "/api/auth/logout-all", {}, `${pair(cookieOf(res, "fl_session"))}; ${device}`);
    expect(out.status).toBe(200);
    expect(cookieOf(out, DEVICE_COOKIE)).toContain("Max-Age=0");
    expect(await sql(`select 1 from known_devices where member_id = $1`, [who.id])).toEqual([]);
    await strangerLocks(who);
    expect((await signIn(who, device)).status).toBe(429);
  });

  it("has a small count of its own, then is held to the account's limit like any other device", async () => {
    const who = await person();
    const device = await knownDevice(who);
    for (let i = 0; i < DEVICE_TRIES; i++) expect((await signIn(who, device, "a wrong guess")).status).toBe(401);
    // Its owner is not worse off than on a new device: the right password still works.
    expect((await signIn(who, device)).status).toBe(200);
    // A stolen cookie is no way to guess without end: once both counts are used up, it waits.
    const other = await person();
    const stolen = await knownDevice(other);
    for (let i = 0; i < DEVICE_TRIES; i++) expect((await signIn(other, stolen, "a wrong guess")).status).toBe(401);
    await strangerLocks(other);
    const stopped = await signIn(other, stolen);
    expect(stopped.status).toBe(429);
    expect((await stopped.json()).error).toMatch(/Too many tries/);
  });

  it("starts its count again after a right password, and a wrong one never signs in", async () => {
    const who = await person();
    let device = await knownDevice(who);
    for (let round = 0; round < 3; round++) {
      for (let i = 0; i < DEVICE_TRIES - 1; i++) expect((await signIn(who, device, "a wrong guess")).status).toBe(401);
      const ok = await signIn(who, device);
      expect(ok.status).toBe(200);
      device = pair(cookieOf(ok, DEVICE_COOKIE));
    }
  });

  it("is forgotten with the member", async () => {
    const who = await person();
    await knownDevice(who);
    await sql(`delete from household_members where id = $1`, [who.id]);
    expect(await sql(`select 1 from known_devices where member_id = $1`, [who.id])).toEqual([]);
  });
});
