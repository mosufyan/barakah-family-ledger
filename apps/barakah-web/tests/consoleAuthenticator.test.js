/**
 * The console's own authenticator. At first the console takes the founding owner's codes, because
 * it was given a copy of their secret. Once the Barakah admin sets up an authenticator for the console
 * alone, only that one (or one of its recovery codes) opens the console.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { GET as status, POST as authenticator } from "../api/console/authenticator.js";
import { POST as become } from "../api/console/become.js";
import { POST as login } from "../api/console/login.js";
import { GET as me } from "../api/console/me.js";
import { createSession, hashPassword, newId } from "../lib/auth.js";
import { sql } from "../lib/db.js";
import { generateTotpSecret } from "../lib/totp.js";
import { isEncryptedTotpSecret } from "../lib/totpCrypto.js";
import { codeFor } from "./helpers/totp.js";

// Requests find their household, or none, by themselves.
globalThis.ownHouseholds = true;

const ORIGIN = "http://localhost";
let address = 0;
const post = (handler, path, body, cookie = "") =>
  handler(new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, cookie, "x-real-ip": `10.9.${(address >> 8) & 255}.${address++ & 255}` },
    body: JSON.stringify(body),
  }));
const get = (handler, path, cookie = "") => handler(new Request(`${ORIGIN}${path}`, { headers: { cookie } }));
const cookieOf = (res, name) => res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`))?.split(";")[0] || "";

const APP_PASSWORD = "a long made-up console password";
const PATH = "/api/console/authenticator";

// A code is never taken twice, so each sign-in happens 30 seconds after the one before.
let clock = Date.now();
const tick = () => vi.setSystemTime((clock += 30_000));
const later = () => vi.setSystemTime((clock += 16 * 60_000));
beforeAll(() => vi.useFakeTimers({ toFake: ["Date"], now: clock }));
afterAll(() => vi.useRealTimers());

let owner;
const signIn = (code) => post(login, "/api/console/login", { email: owner.email, password: APP_PASSWORD, code });
async function consoleSession(code) {
  tick();
  const res = await signIn(code ?? codeFor(owner.secret));
  expect(res.status).toBe(200);
  return cookieOf(res, "fl_app");
}
/** Nothing that could be the secret, in any form it is kept or shown in. */
const holdsSecret = (text, secret) => text.includes(secret) || /otpauth:|data:image|enc:v1:/.test(text);

beforeAll(async () => {
  const id = newId();
  const secret = generateTotpSecret();
  await sql(
    `insert into household_members (id, email, name, password_hash, role, household_id, totp_secret, totp_enabled_at)
     values ($1, $2, 'Made-up', $3, 'owner', 'home-1', $4, now())`,
    [id, `${id}@example.test`, hashPassword("made-up-password-1"), secret]
  );
  owner = { id, email: `${id}@example.test`, secret, cookie: (await createSession(id)).cookie.split(";")[0] };
  expect((await post(become, "/api/console/become", { password: APP_PASSWORD, code: codeFor(secret) }, owner.cookie)).status).toBe(200);
});

describe("the console's own authenticator", () => {
  let session;
  let ownSecret;
  let recoveryCodes;

  it("until it is set up, the console works as before and says that it has none of its own", async () => {
    session = await consoleSession();
    expect(await (await get(me, "/api/console/me", session)).json()).toMatchObject({ ok: true, ownAuthenticator: false });
    expect(await (await get(status, PATH, session)).json()).toMatchObject({ ok: true, own: false, recoveryCodesLeft: 0 });
  });

  it("cannot be started without a full console sign-in", async () => {
    const start = { step: "start", password: APP_PASSWORD };
    expect((await post(authenticator, PATH, start)).status).toBe(401);
    expect((await get(status, PATH)).status).toBe(401);
    // The founding owner's household sign-in is not the console's, under either cookie name.
    expect((await post(authenticator, PATH, start, owner.cookie)).status).toBe(401);
    expect((await post(authenticator, PATH, start, owner.cookie.replace("fl_session=", "fl_app="))).status).toBe(401);
    // Nor is a console sign-in that has run out.
    const old = await consoleSession();
    await sql(`update app_owner_sessions set expires_at = now() - interval '1 second'`);
    expect((await post(authenticator, PATH, start, old)).status).toBe(401);
    expect((await post(authenticator, PATH, { step: "confirm", code: "123456" }, old)).status).toBe(401);
    // From another site, never.
    const res = await authenticator(new Request(`${ORIGIN}${PATH}`, { method: "POST", headers: { "content-type": "application/json", origin: "https://elsewhere.example", cookie: old }, body: JSON.stringify(start) }));
    expect(res.status).toBe(403);
    expect((await sql(`select console_totp_pending_cipher from app_owners`))[0].console_totp_pending_cipher).toBeNull();
  });

  it("asks for the console password again, so a sign-in left open is not enough", async () => {
    session = await consoleSession();
    // Refused with 403: the console sign-in is still good, so the page must not treat it as signed out.
    expect((await post(authenticator, PATH, { step: "start" }, session)).status).toBe(403);
    expect((await post(authenticator, PATH, { step: "start", password: "made-up-password-1" }, session)).status).toBe(403);
    expect((await get(me, "/api/console/me", session)).status).toBe(200);
    expect((await post(authenticator, PATH, { step: "confirm", code: "123456" }, session)).status).toBe(400);
    expect((await post(authenticator, PATH, { step: "something else" }, session)).status).toBe(400);
  });

  it("shows a new secret once, keeps it sealed, and does not take effect until a code confirms it", async () => {
    const res = await post(authenticator, PATH, { step: "start", password: APP_PASSWORD }, session);
    expect(res.status).toBe(200);
    const started = await res.json();
    ownSecret = started.secret;
    expect(ownSecret).toMatch(/^[A-Z2-7]{32}$/);
    expect(ownSecret).not.toBe(owner.secret);
    expect(started.otpauthUrl).toContain(ownSecret);
    expect(started.qrDataUrl).toMatch(/^data:image\//);
    const [row] = await sql(`select * from app_owners`);
    expect(isEncryptedTotpSecret(row.console_totp_pending_cipher)).toBe(true);
    expect(JSON.stringify(row)).not.toContain(ownSecret);
    expect(row.console_totp_secret).toBeNull();
    // Not confirmed yet: the founding owner's code still opens the console, the new one does not.
    tick();
    expect((await signIn(codeFor(ownSecret))).status).toBe(401);
    await consoleSession();
    // A wrong code, or the founding owner's code, confirms nothing.
    expect((await post(authenticator, PATH, { step: "confirm", code: "000000" }, session)).status).toBe(400);
    expect((await post(authenticator, PATH, { step: "confirm", code: codeFor(owner.secret) }, session)).status).toBe(400);
    expect(await (await get(status, PATH, session)).json()).toMatchObject({ own: false });
  });

  it("once confirmed, gives recovery codes once and keeps only their hashes and the sealed secret", async () => {
    const elsewhere = await consoleSession();
    const res = await post(authenticator, PATH, { step: "confirm", code: codeFor(ownSecret) }, session);
    expect(res.status).toBe(200);
    const done = await res.json();
    recoveryCodes = done.recoveryCodes;
    expect(recoveryCodes).toHaveLength(8);
    expect(new Set(recoveryCodes).size).toBe(8);
    expect(holdsSecret(JSON.stringify(done), ownSecret)).toBe(false);
    const [row] = await sql(`select * from app_owners`);
    expect(isEncryptedTotpSecret(row.console_totp_secret)).toBe(true);
    expect(row.console_totp_enabled_at).toBeTruthy();
    expect(row.console_totp_pending_cipher).toBeNull();
    // The copy of the founding owner's secret is gone from the console's row.
    expect(row.totp_secret).toBeNull();
    const kept = JSON.stringify(row);
    expect(kept).not.toContain(ownSecret);
    expect(kept).not.toContain(owner.secret);
    for (const code of recoveryCodes) expect(kept).not.toContain(code);
    expect(row.console_recovery_hashes).toHaveLength(8);
    expect((await sql(`select 1 from app_console_log where action = 'authenticator_set'`)).length).toBe(1);
    // A console sign-in open somewhere else ended; the one that did this goes on.
    expect((await get(me, "/api/console/me", elsewhere)).status).toBe(401);
    expect((await get(me, "/api/console/me", session)).status).toBe(200);
    expect(JSON.stringify(await sql(`select detail from app_console_log`))).not.toContain(ownSecret);
  });

  it("then refuses the founding owner's code and accepts the console's own", async () => {
    tick();
    expect((await signIn(codeFor(owner.secret))).status).toBe(401);
    tick();
    const code = codeFor(ownSecret);
    const res = await signIn(code);
    expect(res.status).toBe(200);
    session = cookieOf(res, "fl_app");
    // A code is still never taken twice.
    expect((await signIn(code)).status).toBe(401);
    // The founding owner's own household sign-in is untouched: their authenticator is still theirs.
    expect((await sql(`select totp_secret from household_members where id = $1`, [owner.id]))[0].totp_secret).toBeTruthy();
  });

  it("never returns the secret again", async () => {
    const answers = [
      await get(me, "/api/console/me", session),
      await get(status, PATH, session),
      await post(authenticator, PATH, { step: "confirm", code: codeFor(ownSecret) }, session),
      await post(authenticator, PATH, { step: "start", password: APP_PASSWORD }, session),
      await post(authenticator, PATH, { step: "start", password: APP_PASSWORD, code: "000000" }, session),
    ];
    for (const res of answers) expect(holdsSecret(await res.clone().text(), ownSecret)).toBe(false);
    expect(await answers[0].json()).toMatchObject({ ownAuthenticator: true });
    expect(await answers[1].json()).toEqual({ ok: true, own: true, recoveryCodesLeft: 8 });
    expect(answers[2].status).toBe(400);
    // Replacing it takes a code from the one in use (or a recovery code), not the password alone.
    expect(answers[3].status).toBe(403);
    expect(answers[4].status).toBe(403);
    expect((await sql(`select console_totp_pending_cipher from app_owners`))[0].console_totp_pending_cipher).toBeNull();
  });

  it("takes a recovery code in place of a code, once", async () => {
    tick();
    const res = await signIn(recoveryCodes[0]);
    expect(res.status).toBe(200);
    session = cookieOf(res, "fl_app");
    expect((await signIn(recoveryCodes[0])).status).toBe(401);
    expect(await (await get(status, PATH, session)).json()).toMatchObject({ own: true, recoveryCodesLeft: 7 });
  });

  it("can be replaced by someone who holds the password and a code, and then the old one stops working", async () => {
    // Wrong codes given with the right password lock the console for 15 minutes; start a new count.
    later();
    session = await consoleSession(codeFor(ownSecret));
    tick();
    const res = await post(authenticator, PATH, { step: "start", password: APP_PASSWORD, code: codeFor(ownSecret) }, session);
    expect(res.status).toBe(200);
    const next = (await res.json()).secret;
    expect(next).not.toBe(ownSecret);
    // Until the new one is confirmed, the one in use keeps working.
    tick();
    expect((await signIn(codeFor(ownSecret))).status).toBe(200);
    const done = await post(authenticator, PATH, { step: "confirm", code: codeFor(next) }, session);
    expect(done.status).toBe(200);
    expect((await done.json()).recoveryCodes).toHaveLength(8);
    tick();
    expect((await signIn(codeFor(ownSecret))).status).toBe(401);
    // The earlier recovery codes went with the earlier authenticator.
    expect((await signIn(recoveryCodes[1])).status).toBe(401);
    tick();
    expect((await signIn(codeFor(next))).status).toBe(200);
    ownSecret = next;
  });

  it("gives a setup that was not confirmed in 15 minutes no effect", async () => {
    const [before] = await sql(`select console_totp_secret from app_owners`);
    tick();
    expect((await post(authenticator, PATH, { step: "start", password: APP_PASSWORD, code: codeFor(ownSecret) }, session)).status).toBe(200);
    await sql(`update app_owners set console_totp_pending_expires_at = now() - interval '1 minute'`);
    expect((await post(authenticator, PATH, { step: "confirm", code: "123456" }, session)).status).toBe(400);
    const [after] = await sql(`select console_totp_secret, console_totp_pending_cipher from app_owners`);
    expect(after.console_totp_pending_cipher).toBeNull();
    expect(after.console_totp_secret).toBe(before.console_totp_secret);
  });
});
