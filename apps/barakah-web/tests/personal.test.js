/**
 * People's details at rest: emails, names and reasons are sealed, an email is found by its index,
 * and rows from before are moved over without anyone being locked out.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { GET as listRequests } from "../api/access-request.js";
import { POST as login } from "../api/auth/login.js";
import { POST as register } from "../api/auth/register.js";
import { POST as resetPassword } from "../api/auth/reset-password.js";
import { POST as checkInvite } from "../api/invite.js";
import { GET as listInvites, POST as makeInvite } from "../api/invites.js";
import { GET as listMembers } from "../api/members.js";
import { GET as recovery, POST as useRecoveryKey } from "../api/owner/recovery.js";
import { createInvite, createPasswordReset, createSession, findMemberByEmail } from "../lib/auth.js";
import { parseText } from "../lib/dataCrypto.js";
import { sql, withHousehold } from "../lib/db.js";
import { writeLedger } from "../lib/ledgerStore.js";
import { emailIndex, emailMatch, normalizeEmail, read, seal, withoutEmails } from "../lib/personal.js";
import { backfillPersonal, recoverWithCode, restorePlain, verifyPersonal } from "../lib/personalBackfill.js";
import { makeRecovery, protectAll } from "../lib/vault.js";
import { askToJoin, call, oldFormatHousehold, PASSWORD, secretsOf, storedText } from "./helpers/personal.js";

globalThis.ownHouseholds = true;
vi.stubGlobal("fetch", async () => {
  throw new Error("no network in tests");
});

const KEY = "made-up data key one, only for this test";
const OTHER_KEY = "made-up data key two, only for this test";
const said = [];
const spies = [];
let old;

const cookieOf = async (memberId) => (await createSession(memberId)).cookie.split(";")[0];
const signIn = (email, password = PASSWORD) => call(login, "/api/auth/login", { body: { email, password } });
const memberRow = async (email) => (await sql(`select to_jsonb(m) as row from household_members m where email_index = $1`, [emailIndex(email)]))[0]?.row;

beforeAll(async () => {
  process.env.DATA_ENCRYPTION_KEY = KEY;
  delete process.env.DATA_ENCRYPTION_KEY_OLD;
  for (const level of ["log", "info", "warn", "error", "debug"]) {
    spies.push(vi.spyOn(console, level).mockImplementation((...args) => said.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "))));
  }
  old = await oldFormatHousehold();
}, 120_000);

afterAll(() => spies.forEach((spy) => spy.mockRestore()));

describe("an email's index", () => {
  it("is the same however the address is typed, and says nothing about it", () => {
    expect(normalizeEmail("  Ａlice@Example.TEST ")).toBe("alice@example.test");
    const index = emailIndex("alice@example.test");
    expect(index).toMatch(/^[0-9a-f]{64}$/);
    expect(emailIndex(" ALICE@example.test")).toBe(index);
    expect(emailIndex("Ａlice@Example.TEST")).toBe(index);
    expect(emailIndex("alice2@example.test")).not.toBe(index);
    expect(emailIndex("")).toBeNull();
  });

  it("is made with the server's secret: another secret gives another index", () => {
    const index = emailIndex("alice@example.test");
    process.env.DATA_ENCRYPTION_KEY = OTHER_KEY;
    try {
      expect(emailIndex("alice@example.test")).not.toBe(index);
    } finally {
      process.env.DATA_ENCRYPTION_KEY = KEY;
    }
  });
});

describe("someone who joins now", () => {
  const email = `new-${randomBytes(3).toString("hex")}@example.test`;
  const name = `Nadia Newcomer ${randomBytes(2).toString("hex")}`;
  let invite;

  it("is invited, and the invite holds nothing readable", async () => {
    invite = await withHousehold(old.home, () => createInvite({ email: email.toUpperCase(), role: "editor", name, invitedBy: old.owner.id }));
    const [{ row }] = await sql(`select to_jsonb(i) as row from household_invites i where id = $1`, [invite.id]);
    expect(row.email).toBeNull();
    expect(row.name).toBe("");
    expect(row.personal).toMatch(/^pq1:/);
    expect(row.email_index).toBe(emailIndex(email));
    expect(JSON.stringify(row)).not.toContain(email);
    expect(JSON.stringify(row)).not.toContain(name);

    const shown = await call(checkInvite, "/api/invite", { body: { token: invite.token } });
    expect(shown.status).toBe(200);
    expect(shown.invite).toMatchObject({ email, name, role: "editor" });
    const listed = await call(listInvites, "/api/invites", { method: "GET", cookie: await cookieOf(old.owner.id) });
    expect(listed.invites.find((i) => i.id === invite.id)).toMatchObject({ email, name });
  });

  it("signs up, and their row holds nothing readable", async () => {
    const joined = await call(register, "/api/auth/register", { body: { token: invite.token, email, name, password: PASSWORD } });
    expect(joined.status).toBe(201);
    expect(joined.member).toMatchObject({ email, name, role: "editor" });
    const row = await memberRow(email);
    expect(row.email).toBeNull();
    expect(row.name).toBe("");
    expect(row.personal).toMatch(/^pq1:/);
    expect(JSON.stringify(row)).not.toContain(email);
    expect(JSON.stringify(row)).not.toContain(name);
    expect(await storedText()).not.toContain(email);
  });

  it("signs in, however the address is typed", async () => {
    for (const typed of [email, email.toUpperCase(), `  ${email} `]) {
      const r = await signIn(typed);
      expect(r.status, typed).toBe(200);
      expect(r.member).toMatchObject({ email, name });
    }
    expect((await signIn(email, "not-the-password-9")).status).toBe(401);
  });

  it("is shown to the household by name and email", async () => {
    const listed = await call(listMembers, "/api/members", { method: "GET", cookie: await cookieOf(old.owner.id) });
    expect(listed.status).toBe(200);
    expect(listed.members.find((m) => m.email === email)).toMatchObject({ name, role: "editor" });
  });

  it("cannot be given a second account, in any capitals", async () => {
    const again = await call(makeInvite, "/api/invites", { cookie: await cookieOf(old.owner.id), body: { email: email.toUpperCase(), role: "viewer", name: "Twice" } });
    expect(again.status).toBe(409);
    expect(JSON.stringify(again)).not.toContain(email);
    // The database refuses it too, whatever the code above it does.
    const copy = await seal("member", { id: "copy-of-newcomer", home: old.home }, { email: email.toUpperCase(), name: "Copy" });
    await expect(sql(
      `insert into household_members (id, personal, email_index, password_hash, role, household_id) values ('copy-of-newcomer', $1, $2, 'x', 'viewer', $3)`,
      [copy.personal, copy.index, old.home]
    )).rejects.toThrow(/unique|duplicate/i);
  });

  it("resets a forgotten password", async () => {
    const member = await findMemberByEmail(email);
    const reset = await createPasswordReset(member.id);
    const shown = await call(resetPassword, "/api/auth/reset-password", { body: { token: reset.token, validateOnly: true } });
    expect(shown).toMatchObject({ status: 200, email, name });
    const done = await call(resetPassword, "/api/auth/reset-password", { body: { token: reset.token, password: "another-made-up-password-2" } });
    expect(done.status).toBe(200);
    expect(done.member).toMatchObject({ email, name });
    expect((await signIn(email)).status).toBe(401);
    expect((await signIn(email, "another-made-up-password-2")).status).toBe(200);
  });

  it("can be opened with the household's recovery key too, once there is one", async () => {
    await withHousehold(old.home, () => makeRecovery(old.owner.id));
    const row = await memberRow(email);
    expect(parseText(row.personal).keys).toHaveLength(2);
    expect((await signIn(email, "another-made-up-password-2")).status).toBe(200);
  });
});

describe("someone who asks to join", () => {
  const asker = { firstName: "Amal", lastName: `Asker${randomBytes(2).toString("hex")}`, email: `amal-${randomBytes(3).toString("hex")}@example.test`, reason: "A made-up reason that is long enough" };

  it("is stored sealed, and asking again replaces the first request", async () => {
    expect((await askToJoin(asker)).status).toBe(200);
    const [first] = await sql(`select to_jsonb(r) as row from access_requests r where email_index = $1`, [emailIndex(asker.email)]);
    expect(first.row).toMatchObject({ email: null, first_name: null, last_name: null, reason: null, status: "pending" });
    expect(JSON.stringify(first.row)).not.toContain(asker.lastName);
    expect(read("request", first.row)).toMatchObject({ first_name: "Amal", last_name: asker.lastName, email: asker.email, reason: asker.reason });

    expect((await askToJoin({ ...asker, email: asker.email.toUpperCase(), reason: "Another made-up reason, also long enough" })).status).toBe(200);
    const rows = await sql(`select to_jsonb(r) as row from access_requests r where email_index = $1`, [emailIndex(asker.email)]);
    expect(rows).toHaveLength(1);
    expect(rows[0].row.id).toBe(first.row.id);
    expect(read("request", rows[0].row).reason).toBe("Another made-up reason, also long enough");
    expect(await storedText()).not.toContain(asker.lastName);
  });

  it("gets the same answer when the email already has an account", async () => {
    const known = await askToJoin({ ...asker, email: old.owner.email.toUpperCase() });
    expect(known.status).toBe(200);
    expect(await sql(`select 1 from access_requests where email_index = $1 and household_id is null`, [emailIndex(old.owner.email)])).toHaveLength(0);
  });
});

describe("rows from before, sealed a batch at a time", () => {
  it("still work before anything is sealed", async () => {
    const before = await verifyPersonal();
    expect(before.ready).toBe(false);
    expect(before.kinds.member.total - before.kinds.member.sealed).toBe(2);
    expect((await signIn(old.owner.email.toUpperCase())).status).toBe(200);
    // While a row is not sealed, it is still found by its address.
    expect((await emailMatch("member", "m", old.owner.email, 1)).params).toHaveLength(2);
  });

  it("work half way through, sealed and unsealed together", async () => {
    const part = await backfillPersonal({ only: "invite" });
    expect(part.invite).toEqual({ sealed: 1, failed: 0 });
    expect((await verifyPersonal()).ready).toBe(false);
    // An old member, not sealed yet, takes up a sealed invite's place in the list and signs in.
    expect((await signIn(old.viewer.email)).status).toBe(200);
    const shown = await call(checkInvite, "/api/invite", { body: { token: old.invite.token } });
    expect(shown.invite).toMatchObject({ email: old.invite.email, name: old.invite.name });
    const listed = await call(listMembers, "/api/members", { method: "GET", cookie: await cookieOf(old.owner.id) });
    expect(listed.members.map((m) => m.email)).toEqual(expect.arrayContaining([old.owner.email, old.viewer.email]));
    // A member that is not sealed cannot be invited again as if they were new.
    const again = await call(makeInvite, "/api/invites", { cookie: await cookieOf(old.owner.id), body: { email: old.viewer.email.toUpperCase(), role: "viewer", name: "Twice" } });
    expect(again.status).toBe(409);
  });

  it("are all sealed, opened again and compared, and running it twice changes nothing", async () => {
    const done = await backfillPersonal({ batch: 1 });
    expect(done.member).toEqual({ sealed: 2, failed: 0 });
    expect(Object.values(done).every((c) => c.failed === 0)).toBe(true);
    const checked = await verifyPersonal();
    expect(checked.ready).toBe(true);
    for (const count of Object.values(checked.kinds)) {
      expect(count.sealed).toBe(count.total);
      expect(count.matching).toBe(count.total);
      expect(count.mismatched).toBe(0);
    }
    const again = await backfillPersonal();
    expect(Object.values(again).every((c) => c.sealed === 0 && c.failed === 0)).toBe(true);
  });

  it("are then found by the index alone: the address is not sent to the database", async () => {
    for (const kind of ["member", "invite", "request", "bootstrap"]) {
      const match = await emailMatch(kind, "t", old.owner.email, 1);
      expect(match.params).toHaveLength(1);
      expect(JSON.stringify(match)).not.toContain(old.owner.email);
    }
  });

  it("leave every way in working", async () => {
    const r = await signIn(old.owner.email.toUpperCase());
    expect(r.status).toBe(200);
    expect(r.member).toMatchObject({ email: old.owner.email, name: old.owner.name });
    const asked = await call(listRequests, "/api/access-request", { method: "GET", cookie: await cookieOf(old.owner.id) });
    expect(asked.requests.find((x) => x.id === old.request.id)).toMatchObject({ firstName: old.request.first, lastName: old.request.last, email: old.request.email, reason: old.request.reason });
    const joined = await call(register, "/api/auth/register", { body: { token: old.invite.token, email: old.invite.email, name: "", password: PASSWORD } });
    expect(joined.status).toBe(201);
    expect(joined.member).toMatchObject({ email: old.invite.email, name: old.invite.name });
    const reset = await createPasswordReset(old.viewer.id);
    expect(await call(resetPassword, "/api/auth/reset-password", { body: { token: reset.token, validateOnly: true } })).toMatchObject({ email: old.viewer.email, name: old.viewer.name });
  });

  it("report a row that no longer says what its old columns say", async () => {
    const [{ personal }] = await sql(`select personal from household_members where id = $1`, [old.viewer.id]);
    await sql(`update household_members set name = 'Changed behind its back' where id = $1`, [old.viewer.id]);
    const checked = await verifyPersonal();
    expect(checked.ready).toBe(false);
    expect(checked.kinds.member.mismatched).toBe(1);
    await sql(`update household_members set name = $2 where id = $1 and personal = $3`, [old.viewer.id, old.viewer.name, personal]);
    expect((await verifyPersonal()).ready).toBe(true);
  });

  it("can be gone back from: the old columns are written again for rows made since", async () => {
    const restored = await restorePlain();
    expect(Object.values(restored).every((c) => c.failed === 0)).toBe(true);
    const [{ email, name }] = await sql(`select email, name from household_members where email_index = $1`, [emailIndex(old.invite.email)]);
    expect({ email, name }).toEqual({ email: old.invite.email, name: old.invite.name });
    expect(await sql(`select 1 from household_members where email is null`)).toHaveLength(0);
    expect((await verifyPersonal()).ready).toBe(true);
  });
});

describe("the wrong data key", () => {
  it("opens nothing and seals nothing", async () => {
    await withHousehold(old.home, () => writeLedger({ ledger: { years: { 2026: { note: "made-up" } } }, memberId: old.owner.id }));
    const cookie = await cookieOf(old.owner.id);
    process.env.DATA_ENCRYPTION_KEY = OTHER_KEY;
    try {
      const r = await signIn(old.owner.email);
      expect(r.status).toBe(401);
      expect(JSON.stringify(r)).not.toContain(old.owner.name);
      const listed = await call(listMembers, "/api/members", { method: "GET", cookie });
      expect(listed.status).toBeGreaterThanOrEqual(500);
      expect(listed.members).toBeUndefined();
      const checked = await verifyPersonal();
      expect(checked.ready).toBe(false);
      expect(checked.kinds.member.matching).toBe(0);
      await expect(backfillPersonal()).rejects.toThrow(/not the one/);
    } finally {
      process.env.DATA_ENCRYPTION_KEY = KEY;
    }
    expect((await signIn(old.owner.email)).status).toBe(200);
  });
});

describe("replacing the data key", () => {
  it("keeps everyone signed in, and the index follows the new key", async () => {
    const before = (await memberRow(old.owner.email)).email_index;
    process.env.DATA_ENCRYPTION_KEY_OLD = KEY;
    process.env.DATA_ENCRYPTION_KEY = OTHER_KEY;
    try {
      // Found by the index made with the key before, until the rows are written again.
      expect((await signIn(old.owner.email)).status).toBe(200);
      const done = await protectAll();
      expect(done.locked).toBe(0);
      expect(done.written).toBeGreaterThan(0);
      const [{ email_index: after }] = await sql(`select email_index from household_members where id = $1`, [old.owner.id]);
      expect(after).not.toBe(before);
      expect(after).toBe(emailIndex(old.owner.email));
      delete process.env.DATA_ENCRYPTION_KEY_OLD;
      expect((await signIn(old.owner.email)).status).toBe(200);
      expect((await verifyPersonal()).ready).toBe(true);
    } finally {
      // Back to the first key, with the second still able to read.
      process.env.DATA_ENCRYPTION_KEY_OLD = OTHER_KEY;
      process.env.DATA_ENCRYPTION_KEY = KEY;
      await protectAll();
      delete process.env.DATA_ENCRYPTION_KEY_OLD;
    }
    expect((await signIn(old.owner.email)).status).toBe(200);
  });
});

describe("a lost data key", () => {
  const NEW_KEY = "made-up data key three, after the first was lost";

  it("leaves the owner able to reach the recovery key, which brings sign-in by email back", async () => {
    const code = await withHousehold(old.home, () => makeRecovery(old.owner.id));
    const cookie = await cookieOf(old.owner.id);
    process.env.DATA_ENCRYPTION_KEY = NEW_KEY;
    // Nobody is found by email, and nothing opens.
    expect((await signIn(old.owner.email)).status).toBe(401);
    expect((await call(listMembers, "/api/members", { method: "GET", cookie })).status).toBeGreaterThanOrEqual(500);
    // The owner's session still stands, without their details, so the key can be typed in.
    const status = await call(recovery, "/api/owner/recovery", { method: "GET", cookie });
    expect(status).toMatchObject({ status: 200, locked: true });
    expect((await call(useRecoveryKey, "/api/owner/recovery", { cookie, body: { action: "unlock", code: "AAAAAA-AAAAAA" } })).status).toBe(400);
    const unlocked = await call(useRecoveryKey, "/api/owner/recovery", { cookie, body: { action: "unlock", code } });
    expect(unlocked.status).toBe(200);
    expect(unlocked.locked).toBe(0);

    const r = await signIn(old.owner.email.toUpperCase());
    expect(r.status).toBe(200);
    expect(r.member).toMatchObject({ email: old.owner.email, name: old.owner.name });
    const listed = await call(listMembers, "/api/members", { method: "GET", cookie });
    expect(listed.status).toBe(200);
    expect(listed.members.map((m) => m.email)).toEqual(expect.arrayContaining([old.owner.email, old.viewer.email]));
  });

  it("is also mended from the server itself, when nobody is signed in", async () => {
    const other = await oldFormatHousehold();
    await backfillPersonal();
    const code = await withHousehold(other.home, () => makeRecovery(other.owner.id));
    process.env.DATA_ENCRYPTION_KEY = "made-up data key four, after the third was lost";
    expect((await signIn(other.owner.email)).status).toBe(401);
    expect(await recoverWithCode("not a recovery key")).toBeNull();
    const done = await recoverWithCode(code);
    expect(done.locked).toBe(0);
    expect(done.written).toBeGreaterThan(0);
    expect((await signIn(other.owner.email)).status).toBe(200);
    // Another household's records were not this key's to open: they stay locked, not lost.
    expect((await signIn(old.owner.email)).status).toBe(401);
  });
});

describe("what is written down along the way", () => {
  it("takes an address out of a message before it is logged", () => {
    expect(withoutEmails("Key (email)=(someone@example.test) already exists")).toBe("Key (email)=([email]) already exists");
  });

  it("never holds an email: not in a log line, not in an error", async () => {
    const wrong = await signIn(`nobody-${old.tag}@example.test`);
    expect(wrong.status).toBe(401);
    expect(JSON.stringify(wrong)).not.toContain("nobody-");
    const all = said.join("\n");
    expect(all).not.toMatch(/[\w.+-]+@example\.test/i);
    for (const secret of secretsOf(old)) expect(all).not.toContain(secret);
  });
});
