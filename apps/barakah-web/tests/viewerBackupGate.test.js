import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = path.dirname(fileURLToPath(import.meta.url));
const mainJs = fs.readFileSync(path.join(here, "../src/main.js"), "utf8");

describe("viewer backup gating", () => {
  it("disables Download backup in the settings markup when viewer()", () => {
    expect(mainJs).toMatch(
      /data-action="backup"[^>]\$\{viewer\(\)\s*\?\s*"disabled"\s*:\s*""\}/
    );
  });

  it("marks Restore backup as disabled for viewers, not only the hidden input", () => {
    expect(mainJs).toMatch(/pill-file\$\{viewer\(\)\s*\?\s*" is-disabled"/);
    expect(mainJs).toMatch(/data-action="restore"[^>]*\$\{viewer\(\)\s*\?\s*"disabled"/);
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
