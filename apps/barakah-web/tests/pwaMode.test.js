import { describe, expect, it } from "vitest";
import { isInstalledPwa } from "../src/pwaMode.js";

describe("isInstalledPwa", () => {
  it("detects display-mode standalone", () => {
    const win = {
      matchMedia: (q) => ({ matches: String(q).includes("standalone") }),
      navigator: {},
    };
    expect(isInstalledPwa(win)).toBe(true);
  });

  it("detects iOS navigator.standalone", () => {
    const win = {
      matchMedia: () => ({ matches: false }),
      navigator: { standalone: true },
    };
    expect(isInstalledPwa(win)).toBe(true);
  });

  it("is false in a normal browser tab", () => {
    const win = {
      matchMedia: () => ({ matches: false }),
      navigator: { standalone: false },
    };
    expect(isInstalledPwa(win)).toBe(false);
  });
});
