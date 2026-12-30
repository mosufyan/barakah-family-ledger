import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { inflate, pageAsCsv, readWorkbook, utf8 } from "../src/readWorkbook.js";
import { makeWorkbook } from "../src/workbook.js";
import { bringYears, dataPage, importPlan, readData, wholeData, yearData } from "../src/barakahData.js";
import { normalizeState } from "../src/model.js";

/** A zip whose files are squeezed, the way Excel and Numbers save. */
function squeezedZip(files) {
  const parts = [];
  const index = [];
  let at = 0;
  const u16 = (n) => [n & 255, (n >> 8) & 255];
  const u32 = (n) => [...u16(n & 0xffff), ...u16(n >>> 16)];
  for (const [name, text] of files) {
    const raw = Buffer.from(text);
    const packed = deflateRawSync(raw);
    const path = Buffer.from(name);
    const facts = [...u16(20), ...u16(0), ...u16(8), ...u16(0), ...u16(0x21), ...u32(0), ...u32(packed.length), ...u32(raw.length), ...u16(path.length), ...u16(0)];
    const head = Buffer.from([...u32(0x04034b50), ...facts]);
    index.push(Buffer.from([...u32(0x02014b50), ...u16(20), ...facts, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(at)]), path);
    parts.push(head, path, packed);
    at += head.length + path.length + packed.length;
  }
  const size = index.reduce((sum, b) => sum + b.length, 0);
  return new Uint8Array(Buffer.concat([...parts, ...index, Buffer.from([...u32(0x06054b50), 0, 0, 0, 0, ...u16(files.length), ...u16(files.length), ...u32(size), ...u32(at), 0, 0])]));
}

describe("inflate", () => {
  it("unpacks what zlib packs, at every kind of block", () => {
    const words = Buffer.from("Barakah ".repeat(4000) + "₹42,74,549.77 " + "abcdefghij".repeat(50));
    const noise = Buffer.from(Array.from({ length: 70_000 }, (_, i) => (i * 7919 + (i >> 3)) & 255));
    for (const sample of [words, noise, Buffer.alloc(0), Buffer.from("a")]) {
      for (const level of [0, 1, 9]) expect(Buffer.from(inflate(deflateRawSync(sample, { level })))).toEqual(sample);
    }
  });

  it("stops at its limit instead of filling memory", () => {
    const big = deflateRawSync(Buffer.alloc(200_000));
    expect(() => inflate(big, 0, 50_000)).toThrow(/more than Barakah can open/);
  });

  it("says a broken stream is damaged or cut short", () => {
    const good = deflateRawSync(Buffer.from("hello there ".repeat(200)));
    expect(() => inflate(good.subarray(0, good.length - 5))).toThrow(/cut short|damaged/);
    expect(() => inflate(Uint8Array.from([0x07]))).toThrow(/damaged|cut short/);
  });
});

describe("readWorkbook", () => {
  it("reads back every page Barakah writes, numbers as numbers", () => {
    const pages = [["Summary", [["Field", "Value ($)"], ["Income", 1200.5], ["Note", 'A "quoted", line\nand more & <tags>']]], ["For import", [["Date", "Amount"], ["2026-12-01", -42]]]];
    expect(readWorkbook(makeWorkbook(pages))).toEqual(pages);
  });

  it("reads files that Excel saves: squeezed, shared words, rich text and gaps", () => {
    const sheet = `<worksheet xmlns="x"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="3"><c r="B3"><v>12.5</v></c><c r="C3" t="b"><v>1</v></c><c r="D3" t="str"><v>formula &amp; result</v></c></row></sheetData></worksheet>`;
    const file = squeezedZip([
      ["xl/workbook.xml", `<workbook xmlns:r="r"><sheets><sheet name="Spent &amp; saved" sheetId="7" r:id="rId9"/></sheets></workbook>`],
      ["xl/_rels/workbook.xml.rels", `<Relationships><Relationship Id="rId9" Type="t" Target="/xl/worksheets/s.xml"/></Relationships>`],
      ["xl/sharedStrings.xml", `<sst><si><t>Date</t></si><si><r><t>Am</t></r><r><t xml:space="preserve">ount</t></r><rPh><t>x</t></rPh></si></sst>`],
      ["xl/worksheets/s.xml", sheet],
    ]);
    expect(readWorkbook(file)).toEqual([["Spent & saved", [["Date", "", "Amount"], [], ["", 12.5, "TRUE", "formula & result"]]]]);
  });

  it("refuses what is not a workbook, in words a person understands", () => {
    expect(() => readWorkbook(new TextEncoder().encode("date,amount\n2026-01-01,4"))).toThrow(/not an Excel file/);
    expect(() => readWorkbook(squeezedZip([["word/document.xml", "<w/>"]]))).toThrow(/not an Excel workbook/);
  });

  it("turns a page into CSV that keeps commas, quotes and new lines", () => {
    expect(pageAsCsv([["a,b", 'say "hi"', 3], ["line\nbreak"]])).toBe('"a,b","say ""hi""",3\n"line\nbreak"');
  });

  it("decodes UTF-8 by itself when there is no TextDecoder, as on the iPhone", () => {
    const saved = globalThis.TextDecoder;
    try {
      globalThis.TextDecoder = undefined;
      expect(utf8(new TextEncoder().encode("₹ Barakah بركة 😀"))).toBe("₹ Barakah بركة 😀");
    } finally {
      globalThis.TextDecoder = saved;
    }
  });
});

describe("Barakah data page", () => {
  const state = normalizeState({});
  state.years["2026"].items = [{ id: "a1", label: "Groceries", amount: 4200, note: "x".repeat(70_000) }];

  it("brings a whole Barakah file back exactly, even when it spans many cells", () => {
    const daily = { entries: [{ id: "e1", date: "2026-12-01", amount: 5 }], wallets: [{ id: "w1" }] };
    const page = wholeData({ ...state, ownerPassHash: "secret-hash" }, daily);
    expect(page[1].length).toBeGreaterThan(3);
    const back = readData(readWorkbook(makeWorkbook([["Summary", [["a"]]], page])));
    expect(back.kind).toBe("whole");
    expect(back.daily).toEqual(daily);
    expect(back.ledger.years["2026"].items[0].label).toBe("Groceries");
    expect(JSON.stringify(page)).not.toContain("secret-hash");
  });

  it("says plainly when the page was changed or comes from elsewhere", () => {
    const [name, rows] = yearData(state, "2026");
    expect(() => readData([[name, [rows[0], ["{not json"]]]])).toThrow(/was changed/);
    expect(() => readData([dataPage({ kind: "other", ledger: {} })])).toThrow(/not made by Barakah/);
    expect(readData([["Summary", []]])).toBeNull();
  });

  it("adds new years, and replaces one that is here only when asked", () => {
    const data = readData([yearData(state, "2026")]);
    const mine = normalizeState({});
    mine.years["2026"].items = [{ id: "z", label: "Mine", amount: 1 }];
    expect(importPlan(mine, data).years).toEqual([expect.objectContaining({ id: "2026", here: true })]);
    const kept = bringYears(mine, data, { years: ["2026"], replace: false });
    expect(kept.kept).toEqual(["2026"]);
    expect(kept.state.years["2026"].items[0].label).toBe("Mine");
    const replaced = bringYears(mine, data, { years: ["2026"], replace: true });
    expect(replaced.replaced).toEqual(["2026"]);
    expect(replaced.state.years["2026"].items[0].label).toBe("Groceries");
    expect(mine.years["2026"].items[0].label).toBe("Mine");
  });
});
