import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = path.dirname(fileURLToPath(import.meta.url));
const mainJs = fs.readFileSync(path.join(here, "../src/main.js"), "utf8");
const pageJs = fs.readFileSync(path.join(here, "../src/reports/page.js"), "utf8");

describe("viewer backup gating", () => {
  it("offers Export everything and Import only to people who can edit", () => {
    expect(mainJs).toMatch(/mountReports\(root, \{[\s\S]*?canEdit: !viewer\(\)/);
    for (const action of ["backup", "restore"]) expect(pageJs).toMatch(new RegExp(`canEdit \\? [^?]*"${action}"`));
  });

  it("rejects exportBackup and importBackup when viewer()", () => {
    expect(mainJs).toMatch(
      /function exportBackup\(\)\s*\{[\s\S]*?if \(viewer\(\)\) return toast\("Viewers can’t save a backup"\)/
    );
    expect(mainJs).toMatch(
      /function importBackup\(file\)\s*\{[\s\S]*?if \(viewer\(\)\) return toast\("Viewers can’t restore a backup"\)/
    );
  });
});
