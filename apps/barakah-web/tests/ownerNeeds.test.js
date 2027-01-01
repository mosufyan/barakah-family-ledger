import { describe, expect, it } from "vitest";
import { needsOwner } from "../src/settings/pages.js";

describe("what the household owner should look at", () => {
  it("never asks them to lift a pause only the Barakah admin can lift", () => {
    const list = needsOwner({ lockdown: "Maintenance", requests: 1 });
    expect(list.map((x) => x.title)).toEqual(["1 person asks to join"]);
    expect(list.some((x) => /is on/.test(x.title) || x.page === "safety")).toBe(false);
  });
});
