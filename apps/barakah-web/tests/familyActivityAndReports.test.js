import { describe, expect, it } from "vitest";
import { stampAudit } from "../lib/ledgerStore.js";
import { buildCsvExport, buildExportTables } from "../src/exportFormats.js";
import { categoryBreakdown } from "../src/insights.js";
import { normalizeState, pushAudit } from "../src/model.js";
import { buildPdfHtml } from "../src/pdfReport.js";
import { buildShareText } from "../src/report.js";

const line = (id, amount, category) => ({ id, label: `Line ${id}`, amount, category });
const state = () => normalizeState({
  years: { 2026: { id: "2026", summary: { fxRate: 90 }, items: [line("a", 1, "custom-a"), line("b", 2, "custom-b"), line("c", 3, "other"), line("d", 4, "custom-bowling")], usaItems: [line("e", 5, "custom-bowling")], more: { AE: { expense: [line("f", 6, "custom-bowling")] } } } },
  homes: ["US", "IN", "AE"],
  customCategories: { expense: [{ id: "custom-bowling", label: "Bowling", color: "#112233", icon: "x" }] },
});

describe("Activity", () => {
  it("keeps the newest 200 changes, not the oldest", () => {
    const s = state();
    for (let i = 0; i < 200; i += 1) pushAudit(s, `old ${i}`);
    s.audit = [{ id: "newest", at: new Date().toISOString(), message: "Newest" }, ...s.audit];
    const { audit } = normalizeState(s);
    expect(audit).toHaveLength(200);
    expect(audit[0].message).toBe("Newest");
    expect(audit.at(-1).message).toBe("old 1");
  });

  const at = "2026-05-01T10:00:00.000Z";
  const daily = "Daily brought USA 2026 up to date";
  const editor = { id: "m-ed", name: "Maryam", role: "editor" };
  const entry = (id, message) => ({ id, at, message });
  it("has one line for an editor's busy day in Daily", () => {
    let saved = { audit: [{ ...entry("z", "Added rent"), by: "Sam", role: "owner", member: "m-own" }] };
    // The device drops its own last line, as the owner's does.
    for (let i = 0; i < 4; i += 1) saved = stampAudit(saved, { audit: [entry(`d${i}`, daily), ...saved.audit.filter((e) => e.message !== daily)] }, editor);
    expect(saved.audit.map((e) => [e.id, e.by])).toEqual([["d3", "Maryam"], ["z", "Sam"]]);
  });
  it("never lets an editor take away anything else, or anyone else's line", () => {
    const theirs = { ...entry("t", daily), by: "Sam", role: "owner", member: "m-own" };
    const mine = { ...entry("m", "Deleted rent"), by: "Maryam", role: "editor", member: "m-ed" };
    expect(stampAudit({ audit: [theirs] }, { audit: [entry("n", daily)] }, editor).audit.map((e) => e.id)).toEqual(["n", "t"]);
    expect(stampAudit({ audit: [mine] }, { audit: [entry("n", "Deleted rent")] }, editor).audit.map((e) => e.id)).toEqual(["n", "m"]);
    const older = { ...entry("o", daily), by: "Maryam", role: "editor", member: "m-ed" };
    expect(stampAudit({ audit: [mine, older] }, { audit: [entry("n", daily)] }, editor).audit.map((e) => e.id)).toEqual(["n", "m", "o"]);
    expect(stampAudit({ audit: [older] }, { audit: [] }, editor).audit.map((e) => e.id)).toEqual(["o"]);
  });
});

describe("categories in reports", () => {
  it("adds up categories that no longer exist into one Other, and loses nothing", () => {
    const s = state();
    const rows = categoryBreakdown(s.years[2026], "IN", s.customCategories);
    expect(rows.map((r) => [r.meta.label, r.amount])).toEqual([["Other", 6], ["Bowling", 4]]);
    const csv = buildCsvExport(s, "2026");
    expect(csv).toContain("Bowling");
    for (const table of buildExportTables(s, "2026").others) expect(table.categories.filter(([name]) => name === "Other").length).toBeLessThanOrEqual(1);
    expect(buildShareText(s, "2026")).toContain("Bowling:");
  });
  it("names a household's own category in every list of the PDF", () => {
    const html = buildPdfHtml(state(), "2026");
    expect(html).not.toMatch(/<td>Line [def]<\/td><td>Other/);
    for (const id of ["d", "e", "f"]) expect(html).toMatch(new RegExp(`<td>Line ${id}</td><td>Bowling</td>`));
  });
});
