/**
 * Known devices: a device that has fully signed in to an account before keeps a random token in a
 * cookie. Anyone can use up an account's sign-in tries by guessing at its email; a known device is
 * not held back by those tries, so the account's owner can still sign in. It has a small limit of
 * its own instead, so a stolen cookie is not a way to guess the password without end.
 *
 * The server keeps only the token's hash, for one member, for 90 days. Each sign-in swaps the token
 * for a new one. A new password, a password reset and "sign out everywhere" end every one of them.
 */
import { randomBytes } from "node:crypto";
import { hashToken, newId } from "./auth.js";
import { sql } from "./db.js";
import { getCookie, setCookie } from "./http.js";
import { clearGlobalToken, takeGlobalToken } from "./rateLimit.js";

export const DEVICE_COOKIE = "fl_device";
export const DEVICE_DAYS = 90;
/** Sign-in tries one known device has in 15 minutes, and in a day, before a right password. */
export const DEVICE_TRIES = 5;
export const DEVICE_TRIES_A_DAY = 20;
/** One member's remembered devices; the oldest make room. */
const DEVICES_PER_MEMBER = 20;

const QUARTER_HOUR = 15 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;

function tokenOf(request) {
  const token = String(getCookie(request, DEVICE_COOKIE) || "");
  return /^[a-f0-9]{64}$/.test(token) ? token : "";
}

/**
 * The id of this request's known device, when it is one of this member's and has not run out.
 * A token made for another member is no token at all.
 * @param {Request} request @param {string | null | undefined} memberId
 * @returns {Promise<string | null>}
 */
export async function knownDeviceId(request, memberId) {
  const token = tokenOf(request);
  if (!token) return null;
  // Asked even when the email is nobody's, so the answer takes as long either way.
  const rows = await sql(
    `select id from known_devices where token_hash = $1 and member_id = $2 and expires_at > now() limit 1`,
    [hashToken(token), String(memberId || "")]
  );
  return rows[0]?.id || null;
}

/**
 * Whose known device this is, when nobody has said yet who is signing in.
 * @param {Request} request @returns {Promise<string | null>}
 */
export async function knownDeviceMember(request) {
  const token = tokenOf(request);
  if (!token) return null;
  const rows = await sql(`select member_id from known_devices where token_hash = $1 and expires_at > now() limit 1`, [hashToken(token)]);
  return rows[0]?.member_id || null;
}

/**
 * One sign-in try by a known device, counted against that device alone.
 * @param {string} deviceId
 * @returns {Promise<{ ok: true } | { ok: false, retryAfterSec: number }>}
 */
export async function takeDeviceTry(deviceId) {
  const soon = await takeGlobalToken({ label: "login-device", max: DEVICE_TRIES, windowMs: QUARTER_HOUR, extra: deviceId });
  if (!soon.ok) return soon;
  return takeGlobalToken({ label: "login-device-day", max: DEVICE_TRIES_A_DAY, windowMs: DAY, extra: deviceId });
}

/** The right password was given: the device's count starts again. Only the password's owner gets here. */
export async function clearDeviceTries(deviceId) {
  await clearGlobalToken({ label: "login-device", extra: deviceId });
  await clearGlobalToken({ label: "login-device-day", extra: deviceId });
}

/**
 * Call only after a full sign-in (the password, and the code where the account has one).
 * Remembers this device for the member and returns the cookie to send. The token the device
 * came with, if any, stops working: a copy taken earlier dies at the owner's next sign-in.
 * @param {Request} request @param {string} memberId
 * @returns {Promise<string>} a Set-Cookie value
 */
export async function rememberDevice(request, memberId) {
  const old = tokenOf(request);
  if (old) await sql(`delete from known_devices where token_hash = $1 and member_id = $2`, [hashToken(old), memberId]);
  const token = randomBytes(32).toString("hex");
  await sql(
    `insert into known_devices (id, member_id, token_hash, expires_at) values ($1, $2, $3, now() + make_interval(days => $4))`,
    [newId(), memberId, hashToken(token), DEVICE_DAYS]
  );
  await sql(
    `delete from known_devices
     where member_id = $1
       and (expires_at <= now() or id in (
         select id from known_devices where member_id = $1 order by created_at desc, id offset $2
       ))`,
    [memberId, DEVICES_PER_MEMBER]
  );
  return setCookie(DEVICE_COOKIE, token, { maxAgeSec: DEVICE_DAYS * 24 * 60 * 60, sameSite: "Strict" });
}

/** A sign-in must never fail because the device could not be remembered: then it is simply not known. */
export async function rememberDeviceQuietly(request, memberId) {
  try {
    return await rememberDevice(request, memberId);
  } catch {
    return "";
  }
}

/** Every device stops being known for this member. Runs inside a transaction when given its query. */
export async function forgetDevices(memberId, query = sql) {
  await query(`delete from known_devices where member_id = $1`, [memberId]);
}

export const clearDeviceCookie = () => setCookie(DEVICE_COOKIE, "", { clear: true, sameSite: "Strict" });
