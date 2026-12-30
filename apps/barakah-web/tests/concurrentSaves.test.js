/**
 * Many people saving the same household at the same moment: adds, edits and deletes, the same
 * entry deleted twice, an entry edited while someone deletes it. Every client works the way the
 * apps do: the website merges its copy with the newer one, the iPhone makes its change again on it.
 * Nothing that anyone saved may be lost, and nothing may come back.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { LEDGER } from "../e2e/household.js";
import { sql } from "../lib/db.js";
import { readLedgerRow, writeLedger } from "../lib/ledgerStore.js";
import { applyWriteIntent } from "../lib/assistant/ledgerWrite.js";
import { mergeLedger } from "../src/ledgerMerge.js";
import { normalizeState } from "../src/model.js";

const YEAR = "2026";
const PEOPLE = Array.from({ length: 10 }, (_, i) => `p-${i}`);
const pause = () => new Promise((done) => setTimeout(done, Math.random() * 15));

beforeEach(async () => {
  await sql("delete from household_members");
  await sql(`insert into household_ledger (id, payload) values (1, '{}'::jsonb) on conflict (id) do nothing`);
  for (const id of PEOPLE) await sql(`insert into household_members (id, email, name, password_hash, role) values ($1, $2, $1, 'x', 'editor')`, [id, `${id}@test.local`]);
  await writeLedger({ ledger: normalizeState(structuredClone(LEDGER)), memberId: PEOPLE[0] });
});

const latest = async () => {
  const row = await readLedgerRow();
  return { ledger: normalizeState(row.payload), at: row.updated_at };
};

/** The website: change its own copy, and on a clash merge it with the newer version and send again. */
async function website(person, change) {
  let { ledger: base, at } = await latest();
  let mine = change(structuredClone(base));
  for (let tries = 0; tries < 40; tries += 1) {
    await pause();
    if (await writeLedger({ ledger: mine, memberId: person, baseUpdatedAt: at })) return "saved";
    const now = await latest();
    mine = normalizeState(mergeLedger(base, mine, now.ledger));
    [base, at] = [now.ledger, now.at];
  }
  return "gave up";
}

/** The iPhone: make the change on the newest version each time, as the app's save loop does. */
async function iphone(person, intent) {
  for (let tries = 0; tries < 40; tries += 1) {
    await pause();
    const { ledger, at } = await latest();
    const made = await applyWriteIntent(ledger, intent);
    if (!made.ok) return intent.action === "txn_delete" ? "already gone" : `not made: ${made.error}`;
    if (await writeLedger({ ledger: made.ledger, memberId: person, baseUpdatedAt: at })) return "saved";
  }
  return "gave up";
}

const ids = (ledger, list) => ledger.years[YEAR][list].map((x) => x.id);
const item = (ledger, list, id) => ledger.years[YEAR][list].find((x) => x.id === id);

describe("ten people saving at the same moment", () => {
  it("keeps every add, edit and delete from the website", async () => {
    const start = (await latest()).ledger;
    const [a, b, c] = start.years[YEAR].items.map((x) => x.id);
    const results = await Promise.all([
      ...PEOPLE.slice(0, 5).map((p, i) => website(p, (l) => (l.years[YEAR].usaItems.push({ id: `new-${i}`, label: `New ${i}`, amount: 10 + i, category: "food" }), l))),
      website(PEOPLE[5], (l) => (item(l, "items", a).amount = 111, l)),
      website(PEOPLE[6], (l) => (item(l, "items", a).label = "Renamed", l)),
      website(PEOPLE[7], (l) => ((l.years[YEAR].items = l.years[YEAR].items.filter((x) => x.id !== b)), l)),
      website(PEOPLE[8], (l) => ((l.years[YEAR].items = l.years[YEAR].items.filter((x) => x.id !== b)), l)),
      website(PEOPLE[9], (l) => (item(l, "items", c).amount = 333, l)),
    ]);
    expect(results.every((r) => r === "saved")).toBe(true);
    const end = (await latest()).ledger;
    for (let i = 0; i < 5; i += 1) expect(ids(end, "usaItems")).toContain(`new-${i}`);
    expect(item(end, "items", a)).toMatchObject({ amount: 111, label: "Renamed" });
    expect(ids(end, "items")).not.toContain(b);
    expect(item(end, "items", c).amount).toBe(333);
  });

  it("keeps every change made from iPhones, and a second delete of the same entry is simply done", async () => {
    const start = (await latest()).ledger;
    const [a, b] = start.years[YEAR].items.map((x) => x.id);
    const results = await Promise.all([
      ...PEOPLE.slice(0, 6).map((p, i) => iphone(p, { action: "txn_add", kind: "usa-expense", yearId: YEAR, payload: { label: `Phone ${i}`, amount: 5 + i, category: "food" } })),
      iphone(PEOPLE[6], { action: "txn_delete", kind: "expense", yearId: YEAR, payload: { id: b } }),
      iphone(PEOPLE[7], { action: "txn_delete", kind: "expense", yearId: YEAR, payload: { id: b } }),
      iphone(PEOPLE[8], { action: "txn_edit", kind: "expense", yearId: YEAR, payload: { id: a, amount: 4242 } }),
      iphone(PEOPLE[9], { action: "txn_edit", kind: "expense", yearId: YEAR, payload: { id: a, label: "Both kept" } }),
    ]);
    expect(results.slice(0, 6).every((r) => r === "saved")).toBe(true);
    expect(results.slice(6, 8).sort()).toEqual(["already gone", "saved"].sort());
    expect(results.slice(8)).toEqual(["saved", "saved"]);
    const end = (await latest()).ledger;
    const labels = end.years[YEAR].usaItems.map((x) => x.label);
    for (let i = 0; i < 6; i += 1) expect(labels).toContain(`Phone ${i}`);
    expect(ids(end, "items")).not.toContain(b);
    expect(item(end, "items", a)).toMatchObject({ amount: 4242, label: "Both kept" });
  });

  it("tells someone editing an entry that another person just deleted it, and never brings it back", async () => {
    const start = (await latest()).ledger;
    const [a] = start.years[YEAR].items.map((x) => x.id);
    await iphone(PEOPLE[0], { action: "txn_delete", kind: "expense", yearId: YEAR, payload: { id: a } });
    expect(await iphone(PEOPLE[1], { action: "txn_edit", kind: "expense", yearId: YEAR, payload: { id: a, amount: 1 } })).toMatch(/^not made/);
    expect(ids((await latest()).ledger, "items")).not.toContain(a);
  });

  it("keeps everything when both apps save at once, again and again", async () => {
    const rounds = 5;
    const jobs = [];
    for (let r = 0; r < rounds; r += 1) {
      PEOPLE.forEach((p, i) => {
        const id = `r${r}-${i}`;
        jobs.push(i % 2
          ? website(p, (l) => (l.years[YEAR].usaInvestItems.push({ id, label: id, amount: 1, category: "stocks" }), l))
          : iphone(p, { action: "txn_add", kind: "usa-invest", yearId: YEAR, payload: { label: id, amount: 1, category: "stocks" } }));
      });
    }
    const results = await Promise.all(jobs);
    expect(results.every((r) => r === "saved")).toBe(true);
    const labels = (await latest()).ledger.years[YEAR].usaInvestItems.map((x) => x.label);
    for (let r = 0; r < rounds; r += 1) for (let i = 0; i < PEOPLE.length; i += 1) expect(labels).toContain(`r${r}-${i}`);
  });
});
