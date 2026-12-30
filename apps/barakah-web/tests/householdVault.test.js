import { describe, expect, it } from "vitest";
import { open, recoveryPair, seal } from "../lib/dataCrypto.js";
import { sql, withHousehold } from "../lib/db.js";
import { createHousehold, FOUNDING, placeFor } from "../lib/households.js";
import { makeRecovery, opened, protectAll, recoveryKey, sealed } from "../lib/vault.js";

// These tests choose their household themselves.
globalThis.ownHouseholds = true;

describe("encryption per household", () => {
  it("cannot open one household's record as another's", async () => {
    const two = await createHousehold({ name: "Made-up two" });
    const three = await createHousehold({ name: "Made-up three" });
    const stored = await withHousehold(two, () => sealed("ledger", { made: "up" }));
    expect(await withHousehold(two, async () => opened("ledger", stored))).toEqual({ made: "up" });
    await expect(withHousehold(three, async () => opened("ledger", stored))).rejects.toThrow();
    await expect(withHousehold(FOUNDING, async () => opened("ledger", stored))).rejects.toThrow();
  });

  it("refuses to seal or open outside a household", async () => {
    await expect(sealed("ledger", {})).rejects.toThrow(/household/);
    expect(() => opened("ledger", {})).toThrow(/household/);
  });

  it("gives each household its own recovery key, which opens nothing of another", async () => {
    const two = await createHousehold({ name: "Made-up two" });
    const three = await createHousehold({ name: "Made-up three" });
    const codeTwo = await withHousehold(two, () => makeRecovery(null));
    const codeThree = await withHousehold(three, () => makeRecovery(null));
    const keyTwo = await withHousehold(two, () => recoveryKey());
    const keyThree = await withHousehold(three, () => recoveryKey());
    expect(keyTwo.id).toBe(recoveryPair(codeTwo).id);
    expect(keyThree.id).toBe(recoveryPair(codeThree).id);
    expect(keyTwo.id).not.toBe(keyThree.id);
    // Without the server's key, only the household's own recovery key opens its record.
    const stored = await withHousehold(three, () => sealed("ledger", { made: "up" }));
    expect(open(placeFor(three, "ledger"), stored, [recoveryPair(codeThree)])).toEqual({ made: "up" });
    expect(() => open(placeFor(three, "ledger"), stored, [recoveryPair(codeTwo)])).toThrow();
  });

  it("does not use a recovery key copied from another household", async () => {
    const two = await createHousehold({ name: "Made-up two" });
    const three = await createHousehold({ name: "Made-up three" });
    await withHousehold(two, () => makeRecovery(null));
    const [row] = await withHousehold(two, () => sql(`select key_id, public_key, mark from data_recovery where household_id = $1`, [two]));
    await withHousehold(three, () => sql(`insert into data_recovery (household_id, key_id, public_key, mark) values ($1, $2, $3, $4)`, [three, row.key_id, row.public_key, row.mark]));
    expect(await withHousehold(three, () => recoveryKey())).toBeNull();
  });

  it("still opens home-1's records written before there were households", async () => {
    const before = seal("ledger", { written: "before" });
    expect(await withHousehold(FOUNDING, async () => opened("ledger", before))).toEqual({ written: "before" });
  });

  it("renews each household's records for that household's own place", async () => {
    const two = await createHousehold({ name: "Made-up two" });
    const plain = { made: "up" };
    await withHousehold(two, () => sql(`update household_ledger set payload = $1 where household_id = $2`, [plain, two]));
    await protectAll();
    const [row] = await withHousehold(two, () => sql(`select payload from household_ledger where household_id = $1`, [two]));
    expect(row.payload.pq).toBe(1);
    expect(await withHousehold(two, async () => opened("ledger", row.payload))).toEqual(plain);
  });
});
