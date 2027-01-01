/**
 * The routes that save what a household shares: the ledger, each person's Daily, members, invites,
 * receipts and settings. Each one: what is allowed is really stored (read back through the API),
 * another household's ids find nothing, broken values are refused, and saves at the same moment
 * end in one whole version with nothing lost without a word.
 */
import { LIMITS } from "../src/limits.js";
import { randomBytes } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GET as getDaily, PUT as putDaily } from "../api/daily.js";
import { POST as register } from "../api/auth/register.js";
import { DELETE as revokeInvite, GET as listInvites, POST as invite } from "../api/invites.js";
import { GET as getLedger, PUT as putLedger } from "../api/ledger.js";
import { DELETE as removeMember, GET as listMembers, POST as changeMember } from "../api/members.js";
import { GET as getPolicy, PUT as putPolicy } from "../api/owner/assistant/policy.js";
import { GET as getReceipts, POST as postReceipt } from "../api/receipts.js";
import { sql, withHousehold } from "../lib/db.js";
import { emailIndex } from "../lib/personal.js";
import { RECEIPTS_PER_ENTRY } from "../lib/receipts.js";
import { mergeLedger } from "../src/ledgerMerge.js";
import { INTERNALS } from "./helpers/routeTable.js";
import { madeUpDaily, makeTwoHouseholds, snapshotHousehold } from "./helpers/households.js";

// These tests choose their household themselves.
globalThis.ownHouseholds = true;

const ORIGIN = "http://localhost";
let a;
let b;

async function call(handler, path, { method = "GET", cookie, body, raw }) {
  const headers = { "content-type": "application/json", origin: ORIGIN, "x-real-ip": randomBytes(4).join("."), ...(cookie ? { cookie } : {}) };
  const init = { method, headers };
  if (method !== "GET") init.body = raw ?? JSON.stringify(body ?? {});
  const res = await handler(new Request(`${ORIGIN}${path}`, init));
  const text = await res.text();
  let json = {};
  try {
    json = JSON.parse(text);
  } catch {
    json = { unreadable: text };
  }
  return { ...json, status: res.status };
}

/** A refusal in plain words. */
const plain = (r) => {
  expect(r.ok).toBe(false);
  expect(typeof r.error).toBe("string");
  expect(r.error).not.toMatch(INTERNALS);
};

const year = (items) => ({ summary: { fxRate: 83 }, items, income: [], usaItems: [], usaIncome: [], usaInvestItems: [] });
const item = (id, label, amount = 10) => ({ id, label, amount, category: "food", date: "2026-03-01" });

beforeAll(async () => {
  ({ a, b } = await makeTwoHouseholds());
}, 120_000);

describe("the ledger", () => {
  const load = async (role = "owner") => call(getLedger, "/api/ledger", { cookie: await a.cookie(role) });
  const save = async (role, ledger, expectedUpdatedAt) => call(putLedger, "/api/ledger", { method: "PUT", cookie: await a.cookie(role), body: { ledger, expectedUpdatedAt } });
  let start;

  beforeEach(async () => {
    const now = await load();
    const saved = await save("owner", { years: { 2026: year([item("x1", "Rent", 1200), item("x2", "Food", 300)]) } }, now.updatedAt);
    expect(saved.status).toBe(200);
    start = await load();
  });

  it("stores what an editor saves, exactly, and every role reads it back with who saved it", async () => {
    const ledger = structuredClone(start.ledger);
    ledger.years["2026"].items.push(item("x3", "School fees", 450.25));
    const saved = await save("editor", ledger, start.updatedAt);
    expect(saved).toMatchObject({ status: 200, ok: true });
    for (const role of ["owner", "editor", "viewer"]) {
      const seen = await load(role);
      expect(seen.ledger.years["2026"].items.map((x) => [x.id, x.label, x.amount])).toEqual([["x1", "Rent", 1200], ["x2", "Food", 300], ["x3", "School fees", 450.25]]);
      expect(seen.updatedBy).toBe(a.people.editor);
      expect(new Date(seen.updatedAt).getTime()).toBe(new Date(saved.updatedAt).getTime());
      expect(seen.member.canEdit).toBe(role !== "viewer");
    }
    // Household B's ledger is untouched by A's save.
    const theirs = await call(getLedger, "/api/ledger", { cookie: await b.cookie("owner") });
    expect(JSON.stringify(theirs.ledger)).toContain(`${b.mark} ledger`);
    expect(JSON.stringify(theirs.ledger)).not.toContain("School fees");
  });

  it("lets one of two saves from the same version through; the other gets 409, a plain message and the stored version", async () => {
    const one = structuredClone(start.ledger);
    one.years["2026"].items.push(item("a1", "From the phone"));
    const two = structuredClone(start.ledger);
    two.years["2026"].items[0].amount = 999;
    const results = await Promise.all([save("owner", one, start.updatedAt), save("editor", two, start.updatedAt)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const lost = results.find((r) => r.status === 409);
    expect(lost).toMatchObject({ ok: false, conflict: true, error: "Someone else just saved a change. Try again." });
    const now = await load();
    // What the losing side is handed is exactly what is stored, and the store is one whole version, not a mix.
    expect(lost.ledger).toEqual(now.ledger);
    const items = now.ledger.years["2026"].items;
    const won = results[0].status === 200 ? "one" : "two";
    if (won === "one") expect(items.map((x) => [x.id, x.amount])).toEqual([["x1", 1200], ["x2", 300], ["a1", 10]]);
    else expect(items.map((x) => [x.id, x.amount])).toEqual([["x1", 999], ["x2", 300]]);
  });

  it("keeps every change when ten people save at once and each merges and saves again on a clash", { timeout: 60_000 }, async () => {
    const roles = ["owner", "editor"];
    const person = async (i) => {
      let base = structuredClone(start.ledger);
      let at = start.updatedAt;
      const change = (l) => {
        if (i === 8) l.years["2026"].items = l.years["2026"].items.filter((x) => x.id !== "x2");
        else if (i === 9) l.years["2026"].items.find((x) => x.id === "x1").label = "Rent, renamed";
        else l.years["2026"].items.push(item(`p${i}`, `Person ${i}`, i + 1));
        return l;
      };
      let mine = change(structuredClone(base));
      for (let tries = 0; tries < 30; tries += 1) {
        const r = await save(roles[i % 2], mine, at);
        if (r.status === 200) return "saved";
        if (r.status !== 409) return `refused ${r.status}`;
        mine = mergeLedger(base, mine, r.ledger);
        base = r.ledger;
        at = r.updatedAt;
      }
      return "gave up";
    };
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => person(i)));
    expect(results).toEqual(Array(10).fill("saved"));
    const items = (await load()).ledger.years["2026"].items;
    for (let i = 0; i < 8; i += 1) expect(items.map((x) => x.id)).toContain(`p${i}`);
    expect(items.map((x) => x.id)).not.toContain("x2");
    expect(items.find((x) => x.id === "x1").label).toBe("Rent, renamed");
  });

  it("keeps an entry one person changed while another deleted it, and never brings back one only deleted", async () => {
    const edit = structuredClone(start.ledger);
    edit.years["2026"].items.find((x) => x.id === "x1").amount = 1500;
    const drop = structuredClone(start.ledger);
    drop.years["2026"].items = drop.years["2026"].items.filter((x) => x.id !== "x1" && x.id !== "x2");
    const [first, second] = await Promise.all([save("owner", drop, start.updatedAt), save("editor", edit, start.updatedAt)]);
    const lost = [first, second].find((r) => r.status === 409);
    const mine = lost === first ? drop : edit;
    const merged = mergeLedger(start.ledger, mine, lost.ledger);
    expect((await save("owner", merged, lost.updatedAt)).status).toBe(200);
    const items = (await load()).ledger.years["2026"].items;
    // The rule: a change made by someone else is kept over a delete, and a plain delete stays deleted.
    expect(items.map((x) => [x.id, x.amount])).toEqual([["x1", 1500]]);
  });

  it("refuses a save with no version, or a ledger that is not an object, with 400; an unreadable version is a clash", async () => {
    const before = await load();
    plain(await save("owner", before.ledger, undefined));
    expect((await save("owner", before.ledger, undefined)).status).toBe(400);
    for (const bad of [[], "text", 7, null]) expect((await save("owner", bad, before.updatedAt)).status).toBe(400);
    const odd = await save("owner", before.ledger, "not a date");
    expect(odd).toMatchObject({ status: 409, conflict: true });
    expect(await load()).toEqual(before);
  });

  it("refuses a ledger over the size limit with 413 and keeps the stored one", async () => {
    const before = await load();
    // Over what the ledger may hold, under what a request may carry.
    const full = () => year(Array.from({ length: 29_500 }, (_, i) => item(`h${i}`, "x".repeat(200), 1)));
    const huge = { years: { 2024: full(), 2025: full(), 2026: full() } };
    const size = JSON.stringify({ ledger: huge, expectedUpdatedAt: before.updatedAt }).length;
    expect(size).toBeGreaterThan(LIMITS.familyBytes);
    expect(size).toBeLessThan(25_000_000);
    const r = await save("owner", huge, before.updatedAt);
    expect(r.status).toBe(413);
    plain(r);
    expect(await load()).toEqual(before);
  });

  it("refuses a list longer than a year keeps with 413, instead of dropping the lines past it", async () => {
    const before = await load();
    const long = { years: { 2026: year(Array.from({ length: LIMITS.familyLines + 1 }, (_, i) => item(`l${i}`, "Line", 1))) } };
    const r = await save("owner", long, before.updatedAt);
    expect(r.status).toBe(413);
    plain(r);
    expect(await load()).toEqual(before);
    const most = { years: { 2026: year(Array.from({ length: LIMITS.familyLines }, (_, i) => item(`l${i}`, "Line", 1))) } };
    expect((await save("owner", most, before.updatedAt)).status).toBe(200);
    expect((await load()).ledger.years["2026"].items).toHaveLength(LIMITS.familyLines);
  });

  it("never stores an amount that is not a finite number", async () => {
    const ledger = structuredClone(start.ledger);
    ledger.years["2026"].items.push(
      { ...item("n1", "Not a number"), amount: "abc" },
      { ...item("n2", "Huge"), amount: 1e308 },
      { ...item("n3", "Object"), amount: { $gt: 0 } },
      { ...item("n4", "List"), amount: [5] },
    );
    const r = await save("owner", ledger, start.updatedAt);
    expect(r.status).toBeLessThan(500);
    const stored = (await load()).ledger.years["2026"].items;
    for (const x of stored) expect(Number.isFinite(x.amount), `${x.id}: ${JSON.stringify(x.amount)}`).toBe(true);
  });
});

describe("each person's Daily", () => {
  const load = async (role) => call(getDaily, "/api/daily", { cookie: await a.cookie(role) });
  const save = async (role, book, expectedUpdatedAt) => call(putDaily, "/api/daily", { method: "PUT", cookie: await a.cookie(role), body: { book, expectedUpdatedAt } });
  const entry = (id, more = {}) => ({ id, type: "expense", amount: 12.5, wallet: `w-${a.mark}viewer`, category: "groceries", note: id, date: "2026-12-21", ...more });

  it("lets exactly one of ten saves from the same version through, and stores that one whole", { timeout: 60_000 }, async () => {
    const start = await load("viewer");
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => {
      const book = structuredClone(start.book);
      book.entries.push(entry(`d${i}`));
      return save("viewer", book, start.updatedAt);
    }));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    for (const r of results.filter((x) => x.status !== 200)) {
      expect(r).toMatchObject({ status: 409, conflict: true, error: "Someone else just saved a change. Try again." });
    }
    const now = await load("viewer");
    const winner = results.findIndex((r) => r.status === 200);
    expect(now.book.entries.map((e) => e.id)).toEqual([`e-${a.mark}viewer`, `d${winner}`]);
  });

  it("ends a delete and an edit of the same entry at once as one whole version", async () => {
    const start = await load("editor");
    const target = start.book.entries[0].id;
    const drop = structuredClone(start.book);
    drop.entries = [];
    const edit = structuredClone(start.book);
    edit.entries[0].amount = 77;
    const results = await Promise.all([save("editor", drop, start.updatedAt), save("editor", edit, start.updatedAt)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const now = await load("editor");
    if (results[0].status === 200) expect(now.book.entries).toEqual([]);
    else expect(now.book.entries.find((e) => e.id === target).amount).toBe(77);
  });

  it("refuses bad amounts, dates and kinds with 400 and keeps the stored book", async () => {
    // The first visit brings Family up to date; from then on nothing changes.
    await load("owner");
    const start = await load("owner");
    const cases = [
      { amount: -1 }, { amount: "12" }, { amount: null }, { amount: 1e308 }, { amount: [1] },
      { date: "2026-02-30" }, { date: "yesterday" }, { type: "gift" }, { wallet: "" }, { wallet: "has spaces and ✓" },
      { note: "x".repeat(201) }, { id: "" },
    ];
    for (const change of cases) {
      const book = structuredClone(start.book);
      book.entries.push(entry("bad", change));
      const r = await save("owner", book, start.updatedAt);
      expect(r.status, JSON.stringify(change)).toBe(400);
      plain(r);
    }
    const twice = structuredClone(start.book);
    twice.entries.push(entry("same"), entry("same"));
    expect((await save("owner", twice, start.updatedAt)).status).toBe(400);
    expect(await load("owner")).toEqual(start);
  });

  it("someone else's id in the save only ever touches the saver's own book", async () => {
    const before = await snapshotHousehold(b);
    const r = await call(putDaily, "/api/daily", { method: "PUT", cookie: await a.cookie("owner"), body: { book: madeUpDaily("intruder"), expectedUpdatedAt: null, of: b.people.owner } });
    expect(r.status).toBe(404);
    plain(r);
    expect(await snapshotHousehold(b)).toEqual(before);
  });
});

describe("members", () => {
  const list = async (role = "owner") => (await call(listMembers, "/api/members", { cookie: await a.cookie(role) })).members;
  const change = async (body) => call(changeMember, "/api/members", { method: "POST", cookie: await a.cookie("owner"), body });
  let person;

  beforeEach(async () => {
    person = `m-extra-${randomBytes(4).toString("hex")}`;
    await withHousehold(a.id, () => sql(`insert into household_members (id, email, name, password_hash, role, household_id) values ($1, $2, 'Made-up extra', 'x', 'viewer', $3)`, [person, `${person}@example.test`, a.id]));
  });

  it("stores a role change, shows it to everyone, and signs the person out", async () => {
    const { createSession } = await import("../lib/auth.js");
    const theirs = (await createSession(person)).cookie.split(";")[0];
    const r = await change({ id: person, role: "editor" });
    expect(r).toMatchObject({ status: 200, ok: true, member: { id: person, role: "editor" } });
    for (const role of ["owner", "editor", "viewer"]) expect((await list(role)).find((m) => m.id === person).role).toBe("editor");
    expect((await call(getLedger, "/api/ledger", { cookie: theirs })).status).toBe(401);
  });

  it("removes a person, who is then gone from the list, and their sign-in stops working", async () => {
    const { createSession } = await import("../lib/auth.js");
    const theirs = (await createSession(person)).cookie.split(";")[0];
    const r = await call(removeMember, `/api/members?id=${person}`, { method: "DELETE", cookie: await a.cookie("owner") });
    expect(r).toMatchObject({ status: 200, removed: true });
    expect((await list()).map((m) => m.id)).not.toContain(person);
    expect((await call(getLedger, "/api/ledger", { cookie: theirs })).status).toBe(401);
  });

  it("finds nobody by another household's id, an unknown id or a missing one, and changes nothing", async () => {
    const before = await snapshotHousehold(b);
    for (const id of [b.people.editor, b.people.owner, "no-such-person"]) {
      expect((await change({ id, role: "editor" })).status).toBe(404);
      expect((await call(removeMember, `/api/members?id=${encodeURIComponent(id)}`, { method: "DELETE", cookie: await a.cookie("owner") })).status).toBe(404);
    }
    expect((await change({ role: "editor" })).status).toBe(400);
    expect((await change({ id: person, role: "owner" })).status).toBe(400);
    expect((await change({ id: person, role: ["editor"] })).status).toBe(400);
    expect((await change({ id: a.people.owner, role: "viewer" })).status).toBe(400);
    expect((await call(removeMember, `/api/members?id=${a.people.owner}`, { method: "DELETE", cookie: await a.cookie("owner") })).status).toBe(400);
    expect(await snapshotHousehold(b)).toEqual(before);
    expect((await list()).find((m) => m.id === person).role).toBe("viewer");
  });

  it("ends two role changes at once with one of them stored, both answered", async () => {
    const results = await Promise.all([change({ id: person, role: "editor" }), change({ id: person, role: "viewer" }), change({ id: person, role: "editor" })]);
    expect(results.every((r) => r.status === 200)).toBe(true);
    expect(["editor", "viewer"]).toContain((await list()).find((m) => m.id === person).role);
  });

  it("ends a role change and a removal at once with the person gone, never back", async () => {
    await Promise.all([
      change({ id: person, role: "editor" }),
      call(removeMember, `/api/members?id=${person}`, { method: "DELETE", cookie: await a.cookie("owner") }),
    ]);
    expect((await list()).map((m) => m.id)).not.toContain(person);
  });
});

describe("invites", () => {
  const list = async () => (await call(listInvites, "/api/invites", { cookie: await a.cookie("owner") })).invites;
  const make = async (email, role = "viewer") => call(invite, "/api/invites", { method: "POST", cookie: await a.cookie("owner"), body: { email, role, name: "Made-up invitee" } });
  const token = (r) => decodeURIComponent(r.invite.link.split("#invite=")[1]);
  const join = (inviteToken, email) => call(register, "/api/auth/register", { method: "POST", body: { inviteToken, email, password: "made-up-password-1", name: "Made-up joiner" } });

  it("stores an invite, lists it, and lets the invited person join once with the role it gave", async () => {
    const email = `join-${randomBytes(3).toString("hex")}@example.test`;
    const made = await make(email, "editor");
    expect(made).toMatchObject({ status: 201, ok: true, invite: { email, role: "editor" } });
    expect((await list()).find((x) => x.id === made.invite.id)).toMatchObject({ status: "pending", role: "editor" });
    const joined = await join(token(made), email);
    expect(joined).toMatchObject({ status: 201, member: { email, role: "editor" } });
    expect((await list()).find((x) => x.id === made.invite.id).status).toBe("accepted");
    expect((await join(token(made), email)).status).toBe(400);
  });

  it("revokes an invite, after which it cannot be used", async () => {
    const email = `revoke-${randomBytes(3).toString("hex")}@example.test`;
    const made = await make(email);
    expect((await call(revokeInvite, `/api/invites?id=${made.invite.id}`, { method: "DELETE", cookie: await a.cookie("owner") })).status).toBe(200);
    expect((await list()).find((x) => x.id === made.invite.id).status).toBe("revoked");
    const r = await join(token(made), email);
    expect(r.status).toBe(400);
    plain(r);
  });

  it("says not found for another household's invite or an unknown one, and leaves theirs open", async () => {
    const before = await snapshotHousehold(b);
    for (const id of [b.ids.invite, "no-such-invite"]) {
      for (const hard of ["", "&hard=1"]) {
        const r = await call(revokeInvite, `/api/invites?id=${encodeURIComponent(id)}${hard}`, { method: "DELETE", cookie: await a.cookie("owner") });
        expect(r.status, `${id}${hard}`).toBe(404);
        plain(r);
      }
    }
    expect(await snapshotHousehold(b)).toEqual(before);
  });

  it("refuses a bad email, a missing one, and someone who already has an account", async () => {
    for (const email of ["", "not-an-email", "x".repeat(300) + "@example.test", ["a@example.test"]]) {
      const r = await make(email);
      expect(r.status, JSON.stringify(email).slice(0, 40)).toBe(400);
      plain(r);
    }
    const r = await make(`${a.people.editor}@example.test`);
    expect(r.status).toBe(409);
    plain(r);
  });

  it("leaves one open invite when the same person is invited twice at once", async () => {
    const email = `twice-${randomBytes(3).toString("hex")}@example.test`;
    const results = await Promise.all([make(email), make(email), make(email)]);
    expect(results.every((r) => r.status === 201)).toBe(true);
    const open = (await list()).filter((x) => x.email === email && x.status === "pending");
    expect(open).toHaveLength(1);
  });

  it("lets one of two people joining with the same invite at once in", async () => {
    const email = `race-${randomBytes(3).toString("hex")}@example.test`;
    const made = await make(email);
    const results = await Promise.all([join(token(made), email), join(token(made), email)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 400].sort((x, y) => x - y));
    const people = await withHousehold(a.id, () => sql(`select id from household_members where email_index = $1`, [emailIndex(email)]));
    expect(people).toHaveLength(1);
  });

  it("ends a revoke and a join at once either joined or revoked, never both", async () => {
    const email = `both-${randomBytes(3).toString("hex")}@example.test`;
    const made = await make(email);
    const [, joined] = await Promise.all([
      call(revokeInvite, `/api/invites?id=${made.invite.id}`, { method: "DELETE", cookie: await a.cookie("owner") }),
      join(token(made), email),
    ]);
    const row = (await list()).find((x) => x.id === made.invite.id);
    const people = await withHousehold(a.id, () => sql(`select id from household_members where email_index = $1`, [emailIndex(email)]));
    if (joined.status === 201) {
      expect(row.status).toBe("accepted");
      expect(people).toHaveLength(1);
    } else {
      expect(row.status).toBe("revoked");
      expect(people).toHaveLength(0);
    }
  });
});

describe("receipts", () => {
  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), randomBytes(64)]);
  const add = async (entry) => call(postReceipt, "/api/receipts", { method: "POST", cookie: await a.cookie("owner"), body: { entry, name: "Made-up receipt.png", data: Buffer.concat([PNG, randomBytes(8)]).toString("base64") } }); // A new file each time.
  const count = async (entry) => (await call(getReceipts, `/api/receipts?entry=${entry}`, { cookie: await a.cookie("owner") })).receipts.length;

  it("never keeps more than the limit for one transaction, however many arrive at once", async () => {
    const entry = `e-${a.mark}owner`;
    const results = await Promise.all(Array.from({ length: RECEIPTS_PER_ENTRY + 5 }, () => add(entry)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(RECEIPTS_PER_ENTRY);
    for (const r of results.filter((x) => x.status !== 201)) {
      expect(r.status).toBe(409);
      plain(r);
    }
    expect(await count(entry)).toBe(RECEIPTS_PER_ENTRY);
  });

  it("adds nothing to another person's transaction or an unknown one", async () => {
    for (const entry of [`e-${b.mark}owner`, `e-${a.mark}editor`, "no-such-entry"]) {
      const r = await add(entry);
      expect(r.status).toBe(404);
      plain(r);
    }
    expect((await call(postReceipt, "/api/receipts", { method: "POST", cookie: await a.cookie("owner"), body: { action: "remove", id: "AAAAAAAAAAAAAAAAAAAAAA" } })).status).toBe(404);
  });
});

describe("the household's assistant settings", () => {
  const read = async () => (await call(getPolicy, "/api/owner/assistant/policy", { cookie: await a.cookie("owner") })).policy;
  const write = async (body) => call(putPolicy, "/api/owner/assistant/policy", { method: "PUT", cookie: await a.cookie("owner"), body });

  it("stores a change and reads it back", async () => {
    const was = await read();
    const r = await write({ chatShowSuggestions: !was.chatShowSuggestions });
    expect(r.status).toBe(200);
    expect((await read()).chatShowSuggestions).toBe(!was.chatShowSuggestions);
  });

  it("keeps both of two changes to different settings saved at the same moment", async () => {
    const was = await read();
    const results = await Promise.all([write({ chatShowSuggestions: !was.chatShowSuggestions }), write({ chatOfferLiveAgent: !was.chatOfferLiveAgent })]);
    expect(results.map((r) => r.status)).toEqual([200, 200]);
    const now = await read();
    expect(now.chatShowSuggestions).toBe(!was.chatShowSuggestions);
    expect(now.chatOfferLiveAgent).toBe(!was.chatOfferLiveAgent);
  });
});
