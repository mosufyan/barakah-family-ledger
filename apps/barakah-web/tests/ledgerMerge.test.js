import { describe, expect, it } from "vitest";
import { mergeLedger } from "../src/ledgerMerge.js";

const row = (id, amount, label = id) => ({ id, label, amount });
const book = (usaItems, more = {}) => ({ years: { 2026: { usaItems, fx: 90 } }, audit: [{ at: "1", message: "start" }], ...more });
const rows = (ledger) => ledger.years[2026].usaItems;

describe("two people changing the ledger at once", () => {
  const base = book([row("a", 1), row("b", 2)]);

  it("keeps an entry from each", () => {
    const out = mergeLedger(base, book([row("a", 1), row("b", 2), row("mine", 3)]), book([row("a", 1), row("b", 2), row("theirs", 4)]));
    expect(rows(out).map((r) => r.id)).toEqual(["a", "b", "theirs", "mine"]);
  });

  it("keeps edits to different entries, and to different details of one", () => {
    const out = mergeLedger(base, book([row("a", 10), row("b", 2, "mine")]), book([row("a", 1), row("b", 20)]));
    expect(rows(out)).toEqual([row("a", 10), row("b", 20, "mine")]);
  });

  it("uses this device's value when both changed the same detail", () => {
    expect(rows(mergeLedger(base, book([row("a", 5), row("b", 2)]), book([row("a", 6), row("b", 2)])))[0].amount).toBe(5);
  });

  it("deletes what either side deleted", () => {
    expect(rows(mergeLedger(base, book([row("a", 1)]), book([row("b", 2), row("c", 3)]))).map((r) => r.id)).toEqual(["c"]);
  });

  it("never deletes an entry the other side has just changed", () => {
    expect(rows(mergeLedger(base, book([row("b", 2)]), book([row("a", 9), row("b", 2), row("c", 1)])))).toContainEqual(row("a", 9));
    expect(rows(mergeLedger(base, book([row("a", 9), row("b", 2)]), book([row("b", 2), row("c", 1)])))).toContainEqual(row("a", 9));
  });

  it("keeps a new year, and both sides of the activity list", () => {
    const mine = { ...base, audit: [{ at: "2", message: "mine" }, ...base.audit] };
    const theirs = { years: { ...base.years, 2027: { usaItems: [] } }, audit: [{ at: "3", message: "theirs" }, ...base.audit] };
    const out = mergeLedger(base, mine, theirs);
    expect(Object.keys(out.years)).toEqual(["2026", "2027"]);
    expect(out.audit.map((a) => a.message)).toEqual(["mine", "theirs", "start"]);
  });
});

describe("plain lists, such as the homes that choose their investments", () => {
  it("keeps a removal from each side", () => {
    expect(mergeLedger({ list: ["US", "IN", "AE"] }, { list: ["IN", "AE"] }, { list: ["US", "AE"] })).toEqual({ list: ["AE"] });
  });
  it("keeps an addition from each side, once", () => {
    expect(mergeLedger({ list: ["US"] }, { list: ["US", "IN"] }, { list: ["US", "AE", "IN"] })).toEqual({ list: ["US", "AE", "IN"] });
  });
  it("never brings back what this side removed", () => {
    expect(mergeLedger({ list: ["US", "IN"] }, { list: ["IN"] }, { list: ["US", "IN", "AE"] })).toEqual({ list: ["IN", "AE"] });
  });
});

describe("many random changes on two devices", () => {
  const random = (n) => Math.floor(Math.random() * n);

  it("loses nothing and invents nothing, 1,000 times", () => {
    for (let round = 0; round < 1000; round++) {
      const start = Array.from({ length: random(12) }, (_, i) => row(`s${i}`, random(100)));
      const base = book(start);
      const change = (who) => {
        const now = [];
        const did = {};
        for (const r of start) {
          const kind = random(4);
          did[r.id] = ["same", "same", "edit", "gone"][kind];
          if (kind === 2) now.push({ ...r, amount: 1000 + random(1000) + (who === "mine" ? 0 : 5000) });
          else if (kind !== 3) now.push({ ...r });
        }
        for (let i = random(4); i > 0; i--) now.push(row(`${who}${i}`, random(100)));
        return { now, did };
      };
      const [mine, theirs] = [change("mine"), change("theirs")];
      const out = rows(mergeLedger(base, book(mine.now), book(theirs.now)));
      const find = (list, id) => list.find((r) => r.id === id);
      expect(new Set(out.map((r) => r.id)).size).toBe(out.length);
      const want = [...mine.now, ...theirs.now].filter((r) => !find(start, r.id));
      for (const r of start) {
        const [m, t] = [mine.did[r.id], theirs.did[r.id]];
        if (m === "edit") want.push(find(mine.now, r.id));
        else if (t === "edit") want.push(find(theirs.now, r.id));
        else if (m !== "gone" && t !== "gone") want.push(r);
      }
      const sorted = (list) => [...list].sort((a, b) => (a.id < b.id ? -1 : 1));
      expect(sorted(out)).toEqual(sorted(want));
    }
  });
});
