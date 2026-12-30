import { currentHousehold, sql, withHousehold } from "../../lib/db.js";
import { readLedgerRow } from "../../lib/ledgerStore.js";
import { sealed } from "../../lib/vault.js";

// Setup hooks run before each test's household is set: they work in the founding household.
const inHome = (fn) => withHousehold(currentHousehold() ?? "home-1", fn);

/** Puts a ledger in the database the way the server stores it. */
export const putLedger = (ledger) =>
  inHome(async (home = currentHousehold()) =>
    sql(`update household_ledger set payload = $1::jsonb where household_id = $2`, [JSON.stringify(await sealed("ledger", ledger)), home])
  );

export const savedLedger = () => inHome(async () => (await readLedgerRow()).payload);
