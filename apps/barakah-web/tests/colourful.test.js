import { describe, expect, it } from "vitest";
import { colourful } from "../src/daily/icons.js";

describe("badge colours", () => {
  it("turn the old greys into colour", () => expect(colourful("#7a868c")).toBe("#6B7FA8"));
  it("keep a real colour", () => expect(colourful("#E0664C")).toBe("#E0664C"));
  it("never pass anything but a hex colour into the page", () => {
    for (const bad of ["red;background-image:url(https://example.test/x)", "", null, "url(x)", "#12345678;x:y"]) expect(colourful(bad)).toBe("#6B7FA8");
  });
});

describe("badge colours under a white symbol", () => {
  it("darken gold and mint to 3:1 or more", () => {
    expect(colourful("#DDA033")).toBe("#A97418");
    expect(colourful("#2fb79a")).toBe("#1F8F78");
  });
});
