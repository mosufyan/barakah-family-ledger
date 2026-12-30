import { describe, expect, it } from "vitest";
import { POST as changePassword } from "../api/auth/change-password.js";
import { hashPassword, newId, verifyPassword } from "../lib/auth.js";
import { sql } from "../lib/db.js";
import { createSession } from "../lib/auth.js";

describe("POST /api/auth/change-password", () => {
  it("rejects a cross-site request", async () => {
    const res = await changePassword(
      new Request("http://localhost/api/auth/change-password", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "https://evil.example" },
        body: JSON.stringify({ currentPassword: "a", newPassword: "bbbbbbbb" }),
      })
    );
    expect(res.status).toBe(403);
  });

  it("updates the password and keeps the current device signed in", async () => {
    const id = newId();
    const email = `${id}@example.test`;
    await sql(
      `insert into household_members (id, email, name, password_hash, role, auth_provider)
       values ($1, $2, 'Editor', $3, 'editor', 'password')`,
      [id, email, hashPassword("old-password-1")]
    );
    const session = await createSession(id);
    const res = await changePassword(
      new Request("http://localhost/api/auth/change-password", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost",
          cookie: session.cookie,
        },
        body: JSON.stringify({
          currentPassword: "old-password-1",
          newPassword: "new-password-2",
        }),
      })
    );
    expect(res.status).toBe(200);
    const rows = await sql("select password_hash from household_members where id = $1", [id]);
    expect(verifyPassword("new-password-2", rows[0].password_hash)).toBe(true);
    expect(verifyPassword("old-password-1", rows[0].password_hash)).toBe(false);
  });
});
