import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sql } from "../lib/db.js";
import { confirmAssistantAdminDraft, confirmAssistantWriteDraft } from "../lib/assistant/draftFlow.js";
import { parseOwnerRequest } from "../lib/assistant/ownerParse.js";
import { DEFAULT_ASSISTANT_POLICY as policy } from "../lib/assistant/policy.js";
import { runRealtimeLedgerTool } from "../lib/assistant/voiceRealtime.js";
import { handleWriteRequest } from "../lib/assistant/writeRequest.js";
import { intentWithEdits } from "../src/assistant/confirmCard.js";
import { emptyYear } from "../src/seed.js";
import { asOwner } from "./helpers/owner.js";
import { putLedger, savedLedger } from "./helpers/ledger.js";

// The made-up household lives in December 2026, so the server's clock stands there too, whatever today is.
beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-21T18:00:00Z") }); });
afterAll(() => { vi.useRealTimers(); });

const owner = { id: "own-req", role: "owner", email: "own-req@test.local", name: "Olive Owner" };
const members = [
  owner,
  { id: "sara", role: "viewer", email: "sara@test.local", name: "Sara Khan" },
  { id: "ali1", role: "editor", email: "ali@test.local", name: "Ali Khan" },
  { id: "ali2", role: "viewer", email: "ali.b@test.local", name: "Ali Baig" },
];
const ledger = () => ({
  activeYear: "2026",
  years: {
    2025: { ...emptyYear(2025), fxFrozen: true, summary: { fxRate: 85 } },
    2026: {
      ...emptyYear(2026),
      summary: { fxRate: 92.42 },
      items: [
        { id: "r", label: "Rent", amount: 900, category: "home" },
        { id: "v", label: "Vet", amount: 50, category: "custom-pets" },
      ],
    },
  },
  customCategories: { expense: [{ id: "custom-pets", label: "Pets" }], income: [], invest: [], fixed: [], zakat: [] },
});

beforeEach(async () => {
  await putLedger(ledger());
  await asOwner(`delete from access_requests`);
  for (const m of members) {
    await sql(
      `insert into household_members (id, email, name, password_hash, role) values ($1, $2, $3, 'x', $4)
       on conflict (id) do update set role = excluded.role`,
      [m.id, m.email, m.name, m.role]
    );
  }
});

const ask = (message, more = {}) => handleWriteRequest({ message, ledger: ledger(), member: owner, members, policy, ...more });
const confirm = (draft, more = {}) => {
  const run = draft.intent.action.match(/^(category|fx)_/) ? confirmAssistantWriteDraft : confirmAssistantAdminDraft;
  return run({ member: owner, policy, id: draft.id, checksum: draft.checksum, ...more });
};
const saved = savedLedger;
const request = (id, first, email) =>
  sql(`insert into access_requests (id, first_name, last_name, email, reason, household_id) values ($1, $2, 'Guest', $3, 'Family', 'home-1')`, [id, first, email]);

describe("owner requests in plain language", () => {
  it.each([
    ["add a category called Pet food", "category_add", { type: "expense", label: "Pet food" }],
    ["create a new income category Freelance", "category_add", { type: "income", label: "Freelance" }],
    ["Please add Gym to the expense categories", "category_add", { type: "expense", label: "Gym" }],
    ["add Pocket money as a category", "category_add", { label: "Pocket money" }],
    ["remove the Pets category", "category_remove", { type: "expense", id: "custom-pets" }],
    ["delete category pets", "category_remove", { id: "custom-pets" }],
    ["set the exchange rate to 93.5", "fx_set", { fxRate: 93.5 }],
    ["change the dollar rate to ninety three point five rupees", "fx_set", { fxRate: 93.5 }],
    ["set the fx rate to 86.4615", "fx_set", { fxRate: 86.4615 }],
    ["set 1 dollar to 94 rupees", "fx_set", { fxRate: 94 }],
    ["freeze the exchange rate", "fx_freeze", { frozen: true }],
    ["unfreeze the 2025 rate", "fx_freeze", { frozen: false }],
    ["update to the latest exchange rate", "fx_fetch", {}],
    ["download a backup", "backup_download", {}],
    ["Can you back up the ledger?", "backup_download", {}],
    ["export 2025 as excel", "export_trigger", { format: "excel", yearId: "2025" }],
    ["give me a PDF report", "export_trigger", { format: "pdf", yearId: "2026" }],
    ["download the ledger as CSV", "export_trigger", { format: "csv" }],
    ["invite Zoya at zoya@test.local as an editor", "invite_create", { name: "Zoya", email: "zoya@test.local", role: "editor" }],
    ["Invite Zoya Gallery at zoya.gallery@example.test", "invite_create", { name: "Zoya Gallery", email: "zoya.gallery@example.test", role: "contributor" }],
    ["Invite Omar, omar dot k at test dot com", "invite_create", { name: "Omar", email: "omar.k@test.com", role: "contributor" }],
    ["make Sara an editor", "member_set_role", { id: "sara", role: "editor" }],
    ["change Ali Khan's role to viewer", "member_set_role", { id: "ali1", role: "viewer" }],
    ["remove member Sara", "member_remove", { id: "sara" }],
    ["remove Sara from the household", "member_remove", { id: "sara" }],
    ["delete Sara", "member_remove", { id: "sara" }],
    ["sign Sara out everywhere", "member_revoke_sessions", { id: "sara" }],
    ["remove rent from the ledger", "txn_delete", { id: "r" }],
    ["add 500 rupees for dog food under the pets category", "txn_add", { category: "custom-pets", amount: 500 }],
  ])("%s", async (message, action, payload) => {
    const res = await ask(message);
    expect(res?.draft?.intent, res?.answer).toMatchObject({ action, payload });
    expect(res.draft.details.rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(res.draft.details.rows)).not.toMatch(/"(?:sara|ali1|custom-pets)"/);
  });

  it.each([
    "Who has access to the household ledger?", "What is the USD to INR exchange rate?", "Is this year's FX rate frozen?",
    "What can viewers see versus editors?", "How do I invite another household member?", "What are my top spending categories?",
    "Show food spending in more detail", "How do I download a backup?", "Summarize roles in one sentence",
  ])("leaves questions alone: %s", (message) => {
    expect(parseOwnerRequest(message)).toBeNull();
  });

  it("asks for what is missing and uses the short answer", async () => {
    const invite = await ask("invite Zoya as a viewer");
    expect(invite.answer).toMatch(/email address/);
    expect((await ask("zoya at test dot com", { pending: invite.pending })).draft.intent.payload).toMatchObject({
      name: "Zoya", email: "zoya@test.com", role: "viewer",
    });
    const format = await ask("export the ledger");
    expect((await ask("excel", { pending: format.pending })).draft.intent.payload.format).toBe("excel");
    expect((await ask("remove member Ali")).answer).toMatch(/More than one.*\n.*ali@test\.local/);
  });

  it("explains why not", async () => {
    expect((await ask("remove the Shopping category")).answer).toMatch(/built-in/);
    expect((await ask("freeze the 2025 rate")).answer).toMatch(/already frozen/);
    expect((await ask("set the 2025 exchange rate to 90")).answer).toMatch(/frozen/i);
    expect((await ask("make Sara a viewer")).answer).toMatch(/already a Viewer/);
    expect((await ask("approve the access request")).answer).toMatch(/no access requests/);
    expect((await ask("invite sara@test.local")).answer).toMatch(/already a household member/);
  });

  it.each(["reset the ledger", "restore my backup", "delete everything", "delete all transactions"])("refuses: %s", async (message) => {
    const res = await ask(message);
    expect(res.draft).toBeUndefined();
    expect(res.answer).toMatch(/Only the Household owner can clear Family.*Start over/);
  });

  it.each(["invite zoya@test.local", "remove member Sara", "download a backup", "make Sara an editor"])(
    "only the owner can: %s",
    async (message) => {
      const res = await ask(message, { member: { id: "ali1", role: "editor" } });
      expect(res.draft).toBeUndefined();
      expect(res.answer).toMatch(/Only the Owner/);
    }
  );
});

describe("owner requests happen only after Confirm", () => {
  it("categories and exchange rate", async () => {
    const add = await ask("add a category called Pet food");
    expect((await saved()).customCategories.expense).toHaveLength(1);
    expect((await confirm(add.draft)).ok).toBe(true);
    expect((await saved()).customCategories.expense.map((c) => c.label)).toContain("Pet food");

    const remove = await ask("remove the Pets category");
    expect(remove.draft.details.rows.at(-1).value).toMatch(/^1 transaction/);
    expect((await confirm(remove.draft)).ok).toBe(true);
    expect((await saved()).years["2026"].items.map((i) => i.id)).toContain("v");

    expect((await confirm((await ask("set the exchange rate to 93.5")).draft)).ok).toBe(true);
    expect((await confirm((await ask("freeze the exchange rate")).draft)).ok).toBe(true);
    expect((await saved()).years["2026"]).toMatchObject({ fxFrozen: true, summary: { fxRate: 93.5 } });
  });

  it("people: invite with a corrected email, role, removal", async () => {
    const invite = await ask("invite Zoya at zoia@test.local");
    const fixed = intentWithEdits(invite.draft, { email: "zoya-new@test.local", role: "editor" });
    expect(fixed.payload).toMatchObject({ name: "Zoya", email: "zoya-new@test.local", role: "editor" });
    const invited = await confirm(invite.draft);
    expect(invited.invite.link).toMatch(/#invite=/);

    expect((await confirm((await ask("make Sara an editor")).draft)).ok).toBe(true);
    expect((await sql(`select role from household_members where id = 'sara'`))[0].role).toBe("editor");

    const remove = await ask("remove member Sara");
    expect((await confirm(remove.draft)).ok).toBe(false);
    expect((await confirm((await ask("remove member Sara")).draft, { typedConfirm: "CONFIRM" })).ok).toBe(true);
    expect(await sql(`select id from household_members where id = 'sara'`)).toHaveLength(0);
  });

  it("access requests by name, or the only one waiting", async () => {
    await request("req-1", "Noor", "noor@test.local");
    const only = await ask("approve the access request");
    expect(only.draft.intent).toEqual({ action: "access_approve", payload: { id: "req-1", role: "contributor" } });
    await request("req-2", "Hana", "hana@test.local");
    expect((await ask("approve the access request")).answer).toMatch(/Who do you mean/);
    const deny = await ask("deny Hana's access request");
    expect(deny.draft.details.rows[0].value).toBe("Hana Guest");
    expect((await confirm(deny.draft)).ok).toBe(true);
    expect((await sql(`select status from access_requests where id = 'req-2'`))[0].status).toBe("dismissed");
  });

  it("backup and export return a file", async () => {
    const backup = await confirm((await ask("download a backup")).draft);
    expect(JSON.parse(backup.download.content).activeYear).toBe("2026");
    const csv = await confirm((await ask("export 2025 as csv")).draft);
    expect(csv.download).toMatchObject({ format: "csv", yearId: "2025", filename: "barakah-2025.csv" });
  });

  it("live call: structured details", async () => {
    const call = (args) => runRealtimeLedgerTool({ toolName: "ledger_propose_write", args, member: owner, members, policy, ledger: ledger() });
    expect((await call({ message: "make her an editor", action: "set_role", person: "Sara", role: "editor" })).draft.intent.payload).toEqual({ id: "sara", role: "editor" });
    expect((await call({ message: "rate 93", action: "set_rate", rate: 93 })).draft.intent.payload.fxRate).toBe(93);
    expect((await call({ message: "backup please", action: "backup" })).draft).toBeTruthy();
    expect((await call({ message: "wipe it all", action: "reset_ledger" })).draft).toBeUndefined();
  });
});
