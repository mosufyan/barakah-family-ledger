import { describe, expect, it } from "vitest";
import { GET as googleStart } from "../api/auth/google/start.js";
import { GET as appleStart } from "../api/auth/apple/start.js";

describe("OAuth providers disabled", () => {
  it("returns 503 for Google and Apple start", async () => {
    const g = await googleStart();
    const a = await appleStart();
    expect(g.status).toBe(503);
    expect(a.status).toBe(503);
    const gBody = await g.json();
    expect(gBody.ok).toBe(false);
  });
});
