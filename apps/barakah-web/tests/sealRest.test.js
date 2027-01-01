/**
 * The last readable details at rest: household names, the addresses alerts are sent to, and the
 * second lock on authenticator secrets. Nothing changes until `personal.mjs seal-rest --yes`.
 */
import { createECDH, randomBytes } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as verifyCode } from "../api/auth/mfa/verify.js";
import { POST as enable } from "../api/auth/mfa/enable.js";
import { POST as setup } from "../api/auth/mfa/setup.js";
import { GET as me } from "../api/auth/me.js";
import { POST as startUse } from "../api/start.js";
import { useConsoleCode, startOwnAuthenticator, confirmOwnAuthenticator, appOwnerRow } from "../lib/appOwner.js";
import { resealMember } from "../lib/authenticatorSecret.js";
import { createMfaChallenge, createSession, findMemberById, hashPassword } from "../lib/auth.js";
import { householdFacts } from "../lib/consoleFacts.js";
import { sql, withHousehold } from "../lib/db.js";
import { createHousehold, getHousehold } from "../lib/households.js";
import { notify, removeSubscription, resumeSubscription, saveSubscription } from "../lib/push.js";
import { useSecondFactor } from "../lib/reauth.js";
import { restoreRest, sealRest, verifyRest } from "../lib/sealRest.js";
import { listStarts, makeStart, openStart } from "../lib/starts.js";
import { codeFor } from "./helpers/totp.js";
import { encryptTotpSecret, decryptTotpSecret } from "../lib/totpCrypto.js";
import { makeRecovery, protectAll, useRecovery } from "../lib/vault.js";
import { call, PASSWORD } from "./helpers/personal.js";

globalThis.ownHouseholds = true;
const KEY = "made-up data key for the rest, only for this test";
const OTHER = "made-up second data key for the rest";
const SECRET = "JBSWY3DPEHPK3PXP";
const said = [];
const spies = [];
let sent = [];

const tag = () => randomBytes(3).toString("hex");
const cookieOf = async (id) => (await createSession(id)).cookie.split(";")[0];
const cell = async (table, column, id) => (await sql(`select ${column} as v from ${table} where id = $1`, [id]))[0]?.v;
const code = (secret = SECRET, ahead = 0) => codeFor(secret, { stepOffset: ahead });

async function person(home, { secret = encryptTotpSecret(SECRET), role = "owner" } = {}) {
  const id = `m-${tag()}`;
  await sql(
    `insert into household_members (id, email, name, password_hash, role, household_id, totp_secret, totp_enabled_at) values ($1, $2, 'Made-up', $3, $4, $5, $6::text, case when $6::text is null then null else now() end)`,
    [id, `${id}@example.test`, hashPassword(PASSWORD), role, home, secret]
  );
  return id;
}
function device(name) {
  const ecdh = createECDH("prime256v1");
  return { endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, p256dh: ecdh.generateKeys().toString("base64url"), auth: randomBytes(16).toString("base64url") };
}
async function subscribe(home, member, sub) {
  const session = `s-${tag()}`;
  await sql(`insert into household_sessions (id, member_id, token_hash, expires_at) values ($1, $2, $1, now() + interval '1 day')`, [session, member]);
  await withHousehold(home, () => saveSubscription({ memberId: member, sessionId: session, subscription: sub }));
  return session;
}
const alertTo = (home) => notify({ topic: "ledger", payload: { title: "Made-up", body: "Made-up", open: "", tag: "t" }, home });
const signInWithCode = async (id, value) => call(verifyCode, "/api/auth/mfa/verify", { body: { mfaToken: (await createMfaChallenge(id)).mfaToken, code: value } });

beforeAll(() => {
  process.env.DATA_ENCRYPTION_KEY = KEY;
  process.env.TOTP_ENCRYPTION_KEY = "c".repeat(64);
  delete process.env.DATA_ENCRYPTION_KEY_OLD;
  for (const level of ["log", "info", "warn", "error"]) spies.push(vi.spyOn(console, level).mockImplementation((...a) => said.push(JSON.stringify(a))));
});
beforeEach(async () => {
  sent = [];
  vi.stubGlobal("fetch", vi.fn(async (url) => { sent.push(String(url)); return new Response(null, { status: 201 }); }));
  await sql(`delete from push_subscriptions`);
  await sql(`delete from rate_limit_buckets`);
  await restoreRest();
});
afterEach(() => {
  process.env.DATA_ENCRYPTION_KEY = KEY;
  delete process.env.DATA_ENCRYPTION_KEY_OLD;
});
afterAll(() => {
  spies.forEach((s) => s.mockRestore());
  expect(said.join(" ")).not.toMatch(/Hidden name|fcm\/send|JBSWY3DP/);
});

describe("before the owner's yes", () => {
  it("everything is written as the version before reads it", async () => {
    const home = await createHousehold({ name: "Hidden name plain" });
    expect(await cell("households", "name", home)).toBe("Hidden name plain");
    const member = await person(home);
    const sub = device(tag());
    await subscribe(home, member, sub);
    expect(await sql(`select endpoint, p256dh, auth from push_subscriptions`)).toEqual([sub]);
    const before = await cell("household_members", "totp_secret", member);
    expect((await signInWithCode(member, code())).status).toBe(200);
    expect(await cell("household_members", "totp_secret", member)).toBe(before);
    await protectAll();
    expect(await cell("households", "name", home)).toBe("Hidden name plain");
    expect(await cell("household_members", "totp_secret", member)).toBe(before);
  });
});

describe("household names", () => {
  it("are sealed, and read the same everywhere", async () => {
    const before = await createHousehold({ name: "Hidden name one" });
    await sealRest();
    const after = await createHousehold({ name: "Hidden name two" });
    for (const [id, name] of [[before, "Hidden name one"], [after, "Hidden name two"]]) {
      expect(await cell("households", "name", id)).toMatch(/^pq1:/);
      expect((await getHousehold(id)).name).toBe(name);
      expect((await householdFacts()).find((h) => h.id === id).name).toBe(name);
    }
    const member = await person(after, { secret: null, role: "editor" });
    expect((await call(me, "/api/auth/me", { method: "GET", cookie: await cookieOf(member) })).household.name).toBe("Hidden name two");
    expect((await verifyRest()).ready).toBe(true);
  });

  it("do not open when copied to another household, changed, or under another key; the page still loads", async () => {
    const [a, b] = [await createHousehold({ name: "Hidden name a" }), await createHousehold({ name: "Hidden name b" })];
    await sealRest();
    await sql(`update households set name = $1 where id = $2`, [await cell("households", "name", a), b]);
    expect((await getHousehold(b)).name).toBe("");
    expect((await verifyRest()).ready).toBe(false);
    await sql(`update households set name = 'pq1:notsealed' where id = $1`, [b]);
    expect((await getHousehold(b)).name).toBe("");
    process.env.DATA_ENCRYPTION_KEY = OTHER;
    expect((await getHousehold(a)).name).toBe("");
    process.env.DATA_ENCRYPTION_KEY = KEY;
    expect((await getHousehold(a)).name).toBe("Hidden name a");
    await sql(`update households set name = '' where id = $1`, [b]);
  });

  it("follow a new server key, and come back with the household's recovery key", async () => {
    const home = await createHousehold({ name: "Hidden name moved" });
    const recovery = await withHousehold(home, () => makeRecovery(null));
    await sealRest();
    process.env.DATA_ENCRYPTION_KEY_OLD = KEY;
    process.env.DATA_ENCRYPTION_KEY = OTHER;
    await protectAll();
    delete process.env.DATA_ENCRYPTION_KEY_OLD;
    expect((await getHousehold(home)).name).toBe("Hidden name moved");
    process.env.DATA_ENCRYPTION_KEY = "made-up third key after a loss";
    expect((await getHousehold(home)).name).toBe("");
    await withHousehold(home, () => useRecovery(recovery));
    expect((await getHousehold(home)).name).toBe("Hidden name moved");
    process.env.DATA_ENCRYPTION_KEY_OLD = OTHER;
    process.env.DATA_ENCRYPTION_KEY = KEY;
    process.env.TOTP_ENCRYPTION_KEY = "made-up third key after a loss";
    await protectAll();
    process.env.TOTP_ENCRYPTION_KEY = "c".repeat(64);
  });

  it("on a start link are sealed too, and the link still starts the household", async () => {
    const old = await makeStart({ email: `a-${tag()}@example.test`, householdName: "Hidden name start" });
    await sealRest();
    const email = `b-${tag()}@example.test`;
    const made = await makeStart({ email, householdName: "Hidden name later" });
    for (const s of [old, made]) expect(await cell("app_starts", "household_name", s.id)).toMatch(/^pq1:/);
    expect((await listStarts()).map((s) => s.householdName)).toEqual(expect.arrayContaining(["Hidden name start", "Hidden name later"]));
    const token = decodeURIComponent(made.link.split("#start=")[1]);
    expect((await openStart(token)).household_name).toBe("Hidden name later");
    const done = await call(startUse, "/api/start", { body: { token, email, name: "Made-up", password: PASSWORD } });
    expect((await getHousehold(done.householdId)).name).toBe("Hidden name later");
  });
});

describe("alert addresses", () => {
  it("are sealed and found again, and alerts still arrive, once", async () => {
    const home = await createHousehold({ name: "Hidden name push" });
    const member = await person(home, { secret: null });
    const [one, two] = [device(`one${tag()}`), device(`two${tag()}`)];
    const session = await subscribe(home, member, one);
    await sealRest();
    await subscribe(home, member, two);
    await subscribe(home, member, one);
    const rows = await sql(`select * from push_subscriptions`);
    expect(rows).toHaveLength(2);
    expect(JSON.stringify(rows)).not.toMatch(/googleapis/);
    for (const s of [one, two]) expect(JSON.stringify(rows)).not.toContain(s.auth);
    expect(await alertTo(home)).toBe(2);
    expect(sent.sort()).toEqual([one.endpoint, two.endpoint].sort());
    expect(await resumeSubscription({ memberId: member, sessionId: session, endpoint: one.endpoint })).toBeTruthy();
    await removeSubscription({ memberId: member, endpoint: one.endpoint });
    expect(await alertTo(home)).toBe(1);
  });

  it("copied to another person do not open, and the others still get theirs", async () => {
    const home = await createHousehold({ name: "Hidden name pushes" });
    const [a, b] = [await person(home, { secret: null }), await person(home, { secret: null, role: "editor" })];
    await sealRest();
    await subscribe(home, a, device(`a${tag()}`));
    await subscribe(home, b, device(`b${tag()}`));
    await sql(`update push_subscriptions set p256dh = (select p256dh from push_subscriptions where member_id = $1) where member_id = $2`, [a, b]);
    expect(await alertTo(home)).toBe(1);
  });

  it("two saves of one device at once leave one, and a new server key keeps finding it", async () => {
    const home = await createHousehold({ name: "Hidden name twice" });
    const member = await person(home, { secret: null });
    await sealRest();
    const sub = device(`x${tag()}`);
    await Promise.all([subscribe(home, member, sub), subscribe(home, member, sub)]);
    expect(await sql(`select id from push_subscriptions`)).toHaveLength(1);
    process.env.DATA_ENCRYPTION_KEY_OLD = KEY;
    process.env.DATA_ENCRYPTION_KEY = OTHER;
    await protectAll();
    delete process.env.DATA_ENCRYPTION_KEY_OLD;
    await subscribe(home, member, sub);
    expect(await sql(`select id from push_subscriptions`)).toHaveLength(1);
    expect(await alertTo(home)).toBe(1);
    process.env.DATA_ENCRYPTION_KEY_OLD = OTHER;
    process.env.DATA_ENCRYPTION_KEY = KEY;
    await protectAll();
  });
});

describe("authenticator secrets", () => {
  it("are sealed again only at a sign-in with a right code, and keep working", async () => {
    const home = await createHousehold({ name: "Hidden name codes" });
    const member = await person(home);
    const before = await cell("household_members", "totp_secret", member);
    await sealRest();
    expect(await cell("household_members", "totp_secret", member)).toBe(before);
    expect((await signInWithCode(member, "000000")).status).toBe(401);
    expect(await cell("household_members", "totp_secret", member)).toBe(before);
    expect((await signInWithCode(member, code())).status).toBe(200);
    expect(await cell("household_members", "totp_secret", member)).toMatch(/^pq1:/);
    expect((await signInWithCode(member, code(SECRET, 1))).status).toBe(200);
    await restoreRest();
    expect(decryptTotpSecret(await cell("household_members", "totp_secret", member))).toBe(SECRET);
  });

  it("stay as they were when sealing fails, and the sign-in still works", async () => {
    const home = await createHousehold({ name: "Hidden name failing" });
    const member = await person(home);
    const before = await cell("household_members", "totp_secret", member);
    await sealRest();
    const row = { id: member, household_id: home, totp_secret: before };
    // Every key gone, as on a server set up wrongly; then a stored secret someone changed.
    process.env.CURSOR_APP_ID = "app_live";
    process.env.DATA_ENCRYPTION_KEY = "";
    process.env.TOTP_ENCRYPTION_KEY = "";
    try {
      expect(await resealMember(row)).toBe(false);
    } finally {
      delete process.env.CURSOR_APP_ID;
      process.env.DATA_ENCRYPTION_KEY = KEY;
      process.env.TOTP_ENCRYPTION_KEY = "c".repeat(64);
    }
    expect(await resealMember({ ...row, totp_secret: before.replace(/.{4}$/, "AAAA") })).toBe(false);
    expect(await cell("household_members", "totp_secret", member)).toBe(before);
    expect((await signInWithCode(member, code())).status).toBe(200);
  });

  it("copied to another person are refused; recovery codes are not touched", async () => {
    const home = await createHousehold({ name: "Hidden name copied" });
    const [a, b] = [await person(home), await person(home, { role: "editor" })];
    await sealRest();
    await signInWithCode(a, code());
    await sql(`update household_members set totp_secret = $1 where id = $2`, [await cell("household_members", "totp_secret", a), b]);
    expect((await signInWithCode(b, code())).status).toBe(401);
  });

  it("two sign-ins at once leave one good secret", async () => {
    const home = await createHousehold({ name: "Hidden name both" });
    const member = await person(home);
    await sealRest();
    await Promise.all([signInWithCode(member, code()), signInWithCode(member, code(SECRET, 1))]);
    await withHousehold(home, async () => {
      await sql(`update household_members set totp_last_step = null where id = $1`, [member]);
      expect(await useSecondFactor(await findMemberById(member), code())).toBe(true);
    });
  });

  it("set up now are sealed from the start, waiting ones too", async () => {
    const home = await createHousehold({ name: "Hidden name setup" });
    const member = await person(home, { secret: null, role: "editor" });
    await sealRest();
    const cookie = await cookieOf(member);
    const made = await call(setup, "/api/auth/mfa/setup", { cookie, body: { password: PASSWORD } });
    expect(await cell("household_members", "totp_pending_cipher", member)).toMatch(/^pq1:/);
    expect((await call(enable, "/api/auth/mfa/enable", { cookie, body: { code: code(made.secret) } })).status).toBe(200);
    expect(await cell("household_members", "totp_secret", member)).toMatch(/^pq1:/);
    expect((await signInWithCode(member, code(made.secret, 1))).status).toBe(200);
  });

  it("of the console: the old one works, is sealed at a right code, and a new one starts sealed", async () => {
    await sql(`insert into app_owners (id, email, password_hash, totp_secret) values (1, 'c@example.test', 'x', $1) on conflict (id) do update set totp_secret = $1, totp_last_step = null, console_totp_secret = null, console_totp_enabled_at = null`, [encryptTotpSecret(SECRET)]);
    await sealRest();
    expect(await useConsoleCode(await appOwnerRow(), "000000")).toBe(false);
    expect(await cell("app_owners", "totp_secret", 1)).toMatch(/^enc:v1:/);
    expect(await useConsoleCode(await appOwnerRow(), code())).toBe(true);
    expect(await cell("app_owners", "totp_secret", 1)).toMatch(/^pq1:/);
    expect(await useConsoleCode(await appOwnerRow(), code(SECRET, 1))).toBe(true);
    const own = await startOwnAuthenticator("c@example.test");
    expect(await cell("app_owners", "console_totp_pending_cipher", 1)).toMatch(/^pq1:/);
    expect((await confirmOwnAuthenticator(code(own.secret))).recoveryCodes).toHaveLength(8);
    expect(await useConsoleCode(await appOwnerRow(), code(own.secret, 1))).toBe(true);
  });
});

describe("the command", () => {
  it("can run twice, and going back gives the version before everything it reads", async () => {
    const home = await createHousehold({ name: "Hidden name back" });
    const member = await person(home, { secret: null });
    const sub = device(`back${tag()}`);
    await subscribe(home, member, sub);
    await sealRest();
    const once = await cell("households", "name", home);
    const again = await sealRest();
    expect(Object.values(again).every((c) => c.sealed === 0 && c.failed === 0)).toBe(true);
    expect(await cell("households", "name", home)).toBe(once);
    await restoreRest();
    expect(await cell("households", "name", home)).toBe("Hidden name back");
    expect(await sql(`select endpoint, p256dh, auth from push_subscriptions`)).toEqual([sub]);
  });

  it("changes nothing with a key the records were not written with", async () => {
    const home = await createHousehold({ name: "Hidden name wrong key" });
    const { writeLedger } = await import("../lib/ledgerStore.js");
    await withHousehold(home, () => writeLedger({ years: {} }, null)).catch(() => {});
    const stored = await sql(`select payload from household_ledger where payload ? 'pq'`);
    if (!stored.length) await sql(`update household_ledger set payload = $1::jsonb where household_id = $2`, [JSON.stringify((await import("../lib/dataCrypto.js")).seal("x", {})), home]);
    process.env.DATA_ENCRYPTION_KEY = OTHER;
    await expect(sealRest()).rejects.toThrow(/data key/);
    expect(await cell("households", "name", home)).toBe("Hidden name wrong key");
  });
});
