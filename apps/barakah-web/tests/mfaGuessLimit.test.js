import { describe, expect, it } from "vitest";
import { POST as verifyMfa } from "../api/auth/mfa/verify.js";
import { createMfaChallenge, hashPassword, newId } from "../lib/auth.js";
import { sql } from "../lib/db.js";
import { generateTotpSecret } from "../lib/totp.js";

function attempt(mfaToken, n) {
  return verifyMfa(
    new Request("http://localhost/api/auth/mfa/verify", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost",
        host: "localhost",
        "x-real-ip": `10.0.0.${n}`,
      },
      body: JSON.stringify({ mfaToken, code: "not-a-code" }),
    })
  );
}

describe("authenticator guess limit", () => {
  it("stops guessing even when every guess uses a new sign-in and address", async () => {
    const id = newId();
    await sql(
      `insert into household_members (id, email, name, password_hash, role, auth_provider, totp_secret, totp_enabled_at)
       values ($1, $2, 'Test', $3, 'viewer', 'password', $4, now())`,
      [id, `${id}@example.test`, hashPassword("long-test-password"), generateTotpSecret()]
    );

    const statuses = [];
    for (let n = 1; n <= 21; n += 1) {
      const { mfaToken } = await createMfaChallenge(id);
      statuses.push((await attempt(mfaToken, n)).status);
    }

    expect(new Set(statuses.slice(0, 20))).toEqual(new Set([401]));
    expect(statuses[20]).toBe(429);
  });
});
