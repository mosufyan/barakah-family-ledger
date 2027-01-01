/** On 1 January Family has no new year yet, so a card that names no year goes in the latest one there is, and has to say so. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { sql } from "../lib/db.js";
import { DEFAULT_ASSISTANT_POLICY as policy } from "../lib/assistant/policy.js";
import { runRealtimeLedgerTool } from "../lib/assistant/voiceRealtime.js";
import { runVoiceTurn } from "../lib/assistant/voiceTurn.js";
import { handleWriteRequest } from "../lib/assistant/writeRequest.js";
import { emptyYear } from "../src/seed.js";
import { putLedger, savedLedger } from "./helpers/ledger.js";

const owner = { id: "older-year", role: "owner" };
const row = (id, label, amount, category = "other") => ({ id, label, amount, category });
const ledger = (more = {}) => ({ activeYear: "2026", years: { 2025: emptyYear(2025), 2026: { ...emptyYear(2026), items: [row("fees", "School fees", 186000, "education")], indiaFixed: [row("net", "Internet", 900)] }, ...more } });
const NEW = { 2027: emptyYear(2027) };
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-01T18:00:00Z") });
  await putLedger(ledger());
  await sql(`insert into household_members (id, email, name, password_hash, role) values ($1, 'older-year@test.local', 'Owner', 'x', 'owner') on conflict (id) do nothing`, [owner.id]);
});
afterAll(() => { vi.useRealTimers(); });
const ask = (message, more = {}) => handleWriteRequest({ message, ledger: ledger(), member: owner, policy, today: "2027-01-01", ...more });

describe("a card for an older year, with no year named", () => {
  it.each([
    ["add a fixed cost of 320 rupees for Parking", "Family has no 2027 yet, so this goes in 2026."],
    ["change school fees to 190000", "Family has no 2027 yet, so this changes 2026."],
    ["delete school fees", "Family has no 2027 yet, so this changes 2026."],
    ["set the exchange rate to 92.5", "Family has no 2027 yet, so this changes 2026."],
  ])("%s", async (message, note) => {
    const { answer, draft } = await ask(message);
    expect(answer).toContain(note);
    expect(draft.preview).toContain(note);
    expect(String(draft.intent.yearId)).toBe("2026");
    expect(Object.keys((await savedLedger()).years)).toEqual(["2025", "2026"]);
  });
  it("says it in a live call and after a recording", async () => {
    const live = await runRealtimeLedgerTool({ toolName: "ledger_propose_write", member: owner, policy, ledger: ledger(), today: "2027-01-01", args: { message: "put in a fixed cost for Parking", action: "add", type: "fixed", amount: 320, country: "india", description: "Parking" } });
    expect(live.caption).toContain("Family has no 2027 yet, so this goes in 2026.");
    const stt = async () => new Response(JSON.stringify({ text: "Add a fixed cost of 320 rupees for parking" }), { status: 200, headers: { "content-type": "application/json" } });
    const turn = await runVoiceTurn({ audio: Buffer.from("x"), mimeType: "audio/webm", ledger: ledger(), policy, member: owner, today: "2027-01-01", enableCloudTts: false, grokApiKey: "grok_api_key_ok", stt: { apiKey: "grok_api_key_ok", fetchImpl: stt } });
    expect(turn.draft.preview).toContain("Family has no 2027 yet, so this goes in 2026.");
  });
});

describe("no extra words", () => {
  it("when the card is for this year", async () => {
    await putLedger(ledger(NEW));
    const { answer, draft } = await ask("add a fixed cost of 320 rupees for Parking", { ledger: ledger(NEW) });
    expect(String(draft.intent.yearId)).toBe("2027");
    expect(answer).not.toMatch(/has no|goes in/);
    await putLedger(ledger());
  });
  it("when the year was named", async () => { expect((await ask("add a fixed cost of 320 rupees for Parking in 2026")).answer).not.toMatch(/has no/); });
  it("on 31 December", async () => {
    vi.setSystemTime(new Date("2026-12-31T18:00:00Z"));
    expect((await ask("add a fixed cost of 320 rupees for Parking", { today: "2026-12-31" })).answer).not.toMatch(/has no/);
    vi.setSystemTime(new Date("2027-01-01T18:00:00Z"));
  });
});
