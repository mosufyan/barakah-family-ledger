import { describe, expect, it } from "vitest";
import { spreadSecrets } from "../lib/loadSecrets.js";

describe("the Cloud Run secret bundle", () => {
  it("spreads each secret into the environment and removes the bundle", () => {
    const env = { BARAKAH_SECRETS: JSON.stringify({ DATABASE_URL: "postgres://x", TOTP_ENCRYPTION_KEY: "ab" }) };
    expect(spreadSecrets(env).sort()).toEqual(["DATABASE_URL", "TOTP_ENCRYPTION_KEY"]);
    expect(env).toEqual({ DATABASE_URL: "postgres://x", TOTP_ENCRYPTION_KEY: "ab" });
  });

  it("never overrides a value set directly, and skips odd names and empty values", () => {
    const env = {
      APP_ORIGIN: "https://barakah.mohammedsufyan.com",
      BARAKAH_SECRETS: JSON.stringify({ APP_ORIGIN: "https://evil.example", "lower": "x", NODE_OPTIONS: 1, EMPTY: "" }),
    };
    expect(spreadSecrets(env)).toEqual([]);
    expect(env).toEqual({ APP_ORIGIN: "https://barakah.mohammedsufyan.com" });
  });

  it("refuses a bundle that isn't a JSON object", () => {
    expect(() => spreadSecrets({ BARAKAH_SECRETS: "not json" })).toThrow(/valid JSON/);
    expect(() => spreadSecrets({ BARAKAH_SECRETS: "[1]" })).toThrow(/JSON object/);
  });

  it("does nothing without a bundle", () => {
    const env = { A: "1" };
    expect(spreadSecrets(env)).toEqual([]);
    expect(env).toEqual({ A: "1" });
  });
});
