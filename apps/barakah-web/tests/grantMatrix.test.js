/**
 * What the Barakah admin can open and change in 100 made-up households, where owners and people allow it, refuse it,
 * stop it, let it run out, change owner or leave. The answers of the real server are held against `plans` below, which
 * keep their own account of what was allowed and use none of the app's rules.
 */
import { beforeAll, expect, it, vi } from "vitest";
import { GET as FAMILY, POST as CHANGE_FAMILY } from "../api/console/family.js";
import { GET as ACCESS, POST as ASK } from "../api/console/access.js";
import { GET as DAILY, POST as CHANGE_DAILY } from "../api/console/daily.js";
import { GET as HOMES } from "../api/console/households.js";
import { GET as MONEY } from "../api/console/money.js";
import { GET as OWN_DAILY } from "../api/daily.js";
import { DELETE as STOP, GET as SEE, POST as GIVE } from "../api/grant.js";
import { PUT as PUT_LEDGER } from "../api/ledger.js";
import { DELETE as REMOVE } from "../api/members.js";
import { lookAtDaily, lookAtFamily } from "../lib/adminAccess.js";
import { createAppSession } from "../lib/appOwner.js";
import { createSession } from "../lib/auth.js";
import { readDailyBook, writeDailyBook } from "../lib/dailyBook.js";
import { sql, withHousehold } from "../lib/db.js";
import { giveGrant } from "../lib/grants.js";
import { createHousehold } from "../lib/households.js";
import { readLedgerRow, writeLedger } from "../lib/ledgerStore.js";
import { dice } from "./helpers/bigFamily.js";
import { madeUpDaily } from "./helpers/households.js";

globalThis.ownHouseholds = true;
const HOUSEHOLDS = 100, HOUR = 3_600_000;
const TODAY = new Date().toISOString().slice(0, 10), YEAR = TODAY.slice(0, 4);
/** Every way someone can answer. The end is in hours; null is "Until I turn it off". */
const WAYS = [
  ["never"], ["view", 1], ["view", 24], ["view", 168], ["view", 720], ["view", null], ["edit", 1], ["edit", 24], ["edit", 168],
  ["ran out", 24], ["stopped", 24], ["stopped", null], ["not now"], ["asked"], ["view then edit", 1], ["edit then view", 24],
];
/** What each way leaves open. */
const LEAVES = { view: "view", edit: "edit", "view then edit": "edit", "edit then view": "view" };
const EVENTS = ["none", "owner changes", "giver leaves", "none"];

let ip = 0, admin = "";
const call = async (handler, method, path, { cookie, body } = {}) => {
  ip += 1;
  const r = await handler(new Request(`http://localhost${path}`, { method, headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json", "x-real-ip": `10.${(ip >> 16) & 255}.${(ip >> 8) & 255}.${ip & 255}`, ...(cookie ? { cookie } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }));
  return { status: r.status, ...(await r.json()) };
};
const asAdmin = (handler, method, path, body) => call(handler, method, path, { cookie: admin, body });
const signIn = async (who) => { who.cookie = (await createSession(who.id)).cookie.split(";")[0]; };
/** Each check done, by name, so an empty run cannot pass. */
const done = {};
const check = (what, got, want, where) => { done[what] = (done[what] ?? 0) + 1; expect(got, `${what}: ${where}`).toEqual(want); };

const plans = [];
async function build(n) {
  const roll = dice(n + 700);
  const roles = ["owner", "editor", "contributor", "viewer", ...Array.from({ length: Math.floor(roll() * 3) }, () => ["editor", "contributor", "viewer"][Math.floor(roll() * 3)])];
  const id = await createHousehold({ name: `Made-up ${n}` }), mark = `H${n}Q`;
  const people = [];
  for (const [i, role] of roles.entries()) {
    const who = { id: `gm${n}p${i}x${Math.random().toString(36).slice(2, 10)}`, i, role, mark: `${mark}P${i}Z`, way: WAYS[(n + i * 5) % WAYS.length] };
    await sql(`insert into household_members (id, email, name, role, household_id) values ($1, $2, $3, $4, $5)`, [who.id, `${who.id}@example.test`, `${mark} person ${i}`, role, id]);
    await signIn(who);
    people.push(who);
  }
  const home = { n, id, mark, people, way: WAYS[n % WAYS.length], event: EVENTS[Math.floor(n / WAYS.length) % EVENTS.length], left: [] };
  await withHousehold(id, async () => {
    await writeLedger({ ledger: { activeYear: YEAR, homes: ["US", "IN"], years: { [YEAR]: {
      usaItems: [{ id: "f1", label: `${mark}FAMILY`, amount: 50, category: "groceries" }], usaIncome: [], items: [], income: [],
      zakatAssets: [{ id: "z1", category: "cash", label: `${mark}ZAKAT`, amount: 70, currency: "USD", country: "US" }], summary: { fxRate: 90 }, fxFrozen: true,
    } } }, memberId: people[0].id });
    for (const who of people) {
      const book = madeUpDaily(who.mark);
      book.entries[0].date = TODAY;
      book.wallets.push({ ...book.wallets[0], id: "kept", name: `${who.mark}SECRET` });
      book.entries.push({ ...book.entries[0], id: "kept-1", wallet: "kept", note: `${who.mark}SECRET note` });
      await writeDailyBook({ memberId: who.id, book, share: { on: false, private: ["kept"], who: { everyone: null, people: [] } } });
    }
  });
  return home;
}

/** One person answers for Family (`person` null) or for their own Daily, the way an app would. */
async function answer(home, giver, what, [way, hours]) {
  const where = `${home.n} ${what} ${giver.role} ${way} ${hours}`, person = what === "daily" ? giver.id : null;
  const give = async (can, length) => {
    // Proving who it is for "Until I turn it off" is tested in grantTimes.
    if (length === null) return giveGrant(home.id, { memberId: giver.id, what, can, hours: null });
    check("gives their own access", (await call(GIVE, "POST", "/api/grant", { cookie: giver.cookie, body: { what, can, hours: length } })).status, 200, where);
  };
  if (way === "never") return;
  if (way === "asked" || way === "not now") {
    check("the admin can ask", (await asAdmin(ASK, "POST", "/api/console/access", { household: home.id, what, can: "edit", ...(person ? { person } : {}) })).status, 200, where);
    if (way === "not now") check("says not now", (await call(GIVE, "POST", "/api/grant", { cookie: giver.cookie, body: { what, answer: "no" } })).status, 200, where);
  } else if (way === "ran out") await giveGrant(home.id, { memberId: giver.id, what, can: "edit", hours, now: new Date(Date.now() - hours * HOUR - 1) });
  else if (way === "stopped") {
    await give("view", hours);
    check("stops it", (await call(STOP, "DELETE", `/api/grant?what=${what}`, { cookie: giver.cookie })).status, 200, where);
  } else if (way === "view then edit") { await give("view", null); await give("edit", hours); }
  else if (way === "edit then view") { await give("edit", 168); await give("view", hours); }
  else await give(way, hours);
}

/** What `plans` says is open now: "no", "view" or "edit". */
const familyOpen = (home) => (home.familyDead ? "no" : LEAVES[home.way[0]] ?? "no");
const dailyOpen = (who) => LEAVES[who.way[0]] ?? "no";
const family = (home, page = "family") => asAdmin(FAMILY, "GET", `/api/console/family?household=${home.id}&page=${page}&year=${YEAR}`);
const daily = (home, id) => asAdmin(DAILY, "GET", `/api/console/daily?household=${home.id}&person=${id}&month=${TODAY.slice(0, 7)}&today=${TODAY}`);
const can = (r) => (r.status === 200 ? r.access.can : r.status === 403 ? "no" : `status ${r.status}`);
const books = (home) => withHousehold(home.id, async () => JSON.stringify([(await readLedgerRow()).payload, await Promise.all(home.people.map(async (p) => (await readDailyBook(p.id)).book))]));
/** Everybody's marks but the ones allowed: none may be in an answer. */
const strangers = (text, allowed) => [...text.matchAll(/H\d+Q(?:P\d+Z)?/g)].map((m) => m[0]).filter((m) => !allowed.includes(m));

beforeAll(async () => {
  vi.stubEnv("RESEND_API_KEY", "");
  await sql(`insert into app_owners (id, email, password_hash, totp_secret) values (1, 'app@example.test', 'x', 'x') on conflict do nothing`);
  admin = (await createAppSession()).cookie.split(";")[0];
  for (let n = 0; n < HOUSEHOLDS; n++) plans.push(await build(n));
}, 300_000);
const everyHome = async (work) => { for (const home of plans) { if (home.n % 5 === 0) await sql("delete from rate_limit_buckets"); await work(home); } };

it("nothing is open before anyone allows it", async () => {
  await everyHome(async (home) => {
    check("closed at first", [can(await family(home)), can(await family(home, "zakat")), can(await daily(home, home.people[0].id))], ["no", "no", "no"], home.n);
  });
}, 300_000);

it("only the owner can open Family, and nobody can open or stop another person's Daily", async () => {
  await everyHome(async (home) => {
    for (const who of home.people) {
      const other = home.people[(who.i + 1) % home.people.length];
      const say = (body) => call(GIVE, "POST", "/api/grant", { cookie: who.cookie, body });
      if (who.role !== "owner") {
        check("others cannot open Family", (await say({ what: "family", can: "view", hours: 24 })).status, 403, `${home.n} ${who.role}`);
        check("others cannot stop Family", (await call(STOP, "DELETE", "/api/grant?what=family", { cookie: who.cookie })).status, 403, `${home.n} ${who.role}`);
      }
      check("nobody opens another's Daily", (await say({ what: "daily", can: "view", hours: 24, person: other.id })).status, 403, `${home.n} ${who.role}`);
    }
    check("the admin lets nobody in", (await call(GIVE, "POST", "/api/grant", { cookie: admin, body: { what: "family", can: "view", hours: 24 } })).status, 401, home.n);
    check("still closed", (await asAdmin(ACCESS, "GET", `/api/console/access?household=${home.id}`)).grants, [], home.n);
  });
}, 300_000);

it("each household answers in its own way, and some then change owner or lose someone", async () => {
  await everyHome(async (home) => {
    const [owner, second] = home.people;
    await answer(home, owner, "family", home.way);
    for (const who of home.people) await answer(home, who, "daily", who.way);
    if (home.event === "owner changes") {
      await sql(`update household_members set role = 'editor' where id = $1`, [owner.id]);
      await sql(`update household_members set role = 'owner' where id = $1`, [second.id]);
      [owner.role, second.role, home.familyDead] = ["editor", "owner", true];
    }
    if (home.event === "giver leaves") {
      const gone = home.people[2];
      check("the owner takes someone out", (await call(REMOVE, "DELETE", `/api/members?id=${gone.id}`, { cookie: owner.cookie })).status, 200, home.n);
      home.left.push(gone);
      home.people = home.people.filter((p) => p !== gone);
    }
  });
}, 600_000);

it("the admin opens exactly what is allowed, and sees nothing of anyone else", async () => {
  const listed = new Map((await asAdmin(HOMES, "GET", "/api/console/households")).households.map((h) => [h.id, h]));
  const line = (g) => `${g.what} ${g.can} ${g.person ?? ""}`;
  await everyHome(async (home) => {
    const at = `${home.n} ${home.way} ${home.event}`, open = familyOpen(home);
    const want = [...(open === "no" ? [] : [`family ${open} `]), ...home.people.filter((p) => dailyOpen(p) !== "no").map((p) => `daily ${dailyOpen(p)} ${p.id}`)].sort();
    check("the list of what is open", (await asAdmin(ACCESS, "GET", `/api/console/access?household=${home.id}`)).grants.map(line).sort(), want, at);
    check("the same in the list of households", listed.get(home.id).access.map(line).sort(), want, at);
    check("yearly totals", (await asAdmin(MONEY, "GET", `/api/console/money?household=${home.id}`)).status, open === "no" ? 403 : 200, at);
    for (const page of ["family", "zakat"]) {
      const there = await family(home, page), text = JSON.stringify(there);
      check(`opens ${page} or not`, can(there), open, at);
      check(`${page} holds its own lines only`, [text.includes(`${home.mark}${page.toUpperCase()}`), strangers(text, [home.mark])], [open !== "no", []], at);
    }
    for (const who of home.people) {
      const there = await daily(home, who.id), text = JSON.stringify(there), may = dailyOpen(who);
      check("opens a Daily or not", can(there), may, `${at} ${who.role} ${who.way}`);
      check("a Daily holds its own lines only", [text.includes(`${who.mark} groceries`), strangers(text, [who.mark, home.mark])], [may !== "no", []], at);
      check("never a private wallet", [text.includes("SECRET"), text.includes("kept")], [false, false], at);
    }
    for (const gone of home.left) check("nothing of someone who left", can(await daily(home, gone.id)), "no", at);
    // A grant in this household is no key to the next one.
    const next = plans[(home.n + 1) % HOUSEHOLDS];
    check("another household's person", can(await daily(home, next.people[0].id)), "no", at);
  });
}, 600_000);

it("the admin changes exactly what is allowed", async () => {
  await everyHome(async (home) => {
    const open = familyOpen(home), at = `${home.n} ${home.way} ${home.event}`;
    const { updated_at: now } = await withHousehold(home.id, () => readLedgerRow());
    const add = { household: home.id, page: "family", action: "add", year: YEAR, kind: "usa-expense", line: { label: "Made-up addition", amount: 5, category: "groceries" }, updatedAt: now };
    let before = await books(home);
    check("changes Family or not", (await asAdmin(CHANGE_FAMILY, "POST", "/api/console/family", add)).status, open === "edit" ? 200 : 403, at);
    let after = await books(home);
    check("Family is changed only then", [after.includes("Made-up addition"), after === before], [open === "edit", open !== "edit"], at);
    for (const who of home.people) {
      before = after;
      const { updatedAt } = await withHousehold(home.id, () => readDailyBook(who.id)), may = dailyOpen(who);
      const line = { type: "expense", amount: 6, wallet: `w-${who.mark}`, category: "groceries", note: `Admin ${who.i}`, date: TODAY };
      const body = { household: home.id, person: who.id, action: "add", line, updatedAt, today: TODAY };
      check("cannot put anything in a private wallet", (await asAdmin(CHANGE_DAILY, "POST", "/api/console/daily", { ...body, line: { ...line, wallet: "kept" } })).status === 200, false, at);
      check("changes a Daily or not", (await asAdmin(CHANGE_DAILY, "POST", "/api/console/daily", body)).status, may === "edit" ? 200 : 403, `${at} ${who.role} ${who.way}`);
      after = await books(home);
      check("a Daily is changed only then", [after.includes(`Admin ${who.i}"`), after === before], [may === "edit", may !== "edit"], at);
      check("what is private stays as it was", after.split(`${who.mark}SECRET note`).length, 2, at);
    }
    // Nothing wider can be asked for, whatever is open.
    before = after;
    for (const action of ["invite", "role", "remove-person", "delete-year", "export", "backup", "freeze", "share"]) {
      check("no wider action", [(await asAdmin(CHANGE_FAMILY, "POST", "/api/console/family", { ...add, action })).status >= 400], [true], `${at} ${action}`);
    }
    check("and nothing came of asking", await books(home), before, at);
  });
}, 600_000);

it("nobody in a household gains anything, and each is told only what is theirs", async () => {
  await everyHome(async (home) => {
    for (const who of home.people) {
      const at = `${home.n} ${who.role} ${who.way} ${home.way} ${home.event}`;
      const { help } = await call(SEE, "GET", "/api/grant", { cookie: who.cookie }), open = familyOpen(home);
      check("is told about Family", help.family?.can ?? "no", open, at);
      check("is told about their own Daily", help.daily?.can ?? "no", dailyOpen(who), at);
      const asks = [...(home.way[0] === "asked" && who.role === "owner" ? ["family"] : []), ...(who.way[0] === "asked" ? ["daily"] : [])];
      check("is asked only for what is theirs to give", help.asks.map((a) => a.what).sort(), asks.sort(), at);
      const mine = await call(OWN_DAILY, "GET", `/api/daily?today=${TODAY}`, { cookie: who.cookie });
      check("opens no other Daily", mine.others, [], at);
      check("the console stays closed to them", (await call(FAMILY, "GET", `/api/console/family?household=${home.id}&page=family`, { cookie: who.cookie })).status, 401, at);
      if (who.role === "viewer" || who.role === "contributor") {
        const row = await withHousehold(home.id, () => readLedgerRow());
        check("still cannot change Family", (await call(PUT_LEDGER, "PUT", "/api/ledger", { cookie: who.cookie, body: { ledger: row.payload, expectedUpdatedAt: row.updated_at } })).status, 403, at);
      }
    }
  });
}, 600_000);

it("each open grant ends at its hour, or never when it has no end", async () => {
  await everyHome(async (home) => {
    const looks = [["family", null, home.way, familyOpen(home)], ...home.people.map((p) => ["daily", p.id, p.way, dailyOpen(p)])];
    for (const [what, person, [way, hours], open] of looks) {
      if (open === "no") continue;
      const at = async (h) => { const now = new Date(Date.now() + h * HOUR), r = what === "family" ? await lookAtFamily(home.id, { page: "family", year: YEAR }, now) : await lookAtDaily(home.id, { person, month: "", today: TODAY }, now); return Boolean(r.data); };
      // Given some minutes ago, so just before and just after are half an hour either side.
      check("open until its end", [await at(hours === null ? 24 * 3650 : hours - 0.5), await at(hours === null ? 24 * 3650 : hours + 0.5)], hours === null ? [true, true] : [true, false], `${home.n} ${what} ${way} ${hours}`);
    }
  });
}, 600_000);

it("stopping closes it at once, everywhere", async () => {
  await everyHome(async (home) => {
    const owner = home.people.find((p) => p.role === "owner");
    if (familyOpen(home) !== "no") await call(STOP, "DELETE", "/api/grant?what=family", { cookie: owner.cookie });
    for (const who of home.people) if (dailyOpen(who) !== "no") await call(STOP, "DELETE", "/api/grant?what=daily", { cookie: who.cookie });
    check("closed", [can(await family(home)), can(await family(home, "zakat")), ...(await Promise.all(home.people.map(async (p) => can(await daily(home, p.id)))))], Array(home.people.length + 2).fill("no"), home.n);
  });
  // Every kind of check ran, in every household or nearly.
  expect(Object.keys(done).length).toBeGreaterThan(28);
  for (const [what, times] of Object.entries(done)) expect(times, what).toBeGreaterThan(5);
  console.info(`${Object.values(done).reduce((a, b) => a + b, 0)} checks in ${HOUSEHOLDS} households`);
}, 600_000);
