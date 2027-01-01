/**
 * The console's known devices: a device that has fully signed in to the Admin console before keeps a
 * random token in a cookie. All callers together share one limit on console sign-ins, which a
 * stranger can use up; a known device is not held back by it, so the Barakah admin can still sign in.
 * It skips nothing else: the limit for each address, the lock after wrong codes, the password and
 * the code stay. It has a small count of its own, so a stolen cookie is not a way to guess on and on.
 *
 * The same idea as lib/knownDevice.js for members, but apart from it: neither counts for the other.
 * The server keeps only the token's hash, for 90 days, and each sign-in swaps the token for a new
 * one. A new authenticator for the console, or a new Barakah admin, ends every one of them.
 */
import { randomBytes } from "node:crypto";
import { hashToken, newId } from "./auth.js";
import { sql, withTransaction } from "./db.js";
import { getCookie, setCookie } from "./http.js";
import { DEVICE_DAYS, DEVICE_TRIES, DEVICE_TRIES_A_DAY } from "./knownDevice.js";
import { takeGlobalToken } from "./rateLimit.js";

export const CONSOLE_DEVICE_COOKIE = "fl_app_device";
/** Remembered devices; the oldest make room. */
export const CONSOLE_DEVICES = 10;

const QUARTER_HOUR = 15 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;

function tokenOf(request) {
  const token = String(getCookie(request, CONSOLE_DEVICE_COOKIE) || "");
  return /^[a-f0-9]{64}$/.test(token) ? token : "";
}

/** The id of this request's known device, or null. When it cannot be looked up, it is simply not known. */
async function consoleDeviceId(request) {
  const token = tokenOf(request);
  if (!token) return null;
  try {
    const rows = await sql(`select id from console_devices where token_hash = $1 and expires_at > now() limit 1`, [hashToken(token)]);
    return rows[0]?.id || null;
  } catch {
    return null;
  }
}

/**
 * Whether this is a known device with a try of its own left, and takes that try. The count is never
 * cleared: a full sign-in gives the device a new token, and with it a new count.
 * @param {Request} request @returns {Promise<boolean>}
 */
export async function takeConsoleDeviceTry(request) {
  const id = await consoleDeviceId(request);
  if (!id) return false;
  const soon = await takeGlobalToken({ label: "console-device", max: DEVICE_TRIES, windowMs: QUARTER_HOUR, extra: id });
  if (!soon.ok) return false;
  return (await takeGlobalToken({ label: "console-device-day", max: DEVICE_TRIES_A_DAY, windowMs: DAY, extra: id })).ok;
}

/**
 * Call only after a full console sign-in. Remembers this device and returns the cookie to send.
 * The token it came with, if any, stops working: a copy taken earlier dies at the next sign-in.
 * @param {Request} request @returns {Promise<string>} a Set-Cookie value
 */
export async function rememberConsoleDevice(request) {
  const old = tokenOf(request);
  const token = randomBytes(32).toString("hex");
  // Together, so a failure half-way does not leave the device with neither token.
  await withTransaction(async (query) => {
    if (old) await query(`delete from console_devices where token_hash = $1`, [hashToken(old)]);
    await query(
      `insert into console_devices (id, token_hash, expires_at) values ($1, $2, now() + make_interval(days => $3))`,
      [newId(), hashToken(token), DEVICE_DAYS]
    );
    await query(
      `delete from console_devices
       where expires_at <= now() or id in (select id from console_devices order by created_at desc, id offset $1)`,
      [CONSOLE_DEVICES]
    );
  });
  return setCookie(CONSOLE_DEVICE_COOKIE, token, { maxAgeSec: DEVICE_DAYS * 24 * 60 * 60, sameSite: "Strict" });
}

/** A sign-in must never fail because the device could not be remembered: then it is simply not known. */
export async function rememberConsoleDeviceQuietly(request) {
  try {
    return await rememberConsoleDevice(request);
  } catch {
    return "";
  }
}

/** Every device stops being known to the console. Runs inside a transaction when given its query. */
export async function forgetConsoleDevices(query = sql) {
  await query(`delete from console_devices`);
}
