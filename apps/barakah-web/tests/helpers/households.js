import { randomBytes } from "node:crypto";
import { createInvite, createSession, hashPassword } from "../../lib/auth.js";
import { createDraft } from "../../lib/assistant/drafts.js";
import { createLiveSession } from "../../lib/assistant/liveSessions.js";
import { writeDailyBook } from "../../lib/dailyBook.js";
import { sql, withHousehold } from "../../lib/db.js";
import { createHousehold } from "../../lib/households.js";
import { writeLedger } from "../../lib/ledgerStore.js";
import { createShare } from "../../lib/shares.js";

const ROLES = ["owner", "editor", "contributor", "viewer"];

/** A made-up Daily with one wallet and one entry; `mark` is a word only this household has. */
export const madeUpDaily = (mark) => ({
  version: 1,
  wallets: [{ id: `w-${mark}`, name: `${mark} wallet`, kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency: "USD", opening: 4321, inNetWorth: true, archived: false }],
  groups: [{ id: "food", name: "Food", color: "#3D7A9A", type: "expense" }],
  categories: [{ id: "groceries", name: "Groceries", group: "food", icon: "cart.fill" }],
  entries: [{ id: `e-${mark}`, type: "expense", amount: 98.76, wallet: `w-${mark}`, category: "groceries", note: `${mark} groceries`, date: "2026-12-20" }],
  bills: [],
  budget: { startDay: 1, other: true, savings: false, debt: false, plain: true, hidden: [], order: [], sections: [] },
  settings: { currency: "USD", overviewColor: "#145C5F", budgetColor: "#145C5F", walletsColor: "#145C5F", decimals: true, roundTotals: true, expenseCategory: "groceries", incomeCategory: "groceries", transferCategory: "groceries" },
});

/**
 * One made-up household with an owner, an editor, a contributor and a viewer, and something of each kind:
 * a ledger, each person's Daily, a share, an invite, an assistant draft and a chat.
 * Every name and note carries `mark`, so a test can look for it anywhere.
 */
async function seed(family) {
  const mark = `${family.toUpperCase()}${randomBytes(3).toString("hex").toUpperCase()}`;
  const id = await createHousehold({ name: `Made-up ${family}` });
  const people = {};
  for (const role of ROLES) {
    const member = `m-${mark.toLowerCase()}-${role}`;
    await sql(
      `insert into household_members (id, email, name, password_hash, role, household_id) values ($1, $2, $3, $4, $5, $6)`,
      [member, `${member}@example.test`, `${mark} ${role}`, hashPassword("made-up-password-1"), role, id]
    );
    people[role] = member;
  }
  const ids = await withHousehold(id, async () => {
    await writeLedger({ ledger: { years: { 2026: { note: `${mark} ledger`, rent: 1234 } } }, memberId: people.owner });
    for (const role of ROLES) await writeDailyBook({ memberId: people[role], book: madeUpDaily(`${mark}${role}`) });
    const share = `s${randomBytes(8).toString("hex")}`;
    await createShare(people.owner, {
      id: share, token: randomBytes(24).toString("base64url"), salt: randomBytes(8).toString("hex"),
      body: Buffer.from(`${mark} locked file`.repeat(4)).toString("base64"), emails: [`friend-${mark.toLowerCase()}@example.test`],
      title: `${mark} share`, hours: 24, maxOpens: 3, hasPassword: false,
    });
    const invite = await createInvite({ email: `new-${mark.toLowerCase()}@example.test`, role: "viewer", name: `${mark} invitee`, invitedBy: people.owner });
    const draft = await createDraft({ memberId: people.editor, intent: { action: "ledger_add", payload: { note: `${mark} draft` } } });
    const chat = await createLiveSession({ memberId: people.editor, locale: "en-US", message: `${mark} chat`, policy: { liveAgentEnabled: true } });
    return { share, invite: invite.id, draft: draft.id ?? draft.draftId, chat: chat?.sessionId ?? chat?.id };
  });
  const cookie = async (role) => (await createSession(people[role])).cookie.split(";")[0];
  return { id, mark, people, ids, cookie };
}

/** Two made-up households, "Rivera" and "Okafor", that must never see each other. */
export async function makeTwoHouseholds() {
  return { a: await seed("Rivera"), b: await seed("Okafor") };
}

/** Everything of a household's that a refused request must leave exactly as it was. */
export async function snapshotHousehold(home) {
  const { readDailyBook } = await import("../../lib/dailyBook.js");
  const { readLedgerRow } = await import("../../lib/ledgerStore.js");
  return withHousehold(home.id, async () => ({
    ledger: await readLedgerRow(),
    dailies: await Promise.all(Object.values(home.people).map(async (id) => {
      const { book, updatedAt, share } = await readDailyBook(id);
      return { book, updatedAt: String(updatedAt), share };
    })),
    household: await sql(`select id, name, status from households where id = $1`, [home.id]),
    members: await sql(`select id, role, status, email, name, password_hash, totp_secret, avatar_data from household_members where household_id = $1 order by id`, [home.id]),
    invites: await sql(`select id, role, revoked_at, accepted_at from household_invites where household_id = $1 order by id`, [home.id]),
    shares: await sql(`select id, revoked_at, body <> '' as has_file from secure_shares where household_id = $1 order by id`, [home.id]),
    chats: await sql(`select id, status from assistant_live_sessions where household_id = $1 order by id`, [home.id]),
    drafts: await sql(`select id from assistant_drafts where household_id = $1 order by id`, [home.id]),
    settings: await sql(`select key, value from household_settings where household_id = $1 order by key`, [home.id]),
    grants: await sql(`select expires_at from household_grants where household_id = $1 order by expires_at`, [home.id]),
    recovery: await sql(`select key_id from data_recovery where household_id = $1`, [home.id]),
  }));
}
