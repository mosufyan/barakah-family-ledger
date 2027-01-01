import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { POST as CHANGE } from "../api/auth/change-password.js";
import { POST as LOGOUT_ALL } from "../api/auth/logout-all.js";
import { GET, POST } from "../api/members.js";
import { consumePasswordReset, createMfaChallenge, createPasswordReset, createSession, findOpenPasswordReset, hashPassword, peekMfaChallenge } from "../lib/auth.js";
import { sql } from "../lib/db.js";
import { knownDeviceMember, rememberDevice } from "../lib/knownDevice.js";

const PASSWORD = "made-up-password-1A!";
const cookieOf = (made) => made.cookie.split(";")[0];
const ask = (cookie, body, method = "POST") => new Request("http://localhost/api/members", {
  method, headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json", cookie, "x-real-ip": randomBytes(4).toString("hex") },
  ...(body ? { body: JSON.stringify(body) } : {}),
});
const signedIn = async (cookie) => (await GET(ask(cookie, null, "GET"))).status === 200;

beforeEach(async () => {
  for (const table of ["household_members", "rate_limit_buckets"]) await sql(`delete from ${table}`);
  for (const role of ["owner", "editor"]) {
    await sql(`insert into household_members (id, email, name, password_hash, role) values ($1, $2, $1, $3, $1)`, [role, `${role}@example.test`, hashPassword(PASSWORD)]);
  }
});

describe("password reset links sent earlier", () => {
  const dead = async (link) => {
    expect(await findOpenPasswordReset(link.token)).toBeNull();
    expect(await consumePasswordReset(link.token, "someone-elses-password-9Z!")).toBeNull();
  };

  it("stop working once the password is changed", async () => {
    const links = [await createPasswordReset("editor"), await createPasswordReset("editor")];
    const other = await createPasswordReset("owner");
    const changed = await CHANGE(ask(cookieOf(await createSession("editor")), { currentPassword: PASSWORD, newPassword: "another-made-up-password-2B!" }));
    expect(changed.status).toBe(200);
    for (const link of links) await dead(link);
    expect(await findOpenPasswordReset(other.token)).toBeTruthy();
  });

  it("stop working after signing out everywhere", async () => {
    const link = await createPasswordReset("editor");
    expect((await LOGOUT_ALL(ask(cookieOf(await createSession("editor"))))).status).toBe(200);
    await dead(link);
  });

  it("keep working when a password change is refused, and a new link works afterwards", async () => {
    const link = await createPasswordReset("editor");
    expect((await CHANGE(ask(cookieOf(await createSession("editor")), { currentPassword: "wrong-password-0", newPassword: "another-made-up-password-2B!" }))).status).not.toBe(200);
    expect(await findOpenPasswordReset(link.token)).toBeTruthy();
    await LOGOUT_ALL(ask(cookieOf(await createSession("editor"))));
    expect(await findOpenPasswordReset((await createPasswordReset("editor")).token)).toBeTruthy();
  });
});

describe("sign out other devices", () => {
  it("keeps the device that asked, and ends every other sign-in, link and code", async () => {
    const [here, phone, laptop] = await Promise.all([1, 2, 3].map(async () => cookieOf(await createSession("owner"))));
    const { mfaToken } = await createMfaChallenge("owner");
    const link = await createPasswordReset("owner");
    const oldDevice = (await rememberDevice(ask(""), "owner")).split(";")[0];
    const done = await POST(ask(here, { id: "owner", action: "revoke-sessions" }));
    expect(done.status).toBe(200);
    expect(await signedIn(here)).toBe(true);
    expect(await signedIn(phone)).toBe(false);
    expect(await signedIn(laptop)).toBe(false);
    expect(await peekMfaChallenge(mfaToken)).toBeNull();
    expect(await findOpenPasswordReset(link.token)).toBeNull();
    expect(await knownDeviceMember(ask(oldDevice))).toBeFalsy();
  });

  it("signs someone else out of everything, and leaves the owner in", async () => {
    const here = cookieOf(await createSession("owner"));
    const theirs = [cookieOf(await createSession("editor")), cookieOf(await createSession("editor"))];
    expect((await POST(ask(here, { id: "editor", action: "revoke-sessions" }))).status).toBe(200);
    for (const cookie of theirs) expect(await signedIn(cookie)).toBe(false);
    expect(await signedIn(here)).toBe(true);
  });

  it("is refused to anyone but the owner, and ends nothing", async () => {
    const editor = cookieOf(await createSession("editor"));
    const owner = cookieOf(await createSession("owner"));
    for (const id of ["owner", "editor"]) expect((await POST(ask(editor, { id, action: "revoke-sessions" }))).status).toBe(403);
    expect((await POST(ask("fl_session=made-up", { id: "owner", action: "revoke-sessions" }))).status).toBe(401);
    expect(await signedIn(owner)).toBe(true);
    expect(await signedIn(editor)).toBe(true);
  });
});
