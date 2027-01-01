/** Time-limited access for the Barakah admin: who may give it, how long it lasts, and what it can never do. */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GET as me } from "../api/auth/me.js";
import { GET as accessGet, POST as ask } from "../api/console/access.js";
import { GET as dailyGet, POST as dailyPost } from "../api/console/daily.js";
import { GET as familyGet, POST as familyPost } from "../api/console/family.js";
import { GET as homes } from "../api/console/households.js";
import { GET as money } from "../api/console/money.js";
import { DELETE as stopGrant, GET as seeGrant, POST as give } from "../api/grant.js";
import { GET as activity } from "../api/activity.js";
import { changeDaily, changeFamily, logLook, lookAtDaily, lookAtFamily } from "../lib/adminAccess.js";
import { createAppSession } from "../lib/appOwner.js";
import { memberHasMfa } from "../lib/auth.js";
import { checkDailyBook, readDailyBook, writeDailyBook } from "../lib/dailyBook.js";
import { sql, withHousehold } from "../lib/db.js";
import { ASK_AGAIN_HOURS, askForAccess, giveGrant, grantFor, liveGrants, openAsks, runGrantReminders } from "../lib/grants.js";
import { readLedgerRow, writeLedger } from "../lib/ledgerStore.js";
import { finishAdding, passkeySite, startAdding } from "../lib/passkeys.js";
import { encryptTotpSecret } from "../lib/totpCrypto.js";
import { generateTotpSecret } from "../lib/totp.js";
import { asOwner } from "./helpers/owner.js";
import { makeTwoHouseholds, madeUpDaily, snapshotHousehold } from "./helpers/households.js";
import { makePasskey, usePasskey } from "./helpers/passkeyDevice.js";
import { codeFor } from "./helpers/totp.js";

// These tests choose their household themselves.
globalThis.ownHouseholds = true;

const ORIGIN = "http://localhost";
const HOUR = 3600_000;
let a;
let b;
let app;
let year;
let since;

const send = (handler, path, { method = "GET", body, cookie } = {}) =>
  handler(new Request(`${ORIGIN}${path}`, { method, headers: { "content-type": "application/json", origin: ORIGIN, ...(cookie ? { cookie } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }));
const read = async (res) => ({ status: res.status, ...(await res.json()) });
const giveAs = async (home, role, body) => read(await send(give, "/api/grant", { method: "POST", body, cookie: await home.cookie(role) }));
const stopAs = async (home, role, what) => read(await send(stopGrant, `/api/grant?what=${what}`, { method: "DELETE", cookie: await home.cookie(role) }));
const helpFor = async (home, role) => (await read(await send(seeGrant, "/api/grant", { cookie: await home.cookie(role) }))).help;
const console_ = async (handler, path, body) => read(await send(handler, path, { method: body ? "POST" : "GET", body, cookie: app }));
const family = (home, page = "family") => console_(familyGet, `/api/console/family?household=${home.id}&page=${page}&year=2026`);
const daily = (home, role) => console_(dailyGet, `/api/console/daily?household=${home.id}&person=${home.people[role]}&month=2026-12`);
const feed = async (home, role) => (await read(await send(activity, "/api/activity", { cookie: await home.cookie(role) }))).events.map((e) => e.message);
/** What the console calls a line, which is not its own id. */
const codeOf = async (home, label) => (await family(home)).lists.flatMap((l) => l.lines).find((x) => x.label === label).id;
const logged = async (home, action) => (await sql(`select count(*)::int as n from app_console_log where household_id = $1 and action = $2 and at > $3`, [home.id, action, since]))[0].n;
const ledger = (home) => withHousehold(home.id, async () => (await readLedgerRow()).payload);

beforeAll(async () => {
  ({ a, b } = await makeTwoHouseholds());
  year = {
    usaItems: [{ id: "food-1", label: "Made-up groceries", amount: 4567.89, category: "groceries" }, { id: "daily-x-expense-2026-12-food", label: "Food", amount: 11, category: "groceries" }],
    usaIncome: [], items: [], income: [], zakatAssets: [{ id: "z1", category: "cash", label: "Made-up savings", amount: 7654.32, currency: "USD", country: "US" }],
    summary: { fxRate: 90 }, fxFrozen: true,
  };
  await sql(`insert into app_owners (id, email, password_hash, totp_secret) values (1, 'app@example.test', 'x', 'x') on conflict do nothing`);
  app = (await createAppSession()).cookie.split(";")[0];
}, 120_000);

beforeEach(async () => {
  for (const home of [a, b]) {
    await withHousehold(home.id, async () => {
      await sql(`delete from household_grants where household_id = $1`, [home.id]);
      await sql(`delete from grant_requests where household_id = $1`, [home.id]);
      await writeLedger({ ledger: { activeYear: "2026", homes: ["US", "IN"], years: { 2026: year } }, memberId: home.people.owner });
      for (const role of ["owner", "editor", "contributor", "viewer"]) {
        const now = await readDailyBook(home.people[role]);
        await writeDailyBook({ memberId: home.people[role], book: madeUpDaily(`${home.mark}${role}`), baseUpdatedAt: now.updatedAt });
      }
    });
  }
  await asOwner(`delete from security_events where household_id = any($1::text[])`, [[a.id, b.id]]);
  // The console log can only be added to, so each test counts from here.
  since = (await sql(`select clock_timestamp()::text as t`))[0].t;
});

describe("how long it lasts", () => {
  it.each([["view", 1], ["view", 24], ["view", 168], ["view", 720], ["edit", 1], ["edit", 24], ["edit", 168]])("%s for %i hours opens until then, and not a moment longer", async (can, hours) => {
    for (const what of ["family", "daily"]) {
      const said = await giveAs(a, "owner", { what, can, hours });
      expect(said.status).toBe(200);
      const end = new Date(said.until);
      expect(Math.abs(end.getTime() - Date.now() - hours * HOUR)).toBeLessThan(60_000);
      const person = what === "daily" ? a.people.owner : null;
      expect(await grantFor(a.id, what, person, new Date(end.getTime() - 1))).toMatchObject({ can, until: said.until });
      expect(await grantFor(a.id, what, person, end)).toBeNull();
      const late = new Date(end.getTime() + 1);
      const look = what === "family" ? await lookAtFamily(a.id, { page: "family", year: "2026" }, late) : await lookAtDaily(a.id, { person, month: "2026-12" }, late);
      expect(look.data).toBeUndefined();
      expect(look.problem.status).toBe(403);
    }
  });

  it("refuses editing without an end, and any other length", async () => {
    for (const body of [
      { can: "edit", untilOff: true, password: "made-up-password-1" }, { can: "edit" }, { can: "edit", hours: 720 }, { can: "edit", hours: 0 }, { can: "edit", hours: "24" }, { can: "edit", hours: [1] },
      { can: "view", hours: 5 }, { can: "view", hours: true }, { can: "view", hours: null }, { can: "view", untilOff: "yes" }, { can: "view", untilOff: true, hours: 24 },
      { can: "totals", hours: 24 }, { can: "owner", hours: 24 }, { can: ["view"], hours: 24 }, { can: "constructor", hours: 24 }, { hours: 24 },
    ]) for (const what of ["family", "daily"]) expect((await giveAs(a, "owner", { what, ...body })).status, JSON.stringify(body)).toBe(400);
    expect((await giveAs(a, "owner", { what: "years", can: "view", hours: 24 })).status).toBe(400);
    expect(await liveGrants(a.id)).toEqual([]);
    await expect(giveGrant(a.id, { memberId: a.people.owner, can: "edit" })).rejects.toThrow();
    await expect(withHousehold(a.id, () => sql(`insert into household_grants (id, household_id, granted_by, can, expires_at) values ('made-up', $1, $2, 'edit', now())`, [a.id, a.people.owner]))).rejects.toThrow(/household_grants_shape/);
  });

  it("a new choice takes the place of the one before, even when two are made at once", async () => {
    await Promise.all([24, 1, 168].map((hours) => giveGrant(a.id, { memberId: a.people.owner, can: "view", hours })));
    expect(await liveGrants(a.id)).toHaveLength(1);
  });

  it("an older app's grant still opens the yearly totals only", async () => {
    const said = await giveAs(a, "owner", { hours: 24 });
    expect(said.grant).toEqual({ until: said.until });
    expect((await family(a)).status).toBe(403);
    expect((await console_(money, `/api/console/money?household=${a.id}`)).status).toBe(200);
  });

  it("Family closes when the owner who gave it no longer owns the household", async () => {
    await giveAs(a, "owner", { what: "family", can: "view", hours: 24 });
    const change = (id, role) => sql(`update household_members set role = $2 where id = $1`, [id, role]);
    await change(a.people.owner, "viewer");
    expect((await family(a)).status).toBe(403);
    await change(a.people.owner, "owner");
    expect((await family(a)).status).toBe(200);
  });
});

describe("until I turn it off", () => {
  it("needs a fresh code, not only a password", async () => {
    const body = { what: "daily", can: "view", untilOff: true };
    expect((await giveAs(b, "editor", body)).status).toBe(403);
    expect((await giveAs(b, "editor", { ...body, password: "made-up-password-1" })).status).toBe(403);
    const secret = generateTotpSecret();
    await withHousehold(b.id, () => sql(`update household_members set totp_enabled_at = now(), totp_secret = $2 where id = $1`, [b.people.editor, encryptTotpSecret(secret)]));
    expect(memberHasMfa((await sql(`select * from household_members where id = $1`, [b.people.editor]))[0])).toBe(true);
    const code = codeFor(secret);
    expect((await giveAs(b, "editor", body)).status).toBe(401);
    expect((await giveAs(b, "editor", { ...body, password: "made-up-password-1" })).status).toBe(401);
    expect((await giveAs(b, "editor", { ...body, password: "wrong", code })).status).toBe(401);
    expect(await liveGrants(b.id)).toEqual([]);
    const said = await giveAs(b, "editor", { ...body, password: "made-up-password-1", code });
    expect(said).toMatchObject({ status: 200, until: null, help: { daily: { can: "view", until: null } } });
    // The same code cannot be used again.
    expect((await giveAs(b, "editor", { ...body, password: "made-up-password-1", code })).status).toBe(401);
    expect(await grantFor(b.id, "daily", b.people.editor, new Date(Date.now() + 5000 * 24 * HOUR))).toMatchObject({ until: null });
  });

  it("takes the person's own passkey, once, and nobody else's", async () => {
    const [origin] = passkeySite().origins;
    const passkeyOf = (home, role) => withHousehold(home.id, async () => {
      const [member] = await sql(`select * from household_members where id = $1`, [home.people[role]]);
      const { token, options } = await startAdding({ ...member, email: "made-up@example.test", name: "Made-up" });
      const { passkey, answer } = makePasskey(options, { origin });
      expect((await finishAdding(member, { token, response: answer, name: "Made-up phone" })).passkey).toBeTruthy();
      return passkey;
    });
    const [mine, theirs, stranger] = [await passkeyOf(a, "owner"), await passkeyOf(a, "editor"), await passkeyOf(b, "owner")];
    const proof = async (passkey, role = "owner") => {
      const { token, options } = await giveAs(a, role, { question: true });
      return { token, response: usePasskey(passkey, options, { origin }) };
    };
    const body = { what: "family", can: "view", untilOff: true };
    for (const other of [theirs, stranger]) expect((await giveAs(a, "owner", { ...body, passkey: await proof(other) })).status).toBe(401);
    expect((await giveAs(a, "owner", { ...body, passkey: { token: "made-up", response: {} } })).status).toBe(401);
    // Nor the right passkey on a question asked for someone else.
    expect((await giveAs(a, "owner", { ...body, passkey: await proof(mine, "editor") })).status).toBe(401);
    expect(await liveGrants(a.id)).toEqual([]);
    const before = (await sql(`select count(*)::int as n from household_sessions where member_id = $1`, [a.people.owner]))[0].n;
    const good = await proof(mine);
    const cookie = await a.cookie("owner");
    expect((await send(give, "/api/grant", { method: "POST", cookie, body: { ...body, passkey: good } })).status).toBe(200);
    expect((await send(give, "/api/grant", { method: "POST", cookie, body: { ...body, passkey: good } })).status).toBe(401);
    // Proving it is them signs nobody in: the two new sessions are this test's own.
    expect((await sql(`select count(*)::int as n from household_sessions where member_id = $1`, [a.people.owner]))[0].n).toBe(before + 2);
    // An older app needs a date to read.
    const seen = await read(await send(me, "/api/auth/me", { cookie }));
    expect(typeof seen.household.grant.until).toBe("string");
    expect(seen.household.help.family).toMatchObject({ can: "view", until: null });
  });

  it("emails a reminder once a month, only while it is on", async () => {
    const start = new Date("2026-01-10T10:00:00Z");
    const at = (day) => new Date(`${day}T10:00:00Z`);
    const sent = [];
    const mail = async (one) => { sent.push(one); return { ok: true }; };
    await giveGrant(a.id, { memberId: a.people.owner, can: "view", now: start });
    await giveGrant(b.id, { memberId: b.people.owner, can: "view", hours: 720, now: start });
    expect(await runGrantReminders(at("2026-02-09"), mail)).toBe(0);
    // Two servers at once: one email.
    await Promise.all([runGrantReminders(at("2026-02-10"), mail), runGrantReminders(at("2026-02-10"), mail)]);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe(`${a.people.owner}@example.test`);
    expect(sent[0].text).not.toMatch(/4567|7654|groceries|Made-up savings/);
    expect(await runGrantReminders(at("2026-03-09"), mail)).toBe(0);
    // One that could not be sent is tried again.
    expect(await runGrantReminders(at("2026-03-10"), async () => ({ ok: false }))).toBe(0);
    expect(await runGrantReminders(at("2026-03-11"), mail)).toBe(1);
    await stopAs(a, "owner", "family");
    expect(await runGrantReminders(at("2027-06-01"), mail)).toBe(0);
    expect(sent).toHaveLength(2);
  });
});

describe("who can give it", () => {
  it("only the household's owner gives or stops Family", async () => {
    await giveAs(a, "owner", { what: "family", can: "view", hours: 24 });
    for (const role of ["editor", "contributor", "viewer"]) {
      expect((await giveAs(a, role, { what: "family", can: "view", hours: 24 })).status).toBe(403);
      expect((await giveAs(a, role, { what: "family", answer: "no" })).status).toBe(403);
      expect((await stopAs(a, role, "family")).status).toBe(403);
      expect((await helpFor(a, role)).family).toMatchObject({ can: "view" });
    }
    expect(await liveGrants(a.id)).toHaveLength(1);
    expect(await liveGrants(b.id)).toEqual([]);
  });

  it("everyone gives their own Daily, and nobody another's", async () => {
    for (const role of ["owner", "editor", "contributor", "viewer"]) {
      expect((await giveAs(a, role, { what: "daily", can: "view", hours: 24 })).status).toBe(200);
      expect(await grantFor(a.id, "daily", a.people[role])).toMatchObject({ can: "view" });
    }
    await withHousehold(a.id, () => sql(`delete from household_grants where household_id = $1`, [a.id]));
    expect((await giveAs(a, "owner", { what: "daily", can: "view", hours: 24, person: a.people.editor })).status).toBe(403);
    expect((await giveAs(a, "owner", { what: "daily", can: "view", hours: 24, person: b.people.owner })).status).toBe(403);
    expect(await liveGrants(a.id)).toEqual([]);
    await giveAs(a, "editor", { what: "daily", can: "view", hours: 24 });
    // Another person is not told, and cannot stop it.
    expect((await helpFor(a, "owner")).daily).toBeNull();
    expect((await read(await send(stopGrant, `/api/grant?what=daily&person=${a.people.editor}`, { method: "DELETE", cookie: await a.cookie("owner") }))).status).toBe(403);
    await stopAs(a, "owner", "daily");
    expect((await daily(a, "editor")).status).toBe(200);
    expect((await daily(a, "owner")).status).toBe(403);
    expect((await family(a)).status).toBe(403);
  });

  it("the Barakah admin can ask, but only the person asked can answer", async () => {
    expect((await console_(ask, "/api/console/access", { household: a.id, what: "daily", can: "edit", person: a.people.editor })).status).toBe(200);
    expect((await console_(ask, "/api/console/access", { household: a.id, what: "family", can: "view" })).status).toBe(200);
    expect((await console_(ask, "/api/console/access", { household: a.id, what: "daily", can: "view", person: b.people.editor })).status).toBe(404);
    expect((await console_(ask, "/api/console/access", { household: a.id, what: "family", can: "totals" })).status).toBe(400);
    // Asking opened nothing.
    expect((await family(a)).status).toBe(403);
    expect((await daily(a, "editor")).status).toBe(403);
    // The console's own sign-in is not a household's: it cannot give, answer or stop.
    for (const body of [{ what: "family", can: "view", hours: 24 }, { what: "daily", can: "view", hours: 24, person: a.people.editor }, { what: "family", answer: "no" }]) expect((await send(give, "/api/grant", { method: "POST", body, cookie: app })).status).toBe(401);
    expect(await liveGrants(a.id)).toEqual([]);
    expect((await helpFor(a, "owner")).asks).toMatchObject([{ what: "family", can: "view" }]);
    expect((await helpFor(a, "editor")).asks).toMatchObject([{ what: "daily", can: "edit" }]);
    expect((await helpFor(a, "viewer")).asks).toEqual([]);
    // Nor can a household's sign-in ask or look through the console.
    for (const [handler, path] of [[accessGet, "access"], [familyGet, "family"], [dailyGet, "daily"]]) expect((await send(handler, `/api/console/${path}?household=${a.id}`, { cookie: await a.cookie("owner") })).status).toBe(401);
    // The person may choose less than was asked, which answers it.
    await giveAs(a, "editor", { what: "daily", can: "view", hours: 1 });
    expect((await helpFor(a, "editor")).asks).toEqual([]);
    expect(await console_(accessGet, `/api/console/access?household=${a.id}`)).toMatchObject({ grants: [{ what: "daily", can: "view", person: a.people.editor }], asks: [{ what: "family" }] });
  });

  it("waits for an answer, and for a day after a no", async () => {
    const now = new Date();
    const asks = (when) => askForAccess(a.id, { what: "family", can: "view", now: when });
    expect((await Promise.all([asks(now), asks(now)])).sort()).toEqual(["asked", "waiting"]);
    expect((await giveAs(a, "owner", { what: "family", answer: "no" })).help.asks).toEqual([]);
    expect(await asks(new Date())).toBe("later");
    const next = new Date(Date.now() + ASK_AGAIN_HOURS * HOUR + 1000);
    expect(await asks(next)).toBe("asked");
    // Nobody answered for a week.
    const week = new Date(next.getTime() + 8 * 24 * HOUR);
    expect(await openAsks(a.id, week)).toEqual([]);
    expect(await asks(week)).toBe("asked");
  });
});

const line = { label: "Made-up shoes", amount: 321.09, category: "groceries" };
const addLine = async (home, more = {}) => {
  const now = await withHousehold(home.id, readLedgerRow);
  return { household: home.id, page: "family", action: "add", year: "2026", kind: "usa-expense", line, updatedAt: now.updated_at, ...more };
};

describe("Family and Zakat", () => {
  it("shows the lines while it is on, and stops at once", async () => {
    await giveAs(a, "owner", { what: "family", can: "view", hours: 24 });
    const seen = await family(a);
    expect(seen.lists.find((l) => l.kind === "usa-expense").lines).toMatchObject([{ label: "Made-up groceries", amount: 4567.89, fromDaily: false }, { fromDaily: true }]);
    expect((await family(a, "zakat")).lines).toMatchObject([{ label: "Made-up savings", amount: 7654.32, currency: "USD" }]);
    expect((await family(b)).status).toBe(403);
    expect((await stopAs(a, "owner", "family")).help.family).toBeNull();
    for (const page of ["family", "zakat"]) {
      const after = await family(a, page);
      expect(after.status).toBe(403);
      expect(JSON.stringify(after)).not.toMatch(/groceries|4567|7654/);
    }
    expect((await console_(money, `/api/console/money?household=${a.id}`)).status).toBe(403);
  });

  it("a view grant changes nothing", async () => {
    await giveAs(a, "owner", { what: "family", can: "view", hours: 24 });
    const before = await snapshotHousehold(a);
    expect((await console_(familyPost, "/api/console/family", await addLine(a))).status).toBe(403);
    expect(await snapshotHousehold(a)).toEqual(before);
  });

  it("an edit grant adds, changes and removes one line, and says who did it", async () => {
    await giveAs(a, "owner", { what: "family", can: "edit", hours: 1 });
    const other = await snapshotHousehold(b);
    const items = async () => (await ledger(a)).years[2026].usaItems;
    const first = await console_(familyPost, "/api/console/family", await addLine(a));
    expect(first.status).toBe(200);
    const added = (await items()).find((x) => x.label === line.label);
    expect(added.amount).toBe(321.09);
    // One that was read before someone else saved is refused.
    expect((await console_(familyPost, "/api/console/family", await addLine(a, { updatedAt: "2026-01-01T00:00:00Z" }))).status).toBe(409);
    expect((await console_(familyPost, "/api/console/family", await addLine(a, { action: "change", line: { ...line, id: await codeOf(a, line.label), amount: 5 } }))).status).toBe(200);
    expect((await items()).find((x) => x.id === added.id).amount).toBe(5);
    expect((await console_(familyPost, "/api/console/family", await addLine(a, { action: "remove", line: { id: await codeOf(a, line.label) } }))).status).toBe(200);
    expect(await items()).toHaveLength(2);
    expect((await console_(familyPost, "/api/console/family", await addLine(a, { page: "zakat", action: "change", line: { id: (await family(a, "zakat")).lines[0].id, category: "cash", label: "Savings", amount: 9, currency: "USD" } }))).status).toBe(200);
    expect((await ledger(a)).years[2026].zakatAssets).toMatchObject([{ id: "z1", amount: 9 }]);
    const said = (await ledger(a)).audit.map((x) => x.message);
    expect(said.slice(0, 4)).toEqual(["The Barakah admin changed a line in Zakat 2026", "The Barakah admin deleted a line in Family 2026", "The Barakah admin changed a line in Family 2026", "The Barakah admin added a line in Family 2026"]);
    expect(JSON.stringify(said)).not.toMatch(/shoes|321|Savings/);
    for (const action of ["family_added", "family_changed", "family_removed", "zakat_changed"]) expect(await logged(a, action)).toBe(1);
    expect(await snapshotHousehold(b)).toEqual(other);
  });

  it("an edit grant can do nothing else", async () => {
    await giveAs(a, "owner", { what: "family", can: "edit", hours: 1 });
    const before = await snapshotHousehold(a);
    for (const action of ["year_delete", "year_add", "fx_set", "fx_freeze", "fx_fetch", "category_remove", "bring_from_prior", "invest_target_set", "invite", "role", "remove-member", "share", "export", "backup", "constructor", undefined]) {
      expect((await console_(familyPost, "/api/console/family", await addLine(a, { action }))).status, String(action)).toBe(400);
    }
    for (const more of [
      { line: { ...line, amount: -1 } }, { line: { ...line, amount: "5" } }, { line: { ...line, category: "made-up" } }, { line: null }, { kind: "fr-expense" }, { kind: "made-up" }, { year: "2031" }, { year: "constructor" },
      { action: "change", line: { ...line, id: await codeOf(a, "Food") } }, { action: "remove", line: { id: await codeOf(a, "Food") } }, { action: "remove", line: { id: "not-there" } },
      { page: "zakat", line: { category: "cash", amount: 1, currency: "USD" } }, { page: "zakat", line: { category: "gold", amount: 1, currency: "XYZ" } }, { page: "people" },
    ]) expect([400, 404], JSON.stringify(more)).toContain((await console_(familyPost, "/api/console/family", await addLine(a, more))).status);
    expect(await snapshotHousehold(a)).toEqual(before);
    // The grant does not reach the other household, or anyone's Daily.
    expect((await console_(familyPost, "/api/console/family", await addLine(b))).status).toBe(403);
    expect((await daily(a, "owner")).status).toBe(403);
  });

  it("a change under way is not saved once the grant ends", async () => {
    await giveAs(a, "owner", { what: "family", can: "edit", hours: 1 });
    const before = await snapshotHousehold(a);
    const times = [new Date(), new Date(Date.now() + 2 * HOUR)];
    const said = await changeFamily(a.id, await addLine(a), () => times.shift());
    expect(said.problem.status).toBe(403);
    expect(await snapshotHousehold(a)).toEqual(before);
    expect(await logged(a, "family_added")).toBe(0);
  });
});

describe("one person's Daily", () => {
  const spent = { type: "expense", amount: 12.34, category: "groceries", note: "Made-up lunch", date: "2026-12-21" };
  const change = async (home, role, more = {}) => {
    const { updatedAt } = await withHousehold(home.id, () => readDailyBook(home.people[role]));
    return { household: home.id, person: home.people[role], action: "add", line: { ...spent, wallet: `w-${home.mark}${role}` }, updatedAt, ...more };
  };
  /** A private wallet, with a transaction in it, a transfer out of it, a category and a country only it uses. */
  const withPrivate = async (home, role, on) => withHousehold(home.id, async () => {
    const { book, updatedAt } = await readDailyBook(home.people[role]);
    const next = {
      ...book,
      wallets: [...book.wallets, { ...book.wallets[0], id: "secret", name: "Hidden wallet", currency: "EUR", country: "FR", opening: 8888 }],
      categories: [...book.categories, { id: "hidden-cat", name: "Hidden category", group: "food", icon: "tag.fill" }],
      entries: [...book.entries,
        { id: "h1", type: "expense", amount: 777.77, wallet: "secret", category: "hidden-cat", note: "Hidden gift", date: "2026-12-19" },
        { id: "h2", type: "transfer", amount: 50, toAmount: 55, wallet: "secret", to: book.wallets[0].id, category: "groceries", note: "Hidden move", date: "2026-12-19" }],
    };
    await writeDailyBook({ memberId: home.people[role], book: checkDailyBook(next).book, baseUpdatedAt: updatedAt, share: { on, private: ["secret"], who: { everyone: on ? { edit: true } : null, people: [] } } });
  });

  it.each([true, false])("never shows a private wallet or anything that touches it (shared with the family: %s)", async (on) => {
    await withPrivate(a, "editor", on);
    await giveAs(a, "editor", { what: "daily", can: "edit", hours: 1 });
    const seen = await daily(a, "editor");
    expect(seen.status).toBe(200);
    expect(seen.entries).toHaveLength(1);
    expect(JSON.stringify(seen)).not.toMatch(/hidden|secret|777|8888|EUR|FR"/i);
    // What reached the open wallet is still in its balance.
    expect(seen.wallets).toMatchObject([{ balance: 4321 - 98.76 + 55 }]);
    const before = await snapshotHousehold(a);
    for (const more of [
      { line: { ...spent, wallet: "secret" } }, { line: { ...spent, wallet: `w-${a.mark}editor`, category: "hidden-cat" } },
      { action: "remove", line: { id: "h1" } }, { action: "change", line: { ...spent, id: "h1", wallet: `w-${a.mark}editor` } }, { action: "remove", line: { id: "h2" } },
    ]) {
      const said = await console_(dailyPost, "/api/console/daily", await change(a, "editor", more));
      expect([400, 404]).toContain(said.status);
      expect(said.error).not.toMatch(/hidden|private|secret/i);
    }
    expect(await snapshotHousehold(a)).toEqual(before);
    // A change keeps what is private exactly as it was.
    expect((await console_(dailyPost, "/api/console/daily", await change(a, "editor"))).status).toBe(200);
    const { book, share } = await withHousehold(a.id, () => readDailyBook(a.people.editor));
    expect(book.entries.map((x) => x.id)).toEqual(expect.arrayContaining(["h1", "h2"]));
    expect(book.wallets.find((w) => w.id === "secret").opening).toBe(8888);
    expect(share.private).toEqual(["secret"]);
    expect(book.entries.find((x) => x.note === "Made-up lunch")?.by).toBe("barakah-admin");
    // Shared or not, the person finds it in their own list of changes.
    // One change is one line, and nothing private is said to have been touched.
    expect(share.log.slice(0, 2)).toMatchObject([{ by: "barakah-admin", what: "added", kind: "entry", title: "Made-up lunch" }, { by: a.people.editor }]);
    expect((await console_(dailyPost, "/api/console/daily", await change(a, "editor", { action: "remove", line: { id: book.entries.find((x) => x.note === "Made-up lunch").id } }))).status).toBe(200);
    expect((await withHousehold(a.id, () => readDailyBook(a.people.editor))).share.log[0]).toMatchObject({ by: "barakah-admin", what: "deleted", kind: "entry" });
  });

  it("a view grant changes nothing; an edit grant adds, changes and removes one transaction", async () => {
    await giveAs(a, "viewer", { what: "daily", can: "view", hours: 24 });
    expect((await console_(dailyPost, "/api/console/daily", await change(a, "viewer"))).status).toBe(403);
    await giveAs(a, "viewer", { what: "daily", can: "edit", hours: 1 });
    const entries = async () => (await withHousehold(a.id, () => readDailyBook(a.people.viewer))).book.entries;
    expect((await console_(dailyPost, "/api/console/daily", await change(a, "viewer"))).status).toBe(200);
    const added = (await entries()).find((x) => x.note === "Made-up lunch");
    expect((await console_(dailyPost, "/api/console/daily", await change(a, "viewer", { action: "change", line: { ...spent, wallet: added.wallet, id: added.id, amount: 3 } }))).status).toBe(200);
    expect((await entries()).find((x) => x.id === added.id).amount).toBe(3);
    expect((await console_(dailyPost, "/api/console/daily", await change(a, "viewer", { action: "remove", line: { id: added.id } }))).status).toBe(200);
    expect(await entries()).toHaveLength(1);
    for (const action of ["daily_added", "daily_changed", "daily_removed"]) expect(await logged(a, action)).toBe(1);
    const before = await snapshotHousehold(a);
    for (const more of [
      { line: { ...spent, wallet: "none" } }, { line: { ...spent, wallet: added.wallet, type: "transfer", to: added.wallet } }, { line: { ...spent, wallet: added.wallet, amount: 0 } },
      { line: { ...spent, wallet: added.wallet, date: "2026-02-31" } }, { line: { ...spent, wallet: added.wallet, type: "income" } }, { action: "share" }, { action: "wallet" },
      { updatedAt: "2026-01-01T00:00:00Z" }, { person: a.people.owner }, { person: b.people.viewer }, { person: "" }, { person: null }, { household: b.id },
    ]) expect([400, 403, 404, 409], JSON.stringify(more)).toContain((await console_(dailyPost, "/api/console/daily", await change(a, "viewer", more))).status);
    expect(await snapshotHousehold(a)).toEqual(before);
    await stopAs(a, "viewer", "daily");
    expect((await daily(a, "viewer")).status).toBe(403);
    expect((await console_(dailyPost, "/api/console/daily", await change(a, "viewer"))).status).toBe(403);
  });

  it("a change under way is not saved once the grant ends", async () => {
    await giveAs(a, "viewer", { what: "daily", can: "edit", hours: 1 });
    const before = await snapshotHousehold(a);
    const times = [new Date(), new Date(Date.now() + 2 * HOUR)];
    expect((await changeDaily(a.id, await change(a, "viewer"), () => times.shift())).problem.status).toBe(403);
    expect(await snapshotHousehold(a)).toEqual(before);
  });
});

describe("what the household is told", () => {
  it("one line an hour for looks, without amounts or names of things, and Daily only to that person and the owner", async () => {
    await giveAs(a, "owner", { what: "family", can: "view", hours: 24 });
    await giveAs(a, "editor", { what: "daily", can: "view", hours: 24 });
    await Promise.all([family(a), family(a), family(a), daily(a, "editor"), daily(a, "editor")]);
    await family(a, "zakat");
    expect(await logged(a, "family_viewed")).toBe(1);
    expect(await logged(a, "daily_viewed")).toBe(1);
    const viewer = await feed(a, "viewer");
    expect(viewer).toEqual(expect.arrayContaining(["The Barakah admin looked at Family", "The Barakah admin looked at Zakat", `${a.mark} owner let the Barakah admin look at Family and Zakat`]));
    expect(viewer.join()).not.toMatch(/Daily/);
    expect(await feed(a, "editor")).toEqual(expect.arrayContaining(["The Barakah admin looked at your Daily", "You let the Barakah admin look at your Daily"]));
    const owner = await feed(a, "owner");
    expect(owner).toContain(`The Barakah admin looked at ${a.mark} editor's Daily`);
    expect(owner.join()).not.toMatch(/4567|7654|98\.76|groceries|savings/i);
    expect((await feed(b, "owner")).join()).not.toMatch(/looked at/);
    const rows = await sql(`select detail::text as detail from app_console_log where household_id = $1`, [a.id]);
    // Without the random ids: one can hold these digits by chance.
    expect(rows.map((r) => r.detail).join().replace(/"[0-9a-f]{32}"/g, '""')).not.toMatch(/4567|7654|groceries/);
    const grant = await grantFor(a.id, "family");
    await logLook("family_viewed", a.id, grant, null, new Date(Date.now() + 61 * 60_000));
    expect(await logged(a, "family_viewed")).toBe(2);
  });

  it("the console's list says what is open, household by household", async () => {
    await giveAs(a, "owner", { what: "family", can: "edit", hours: 1 });
    await giveAs(a, "viewer", { what: "daily", can: "view", hours: 24 });
    const { households } = await console_(homes, "/api/console/households");
    expect(households.find((h) => h.id === a.id).access.map((x) => `${x.what} ${x.can}`).sort()).toEqual(["daily view", "family edit"]);
    expect(households.find((h) => h.id === b.id)).toMatchObject({ grant: null, access: [] });
  });
});
