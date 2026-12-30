import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ACCESS_CHALLENGE_GLOBAL,
  ACCESS_CHALLENGE_LIMIT,
} from "../api/access-request/challenge.js";

describe("access-request challenge policy", () => {
  it("caps per-visitor and global challenge minting", () => {
    expect(ACCESS_CHALLENGE_LIMIT.max).toBeLessThanOrEqual(5);
    expect(ACCESS_CHALLENGE_GLOBAL.max).toBeLessThanOrEqual(100);
    const src = readFileSync(
      new URL("../api/access-request/challenge.js", import.meta.url),
      "utf8"
    );
    expect(src).toContain("takeGlobalToken");
    expect(src).toContain("takeToken");
  });
});
