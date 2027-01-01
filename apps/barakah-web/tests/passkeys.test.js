/** Passkeys through the real routes, with real keys and signatures (tests/helpers/passkeyDevice.js). */
import { randomBytes } from "node:crypto";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { GET as list, PUT as rename, DELETE as remove } from "../api/auth/passkeys.js";
import { POST as appPage } from "../api/auth/passkeys/app-page.js";
import { POST as add } from "../api/auth/passkeys/add.js";
import { POST as save } from "../api/auth/passkeys/save.js";
import { POST as options } from "../api/auth/passkeys/sign-in-options.js";
import { POST as signIn } from "../api/auth/passkeys/sign-in.js";
import { POST as login } from "../api/auth/login.js";
import { GET as me } from "../api/auth/me.js";
import { POST as changePassword } from "../api/auth/change-password.js";
import { POST as register } from "../api/auth/register.js";
import { POST as resetPassword } from "../api/auth/reset-password.js";
import { GET as activity } from "../api/activity.js";
import { POST as logoutAll } from "../api/auth/logout-all.js";
import { DELETE as removeMember, POST as memberAction } from "../api/members.js";
import { POST as consoleAction } from "../api/console/household.js";
import { createAppSession } from "../lib/appOwner.js";
import { createInvite, createPasswordReset, createSession, hashPassword, hashToken } from "../lib/auth.js";
import { sql, withEveryHousehold, withHousehold } from "../lib/db.js";
import { passkeyEmailTemplate } from "../lib/email.js";
import { DOCUMENT_PERMISSIONS_POLICY, securityHeaders } from "../lib/http.js";
import { PASSKEYS_MOST, finishAdding, passkeyName, passkeySite, removeAllPasskeys } from "../lib/passkeys.js";
import { makeRecovery, protectAll } from "../lib/vault.js";
import { encryptTotpSecret } from "../lib/totpCrypto.js";
import { makeTwoHouseholds } from "./helpers/households.js";
import { rememberDevice } from "../lib/knownDevice.js";
import { onAppPage, packed, readRequest } from "../src/passkeys/appRequest.js";
import { asOwner } from "./helpers/owner.js";
import { makePasskey, usePasskey } from "./helpers/passkeyDevice.js";
import { codeFor } from "./helpers/totp.js";

globalThis.ownHouseholds = true;
vi.stubGlobal("fetch", async () => {
  throw new Error("no network in tests");
});

const SITE = "https://barakah.mohammedsufyan.com";
const RP = "barakah.mohammedsufyan.com";
const PASSWORD = "made-up-password-1";
let a;
let b;

/** Everything here runs with the real site's rules. */
async function call(handler, { method = "POST", cookie = "", body, headers = {}, ip = randomBytes(4).join(".") } = {}) {
  const init = { method, headers: { "content-type": "application/json", origin: SITE, "x-real-ip": ip, ...(cookie ? { cookie } : {}), ...headers } };
  if (method !== "GET") init.body = JSON.stringify(body ?? {});
  const res = await handler(new Request(`${SITE}/api/x`, init));
  const cookies = res.headers.getSetCookie();
  return { ...(await res.json()), status: res.status, cookies, session: cookies.find((c) => c.includes("fl_session="))?.split(";")[0] || "" };
}

const proof = { password: PASSWORD };
/** Adds a passkey as a person would, and gives back the device's side of it. */
async function added(cookie, { name = "My phone", body = proof, ...bend } = {}) {
  const asked = await call(add, { cookie, body });
  expect(asked.status, asked.error).toBe(200);
  const { passkey, answer } = makePasskey(asked.options, { origin: SITE, ...bend });
  const saved = await call(save, { cookie, body: { token: asked.token, response: answer, name } });
  return { asked, passkey, answer, saved };
}
async function signedInWith(passkey, bend = {}, request = {}) {
  const asked = await call(options);
  const response = usePasskey(passkey, asked.options, { origin: SITE, ...bend });
  return { asked, response, got: await call(signIn, { body: { token: asked.token, response }, ...request }) };
}
const events = async (memberId, kind) => (await withEveryHousehold(() => sql(`select 1 from security_events where member_id = $1 and kind = $2`, [memberId, kind]))).length;
const refused = (got) => {
  expect(got).toMatchObject({ status: 401, error: "That passkey does not work here. Sign in with your password." });
  expect(got.session).toBe("");
};
let made = 0;
/** A new made-up viewer in a household, so no test uses up another's limits. */
async function someone(home = a) {
  const id = `m-passkey-${(made += 1)}`;
  await sql(`insert into household_members (id, email, name, password_hash, role, household_id) values ($1, $2, $3, $4, 'viewer', $5)`, [id, `${id}@example.test`, `Made-up ${made}`, hashPassword(PASSWORD), home.id]);
  return { id, cookie: (await createSession(id)).cookie.split(";")[0] };
}

beforeAll(async () => {
  ({ a, b } = await makeTwoHouseholds());
  vi.stubEnv("CURSOR_APP_ID", "made-up-live-site");
  vi.stubEnv("APP_ORIGIN", SITE);
  vi.stubEnv("TOTP_ENCRYPTION_KEY", "made-up-totp-key-for-these-tests-only");
  vi.stubEnv("DATA_ENCRYPTION_KEY", "made-up-data-key-for-these-tests-only");
}, 120_000);
afterEach(() => vi.useRealTimers());

describe("the site a passkey belongs to", () => {
  it("comes from the server's settings, never from the request", async () => {
    expect(passkeySite()).toEqual({ rpID: RP, origins: [SITE] });
    const { cookie } = await someone();
    const asked = await call(add, { cookie, body: proof, headers: { host: "evil.example", "x-forwarded-host": "evil.example" } });
    expect(asked.options.rp).toEqual({ name: "Barakah", id: RP });
  });

  it("is never an insecure or broken address on the real site", () => {
    for (const bad of ["http://barakah.mohammedsufyan.com", "not an address", "", "http://localhost:5173"]) {
      vi.stubEnv("APP_ORIGIN", bad);
      expect(passkeySite(), bad).toEqual({ rpID: RP, origins: [SITE] });
    }
    vi.stubEnv("APP_ORIGIN", SITE);
  });

  it("on a developer's computer is localhost, as a passkey cannot belong to a number", () => {
    vi.stubEnv("CURSOR_APP_ID", "");
    vi.stubEnv("APP_ORIGIN", "http://127.0.0.1:4321");
    expect(passkeySite()).toEqual({ rpID: "localhost", origins: ["http://localhost:4321", "https://localhost"] });
    vi.stubEnv("CURSOR_APP_ID", "made-up-live-site");
    vi.stubEnv("APP_ORIGIN", SITE);
  });
});

describe("adding a passkey", () => {
  it("asks for a passkey that needs no email and always checks the person", async () => {
    const { id, cookie } = await someone();
    const { asked, saved } = await added(cookie, { name: "  My\nphone  " });
    expect(asked.options.authenticatorSelection).toMatchObject({ residentKey: "required", requireResidentKey: true, userVerification: "required" });
    expect(asked.options.attestation).toBe("none");
    expect(Buffer.from(asked.options.user.id, "base64url").toString()).toBe(id);
    expect(saved).toMatchObject({ status: 200, passkey: { name: "My phone", lastUsedAt: null } });
    const seen = await call(list, { method: "GET", cookie });
    expect(seen.passkeys).toEqual([{ id: saved.passkey.id, name: "My phone", createdAt: expect.any(String), lastUsedAt: null }]);
    expect(await events(id, "passkey_added")).toBe(1);
    // The next one tells the device which it already has.
    const again = await call(add, { cookie, body: proof });
    expect(again.options.excludeCredentials).toHaveLength(1);
    expect(again.options.excludeCredentials[0].transports).toEqual(["internal", "hybrid"]);
  });

  it("needs a sign-in, and the password again", async () => {
    expect((await call(add, { body: proof })).status).toBe(401);
    expect((await call(save, { body: {} })).status).toBe(401);
    expect((await call(list, { method: "GET" })).status).toBe(401);
    const { id, cookie } = await someone();
    for (const body of [{}, { password: "wrong" }, { password: null }]) expect((await call(add, { cookie, body })).status).toBe(401);
    expect(await sql(`select 1 from passkey_challenges where member_id = $1`, [id])).toEqual([]);
  });

  it("needs a code too where the account has one, and the code works once", async () => {
    const { id, cookie } = await someone();
    const secret = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
    await sql(`update household_members set totp_secret = $2, totp_enabled_at = now() where id = $1`, [id, encryptTotpSecret(secret)]);
    expect(await call(add, { cookie, body: proof })).toMatchObject({ status: 401, error: "Authenticator code required" });
    expect(await call(add, { cookie, body: { ...proof, code: "000000" } })).toMatchObject({ status: 401 });
    const code = codeFor(secret);
    const { saved, passkey } = await added(cookie, { body: { ...proof, code } });
    expect(saved.status).toBe(200);
    expect((await call(add, { cookie, body: { ...proof, code } })).status).toBe(401);
    // The passkey is both steps: no code is asked for. The password alone still is not enough.
    const { got } = await signedInWith(passkey);
    expect(got).toMatchObject({ status: 200, member: { id, mfaEnabled: true } });
    expect(got.mfaRequired).toBeUndefined();
    // The human check that a password needs on the real site is not part of this test.
    vi.stubEnv("CURSOR_APP_ID", "");
    const withPassword = await call(login, { body: { email: `${id}@example.test`, password: PASSWORD } });
    vi.stubEnv("CURSOR_APP_ID", "made-up-live-site");
    expect(withPassword).toMatchObject({ status: 200, mfaRequired: true });
    expect(withPassword.session).toBe("");
  });

  it("refuses an answer from another site, for another site, without a check of the person, or of the wrong kind", async () => {
    const { cookie } = await someone();
    const { cookie: other } = await someone();
    const bends = [
      { origin: "https://evil.example" }, { origin: `${SITE}.evil.example` }, { origin: "http://barakah.mohammedsufyan.com" }, { origin: `${SITE}:8443` },
      { rpID: "evil.example" }, { verified: false }, { type: "webauthn.get" }, { challenge: randomBytes(32).toString("base64url") },
    ];
    for (const [i, bend] of bends.entries()) {
      const { saved } = await added(i < 5 ? cookie : other, bend);
      expect(saved, JSON.stringify(bend)).toMatchObject({ status: 400, error: "That passkey could not be checked. Start adding it again." });
    }
    expect((await call(list, { method: "GET", cookie })).passkeys).toEqual([]);
  });

  it("takes each question once, in time, from the member it was asked of, and for adding only", async () => {
    const one = await someone();
    const two = await someone();
    const { asked, answer, saved } = await added(one.cookie);
    expect(saved.status).toBe(200);
    const late = { status: 400, error: "That took too long. Start adding the passkey again." };
    expect(await call(save, { cookie: one.cookie, body: { token: asked.token, response: answer } })).toMatchObject(late);
    // A question asked of one member is not another's to answer.
    const mine = await call(add, { cookie: one.cookie, body: proof });
    const response = makePasskey(mine.options, { origin: SITE }).answer;
    expect(await call(save, { cookie: two.cookie, body: { token: mine.token, response } })).toMatchObject(late);
    expect((await call(save, { cookie: one.cookie, body: { token: mine.token, response } })).status).toBe(200);
    // A question for signing in does not add a passkey, however it is answered.
    const other = await call(options);
    const sly = makePasskey({ ...mine.options, challenge: other.options.challenge }, { origin: SITE }).answer;
    expect(await call(save, { cookie: one.cookie, body: { token: other.token, response: sly } })).toMatchObject(late);
    // Five minutes later it is too late.
    const old = await call(add, { cookie: two.cookie, body: proof });
    await asOwner(`update passkey_challenges set expires_at = now() - interval '1 second' where token_hash = $1`, [hashToken(old.token)]);
    expect(await call(save, { cookie: two.cookie, body: { token: old.token, response: makePasskey(old.options, { origin: SITE }).answer } })).toMatchObject(late);
  });

  it("uses a question up even when the answer is wrong", async () => {
    const { cookie } = await someone();
    const asked = await call(add, { cookie, body: proof });
    const wrong = makePasskey(asked.options, { origin: "https://evil.example" }).answer;
    expect((await call(save, { cookie, body: { token: asked.token, response: wrong } })).status).toBe(400);
    const right = makePasskey(asked.options, { origin: SITE }).answer;
    expect(await call(save, { cookie, body: { token: asked.token, response: right } })).toMatchObject({ status: 400, error: "That took too long. Start adding the passkey again." });
  });

  it("does not take a passkey someone else already has", async () => {
    const one = await someone();
    const two = await someone();
    const id = randomBytes(20);
    expect((await added(one.cookie, { id })).saved.status).toBe(200);
    expect((await added(two.cookie, { id })).saved).toMatchObject({ status: 409, error: "That passkey was already added." });
  });

  it(`stops at ${PASSKEYS_MOST}, even when two are saved at once`, async () => {
    const { id, cookie } = await someone();
    const first = await call(add, { cookie, body: proof });
    const second = await call(add, { cookie, body: proof });
    const { saved } = await added(cookie);
    const [{ sealed }] = await sql(`select sealed from passkeys where id = $1`, [saved.passkey.id]);
    for (let i = 1; i < PASSKEYS_MOST - 1; i += 1) await sql(`insert into passkeys (id, member_id, credential_hash, sealed) values ($1, $2, $1, $3)`, [`${id}-${i}`, id, sealed]);
    const answers = await Promise.all([first, second].map((asked) => call(save, { cookie, body: { token: asked.token, response: makePasskey(asked.options, { origin: SITE }).answer } })));
    expect(answers.map((x) => x.status).sort()).toEqual([200, 409]);
    expect((await sql(`select count(*)::int as n from passkeys where member_id = $1`, [id]))[0].n).toBe(PASSKEYS_MOST);
    expect(await call(add, { cookie, body: proof })).toMatchObject({ status: 409, error: `You can have up to ${PASSKEYS_MOST} passkeys. Remove one first.` });
  });

  it("refuses broken answers with plain words", async () => {
    const { cookie } = await someone();
    for (const response of [null, "x", [], {}, { id: "x", rawId: "x", type: "public-key", response: null }, { id: "x", rawId: "x", type: "public-key", response: { clientDataJSON: "e30", attestationObject: "!!" } }, { id: "x", rawId: "y" }]) {
      const asked = await call(options);
      expect((await call(save, { cookie, body: { token: asked.token, response } })).status).toBe(400);
      expect((await call(signIn, { body: { token: asked.token, response } })).status).toBeLessThan(402);
    }
  });
});

describe("signing in with a passkey", () => {
  it("needs no email, opens the right household, and says when it was last used", async () => {
    const { id, cookie } = await someone(b);
    const { passkey } = await added(cookie);
    const { asked, got } = await signedInWith(passkey);
    expect(asked.options).toMatchObject({ rpId: RP, userVerification: "required", allowCredentials: [] });
    expect(got).toMatchObject({ ok: true, status: 200, member: { id, role: "viewer" } });
    expect(got.cookies.find((c) => c.includes("fl_session="))).toMatch(/HttpOnly/i);
    expect(got.cookies.some((c) => c.includes("fl_device="))).toBe(true);
    expect((await call(me, { method: "GET", cookie: got.session })).household.name).toBe("Made-up Okafor");
    const { passkeys } = await call(list, { method: "GET", cookie: got.session });
    expect(Date.parse(passkeys[0].lastUsedAt)).toBeGreaterThan(Date.now() - 60_000);
  });

  it("refuses the same answer twice, and one that comes too late", async () => {
    const { cookie } = await someone();
    const { passkey } = await added(cookie);
    const { asked, response, got } = await signedInWith(passkey);
    expect(got.status).toBe(200);
    expect(await call(signIn, { body: { token: asked.token, response } })).toMatchObject({ status: 400, code: "passkey_late", session: "" });
    // The same answer with a new question's token.
    const fresh = await call(options);
    refused(await call(signIn, { body: { token: fresh.token, response } }));
    const old = await call(options);
    await asOwner(`update passkey_challenges set expires_at = now() - interval '1 second' where token_hash = $1`, [hashToken(old.token)]);
    expect(await call(signIn, { body: { token: old.token, response: usePasskey(passkey, old.options, { origin: SITE }) } })).toMatchObject({ status: 400, session: "" });
    for (const token of [undefined, "", "0".repeat(64), { $gt: "" }, ["x"]]) expect((await call(signIn, { body: { token, response } })).status).toBe(400);
  });

  it("does not take a question that was asked for adding", async () => {
    const { cookie } = await someone();
    const { passkey } = await added(cookie);
    const adding = await call(add, { cookie, body: proof });
    const response = usePasskey(passkey, { rpId: RP, challenge: adding.options.challenge }, { origin: SITE });
    expect(await call(signIn, { body: { token: adding.token, response } })).toMatchObject({ status: 400, session: "" });
  });

  it("refuses the wrong site, no check of the person, a changed signature, another key and another person, and tells the member", async () => {
    const { id, cookie } = await someone();
    const other = await someone(b);
    const { passkey } = await added(cookie);
    const { passkey: theirs } = await added(other.cookie);
    const bends = [
      { origin: "https://evil.example" }, { origin: "null" }, { origin: "http://barakah.mohammedsufyan.com" }, { rpID: "evil.example" }, { rpID: "mohammedsufyan.com" },
      { verified: false }, { present: false }, { type: "webauthn.create" }, { privateKey: theirs.privateKey }, { userHandle: theirs.userHandle }, { userHandle: Buffer.from("nobody").toString("base64url") },
      { challenge: randomBytes(32).toString("base64url") }, { client: { crossOrigin: true, topOrigin: "https://evil.example" } },
    ];
    for (const bend of bends) refused((await signedInWith(passkey, bend)).got);
    const asked = await call(options);
    const changed = usePasskey(passkey, asked.options, { origin: SITE });
    const bytes = Buffer.from(changed.response.signature, "base64url");
    bytes[bytes.length - 1] ^= 1;
    changed.response.signature = bytes.toString("base64url");
    refused(await call(signIn, { body: { token: asked.token, response: changed } }));
    expect(await events(id, "passkey_failed")).toBe(bends.length + 1);
    const { events: feed } = await call(activity, { method: "GET", cookie });
    expect(feed.map((x) => x.message)).toEqual(expect.arrayContaining(["A passkey that did not match was tried for you", "You added a passkey"]));
    expect((await signedInWith(passkey)).got.status).toBe(200);
  });

  it("says the same for a passkey nobody has, a removed one, and a removed person's", async () => {
    const nobody = await signedInWith({ id: randomBytes(20).toString("base64url"), userHandle: Buffer.from("x").toString("base64url"), counter: 0, privateKey: makePasskey({ rp: { id: RP }, user: { id: "eA" }, challenge: "x" }, { origin: SITE }).passkey.privateKey });
    refused(nobody.got);
    const { cookie } = await someone();
    const { passkey, saved } = await added(cookie);
    expect((await call(remove, { method: "DELETE", cookie, body: { ...proof, id: saved.passkey.id } })).status).toBe(200);
    refused((await signedInWith(passkey)).got);
    const gone = await someone();
    const { passkey: theirs } = await added(gone.cookie);
    vi.stubEnv("CURSOR_APP_ID", "");
    const owner = await a.cookie("owner");
    const res = await removeMember(new Request(`${SITE}/api/members?id=${gone.id}`, { method: "DELETE", headers: { origin: SITE, cookie: owner, "x-real-ip": "10.9.9.9" } }));
    vi.stubEnv("CURSOR_APP_ID", "made-up-live-site");
    expect(res.status).toBe(200);
    expect(await sql(`select 1 from passkeys where member_id = $1`, [gone.id])).toEqual([]);
    refused((await signedInWith(theirs)).got);
  });

  it("refuses a count that goes back or stands still, and takes devices that never count", async () => {
    const { cookie } = await someone();
    const { passkey } = await added(cookie, { counter: 5 });
    expect((await signedInWith(passkey, { counter: 6 })).got.status).toBe(200);
    for (const counter of [6, 5, 1, 0]) refused((await signedInWith(passkey, { counter })).got);
    expect((await signedInWith(passkey, { counter: 7 })).got.status).toBe(200);
    const phone = (await added(cookie)).passkey;
    expect((await signedInWith(phone)).got.status).toBe(200);
    expect((await signedInWith(phone)).got.status).toBe(200);
  });

  it("lets only one of two answers with the same count in", async () => {
    const { cookie } = await someone();
    const { passkey } = await added(cookie, { counter: 1 });
    const answers = await Promise.all([1, 2].map(async () => {
      const asked = await call(options);
      return { token: asked.token, response: usePasskey(passkey, asked.options, { origin: SITE, counter: 2 }) };
    }));
    const got = await Promise.all(answers.map((body) => call(signIn, { body })));
    expect(got.map((x) => x.status).sort()).toEqual([200, 401]);
  });

  it("a paused household or person is told so and sees nothing", async () => {
    const { id, cookie } = await someone();
    const { passkey } = await added(cookie);
    try {
      await sql(`update households set status = 'paused' where id = $1`, [a.id]);
      const { got } = await signedInWith(passkey);
      expect(await call(me, { method: "GET", cookie: got.session })).toMatchObject({ household: { paused: "This household is paused. Ask the Barakah admin." } });
      for (const [handler, method] of [[list, "GET"], [add, "POST"], [activity, "GET"], [remove, "DELETE"]]) expect((await call(handler, { method, cookie: got.session, body: proof })).status).toBe(423);
    } finally {
      await sql(`update households set status = 'active' where id = $1`, [a.id]);
    }
    await sql(`update household_members set status = 'paused' where id = $1`, [id]);
    const { got } = await signedInWith(passkey);
    expect((await call(list, { method: "GET", cookie: got.session })).status).toBe(423);
  });

  it("an owner who has no authenticator yet must still set one up", async () => {
    const owner = b.people.owner;
    vi.stubEnv("CURSOR_APP_ID", "");
    const { passkey } = await added(await b.cookie("owner"));
    vi.stubEnv("CURSOR_APP_ID", "made-up-live-site");
    const { got } = await signedInWith(passkey);
    expect(got).toMatchObject({ status: 200, mfaSetupRequired: true, member: { id: owner } });
    expect(await call(list, { method: "GET", cookie: got.session })).toMatchObject({ status: 403 });
    expect(await call(add, { cookie: got.session, body: proof })).toMatchObject({ status: 403 });
  });

  it("stops after too many tries from one caller", async () => {
    const { cookie } = await someone();
    const { passkey } = await added(cookie);
    const ip = "203.0.113.77";
    const statuses = [];
    for (let i = 0; i < 12; i += 1) statuses.push((await signedInWith(passkey, { verified: false }, { ip })).got.status);
    expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
    // The right passkey waits too from there, and works from elsewhere: nobody can lock someone else out.
    expect((await signedInWith(passkey, {}, { ip })).got.status).toBe(429);
    expect((await signedInWith(passkey)).got.status).toBe(200);
  });
});

describe("looking after passkeys", () => {
  it("renames one's own, with a name that can be read", async () => {
    const { cookie } = await someone();
    const { saved, passkey } = await added(cookie);
    const { id } = saved.passkey;
    expect(await call(rename, { method: "PUT", cookie, body: { id, name: `  ${"n".repeat(60)}` } })).toMatchObject({ status: 200, name: "n".repeat(40) });
    for (const name of ["", "   ", "\u200b\u202e", null, 5, {}]) expect((await call(rename, { method: "PUT", cookie, body: { id, name } })).status).toBe(400);
    expect((await signedInWith(passkey)).got.status).toBe(200);
    expect(passkeyName("a\u202eb\u0000c")).toBe("a b c");
    // An emoji at the end is kept whole or left out, never cut in half.
    expect(passkeyName(`${"a".repeat(39)}😀😀`)).toBe(`${"a".repeat(39)}😀`);
  });

  it("does not show, rename or remove another person's, not even for the owner", async () => {
    const { id: person, cookie } = await someone();
    const { saved, passkey } = await added(cookie);
    const { id } = saved.passkey;
    vi.stubEnv("CURSOR_APP_ID", "");
    for (const other of [await a.cookie("owner"), await a.cookie("editor"), await b.cookie("owner")]) {
      expect((await call(list, { method: "GET", cookie: other })).passkeys.some((x) => x.id === id)).toBe(false);
      expect((await call(rename, { method: "PUT", cookie: other, body: { id, name: "Mine now" } })).status).toBe(404);
      expect((await call(remove, { method: "DELETE", cookie: other, body: { ...proof, id } })).status).toBe(404);
    }
    vi.stubEnv("CURSOR_APP_ID", "made-up-live-site");
    expect((await sql(`select 1 from passkeys where member_id = $1`, [person])).length).toBe(1);
    expect((await signedInWith(passkey)).got.status).toBe(200);
  });

  it("removes one only with the password, and tells the member", async () => {
    const { id: person, cookie } = await someone();
    const { id } = (await added(cookie)).saved.passkey;
    expect((await call(remove, { method: "DELETE", cookie, body: { id, password: "wrong" } })).status).toBe(401);
    expect((await call(remove, { method: "DELETE", body: { id, ...proof } })).status).toBe(401);
    expect((await call(remove, { method: "DELETE", cookie, body: { id, ...proof } })).status).toBe(200);
    expect((await call(remove, { method: "DELETE", cookie, body: { id, ...proof } })).status).toBe(404);
    expect(await events(person, "passkey_removed")).toBe(1);
  });

  it("counts wrong passwords together with the other places that ask for one", async () => {
    const { cookie } = await someone();
    const ip = "198.51.100.9";
    const got = [];
    for (let i = 0; i < 6; i += 1) got.push((await call(add, { cookie, ip, body: { password: "wrong" } })).status, (await call(remove, { method: "DELETE", cookie, ip, body: { id: "x", password: "wrong" } })).status);
    expect(got.slice(0, 8)).toEqual(Array(8).fill(401));
    expect(got.slice(8)).toEqual(Array(4).fill(429));
  });

  it("refuses another site on every route that changes something", async () => {
    const { cookie } = await someone();
    for (const [handler, method] of [[add, "POST"], [save, "POST"], [options, "POST"], [signIn, "POST"], [rename, "PUT"], [remove, "DELETE"]]) {
      for (const origin of ["https://evil.example", "null", ""]) expect((await call(handler, { method, cookie, body: proof, headers: { origin } })).status).toBe(403);
    }
  });

  it("stay when every device is signed out, but one that was being added does not", async () => {
    const { id, cookie } = await someone();
    const { passkey } = await added(cookie);
    const asked = await call(add, { cookie, body: proof });
    expect((await call(logoutAll, { cookie })).status).toBe(200);
    const back = (await createSession(id)).cookie.split(";")[0];
    expect((await call(save, { cookie: back, body: { token: asked.token, response: makePasskey(asked.options, { origin: SITE }).answer } })).status).toBe(400);
    expect((await signedInWith(passkey)).got.status).toBe(200);
  });

  it("go when the owner or the Barakah admin sets someone's sign-in up afresh", async () => {
    const one = await someone();
    const two = await someone();
    const { passkey: first } = await added(one.cookie);
    const { passkey: second } = await added(two.cookie);
    vi.stubEnv("CURSOR_APP_ID", "");
    expect((await call(memberAction, { cookie: await a.cookie("owner"), body: { id: one.id, action: "reset-mfa", ...proof } })).status).toBe(200);
    await sql(`insert into app_owners (id, email, password_hash, totp_secret) values (1, 'app@example.test', 'x', 'x') on conflict do nothing`);
    const app = (await createAppSession()).cookie.split(";")[0];
    expect((await call(consoleAction, { cookie: app, body: { id: a.id, memberId: two.id, action: "require-setup" } })).status).toBe(200);
    vi.stubEnv("CURSOR_APP_ID", "made-up-live-site");
    refused((await signedInWith(first)).got);
    refused((await signedInWith(second)).got);
  });
});

describe("getting an account back", () => {
  it("a new password from a forgotten-password link removes every passkey, and any being added", async () => {
    const { id, cookie } = await someone();
    const { passkey } = await added(cookie);
    const waiting = await call(add, { cookie, body: proof });
    const { token } = await createPasswordReset(id);
    const before = await events(id, "passkey_removed");
    const reset = await call(resetPassword, { body: { token, password: "another-made-up-password-2" } });
    expect(reset).toMatchObject({ status: 200, message: "Password updated. Your passkeys were removed: add them again in Settings." });
    refused((await signedInWith(passkey)).got);
    expect(await events(id, "passkey_removed")).toBe(before + 1);
    // Even back in with a new sign-in, the old question is gone.
    const { answer } = makePasskey(waiting.options, { origin: SITE });
    expect((await call(save, { cookie: reset.session, body: { token: waiting.token, response: answer } })).code ?? "late").toBe("late");
    expect((await call(list, { method: "GET", cookie: reset.session })).passkeys).toEqual([]);
  });

  it("says nothing about passkeys to someone who had none", async () => {
    const { id } = await someone();
    const { token } = await createPasswordReset(id);
    expect((await call(resetPassword, { body: { token, password: "another-made-up-password-2" } })).message).toBe("Password updated.");
  });

  it("a changed password keeps them, and says how many are left", async () => {
    const { cookie } = await someone();
    const { passkey } = await added(cookie);
    await added(cookie);
    const got = await call(changePassword, { cookie, body: { currentPassword: PASSWORD, newPassword: "another-made-up-password-2" } });
    expect(got).toMatchObject({ status: 200, passkeys: "You still have 2 passkeys: remove any you don't know." });
    expect(got.message).toContain(got.passkeys);
    expect((await signedInWith(passkey)).got.status).toBe(200);
  });

  it("a reset also ends the sign-ins a passkey made", async () => {
    const { id, cookie } = await someone();
    const { passkey } = await added(cookie);
    const { got } = await signedInWith(passkey);
    await withHousehold(a.id, () => removeAllPasskeys(id));
    expect((await call(me, { method: "GET", cookie: got.session })).member ?? null).toBeNull();
    expect((await call(list, { method: "GET", cookie: got.session })).status).toBe(401);
  });

  it("a passkey whose question was wiped while it was being checked is not kept", async () => {
    const { id, cookie } = await someone();
    const asked = await call(add, { cookie, body: proof });
    const { answer } = makePasskey(asked.options, { origin: SITE });
    const member = { id, household_id: a.id };
    const [kept] = await withHousehold(a.id, () => Promise.all([finishAdding(member, { token: asked.token, response: answer }), removeAllPasskeys(id)]));
    // Whichever came first, nothing is left behind.
    expect(["late", undefined]).toContain(kept.problem);
    expect(await sql(`select 1 from passkeys where member_id = $1`, [id])).toEqual([]);
  });
});

describe("the iPhone app, through the site's own page", () => {
  const once = { status: 403, error: "Sign in with your password once on this phone. After that, your passkey works here." };
  const phoneOf = async (id) => (await rememberDevice(new Request(SITE), id)).split(";")[0];
  const askApp = (cookie = "", app = true) => call(options, { cookie, body: { app } });
  /** What the page does: it signs its own version of the question. */
  const onPage = async (passkey, asked) => usePasskey(passkey, asked.options, { origin: SITE, challenge: await onAppPage(asked.options.challenge) });
  async function phone() {
    const who = await someone();
    const asked = await call(add, { cookie: who.cookie, body: { ...proof, app: true } });
    const { passkey, answer } = makePasskey(asked.options, { origin: SITE, challenge: await onAppPage(asked.options.challenge) });
    expect((await call(save, { cookie: who.cookie, body: { token: asked.token, response: answer, name: "iPhone" } })).status).toBe(200);
    return { ...who, passkey, device: await phoneOf(who.id) };
  }

  it("adds a passkey and signs in with it, once for each question", async () => {
    const { id, passkey, device } = await phone();
    const asked = await askApp(device);
    const body = { token: asked.token, response: await onPage(passkey, asked) };
    const got = await call(signIn, { body });
    expect(got).toMatchObject({ status: 200, member: { id } });
    expect(got.session).not.toBe("");
    // The phone is known from then on too.
    expect((await askApp(got.cookies.find((c) => c.includes("fl_device=")).split(";")[0])).status).toBe(200);
    expect((await call(signIn, { body })).status).toBe(400);
  });

  it("gives a hostile app that opens the page nothing that signs it in", async () => {
    const { passkey } = await phone();
    // It is not known, so it can only ask the website's question, and the page's answer does not fit that.
    const asked = await call(options);
    refused(await call(signIn, { body: { token: asked.token, response: await onPage(passkey, asked) } }));
    // Known for its own account, it still opens nobody else's.
    const own = await askApp(await phoneOf((await someone()).id));
    const got = await call(signIn, { body: { token: own.token, response: await onPage(passkey, own) } });
    expect(got).toMatchObject(once);
    expect(got.session).toBe("");
  });

  it("does not count a second person on the same phone as an attack, but does count a bad signature", async () => {
    const { id, passkey } = await phone();
    const device = await phoneOf((await someone()).id);
    const own = await askApp(device);
    await call(signIn, { body: { token: own.token, response: await onPage(passkey, own) } });
    expect(await events(id, "passkey_failed")).toBe(0);
    const again = await askApp(device);
    refused(await call(signIn, { body: { token: again.token, response: usePasskey(passkey, again.options, { origin: SITE }) } }));
    expect(await events(id, "passkey_failed")).toBe(1);
  });

  it("keeps the app's questions and the website's apart", async () => {
    const { cookie, passkey, device } = await phone();
    const forApp = await askApp(device);
    refused(await call(signIn, { body: { token: forApp.token, response: usePasskey(passkey, forApp.options, { origin: SITE }) } }));
    for (const app of [true, false]) {
      const asked = await call(add, { cookie, body: { ...proof, app } });
      expect(Boolean(asked.page)).toBe(app);
      const { answer } = makePasskey(asked.options, { origin: SITE, challenge: app ? asked.options.challenge : await onAppPage(asked.options.challenge) });
      expect((await call(save, { cookie, body: { token: asked.token, response: answer, name: "x" } })).status).toBe(400);
    }
  });

  it("asks for the password first on a phone that is new, forgotten, late or made up", async () => {
    const { id, cookie, device } = await phone();
    for (const bad of ["", cookie, "fl_device=", "fl_device=x", `fl_device=${"0".repeat(64)}`]) {
      const got = await askApp(bad);
      expect(got, bad).toMatchObject(once);
      expect(got.token).toBeUndefined();
    }
    const late = await phoneOf(id);
    await sql(`delete from known_devices where token_hash = $1`, [hashToken(late.split("=")[1])]);
    expect((await askApp(late)).status).toBe(403);
    await sql(`insert into known_devices (id, member_id, token_hash, expires_at) values ($1, $2, $3, now() - interval '1 minute')`, [`late-${id}`, id, hashToken("ab".repeat(32))]);
    expect((await askApp(`fl_device=${"ab".repeat(32)}`)).status).toBe(403);
    expect((await askApp(device)).status).toBe(200);
    expect((await call(logoutAll, { cookie })).status).toBe(200);
    expect((await askApp(device)).status).toBe(403);
  });

  it("forgets the phone after a new password", async () => {
    const { cookie, device } = await phone();
    const changed = await call(changePassword, { cookie, body: { currentPassword: PASSWORD, newPassword: "another-made-up-1" } });
    expect(changed.status, changed.error).toBe(200);
    expect((await askApp(device)).status).toBe(403);
  });

  it("knows the phone right after a new account or a reset, because the password was just chosen there", async () => {
    const invite = await withHousehold(a.id, () => createInvite({ email: "new-passkey@example.test", role: "viewer", name: "Made-up", invitedBy: a.people.owner }));
    const { token } = await createPasswordReset((await someone()).id);
    for (const got of [
      await call(register, { body: { token: invite.token, name: "Made-up", password: PASSWORD } }),
      await call(resetPassword, { body: { token, password: "another-made-up-1" } }),
    ]) {
      expect(got.status, got.error).toBeLessThan(300);
      expect((await askApp(got.cookies.find((c) => c.includes("fl_device=")).split(";")[0])).status).toBe(200);
    }
  });

  it("vouches only for a request to add that it wrote itself, and only for five minutes", async () => {
    const { id, cookie } = await someone();
    const { page } = await call(add, { cookie, body: { ...proof, app: true } });
    expect(readRequest(`#${packed({ do: "add", ...page })}`, RP)).toMatchObject({ adding: true, account: `${id}@example.test`, options: { user: { id: Buffer.from(id).toString("base64url") } } });
    expect((await call(appPage, { body: page })).status).toBe(200);
    const forged = packed({ challenge: "AQID", person: Buffer.from(id).toString("base64url"), name: `${id}@example.test`, known: [], until: Date.now() + 60_000 });
    for (const body of [{}, { asked: page.asked }, { asked: forged, mark: page.mark }, { asked: `${page.asked}A`, mark: page.mark }, { asked: page.asked, mark: "0".repeat(64) }, { asked: page.asked, mark: [page.mark] }, { asked: 1, mark: page.mark }]) {
      expect((await call(appPage, { body })).status, JSON.stringify(body)).toBe(400);
    }
    vi.useFakeTimers({ now: Date.now() + 5 * 60 * 1000 + 1000, toFake: ["Date"] });
    try {
      expect((await call(appPage, { body: page })).status).toBe(400);
    } finally {
      vi.useRealTimers();
    }
  });

  it("ends the app's open questions when the person's sign-in is set up afresh", async () => {
    const { id, device } = await phone();
    await askApp(device);
    await removeAllPasskeys(id);
    expect(await sql(`select 1 from passkey_challenges where member_id = $1`, [id])).toEqual([]);
  });
});

describe("a passkey that can no longer be read", () => {
  it("never offers to remove them all when it is the server's key that is missing", async () => {
    const { id, cookie } = await someone();
    await added(cookie, { name: "One" });
    await added(cookie, { name: "Two" });
    await sql(`update passkeys set sealed = left(sealed, 60) where member_id = $1`, [id]);
    expect(await call(list, { method: "GET", cookie })).toMatchObject({ status: 503, code: "data_locked" });
    await sql(`delete from passkeys where member_id = $1`, [id]);
  });

  it("does not hide the others, does not stop a new one, and can be removed", async () => {
    const { id, cookie } = await someone();
    const { saved } = await added(cookie, { name: "Broken" });
    await added(cookie, { name: "Good" });
    await sql(`update passkeys set sealed = left(sealed, 60) where id = $1`, [saved.passkey.id]);
    const { passkeys } = await call(list, { method: "GET", cookie });
    expect(passkeys.map((x) => [x.name, x.broken])).toEqual([["Passkey that can't be read", true], ["Good", undefined]]);
    expect((await added(cookie, { name: "New" })).saved.status).toBe(200);
    expect((await call(remove, { method: "DELETE", cookie, body: { id: saved.passkey.id, ...proof } })).status).toBe(200);
    expect(await sql(`select 1 from passkeys where member_id = $1`, [id])).toHaveLength(2);
  });
});

describe("limits and alarms", () => {
  it("counts questions and answers from one caller", async () => {
    const ip = "203.0.113.77";
    const statuses = [];
    for (let i = 0; i < 61; i += 1) statuses.push((await call(options, { ip })).status);
    expect(statuses.at(0)).toBe(200);
    expect(statuses.at(-1)).toBe(429);
    const { cookie } = await someone();
    const saves = [];
    for (let i = 0; i < 16; i += 1) saves.push((await call(save, { cookie, ip, body: { token: "x" } })).status);
    expect(saves.slice(0, 15).every((s) => s === 400)).toBe(true);
    expect(saves.at(-1)).toBe(429);
  });

  it("shares the caller's count with password sign-ins", async () => {
    const ip = "203.0.113.78";
    for (let i = 0; i < 40; i += 1) await call(login, { ip, body: { email: `nobody-${i}@example.test`, password: "wrong" } });
    expect((await call(signIn, { ip, body: { token: "x", response: {} } })).status).toBe(429);
  });

  it("clears out questions nobody answered", async () => {
    await sql(`insert into passkey_challenges (id, purpose, token_hash, challenge_hash, expires_at) values ('old', 'sign-in', 'old', 'old', now() - interval '1 second')`);
    await call(options);
    expect(await sql(`select 1 from passkey_challenges where id = 'old'`)).toEqual([]);
  });

  it("refuses a device that says it cannot keep the passkey, and uses the question up", async () => {
    const { cookie } = await someone();
    const asked = await call(add, { cookie, body: proof });
    const { answer } = makePasskey(asked.options, { origin: SITE });
    const no = await call(save, { cookie, body: { token: asked.token, response: { ...answer, clientExtensionResults: { credProps: { rk: false } } } } });
    expect(no).toMatchObject({ status: 400, error: "That device cannot keep a passkey. Try your phone, your computer or a password manager." });
    expect((await call(save, { cookie, body: { token: asked.token, response: answer } })).error).toContain("too long");
  });

  it("raises the alarm once when one member's passkey keeps failing", async () => {
    const lines = [];
    for (const how of ["log", "info", "warn", "error"]) vi.spyOn(console, how).mockImplementation((...x) => void lines.push(x.join(" ")));
    const { cookie } = await someone();
    const { passkey } = await added(cookie);
    for (let i = 0; i < 7; i += 1) await signedInWith(passkey, { origin: "https://evil.example" });
    vi.restoreAllMocks();
    expect(lines.filter((x) => x.includes("Many failed passkey sign-ins"))).toHaveLength(1);
  });

  it("lets only the site's own page use passkeys", () => {
    expect(DOCUMENT_PERMISSIONS_POLICY).toContain("publickey-credentials-get=(self), publickey-credentials-create=(self)");
    expect(securityHeaders()["permissions-policy"]).toContain("publickey-credentials-get=(), publickey-credentials-create=()");
  });
});

describe("what is stored", () => {
  it("holds nothing readable, and opens only in its own place", async () => {
    const one = await someone();
    const two = await someone(b);
    const { passkey, saved, asked } = await added(one.cookie, { name: "Kitchen tablet" });
    await added(two.cookie);
    const waiting = await call(options);
    const all = JSON.stringify(await withEveryHousehold(async () => [await sql(`select * from passkeys`), await sql(`select * from passkey_challenges`), await sql(`select * from security_events`)]));
    for (const secret of ["Kitchen tablet", passkey.id, asked.token, asked.options.challenge, waiting.token, waiting.options.challenge]) expect(all).not.toContain(secret);
    // Someone who can write to the database moves a passkey to another person: it does not open there.
    await sql(`update passkeys set member_id = $2 where id = $1`, [saved.passkey.id, two.id]);
    const { got } = await signedInWith({ ...passkey, userHandle: Buffer.from(two.id).toString("base64url") });
    expect(got.status).toBe(503);
    expect(got.session).toBe("");
    await sql(`delete from passkeys where id = $1`, [saved.passkey.id]);
  });

  it("is written again for a new recovery key, and still signs in after the server's key changes", async () => {
    const { cookie } = await someone(b);
    const { passkey, saved } = await added(cookie);
    const readers = async () => JSON.parse(Buffer.from((await sql(`select sealed from passkeys where id = $1`, [saved.passkey.id]))[0].sealed.slice(4), "base64").toString()).keys.length;
    expect(await readers()).toBe(1);
    await withHousehold(b.id, () => makeRecovery(b.people.owner));
    expect(await readers()).toBe(2);
    vi.stubEnv("DATA_ENCRYPTION_KEY_OLD", process.env.DATA_ENCRYPTION_KEY);
    vi.stubEnv("DATA_ENCRYPTION_KEY", "another-made-up-data-key-for-these-tests");
    await protectAll();
    vi.stubEnv("DATA_ENCRYPTION_KEY_OLD", "");
    expect((await signedInWith(passkey)).got.status).toBe(200);
  });

  it("writes no credential, question or signature to the log", async () => {
    const lines = [];
    for (const how of ["log", "info", "warn", "error"]) vi.spyOn(console, how).mockImplementation((...x) => void lines.push(x.join(" ")));
    const { cookie } = await someone();
    const { passkey, asked } = await added(cookie);
    const { response, asked: question } = await signedInWith(passkey, { origin: "https://evil.example" });
    vi.restoreAllMocks();
    for (const secret of [passkey.id, asked.token, asked.options.challenge, question.token, question.options.challenge, response.response.signature]) expect(lines.join("\n")).not.toContain(secret);
  });
});

describe("the email about it", () => {
  it("goes to the member, when a passkey is added and when it is removed", async () => {
    const mails = [];
    vi.stubEnv("RESEND_API_KEY", "made-up-key");
    vi.stubGlobal("fetch", async (url, init) => {
      if (String(url).includes("resend")) mails.push(JSON.parse(init.body));
      return Response.json({ id: "made-up" });
    });
    const { id, cookie } = await someone();
    const { saved } = await added(cookie, { name: "My phone" });
    await call(remove, { method: "DELETE", cookie, body: { id: saved.passkey.id, ...proof } });
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubGlobal("fetch", async () => { throw new Error("no network in tests"); });
    expect(mails.map((m) => [m.to].flat())).toEqual([[`${id}@example.test`], [`${id}@example.test`]]);
    expect(mails[0].subject).toMatch(/added/);
    expect(mails[1].subject).toMatch(/removed/);
  });

  it("names the passkey safely, says what to do, and has no button to follow", () => {
    for (const isNew of [true, false]) {
      const mail = passkeyEmailTemplate({ toName: "<b>Sara</b>", added: isNew, passkey: "<img src=x>", theme: "dark" });
      expect(mail.html).not.toMatch(/<img src=x>|<b>Sara/);
      // Only the public pages every email ends with: nothing that signs in or changes the account.
      for (const [, href] of mail.html.matchAll(/href="([^"]*)"/g)) expect(new URL(href).pathname).toMatch(/^\/(how-it-works)?$/);
      expect(mail.html).toContain('data-theme="dark"');
      expect(mail.text).toContain("change your password");
      expect(mail.subject).toMatch(isNew ? /added/ : /removed/);
    }
  });
});
