import { afterEach, describe, expect, it } from "vitest";
import { ownerMfaSetupRequired, publicMember, requireMember } from "../lib/auth.js";
import { hashPassword, newId } from "../lib/auth.js";
import { sql } from "../lib/db.js";
import { createSession } from "../lib/auth.js";

describe("owner MFA gate", () => {
  const prevApp = process.env.CURSOR_APP_ID;
  const prevNode = process.env.NODE_ENV;

  afterEach(() => {
    if (prevApp == null) delete process.env.CURSOR_APP_ID;
    else process.env.CURSOR_APP_ID = prevApp;
    if (prevNode == null) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNode;
  });

  it("is required for a hosted owner without an authenticator", () => {
    process.env.CURSOR_APP_ID = "app_live";
    expect(ownerMfaSetupRequired({ role: "owner" })).toBe(true);
    expect(ownerMfaSetupRequired({ role: "editor" })).toBe(false);
    expect(
      ownerMfaSetupRequired({
        role: "owner",
        totp_secret: "SECRET",
        totp_enabled_at: "2026-01-01T00:00:00.000Z",
      })
    ).toBe(false);
    expect(publicMember({ id: "1", email: "o@example.test", role: "owner" }).mfaSetupRequired).toBe(
      true
    );
  });

  it("blocks ledger access until the hosted owner finishes setup", async () => {
    process.env.CURSOR_APP_ID = "app_live";
    const id = newId();
    await sql(
      `insert into household_members (id, email, name, password_hash, role, auth_provider)
       values ($1, $2, 'Owner', $3, 'owner', 'password')`,
      [id, `${id}@example.test`, hashPassword("long-test-password")]
    );
    const session = await createSession(id);
    const blocked = await requireMember(
      new Request("https://old-address.example.test/api/ledger", {
        headers: { cookie: session.cookie },
      })
    );
    expect(blocked.error?.status).toBe(403);
    const allowed = await requireMember(
      new Request("https://old-address.example.test/api/auth/mfa/setup", {
        headers: { cookie: session.cookie },
      }),
      { allowOwnerMfaSetup: true }
    );
    expect(allowed.member?.id).toBe(id);
  });
});
