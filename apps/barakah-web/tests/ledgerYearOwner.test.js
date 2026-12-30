import { describe, expect, it } from "vitest";
import { GET, PUT } from "../api/ledger.js";
import { createSession, hashPassword, newId } from "../lib/auth.js";
import { sql } from "../lib/db.js";
import { createHousehold } from "../lib/households.js";

// Each person here is in a household of their own, so the requests find their household themselves.
globalThis.ownHouseholds = true;

const ORIGIN = "http://localhost";
async function person(household, role) {
  const id = newId();
  await sql(
    `insert into household_members (id, email, name, password_hash, role, household_id) values ($1, $2, 'Made-up', $3, $4, $5)`,
    [id, `${id}@example.test`, hashPassword("made-up-password-1"), role, household]
  );
  return (await createSession(id)).cookie.split(";")[0];
}
const read = async (cookie) => (await GET(new Request(`${ORIGIN}/api/ledger`, { headers: { cookie } }))).json();
const save = (cookie, ledger, expectedUpdatedAt) =>
  PUT(new Request(`${ORIGIN}/api/ledger`, { method: "PUT", headers: { "content-type": "application/json", origin: ORIGIN, cookie }, body: JSON.stringify({ ledger, expectedUpdatedAt }) }));

describe("deleting a year from Family", () => {
  it("is refused for an Editor and allowed for the Owner", async () => {
    const made = await createHousehold({ name: "Made-up household" });
    const household = made.id ?? made;
    const [owner, editor] = [await person(household, "owner"), await person(household, "editor")];
    const year = (id) => ({ id, label: id, fx: 90, items: [], income: [], usaItems: [], usaIncome: [] });
    let now = await read(owner);
    const two = { ...(now.ledger || {}), activeYear: "2026", years: { 2025: year("2025"), 2026: year("2026") } };
    expect((await save(owner, two, now.updatedAt)).status).toBe(200);

    now = await read(editor);
    const one = { ...now.ledger, years: { 2026: now.ledger.years[2026] } };
    const refused = await save(editor, one, now.updatedAt);
    expect(refused.status).toBe(403);
    expect((await refused.json()).error).toMatch(/Owner/);
    expect(Object.keys((await read(owner)).ledger.years)).toEqual(["2025", "2026"]);

    // An Editor still saves ordinary changes.
    const edited = { ...now.ledger, years: { ...now.ledger.years, 2026: { ...now.ledger.years[2026], usaItems: [{ id: "x1", label: "Tea", amount: 4, category: "groceries" }] } } };
    expect((await save(editor, edited, now.updatedAt)).status).toBe(200);

    now = await read(owner);
    expect((await save(owner, { ...now.ledger, years: { 2026: now.ledger.years[2026] } }, now.updatedAt)).status).toBe(200);
    expect(Object.keys((await read(owner)).ledger.years)).toEqual(["2026"]);
  });
});
