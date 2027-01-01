import { beforeAll, describe, expect, it } from "vitest";
import { GET as consoleGet, POST as consoleTest, PUT as consolePut } from "../api/console/assistant.js";
import { GET as consolePeople, POST as act } from "../api/console/household.js";
import { GET as ownerGet, PUT as ownerPut } from "../api/owner/assistant/policy.js";
import { loadEffectiveAssistantPolicy, loadStoredAssistantPolicy } from "../lib/assistant/ask.js";
import { createAppSession } from "../lib/appOwner.js";
import { sql, withEveryHousehold, withHousehold } from "../lib/db.js";
import { APP_ONLY_KEYS } from "../lib/householdControls.js";
import { makeTwoHouseholds } from "./helpers/households.js";
import { asOwner } from "./helpers/owner.js";

// These tests choose their household themselves.
globalThis.ownHouseholds = true;

let a;
let b;
let app;
const ORIGIN = "http://localhost";
const send = (route, url, { method = "GET", body, cookie = app, origin = ORIGIN } = {}) =>
  route(new Request(`${ORIGIN}${url}`, { method, headers: { "content-type": "application/json", origin, cookie }, body: body === undefined ? undefined : JSON.stringify(body) }));
const allow = (home, allowance) => send(act, "/api/console/household", { method: "POST", body: { id: home.id, action: "allowance", allowance } });
const effective = (home) => withHousehold(home.id, async () => loadEffectiveAssistantPolicy(await loadStoredAssistantPolicy()));
const ownerSees = async (home) => (await (await send(ownerGet, "/api/owner/assistant/policy", { cookie: await home.cookie("owner") })).json());
const ownerSaves = async (home, body) => send(ownerPut, "/api/owner/assistant/policy", { method: "PUT", body, cookie: await home.cookie("owner") });
const logged = async (action) => (await sql(`select count(*)::int as n from app_console_log where action = $1`, [action]))[0].n;

beforeAll(async () => {
  ({ a, b } = await makeTwoHouseholds());
  await sql(`insert into app_owners (id, email, password_hash, totp_secret) values (1, 'app@example.test', 'x', 'x') on conflict do nothing`);
  app = (await createAppSession()).cookie.split(";")[0];
}, 120_000);

describe("the Barakah admin's assistant settings for the whole app", () => {
  it("only the Barakah admin can read, change or test them, and only from the app itself", async () => {
    const owner = await a.cookie("owner");
    expect((await send(consoleGet, "/api/console/assistant", { cookie: owner })).status).toBe(401);
    expect((await send(consolePut, "/api/console/assistant", { method: "PUT", body: { assistant: { chatProvider: "claude" } }, cookie: owner })).status).toBe(401);
    expect((await send(consoleTest, "/api/console/assistant", { method: "POST", body: {}, cookie: owner })).status).toBe(401);
    expect((await send(consolePut, "/api/console/assistant", { method: "PUT", body: { assistant: { chatProvider: "claude" } }, origin: "https://evil.example" })).status).toBe(403);
    expect((await send(consoleGet, "/api/console/assistant")).status).toBe(200);
  });

  it("apply to every household, are logged, and keep only the Barakah admin's own settings", async () => {
    const res = await send(consolePut, "/api/console/assistant", { method: "PUT", body: { assistant: { chatProvider: "claude", maintenanceMode: true, maintenanceMessage: "Back soon", enableChatLlm: true, chatProvider2: "x" } } });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Object.keys(body.assistant).sort()).toEqual([...APP_ONLY_KEYS].sort());
    for (const home of [a, b]) {
      const policy = await effective(home);
      expect(policy.chatProvider).toBe("claude");
      expect(policy.maintenanceMode).toBe(true);
      expect(policy.maintenanceMessage).toBe("Back soon");
    }
    expect(await logged("app-assistant")).toBeGreaterThan(0);
    // An unknown service is refused rather than saved.
    await send(consolePut, "/api/console/assistant", { method: "PUT", body: { assistant: { chatProvider: "other", maintenanceMode: false } } });
    expect((await effective(a)).chatProvider).toBe("claude");
    expect((await effective(a)).maintenanceMode).toBe(false);
  });
});

describe("what a household owner sees and can change", () => {
  it("never sees the Barakah admin's settings, and cannot change them", async () => {
    const seen = await ownerSees(a);
    for (const key of APP_ONLY_KEYS) expect(seen.policy).not.toHaveProperty(key);
    expect(seen).not.toHaveProperty("services");
    expect(seen).not.toHaveProperty("models");
    expect(seen.allowed.features.enableAssistant).toBe(true);
    expect((await ownerSaves(a, { chatProvider: "grok", incidentMode: true, incidentMessage: "Hacked" })).status).toBe(200);
    const policy = await effective(a);
    expect(policy.chatProvider).toBe("claude");
    expect(policy.incidentMode).toBe(false);
    expect(policy.incidentMessage).not.toBe("Hacked");
  });

  it("stays inside what the Barakah admin allows this household, and the other household is untouched", async () => {
    expect((await allow(a, { smart: false, live: false, limits: { questions: 5, liveMinutes: 2 } })).status).toBe(200);
    expect((await ownerSaves(a, { enableChatLlm: true, enableVoiceS2s: true, chatMaxQuestionsPerMember: 150, chatMaxVoiceRealtimeMinutesPerMember: 60 })).status).toBe(200);
    const policy = await effective(a);
    expect(policy.enableChatLlm).toBe(false);
    expect(policy.enableVoiceS2s).toBe(false);
    expect(policy.chatMaxQuestionsPerMember).toBe(5);
    expect(policy.chatMaxVoiceRealtimeMinutesPerMember).toBe(2);
    const seen = await ownerSees(a);
    expect(seen.allowed.features.enableChatLlm).toBe(false);
    expect(seen.allowed.caps.chatMaxQuestionsPerMember).toBe(5);
    expect(seen.policy.chatMaxQuestionsPerMember).toBe(5);
    // The numbers are the Barakah admin's alone now: a household owner cannot lower them either.
    await ownerSaves(a, { chatMaxQuestionsPerMember: 3 });
    expect((await effective(a)).chatMaxQuestionsPerMember).toBe(5);
    // Household b is untouched, and its owner cannot raise its number past the Barakah admin's.
    await ownerSaves(b, { chatMaxQuestionsPerMember: 150 });
    expect((await effective(b)).chatMaxQuestionsPerMember).not.toBe(150);
    expect((await effective(b)).chatMaxVoiceRealtimeMinutesPerMember).not.toBe(2);
  });

  it("speaks only the languages the Barakah admin allows", async () => {
    expect((await allow(a, { languages: ["en-US"] })).status).toBe(200);
    const policy = await effective(a);
    expect(policy.chatVoiceLocalesEnabled).toEqual(["en-US"]);
    expect(policy.chatVoiceLocaleDefault).toBe("en-US");
    expect((await effective(b)).chatVoiceLocalesEnabled.length).toBeGreaterThan(1);
  });
});

describe("what the Barakah admin decides per household", () => {
  it("refuses anything outside the allowed ranges, and logs what it changes", async () => {
    expect((await allow(a, { limits: { questions: 99999 } })).status).toBe(400);
    expect((await allow(a, { nonsense: true })).status).toBe(400);
    expect((await send(act, "/api/console/household", { method: "POST", body: { id: a.id, action: "allowance", allowance: { smart: true } }, cookie: await a.cookie("owner") })).status).toBe(401);
    const before = await logged("allowance");
    expect((await allow(a, { smart: true })).status).toBe(200);
    expect(await logged("allowance")).toBe(before + 1);
  });

  it("gives every household the defaults unless one is set apart", async () => {
    expect((await send(consolePut, "/api/console/assistant", { method: "PUT", body: { defaults: { aloud: false, limits: { smart: 4 } } } })).status).toBe(200);
    expect((await effective(b)).enableVoicePtt).toBe(false);
    await ownerSaves(b, { enableVoicePtt: true, chatMaxLlmPerMember: 50 });
    expect((await effective(b)).enableVoicePtt).toBe(false);
    expect((await effective(b)).chatMaxLlmPerMember).toBe(4);
    // Household a is set apart: voice allowed, and a higher smart-answer limit.
    await allow(a, { aloud: true, limits: { smart: 20 } });
    await ownerSaves(a, { enableVoicePtt: true, chatMaxLlmPerMember: 20 });
    expect((await effective(a)).enableVoicePtt).toBe(true);
    expect((await effective(a)).chatMaxLlmPerMember).toBe(20);
    expect(await logged("household-defaults")).toBeGreaterThan(0);
  });

  it("shows the Barakah admin what each household may have, and can put one back to the defaults", async () => {
    const seen = await (await send(consolePeople, `/api/console/household?id=${encodeURIComponent(a.id)}`)).json();
    expect(seen.own.limits.smart).toBe(20);
    expect(seen.allowance.aloud).toBe(true);
    expect((await allow(a, { reset: true })).status).toBe(200);
    expect((await effective(a)).enableVoicePtt).toBe(false);
    const after = await (await send(consolePeople, `/api/console/household?id=${encodeURIComponent(a.id)}`)).json();
    expect(after.own).toEqual({});
  });
});

describe("the defaults for every household", () => {
  it("refuses a value it cannot use and saves nothing from that change", async () => {
    const before = await (await send(consoleGet, "/api/console/assistant")).json();
    expect((await send(consolePut, "/api/console/assistant", { method: "PUT", body: { assistant: { chatProvider: "grok" }, defaults: { limits: { questions: -1 } } } })).status).toBe(400);
    const after = await (await send(consoleGet, "/api/console/assistant")).json();
    expect(after.assistant.chatProvider).toBe(before.assistant.chatProvider);
    expect(after.defaults).toEqual(before.defaults);
  });

  it("lets the Barakah admin clear a daily limit back to the most allowed", async () => {
    const save = (defaults) => send(consolePut, "/api/console/assistant", { method: "PUT", body: { defaults } });
    expect((await save({ limits: { questions: 12 } })).status).toBe(200);
    expect((await (await send(consoleGet, "/api/console/assistant")).json()).defaults.limits.questions).toBe(12);
    // The console sends every limit box; an empty one means "the most allowed".
    expect((await save({ limits: {} })).status).toBe(200);
    expect((await (await send(consoleGet, "/api/console/assistant")).json()).defaults.limits.questions).toBeUndefined();
  });
});

describe("the day this arrives", () => {
  it("starts the whole app from the founding household's own choices", async () => {
    const { readFileSync } = await import("node:fs");
    const migration = readFileSync(new URL("../migrations/027_app_settings.sql", import.meta.url), "utf8");
    await asOwner(`delete from app_settings`);
    await withHousehold("home-1", () => sql(
      `insert into household_settings (household_id, key, value) values ('home-1', 'assistant_policy', $1::jsonb)
       on conflict (household_id, key) do update set value = excluded.value`,
      [JSON.stringify({ chatProvider: "claude", chatClaudeModel: "claude-opus-5-5", enableChatLlm: true })]
    ));
    // The migration's seeding statement, exactly as written there.
    const seeding = migration.slice(migration.indexOf("insert into app_settings"), migration.indexOf("do nothing;") + "do nothing".length);
    // Migrations run with every household in view.
    await withEveryHousehold(() => sql(seeding));
    const saved = (await sql(`select value from app_settings where key = 'assistant'`))[0].value;
    expect(saved).toEqual({ chatProvider: "claude", chatClaudeModel: "claude-opus-5-5" });
  });
});

describe("saving a household's whole allowance from the console", () => {
  it("keeps only what differs from the defaults, so the household follows later default changes", async () => {
    await send(consolePut, "/api/console/assistant", { method: "PUT", body: { defaults: { assistant: true, smart: true, aloud: true, live: true, shares: true, perDay: null, limits: {}, languages: null } } });
    const form = { assistant: true, smart: false, aloud: true, live: true, shares: true, perDay: null, limits: { questions: 9 }, languages: null };
    const res = await send(act, "/api/console/household", { method: "POST", body: { id: a.id, action: "allowance", replace: true, allowance: form } });
    expect(res.status).toBe(200);
    expect((await res.json()).own).toEqual({ smart: false, limits: { questions: 9 } });
    // A later change to the defaults reaches what the household did not set apart.
    await send(consolePut, "/api/console/assistant", { method: "PUT", body: { defaults: { live: false } } });
    expect((await effective(a)).enableVoiceS2s).toBe(false);
    expect((await effective(a)).enableChatLlm).toBe(false);
    // Saving the defaults' own values sets nothing apart.
    const same = await send(act, "/api/console/household", { method: "POST", body: { id: a.id, action: "allowance", replace: true, allowance: { assistant: true, smart: true, aloud: true, live: false, shares: true, perDay: null, limits: {}, languages: null } } });
    expect((await same.json()).own).toEqual({});
    expect((await send(act, "/api/console/household", { method: "POST", body: { id: a.id, action: "allowance", replace: true, allowance: { limits: { questions: 5000 } } } })).status).toBe(400);
  });
});
