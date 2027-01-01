/**
 * All callers together share one limit on console sign-ins, and a stranger can use it up. A device
 * that has fully signed in to the console before is not held back by that limit, so the Barakah admin
 * can still get in. The limits on guessing stay for everyone, known device or not.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as authenticator } from "../api/console/authenticator.js";
import { POST as become } from "../api/console/become.js";
import { POST as login } from "../api/console/login.js";
import { POST as logout } from "../api/console/logout.js";
import { createSession, hashPassword, hashToken, newId } from "../lib/auth.js";
import { CONSOLE_DEVICE_COOKIE, CONSOLE_DEVICES, rememberConsoleDevice } from "../lib/consoleDevice.js";
import { sql } from "../lib/db.js";
import { DEVICE_COOKIE, DEVICE_DAYS, DEVICE_TRIES, DEVICE_TRIES_A_DAY, rememberDevice } from "../lib/knownDevice.js";
import { takeGlobalToken } from "../lib/rateLimit.js";
import { generateTotpSecret } from "../lib/totp.js";
import { asOwner } from "./helpers/owner.js";
import { codeFor } from "./helpers/totp.js";

// Requests find their household, or none, by themselves.
globalThis.ownHouseholds = true;
vi.setConfig({ testTimeout: 120_000 });

const ORIGIN = "http://localhost";
const PASSWORD = "a long made-up console password";
let address = 0;
/** Every call comes from a new address unless one is given, so only the shared limits are in play. */
const post = (handler, path, body, cookie = "", ip = `10.${(address >> 16) & 255}.${(address >> 8) & 255}.${address++ & 255}`) =>
  handler(new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, cookie, "x-real-ip": ip },
    body: JSON.stringify(body),
  }));
const cookieOf = (res, name) => res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`)) || "";
const pair = (setCookie) => setCookie.split(";")[0];

// A code is never taken twice, so each sign-in happens 30 seconds after the one before.
let clock = Date.now();
const tick = (ms = 30_000) => vi.setSystemTime((clock += ms));
beforeAll(() => vi.useFakeTimers({ toFake: ["Date"], now: clock }));
afterAll(() => vi.useRealTimers());

let owner;
let secret;
const signIn = (cookie = "", { password = PASSWORD, code, ip } = {}) => {
  tick();
  return post(login, "/api/console/login", { email: owner.email, password, code: code ?? codeFor(secret) }, cookie, ip);
};
const wrong = (cookie, ip) => signIn(cookie, { password: "a wrong made-up guess", ip });
/** A full console sign-in; returns the device cookie it left ("name=value"). */
async function knownDevice(cookie = "") {
  const res = await signIn(cookie);
  expect(res.status).toBe(200);
  const device = pair(cookieOf(res, CONSOLE_DEVICE_COOKIE));
  expect(device).toMatch(/^fl_app_device=[a-f0-9]{64}$/);
  return device;
}
/** What a stranger can do without knowing anything: use up the limit all callers share. */
async function strangerUsesUpTheLimit() {
  for (let i = 0; i < 201; i++) await takeGlobalToken({ label: "console-login", max: 200, windowMs: 15 * 60 * 1000 });
}
const devices = () => sql(`select * from console_devices`);

beforeAll(async () => {
  const id = newId();
  secret = generateTotpSecret();
  await sql(
    `insert into household_members (id, email, name, password_hash, role, household_id, totp_secret, totp_enabled_at)
     values ($1, $2, 'Made-up', $3, 'owner', 'home-1', $4, now())`,
    [id, `${id}@example.test`, hashPassword("made-up-password-1"), secret]
  );
  owner = { id, email: `${id}@example.test`, cookie: pair((await createSession(id)).cookie) };
  expect((await post(become, "/api/console/become", { password: PASSWORD, code: codeFor(secret) }, owner.cookie)).status).toBe(200);
});

beforeEach(async () => {
  tick(16 * 60_000);
  await sql(`delete from rate_limit_buckets`);
  await sql(`delete from console_devices`);
});

describe("a device that has signed in to the console before", () => {
  it("is given a long-lived cookie that pages cannot read, and the server keeps only its hash", async () => {
    const res = await signIn();
    const cookie = cookieOf(res, CONSOLE_DEVICE_COOKIE);
    expect(cookie).toMatch(/^fl_app_device=[a-f0-9]{64}; /);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Strict");
    expect(cookie).toContain(`Max-Age=${DEVICE_DAYS * 24 * 60 * 60}`);
    // The console sign-in itself is still there, and still lasts 15 minutes.
    expect(cookieOf(res, "fl_app")).toContain("Max-Age=900");
    const token = pair(cookie).split("=")[1];
    const rows = await devices();
    expect(rows).toHaveLength(1);
    expect(rows[0].token_hash).toBe(hashToken(token));
    expect(JSON.stringify(rows)).not.toContain(token);
    const days = (new Date(rows[0].expires_at) - clock) / 86_400_000;
    expect(days).toBeGreaterThan(DEVICE_DAYS - 1);
    expect(days).toBeLessThan(DEVICE_DAYS + 1);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("is on the live site sent over HTTPS only, to this exact site only", async () => {
    const before = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const cookie = await rememberConsoleDevice(new Request(`${ORIGIN}/api/console/login`));
      expect(cookie).toMatch(/^__Host-fl_app_device=[a-f0-9]{64}; /);
      for (const part of ["Secure", "HttpOnly", "SameSite=Strict", "Path=/"]) expect(cookie).toContain(part);
      expect(cookie).not.toMatch(/domain=/i);
    } finally {
      process.env.NODE_ENV = before;
    }
  });

  it("is not made by a wrong password or a wrong code", async () => {
    for (const res of [await wrong(""), await signIn("", { code: "000000" })]) {
      expect(res.status).toBe(401);
      expect(cookieOf(res, CONSOLE_DEVICE_COOKIE)).toBe("");
    }
    expect(await devices()).toEqual([]);
  });

  it("still signs in after a stranger has used up the shared limit, while unknown devices wait", async () => {
    const device = await knownDevice();
    await strangerUsesUpTheLimit();
    const unknown = await signIn();
    expect(unknown.status).toBe(429);
    expect((await signIn(`${CONSOLE_DEVICE_COOKIE}=${"ab".repeat(32)}`)).status).toBe(429);
    expect((await signIn(`${CONSOLE_DEVICE_COOKIE}=not a token`)).status).toBe(429);
    expect((await signIn(device)).status).toBe(200);
  });

  it("stays known after signing out of the console", async () => {
    const res = await signIn();
    const device = pair(cookieOf(res, CONSOLE_DEVICE_COOKIE));
    const out = await post(logout, "/api/console/logout", {}, `${pair(cookieOf(res, "fl_app"))}; ${device}`);
    expect(out.status).toBe(200);
    expect(cookieOf(out, CONSOLE_DEVICE_COOKIE)).toBe("");
    await strangerUsesUpTheLimit();
    expect((await signIn(device)).status).toBe(200);
  });

  it("gets a new token each time it signs in, and the old one stops working", async () => {
    const old = await knownDevice();
    const next = await knownDevice(old);
    expect(next).not.toBe(old);
    expect(await devices()).toHaveLength(1);
    await strangerUsesUpTheLimit();
    expect((await signIn(old)).status).toBe(429);
    expect((await signIn(next)).status).toBe(200);
  });

  it("stops being known when it runs out", async () => {
    const device = await knownDevice();
    // The app never edits a remembered device, so it has no right to: the test ages it as the database's owner.
    await asOwner(`update console_devices set expires_at = now() - interval '1 minute'`);
    await strangerUsesUpTheLimit();
    expect((await signIn(device)).status).toBe(429);
  });

  it("is not a household's known device, nor the other way round", async () => {
    const member = pair(await rememberDevice(new Request(ORIGIN), owner.id));
    const device = await knownDevice();
    await strangerUsesUpTheLimit();
    expect((await signIn(member)).status).toBe(429);
    expect((await signIn(member.replace(DEVICE_COOKIE, CONSOLE_DEVICE_COOKIE))).status).toBe(429);
    expect((await signIn(device.replace(CONSOLE_DEVICE_COOKIE, DEVICE_COOKIE))).status).toBe(429);
  });

  it("keeps only the newest few", async () => {
    const first = await knownDevice();
    for (let i = 0; i < CONSOLE_DEVICES; i++) {
      tick();
      await rememberConsoleDevice(new Request(ORIGIN));
    }
    const rows = await devices();
    expect(rows).toHaveLength(CONSOLE_DEVICES);
    expect(rows.map((r) => r.token_hash)).not.toContain(hashToken(first.split("=")[1]));
  });

  it("never fails a sign-in because it could not be remembered or looked up", async () => {
    await asOwner(`alter table console_devices rename to console_devices_away`);
    try {
      const res = await signIn(`${CONSOLE_DEVICE_COOKIE}=${"ab".repeat(32)}`);
      expect(res.status).toBe(200);
      expect(cookieOf(res, "fl_app")).toMatch(/=[a-f0-9]{64};/);
      expect(cookieOf(res, CONSOLE_DEVICE_COOKIE)).toBe("");
    } finally {
      await asOwner(`alter table console_devices_away rename to console_devices`);
    }
  });
});

describe("the limits on guessing stay", () => {
  it("a known device has a small count of its own, then waits on the shared limit like any other", async () => {
    const device = await knownDevice();
    for (let i = 0; i < DEVICE_TRIES; i++) expect((await wrong(device)).status).toBe(401);
    // Its owner is not worse off than on a new device while the shared limit has room.
    const next = await knownDevice(device);
    await strangerUsesUpTheLimit();
    for (let i = 0; i < DEVICE_TRIES; i++) expect((await wrong(next)).status).toBe(401);
    const stopped = await signIn(next);
    expect(stopped.status).toBe(429);
    // The words are the same as for a device nobody knows.
    expect((await stopped.json()).error).toBe((await (await signIn()).json()).error);
  });

  it("a known device has only so many tries in a day", async () => {
    const device = await knownDevice();
    let passed = 0;
    for (let round = 0; round < 6; round++) {
      tick(16 * 60_000);
      await strangerUsesUpTheLimit();
      for (let i = 0; i < DEVICE_TRIES; i++) if ((await wrong(device)).status === 401) passed++;
    }
    expect(passed).toBe(DEVICE_TRIES_A_DAY);
  });

  it("one address has 5 tries, with a known device or without", async () => {
    const device = await knownDevice();
    const tries = [];
    for (let i = 0; i < 6; i++) tries.push((await wrong(i % 2 ? device : "", "10.200.0.1")).status);
    expect(tries).toEqual([401, 401, 401, 401, 401, 429]);
    expect((await signIn(device, { ip: "10.200.0.1" })).status).toBe(429);
  });

  it("wrong codes with the right password lock a known device too", async () => {
    const device = await knownDevice();
    for (let i = 0; i < 5; i++) expect((await signIn("", { code: "000000" })).status).toBe(401);
    expect((await signIn(device)).status).toBe(429);
  });

  it("a known device still needs the password and a code", async () => {
    const device = await knownDevice();
    expect((await wrong(device)).status).toBe(401);
    expect((await signIn(device, { code: "000000" })).status).toBe(401);
  });
});

describe("forgetting", () => {
  it("every device is forgotten when the console's authenticator is set up, and again when it is replaced", async () => {
    for (const replacing of [false, true]) {
      const elsewhere = await knownDevice();
      const res = await signIn();
      const session = pair(cookieOf(res, "fl_app"));
      const here = pair(cookieOf(res, CONSOLE_DEVICE_COOKIE));
      tick();
      const start = await post(authenticator, "/api/console/authenticator", { step: "start", password: PASSWORD, ...(replacing ? { code: codeFor(secret) } : {}) }, session);
      expect(start.status).toBe(200);
      const made = (await start.json()).secret;
      // Only started, or given a wrong code: nothing has changed yet.
      expect((await post(authenticator, "/api/console/authenticator", { step: "confirm", code: "000000" }, session)).status).toBe(400);
      expect(await devices()).toHaveLength(2);
      expect((await post(authenticator, "/api/console/authenticator", { step: "confirm", code: codeFor(made) }, session)).status).toBe(200);
      secret = made;
      expect(await devices()).toEqual([]);
      await strangerUsesUpTheLimit();
      expect((await signIn(elsewhere)).status).toBe(429);
      expect((await signIn(here)).status).toBe(429);
      await sql(`delete from rate_limit_buckets`);
    }
  });

  // The console password is only ever chosen in /api/console/become, when there is no Barakah admin row.
  // Choosing a new one means removing the row first, and the devices go with it.
  it("every device goes with the Barakah admin's row, the only way to a new console password", async () => {
    await knownDevice();
    await asOwner(`delete from app_owners`);
    expect(await devices()).toEqual([]);
    // With no Barakah admin there is nobody to remember a device for.
    await expect(rememberConsoleDevice(new Request(ORIGIN))).rejects.toThrow();
  });
});
