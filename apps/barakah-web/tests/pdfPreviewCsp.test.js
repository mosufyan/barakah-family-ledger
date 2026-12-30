import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyPdfDocumentStyles,
  buildPdfDocument,
  buildPdfHtml,
  cssForFramePreview,
  serializePdfHtml,
} from "../src/pdfReport.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const main = readFileSync(join(root, "src/main.js"), "utf8");

const sampleState = {
  activeYear: "2025",
  years: {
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
      items: [],
      income: [],
    },
  },
  indiaFixed: [],
  usaFixed: [],
};

describe("PDF preview under parent CSP", () => {
  it("can serialize markup without an inline <style> block for iframe mounts", () => {
    const doc = buildPdfDocument(sampleState, {
      theme: "light",
      sections: { cover: true },
    });
    const bare = serializePdfHtml(doc, { includeStyle: false });
    expect(bare).not.toMatch(/<style[\s>]/i);
    expect(bare).toContain("cover");
    expect(doc.css).toMatch(/\.cover\s*\{/);
    expect(doc.css).toContain("#fbf8f1");
  });

  it("keeps a styled standalone HTML build for non-iframe use", () => {
    const html = buildPdfHtml(sampleState, { sections: { cover: true } });
    expect(html).toMatch(/<style>[\s\S]*\.cover[\s\S]*<\/style>/);
  });

  it("strips @page rules for frame preview CSS", () => {
    const doc = buildPdfDocument(sampleState, { theme: "light" });
    expect(doc.css).toMatch(/@page/);
    expect(cssForFramePreview(doc.css)).not.toMatch(/@page/);
    expect(cssForFramePreview(doc.css)).toMatch(/\.cover/);
  });

  it("applies PDF CSS through adoptedStyleSheets (CSSOM)", async () => {
    const doc = buildPdfDocument(sampleState, { theme: "light" });
    const fakeWin = {
      CSSStyleSheet: class {
        constructor() {
          this.text = "";
        }
        replaceSync(css) {
          this.text = css;
        }
      },
      setTimeout: (fn) => fn(),
    };
    const target = {
      defaultView: fakeWin,
      adoptedStyleSheets: [],
      head: { appendChild() {} },
      querySelector() {
        return null;
      },
      createElement() {
        return {};
      },
    };
    await expect(applyPdfDocumentStyles(target, doc.css)).resolves.toBe(true);
    expect(target.adoptedStyleSheets).toHaveLength(1);
    expect(target.adoptedStyleSheets[0].text).toContain(".cover");
  });

  it("falls back to a blob stylesheet link when constructed sheets fail", async () => {
    const doc = buildPdfDocument(sampleState, { theme: "light" });
    const created = [];
    const fakeWin = {
      CSSStyleSheet: class {
        replaceSync() {
          throw new Error("constructed sheets unavailable");
        }
      },
      setTimeout: (fn) => {
        fn();
        return 0;
      },
    };
    const target = {
      defaultView: fakeWin,
      adoptedStyleSheets: [],
      head: {
        appendChild(node) {
          created.push(node);
        },
      },
      querySelector() {
        return null;
      },
      createElement(tag) {
        const el = {
          tagName: tag,
          rel: "",
          href: "",
          dataset: {},
          addEventListener(type, fn) {
            if (type === "load") queueMicrotask(fn);
          },
        };
        return el;
      },
    };
    // jsdom/node may lack Blob/URL — polyfill minimally for the test.
    const hadBlob = typeof Blob !== "undefined";
    const hadURL = typeof URL !== "undefined" && typeof URL.createObjectURL === "function";
    if (!hadBlob) {
      globalThis.Blob = class {
        constructor(parts) {
          this.parts = parts;
        }
      };
    }
    if (!hadURL) {
      globalThis.URL = {
        createObjectURL: () => "blob:mock-pdf-css",
        revokeObjectURL() {},
      };
    }
    try {
      await expect(applyPdfDocumentStyles(target, doc.css)).resolves.toBe(true);
      expect(created).toHaveLength(1);
      expect(created[0].rel).toBe("stylesheet");
      expect(created[0].href).toMatch(/^blob:/);
    } finally {
      if (!hadBlob) delete globalThis.Blob;
      if (!hadURL) delete globalThis.URL;
    }
  });

  it("mounts the export preview iframe with same-origin sandbox + CSSOM loader", () => {
    expect(main).toMatch(
      /sandbox=["']allow-same-origin["'][^>]*data-pdf-frame|data-pdf-frame[^>]*sandbox=["']allow-same-origin["']/
    );
    expect(main).toMatch(/loadPdfDocumentIntoFrame\s*\(/);
    expect(main).toMatch(
      /refreshPdfPreview[\s\S]*loadPdfDocumentIntoFrame[\s\S]*readExportPdfOpts/
    );
  });

  it("tags each iframe mount and only styles that document", () => {
    const src = readFileSync(join(root, "src/pdfReport.js"), "utf8");
    expect(src).toMatch(/data-pdf-mount/);
    expect(src).toMatch(/getAttribute\(\s*["']data-pdf-mount["']\s*\)\s*!==\s*mountId/);
    const tagged = serializePdfHtml(
      buildPdfDocument(sampleState, { sections: { cover: true } }),
      { includeStyle: false, mountId: "mtest1" }
    );
    expect(tagged).toContain('data-pdf-mount="mtest1"');
  });
});
