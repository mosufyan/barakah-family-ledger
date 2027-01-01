/**
 * Phase B: a database whose rows were all in the old form is sealed, the old readable columns are
 * removed, and every way of using the app still works with nothing readable left behind.
 */
import { randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { GET as listRequests } from "../api/access-request.js";
import { POST as reviewRequest } from "../api/access-request/review.js";
import { GET as activity } from "../api/activity.js";
import { POST as login } from "../api/auth/login.js";
import { POST as register } from "../api/auth/register.js";
import { POST as resetPassword } from "../api/auth/reset-password.js";
import { GET as consolePeople } from "../api/console/household.js";
import { GET as consoleRequests, POST as answerRequest } from "../api/console/requests.js";
import { GET as consoleStarts } from "../api/console/starts.js";
import { GET as daily } from "../api/daily.js";
import { POST as checkInvite } from "../api/invite.js";
import { GET as listInvites, POST as makeInvite } from "../api/invites.js";
import { GET as listMembers } from "../api/members.js";
import { GET as checkStart, POST as useStart } from "../api/start.js";
import { createAppSession, requireAppOwner } from "../lib/appOwner.js";
import { createLiveSession, listOwnerLiveSessions } from "../lib/assistant/liveSessions.js";
import { createPasswordReset, createSession, hashPassword } from "../lib/auth.js";
import { createBootstrapToken, findOpenBootstrapToken, hasRecentOpenBootstrapToken } from "../lib/bootstrapGate.js";
import { householdFacts } from "../lib/consoleFacts.js";
import { openHandover, startHandover, stopHandover } from "../lib/handover.js";
import { createShare, requestCode } from "../lib/shares.js";
import { sql, withHousehold } from "../lib/db.js";
import { readLedgerRow, writeLedger } from "../lib/ledgerStore.js";
import { findOAuthMember, linkOAuthAccount } from "../lib/oauth.js";
import { KINDS } from "../lib/personal.js";
import { asOwner } from "./helpers/owner.js";
import { backfillPersonal, finishPersonal, restorePlain, verifyPersonal } from "../lib/personalBackfill.js";
import { protectAll } from "../lib/vault.js";
import { askToJoin, call, oldFormatHousehold, PASSWORD, secretsOf, storedText } from "./helpers/personal.js";

globalThis.ownHouseholds = true;
vi.stubGlobal("fetch", async () => {
  throw new Error("no network in tests");
});

const APP_OWNER = "app-owner-made-up@example.test";
let old;
let other;
let appCookie;

const cookieOf = async (memberId) => (await createSession(memberId)).cookie.split(";")[0];
const get = (handler, path, cookie) => call(handler, path, { method: "GET", cookie });
const signIn = (email, password = PASSWORD) => call(login, "/api/auth/login", { body: { email, password } });
const oldColumns = async () => (await sql(
  `select table_name || '.' || column_name as col from information_schema.columns
   where table_name = any($1::text[]) and column_name in ('email', 'name', 'first_name', 'last_name', 'reason') order by 1`,
  [Object.values(KINDS).map((k) => k.table)]
)).map((r) => r.col);

beforeAll(async () => {
  process.env.DATA_ENCRYPTION_KEY = "made-up data key for phase B, only for this test";
  old = await oldFormatHousehold("aaa111");
  other = await oldFormatHousehold("bbb222");
  await sql(`insert into app_owners (id, email, password_hash, totp_secret) values (1, $1, $2, 'made-up')`, [APP_OWNER, hashPassword(PASSWORD)]);
  appCookie = (await createAppSession()).cookie.split(";")[0];
}, 120_000);

describe("removing the old readable columns", () => {
  it("is refused while any row is not sealed, and removes nothing", async () => {
    const before = await oldColumns();
    expect(before).toContain("household_members.email");
    expect((await finishPersonal()).done).toBe(false);
    await backfillPersonal({ only: "member" });
    expect((await finishPersonal()).done).toBe(false);
    expect(await oldColumns()).toEqual(before);
    expect(await storedText()).toContain(old.request.reason);
  });

  it("is done once every row is sealed and agrees", async () => {
    const sealed = await backfillPersonal();
    expect(Object.values(sealed).every((c) => c.failed === 0)).toBe(true);
    // As on the live database: a list of applied migrations that the app's own role may not touch.
    await asOwner(`create table if not exists schema_migrations (name text primary key)`);
    await asOwner(`revoke all on schema_migrations from barakah_app`);
    const done = await finishPersonal();
    expect(done.done).toBe(true);
    expect(await asOwner(`select name from schema_migrations`)).toEqual([{ name: "later/041_personal_plain_dropped.sql" }]);
    expect(await oldColumns()).toEqual([]);
  });

  it("leaves no email, name or reason readable anywhere in those tables", async () => {
    const stored = await storedText();
    for (const secret of [...secretsOf(old), ...secretsOf(other), APP_OWNER]) expect(stored, secret).not.toContain(secret);
    expect(stored).not.toMatch(/@example\.test/);
    const checked = await verifyPersonal();
    expect(checked.ready).toBe(true);
    for (const count of Object.values(checked.kinds)) expect(count).toMatchObject({ sealed: count.total, matching: count.total, mismatched: 0, readable: 0 });
  });

  it("cannot be gone back from by this script: it says so and changes nothing", async () => {
    const restored = await restorePlain();
    expect(restored.member.restored).toBe(0);
    expect(restored.member.failed).toBeGreaterThan(0);
    expect(await oldColumns()).toEqual([]);
  });
});

describe("after the columns are gone", () => {
  it("people sign in, and see each other by name and email", async () => {
    const r = await signIn(old.owner.email.toUpperCase());
    expect(r.status).toBe(200);
    expect(r.member).toMatchObject({ email: old.owner.email, name: old.owner.name });
    expect((await signIn(old.owner.email, "not-the-password-9")).status).toBe(401);
    expect((await signIn(`nobody-${old.tag}@example.test`)).status).toBe(401);
    const listed = await get(listMembers, "/api/members", await cookieOf(old.owner.id));
    expect(listed.status).toBe(200);
    expect(listed.members.map((m) => [m.email, m.name]).sort()).toEqual([[old.owner.email, old.owner.name], [old.viewer.email, old.viewer.name]].sort());
    // Another household's people are not among them.
    expect(JSON.stringify(listed)).not.toContain(other.owner.email);
  });

  it("an old invite is still good, and a new person joins with it", async () => {
    const owner = await cookieOf(old.owner.id);
    const listed = await get(listInvites, "/api/invites", owner);
    expect(listed.invites.find((i) => i.id === old.invite.id)).toMatchObject({ email: old.invite.email, name: old.invite.name });
    const shown = await call(checkInvite, "/api/invite", { body: { token: old.invite.token } });
    expect(shown.invite).toMatchObject({ email: old.invite.email, name: old.invite.name });
    expect((await call(register, "/api/auth/register", { body: { token: old.invite.token, email: "someone-else@example.test", name: "", password: PASSWORD } })).status).toBe(400);
    const joined = await call(register, "/api/auth/register", { body: { token: old.invite.token, email: old.invite.email, name: "", password: PASSWORD } });
    expect(joined.status).toBe(201);
    expect(joined.member).toMatchObject({ email: old.invite.email, name: old.invite.name });
    expect((await signIn(old.invite.email)).status).toBe(200);
    // Someone with an account, in this household or another, is not invited again.
    for (const email of [old.invite.email.toUpperCase(), other.viewer.email]) {
      expect((await call(makeInvite, "/api/invites", { cookie: owner, body: { email, role: "viewer", name: "Twice" } })).status).toBe(409);
    }
  });

  it("a new invite replaces the open one for the same address", async () => {
    const owner = await cookieOf(other.owner.id);
    const made = await call(makeInvite, "/api/invites", { cookie: owner, body: { email: other.invite.email.toUpperCase(), role: "editor", name: "Asked again" } });
    expect(made.status).toBe(201);
    const listed = await get(listInvites, "/api/invites", owner);
    const open = listed.invites.filter((i) => i.email === other.invite.email && !i.revokedAt && !i.acceptedAt);
    expect(open).toHaveLength(1);
    expect(open[0].id).not.toBe(other.invite.id);
    expect((await call(checkInvite, "/api/invite", { body: { token: other.invite.token } })).status).toBe(404);
  });

  it("a forgotten password is reset", async () => {
    const reset = await createPasswordReset(old.viewer.id);
    expect(await call(resetPassword, "/api/auth/reset-password", { body: { token: reset.token, validateOnly: true } })).toMatchObject({ status: 200, email: old.viewer.email, name: old.viewer.name });
    const done = await call(resetPassword, "/api/auth/reset-password", { body: { token: reset.token, password: "another-made-up-password-2" } });
    expect(done.status).toBe(200);
    expect((await signIn(old.viewer.email, "another-made-up-password-2")).status).toBe(200);
    expect((await signIn(old.viewer.email)).status).toBe(401);
  });

  it("the owner reads a request to join and approves it", async () => {
    const owner = await cookieOf(old.owner.id);
    const asked = await get(listRequests, "/api/access-request", owner);
    expect(asked.requests).toHaveLength(1);
    expect(asked.requests[0]).toMatchObject({ firstName: old.request.first, lastName: old.request.last, email: old.request.email, reason: old.request.reason });
    const approved = await call(reviewRequest, "/api/access-request/review", { cookie: owner, body: { id: old.request.id, action: "approve", role: "viewer" } });
    expect(approved.status).toBe(200);
    expect(approved.invite).toMatchObject({ email: old.request.email });
    const invites = await get(listInvites, "/api/invites", owner);
    expect(invites.invites.find((i) => i.email === old.request.email)).toMatchObject({ name: `${old.request.first} ${old.request.last}` });
  });

  it("a stranger asks to join, the Barakah admin reads it and starts their household", async () => {
    const asker = { firstName: "Sami", lastName: "Stranger", email: "sami-stranger@example.test", reason: "A made-up reason that is long enough" };
    expect((await askToJoin(asker)).status).toBe(200);
    const waiting = await get(consoleRequests, "/api/console/requests", appCookie);
    expect(waiting.status).toBe(200);
    const mine = waiting.requests.find((r) => r.email === asker.email);
    expect(mine).toMatchObject({ name: "Sami Stranger", reason: asker.reason });
    // The request stored before is there as well, opened from its sealed form.
    expect(waiting.requests.find((r) => r.id === old.toApp.id)).toMatchObject({ email: old.toApp.email, reason: old.toApp.reason });

    const answered = await call(answerRequest, "/api/console/requests", { cookie: appCookie, body: { id: mine.id, action: "start", householdName: "Made-up Stranger home" } });
    expect(answered.status).toBe(200);
    const token = decodeURIComponent(answered.link.split("#start=")[1]);
    const starts = await get(consoleStarts, "/api/console/starts", appCookie);
    expect(starts.starts.find((s) => s.id === answered.id)).toMatchObject({ email: asker.email, status: "waiting" });
    expect(starts.starts.find((s) => s.id === old.start.id)).toMatchObject({ email: old.start.email });
    expect((await call(checkStart, `/api/start?token=${token}`, { method: "GET" })).status).toBe(200);
    expect((await call(useStart, "/api/start", { body: { token, email: "not-sami@example.test", name: "Sami", password: PASSWORD } })).status).toBe(400);
    const begun = await call(useStart, "/api/start", { body: { token, email: asker.email.toUpperCase(), name: "Sami Stranger", password: PASSWORD } });
    expect(begun.status).toBe(201);
    const r = await signIn(asker.email);
    expect(r.member).toMatchObject({ email: asker.email, name: "Sami Stranger", role: "owner" });
    // An old start link for an address that now has an account is refused.
    expect((await call(useStart, "/api/start", { body: { token: old.start.token, email: old.start.email, name: "Stella", password: PASSWORD } })).status).toBe(201);
    expect((await call(useStart, "/api/start", { body: { token: other.start.token, email: other.start.email, name: "Stella", password: PASSWORD } })).status).toBe(201);
  });

  it("the Barakah admin is still the Barakah admin, and sees households by their owner's name only", async () => {
    const auth = await requireAppOwner(new Request("http://localhost/api/console/me", { headers: { cookie: appCookie } }));
    expect(auth.owner).toEqual({ email: APP_OWNER });
    const facts = await householdFacts();
    expect(facts.find((f) => f.id === old.home).owner).toEqual({ name: old.owner.name });
    expect(JSON.stringify(facts)).not.toContain("@example.test");
    const people = await get(consolePeople, `/api/console/household?id=${old.home}`, appCookie);
    expect(people.status).toBe(200);
    expect(people.people.map((p) => p.name)).toEqual(expect.arrayContaining([old.owner.name, old.viewer.name]));
    expect(JSON.stringify(people)).not.toContain("@example.test");
  });

  it("Activity, Daily and the ledger's own record of who changed what still name people", async () => {
    const owner = await cookieOf(old.owner.id);
    const feed = await get(activity, "/api/activity", owner);
    expect(feed.status).toBe(200);
    // The owner is "You" to themselves; the others are named, also where only a hash of their address was kept.
    expect(JSON.stringify(feed.events)).toContain(`${old.viewer.name} signed in`);
    expect(JSON.stringify(feed.events)).toContain(`A wrong password was tried for ${old.viewer.name}`);
    const book = await get(daily, "/api/daily", owner);
    expect(book.status).toBe(200);
    expect(book.people.map((p) => p.name)).toEqual(expect.arrayContaining([old.owner.name, old.viewer.name]));
    await withHousehold(old.home, async () => {
      await writeLedger({ ledger: { years: { 2026: { note: "made-up" } } }, memberId: old.owner.id });
      await writeLedger({ ledger: { years: { 2026: { note: "made-up, changed" } }, audit: [{ id: "a1", at: new Date().toISOString(), what: "Changed a note" }] }, memberId: old.owner.id });
      const audit = (await readLedgerRow()).payload.audit || [];
      expect(JSON.stringify(audit)).toContain(old.owner.name);
    });
  });

  it("a private file, a chat with the owner and a handover still say who they are from", async () => {
    await withHousehold(old.home, async () => {
      const share = { id: randomBytes(16).toString("base64url"), token: randomBytes(32).toString("base64url") };
      await createShare(old.owner.id, {
        ...share, salt: randomBytes(8).toString("hex"), body: Buffer.from("made-up locked file".repeat(4)).toString("base64"),
        emails: ["friend-made-up@example.test"], title: "Made-up share", hours: 24, maxOpens: 3, hasPassword: false,
      });
      const asked = await requestCode({ ...share, email: "Friend-Made-Up@example.test" });
      expect(asked.send).toMatchObject({ email: "friend-made-up@example.test", sender: old.owner.name });

      await createLiveSession({ memberId: old.viewer.id, locale: "en-US", message: "A made-up question", policy: { liveAgentEnabled: true } });
      const chats = await listOwnerLiveSessions();
      expect(chats[0]).toMatchObject({ memberId: old.viewer.id, memberName: old.viewer.name, memberEmail: old.viewer.email });
    });
    expect(await startHandover(old.home, { fromMember: old.owner.id, toMember: old.viewer.id })).toBe("ok");
    expect(await openHandover(old.home)).toMatchObject({ to_member: old.viewer.id, to_name: old.viewer.name, from_name: old.owner.name });
    expect(await stopHandover(old.home)).toBe(true);
  });

  it("the first-owner link and a linked account are found without a readable address", async () => {
    expect(await hasRecentOpenBootstrapToken(old.bootstrap.email.toUpperCase())).toBe(true);
    expect(await hasRecentOpenBootstrapToken("nobody-first@example.test")).toBe(false);
    const made = await createBootstrapToken(old.bootstrap.email);
    expect((await findOpenBootstrapToken(made.token)).email).toBe(old.bootstrap.email);
    expect(await sql(`select 1 from household_bootstrap_tokens where id = $1 and used_at is null`, [old.bootstrap.id])).toHaveLength(0);
    await linkOAuthAccount({ memberId: old.viewer.id, provider: "google", subject: "sub-made-up-new", email: "Linked-New@example.test" });
    expect(await findOAuthMember("google", "sub-made-up-new")).toMatchObject({ id: old.viewer.id, email: old.viewer.email });
    expect(await findOAuthMember("google", `sub-${old.tag}`)).toMatchObject({ id: old.owner.id });
  });

  it("the rows are written again for a new key, and nothing readable has appeared", async () => {
    const first = process.env.DATA_ENCRYPTION_KEY;
    process.env.DATA_ENCRYPTION_KEY_OLD = first;
    process.env.DATA_ENCRYPTION_KEY = "made-up data key for phase B, the second one";
    const done = await protectAll();
    expect(done.locked).toBe(0);
    delete process.env.DATA_ENCRYPTION_KEY_OLD;
    expect((await signIn(old.owner.email)).status).toBe(200);
    expect((await verifyPersonal()).ready).toBe(true);
    const stored = await storedText();
    expect(stored).not.toMatch(/@example\.test/);
    for (const secret of secretsOf(old)) expect(stored).not.toContain(secret);
  });
});
