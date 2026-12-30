import { expect, it, vi } from "vitest";

// The save goes through, but its answer is lost: once.
const lost = vi.hoisted(() => ({ next: "" }));
vi.mock("../lib/ledgerStore.js", async (original) => {
  const real = await original();
  return {
    ...real,
    writeLedger: async (args) => {
      const mode = lost.next;
      lost.next = "";
      if (mode === "before") throw new Error("Query read timeout");
      const saved = await real.writeLedger(args);
      if (mode === "after") throw new Error("Query read timeout");
      return saved;
    },
  };
});

import { sql } from "../lib/db.js";
import { confirmAssistantWriteDraft, proposeAssistantWriteDraft } from "../lib/assistant/draftFlow.js";
import { DEFAULT_ASSISTANT_POLICY as policy } from "../lib/assistant/policy.js";
import { emptyYear } from "../src/seed.js";
import { putLedger, savedLedger } from "./helpers/ledger.js";

const member = { id: "ed-lost", role: "editor" };
const breads = async () => (await savedLedger()).years["2026"].items.filter((x) => x.label === "Bread").length;

it.each(["after", "before"])("adds a transaction once when the save's answer is lost (%s it was kept)", async (when) => {
  await putLedger({ activeYear: "2026", years: { 2026: emptyYear(2026) }, customCategories: { expense: [], income: [], invest: [], fixed: [], zakat: [] } });
  await sql(`insert into household_members (id, email, name, password_hash, role) values ($1, 'ed-lost@test.local', 'Editor', 'x', 'editor') on conflict (id) do nothing`, [member.id]);
  await sql(`delete from assistant_audit where member_id = $1`, [member.id]);
  const { draft } = await proposeAssistantWriteDraft({ member, policy, intent: { action: "txn_add", kind: "expense", yearId: "2026", payload: { label: "Bread", amount: 20, category: "other" } } });
  const confirm = () => confirmAssistantWriteDraft({ member, policy, id: draft.id, checksum: draft.checksum });

  lost.next = when;
  await expect(confirm()).rejects.toThrow("timeout");
  expect(await breads()).toBe(when === "after" ? 1 : 0);
  // The card is still there, and confirming it again works.
  expect((await confirm()).ok).toBe(true);
  expect(await breads()).toBe(1);
  // Confirmed once, and written down once.
  const [log] = await sql(`select count(*)::int as n from assistant_audit where member_id = $1 and action = 'draft_confirmed'`, [member.id]);
  expect(log.n).toBe(1);

  // Asking again for the same thing on purpose is a new card, and a second transaction.
  const again = (await proposeAssistantWriteDraft({ member, policy, intent: { action: "txn_add", kind: "expense", yearId: "2026", payload: { label: "Bread", amount: 20, category: "other" } } })).draft;
  expect((await confirmAssistantWriteDraft({ member, policy, id: again.id, checksum: again.checksum })).ok).toBe(true);
  expect(await breads()).toBe(2);
});
