/** What a live call hears of somebody who saved no name: never the name the app shows for them, which is the start of their email. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";

let output = "";
vi.mock("../lib/assistant/voiceRealtime.js", async (original) => ({ ...(await original()), runRealtimeLedgerTool: async () => ({ ok: true, output }) }));

import { POST as TOOL } from "../api/assistant/voice/realtime-tool.js";
import { createSession } from "../lib/auth.js";
import { sql } from "../lib/db.js";
import { saveHouseholdDefaults } from "../lib/householdControls.js";

let cookie = "";
beforeEach(async () => {
  vi.stubEnv("GROK_API_KEY", "made-up-key-for-tests");
  for (const table of ["household_members", "rate_limit_buckets"]) await sql(`delete from ${table}`);
  await saveHouseholdDefaults({ assistant: true, smart: true, aloud: true, live: true });
  for (const [id, name, email, role] of [["o", "Zubaida Trial", "zubaida@example.test", "owner"], ["y", "", "yusuf.k92@example.test", "viewer"]]) {
    await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, $3, 'x', $4, now())`, [id, email, name, role]);
  }
  cookie = (await createSession("o")).cookie.split(";")[0];
});
afterEach(() => vi.unstubAllEnvs());

it.each(["yusuf.k92", "Yusuf", "Zubaida"])("%s", async (name) => {
  output = `Ask ${name} about the fuel.`;
  const response = await TOOL(new Request("http://localhost/api/x", { method: "POST", headers: { cookie, origin: "http://localhost", host: "localhost", "content-type": "application/json" }, body: JSON.stringify({ toolName: "ledger_read", args: { question: "who" } }) }));
  const got = await response.json();
  expect(got.ok, JSON.stringify(got)).toBe(true);
  expect(got.output).toMatch(/^Ask ⟦P1⟧ about the fuel\./);
});
