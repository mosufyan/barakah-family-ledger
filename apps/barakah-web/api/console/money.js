import { wrapApi } from "../../lib/apiRoute.js";
import { logConsole, requireAppOwner } from "../../lib/appOwner.js";
import { isHouseholdId, withHousehold } from "../../lib/db.js";
import { activeGrant } from "../../lib/grants.js";
import { error, json } from "../../lib/http.js";
import { readLedgerRow } from "../../lib/ledgerStore.js";
import { yearTotals } from "../../lib/yearTotals.js";

/** The money totals of one household, while its owner allows it. Checked on every look. */
async function getHandler(request) {
  try {
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const home = new URL(request.url).searchParams.get("household") || "";
    if (!isHouseholdId(home)) return error(404, "That household was not found");
    const open = await activeGrant(home);
    if (!open) return error(403, "This household has not asked for help with money");
    const years = await withHousehold(home, async () => yearTotals((await readLedgerRow()).payload));
    await logConsole({ action: "money_viewed", householdId: home, detail: { grant: open.id } });
    return json({ ok: true, until: open.until, years }, 200, { "cache-control": "no-store" });
  } catch {
    return error(500, "Could not load the totals");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/console/money" });
