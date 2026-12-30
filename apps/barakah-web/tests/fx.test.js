import { describe, expect, it } from "vitest";
import { defaultFxForYear, fxAnchorDateForYear } from "../src/fx.js";

describe("fx helpers", () => {
  it("builds Nov-15 anchors", () => {
    expect(fxAnchorDateForYear(2026)).toBe("2026-11-15");
    expect(() => fxAnchorDateForYear("nope")).toThrow(/year/);
  });

  it("returns known defaults and fallback", () => {
    expect(defaultFxForYear(2024)).toBe(84.43);
    expect(defaultFxForYear(2099)).toBe(90);
  });
});
