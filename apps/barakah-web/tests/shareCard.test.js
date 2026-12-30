import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { drawShareCard } from "../src/report.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const main = readFileSync(join(root, "src/main.js"), "utf8");
const css = readFileSync(join(root, "src/style.css"), "utf8");

const sampleState = {
  activeYear: "2025",
  years: {
    2024: {
      label: "2024",
      summary: {
        fxRate: 83,
        usaExpenses: 1000,
        zakatUsd: 100,
        usaSavingsWithoutIndiaZakat: 500,
        indiaSavings: 20000,
        indiaInvestInr: 10000,
        indiaInvestUsd: 120,
        usaInvest: 200,
      },
      items: [
        { id: "1", label: "Groceries", amount: 2000, category: "food" },
        { id: "2", label: "Rent", amount: 40000, category: "housing" },
      ],
      income: [{ id: "i1", label: "Salary", amount: 100000 }],
    },
    2025: {
      label: "2025",
      summary: {
        fxRate: 84,
        usaExpenses: 1200,
        zakatUsd: 120,
        usaSavingsWithoutIndiaZakat: 600,
        indiaSavings: 25000,
        indiaInvestInr: 12000,
        indiaInvestUsd: 140,
        usaInvest: 250,
      },
      items: [
        { id: "3", label: "School", amount: 15000, category: "education" },
        { id: "4", label: "Utilities", amount: 5000, category: "utilities" },
        { id: "5", label: "Travel", amount: 8000, category: "travel" },
      ],
      income: [{ id: "i2", label: "Salary", amount: 120000 }],
    },
  },
  indiaFixed: [],
  usaFixed: [],
};

function mockCanvas() {
  const canvas = {
    width: 0,
    height: 0,
    getContext() {
      const noop = () => {};
      return {
        fillStyle: "",
        font: "",
        createLinearGradient: () => ({ addColorStop: noop }),
        scale: noop,
        fillRect: noop,
        beginPath: noop,
        arc: noop,
        arcTo: noop,
        moveTo: noop,
        closePath: noop,
        fill: noop,
        fillText: noop,
        measureText: (text) => ({ width: String(text).length * 8 }),
        drawImage: noop,
      };
    },
  };
  return canvas;
}

describe("share photo cards", () => {
  const prevDocument = globalThis.document;

  beforeEach(() => {
    globalThis.document = {
      createElement: (tag) => {
        if (tag !== "canvas") throw new Error(`unexpected ${tag}`);
        return mockCanvas();
      },
    };
  });

  afterEach(() => {
    globalThis.document = prevDocument;
  });

  it("draws both photo cards at double resolution so phone screenshots stay sharp", () => {
    const summary = mockCanvas();
    const full = mockCanvas();
    drawShareCard(summary, sampleState, "2025", "summary", "USD");
    drawShareCard(full, sampleState, "2025", "full", "USD");
    expect(summary.width).toBe(2160);
    expect(full.width).toBe(2160);
  });

  it("full card crops empty space instead of a fixed 1920 canvas", () => {
    const canvas = mockCanvas();
    drawShareCard(canvas, sampleState, "2025", "full", "USD");
    expect(canvas.width).toBe(2160);
    // Packed with real sections (≥ A4 worth) and cropped — not a fixed empty 1920 slab.
    expect(canvas.height).toBeGreaterThan(2960);
    expect(canvas.height).toBeLessThan(5200);
  });

  it("summary card keeps a compact share height", () => {
    const canvas = mockCanvas();
    drawShareCard(canvas, sampleState, "2025", "summary", "INR");
    expect(canvas.height).toBeGreaterThanOrEqual(2200);
    expect(canvas.height).toBeLessThanOrEqual(2800);
  });

  it("previews and downloads photo cards as PNG after the fonts are ready", () => {
    expect(main).toMatch(/document\.fonts\.ready/);
    expect(main).toMatch(/toBlob\(res,\s*"image\/png"\)/);
    expect(main).toMatch(/\.png`/);
    expect(main).not.toMatch(/toBlob\(res,\s*"image\/jpeg",\s*0\.92\)/);
  });

  it("shows the photo preview large enough to read, with room to scroll", () => {
    expect(css).toMatch(/\.export-preview-img\s*\{[^}]*width:\s*min\(720px,\s*180%\)/);
    expect(css).toMatch(/\.export-photo-frame-wrap\s*\{[^}]*overflow-x:\s*auto/);
  });
});
