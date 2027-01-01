/**
 * What the Barakah admin's assistant knows: household facts and app totals, and the money totals
 * of households that have granted help right now. Nothing else.
 */
import { appTotals, householdFacts } from "../consoleFacts.js";
import { withHousehold } from "../db.js";
import { activeGrant } from "../grants.js";
import { readLedgerRow } from "../ledgerStore.js";
import { yearTotals } from "../yearTotals.js";

const day = (when) => (when ? new Date(when).toISOString().slice(0, 10) : "never");
const usd = (n) => `$${Number(n).toFixed(2)}`;

/** @returns {Promise<{ text: string, names: string[] }>} the facts, and the names to hide from outside models */
export async function consoleFacts() {
  const [facts, totals] = await Promise.all([householdFacts(), appTotals()]);
  const names = [];
  // Households whose money totals went into these facts: each must show it in its own Activity.
  const granted = [];
  const lines = [
    `App: ${totals.households} households, ${totals.members} people, ${totals.signInsLast7} sign-ins in the last 7 days, ${totals.assistantUseLast30} assistant uses in the last 30 days.`,
  ];
  for (const f of facts) {
    names.push(f.name, f.owner.name);
    lines.push(
      `Household "${f.name}" (owner ${f.owner.name || "none"}): ${f.status}, ${f.members} people, last used ${day(f.lastUsedAt)}, ` +
      `${f.signInsLast7} sign-ins in 7 days, ${f.failedSignInsLast14} failed sign-ins in 14 days, recovery key ${f.recoveryKey ? "saved" : "missing"}` +
      `${f.handover ? `, handover due ${day(f.handover.due)}` : ""}.`
    );
    const grant = await activeGrant(f.id);
    if (!grant) continue;
    granted.push({ id: f.id, grant: grant.id });
    const years = await withHousehold(f.id, async () => yearTotals((await readLedgerRow()).payload));
    for (const y of years) {
      lines.push(`  ${f.name} money in ${y.year} (shared until ${grant.until ? day(grant.until) : "they turn it off"}): income ${usd(y.income)}, expenses ${usd(y.expenses)}, investments ${usd(y.investments)}, left ${usd(y.left)}.`);
    }
  }
  return { text: lines.join("\n"), names: names.filter(Boolean), granted };
}

export async function consoleContext() {
  return (await consoleFacts()).text;
}
