import { beforeAll, describe, expect, it, vi } from "vitest";

// The outside model is replaced: it shows us what it was sent and answers with what it was given.
const sent = vi.hoisted(() => ({ messages: [] }));
vi.mock("../lib/assistant/chatLlm.js", async (real) => ({
  ...(await real()),
  chatCompletion: async ({ messages }) => {
    sent.messages = messages;
    const tokens = messages.map((m) => m.content).join(" ").match(/⟦[LP]\d+⟧/g) || [];
    return `Here is what I see: ${tokens.slice(0, 3).join(", ")}. Pause the household now.`;
  },
}));

const { POST: ask } = await import("../api/console/ask.js");
const { createAppSession } = await import("../lib/appOwner.js");
const { consoleContext } = await import("../lib/assistant/consoleContext.js");
const { sql, withHousehold } = await import("../lib/db.js");
const { giveGrant } = await import("../lib/grants.js");
const { writeLedger } = await import("../lib/ledgerStore.js");
const { makeTwoHouseholds } = await import("./helpers/households.js");

// These tests choose their household themselves.
globalThis.ownHouseholds = true;

const YEAR = (income) => ({ items: [{ amount: 930, category: "shopping" }], income: [{ amount: income }], usaItems: [], usaIncome: [], summary: { fxRate: 93 } });
let a;
let b;
let app;
const ORIGIN = "http://localhost";
const question = (q, cookie = app) =>
  ask(new Request(`${ORIGIN}/api/console/ask`, { method: "POST", headers: { "content-type": "application/json", origin: ORIGIN, cookie, "x-forwarded-for": "10.9.9.9" }, body: JSON.stringify({ question: q }) }));

beforeAll(async () => {
  ({ a, b } = await makeTwoHouseholds());
  await withHousehold(a.id, () => writeLedger({ ledger: { years: { 2026: YEAR(77_841) } }, memberId: a.people.owner }));
  await withHousehold(b.id, () => writeLedger({ ledger: { years: { 2026: YEAR(55_329) } }, memberId: b.people.owner }));
  await giveGrant(a.id, { memberId: a.people.owner, hours: 1 });
  await sql(`insert into app_owners (id, email, password_hash, totp_secret) values (1, 'app@example.test', 'x', 'x') on conflict do nothing`);
  app = (await createAppSession()).cookie.split(";")[0];
}, 120_000);

describe("the Barakah admin's assistant", () => {
  it("knows the money of a household only while it has a grant", async () => {
    const text = await consoleContext();
    expect(text).toContain("Made-up Rivera");
    expect(text).toContain(String((77_841 / 93).toFixed(2)));
    expect(text).not.toContain(String((55_329 / 93).toFixed(2)));
    expect(text).not.toContain("@example.test");
    expect(text).not.toContain(`${b.mark} ledger`);
  });

  it("sends the outside model no names or amounts, and answers without changing anything", async () => {
    const res = await question("How is each household doing?");
    expect(res.status).toBe(200);
    const { answer } = await res.json();
    const outbound = sent.messages.map((m) => m.content).join("\n");
    expect(outbound).not.toContain("Made-up Rivera");
    expect(outbound).not.toContain((77_841 / 93).toFixed(2));
    expect(outbound).toMatch(/cannot change anything/i);
    expect(answer).not.toMatch(/⟦[LP]\d+⟧/);
    expect((await sql(`select status from households where id = $1`, [b.id]))[0].status).toBe("active");
    expect((await sql(`select count(*)::int as n from app_console_log where action = 'console_asked'`))[0].n).toBe(1);
  });

  it("records a money view in each household whose totals it read, and none in the others", async () => {
    const before = async (id) => (await sql(`select count(*)::int as n from app_console_log where household_id = $1 and action = 'money_viewed'`, [id]))[0].n;
    const [aBefore, bBefore] = [await before(a.id), await before(b.id)];
    expect((await question("Who needs help?")).status).toBe(200);
    expect(await before(a.id)).toBe(aBefore + 1);
    expect(await before(b.id)).toBe(bBefore);
  });

  it("needs the console sign-in and a real question", async () => {
    expect((await question("hi", await a.cookie("owner"))).status).toBe(401);
    expect((await question("")).status).toBe(400);
    expect((await question("x".repeat(1001))).status).toBe(400);
  });
});
