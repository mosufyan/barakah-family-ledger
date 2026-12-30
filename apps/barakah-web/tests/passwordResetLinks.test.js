import { describe, expect, it } from "vitest";
import { consumePasswordReset, createPasswordReset, findOpenPasswordReset, hashPassword, newId } from "../lib/auth.js";
import { sql } from "../lib/db.js";
import { createHousehold } from "../lib/households.js";

// Each person here is in a household of their own, so the requests find their household themselves.
globalThis.ownHouseholds = true;

async function member() {
  const household = await createHousehold({ name: "Made-up household" });
  const id = newId();
  await sql(
    `insert into household_members (id, email, name, password_hash, role, household_id) values ($1, $2, 'Made-up', $3, 'owner', $4)`,
    [id, `${id}@example.test`, hashPassword("made-up-password-1"), household.id ?? household]
  );
  return id;
}

describe("password reset links", () => {
  it("asking again does not cancel the link already sent, so a stranger cannot keep cancelling it", async () => {
    const id = await member();
    const first = await createPasswordReset(id);
    const second = await createPasswordReset(id);
    expect(await findOpenPasswordReset(first.token)).toBeTruthy();
    expect(await findOpenPasswordReset(second.token)).toBeTruthy();
  });

  it("using one link ends every other link for that person", async () => {
    const id = await member();
    const first = await createPasswordReset(id);
    const second = await createPasswordReset(id);
    expect(await consumePasswordReset(second.token, "another-made-up-password-2")).toBeTruthy();
    expect(await findOpenPasswordReset(first.token)).toBeNull();
    expect(await consumePasswordReset(first.token, "a-third-made-up-password-3")).toBeNull();
  });
});
