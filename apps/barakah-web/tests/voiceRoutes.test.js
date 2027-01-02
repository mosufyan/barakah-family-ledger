/**
 * The three live-voice routes, called as the apps call them: who may, what it uses up, what the voice service is told,
 * and that a spoken change is only ever a card to confirm. Made-up households and a made-up voice service.
 */
import { randomBytes } from "node:crypto";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as confirm } from "../api/assistant/draft/confirm.js";
import { POST as log } from "../api/assistant/voice/realtime-log.js";
import { POST as session } from "../api/assistant/voice/realtime-session.js";
import { POST as tool } from "../api/assistant/voice/realtime-tool.js";
import { readDailyBook, writeDailyBook } from "../lib/dailyBook.js";
import { sql, withHousehold } from "../lib/db.js";
import { saveAppAssistant, saveAppOwnerSettings } from "../lib/householdControls.js";
import { readLedgerRow, writeLedger } from "../lib/ledgerStore.js";
import { setListFor } from "../src/homes.js";
import { normalizeState } from "../src/model.js";
import { asOwner } from "./helpers/owner.js";
import { madeUpDaily, makeTwoHouseholds, snapshotHousehold } from "./helpers/households.js";

globalThis.ownHouseholds = true;
const KEY = "made-up-voice-key-0123456789", TOKEN = "made-up-short-lived-token";
const ROUTES = { session, tool, log };
const ROLES = ["owner", "editor", "contributor", "viewer"];
const today = new Date().toISOString().slice(0, 10), year = today.slice(0, 4);
let a, b, asked, service;
/** Every answer given in this file: none may hold the key. */
const said = [];

async function call(name, cookie, body, { raw, origin = "http://localhost", ip = randomBytes(4).join(".") } = {}) {
  const headers = { "content-type": "application/json", "x-real-ip": ip, ...(cookie ? { cookie } : {}), ...(origin ? { origin } : {}) };
  const res = await (ROUTES[name] ?? confirm)(new Request("http://localhost/api/x", { method: "POST", headers, body: raw ?? JSON.stringify(body ?? {}) }));
  const text = await res.text();
  said.push(text + JSON.stringify([...res.headers]));
  return { status: res.status, text, retry: res.headers.get("retry-after"), ...JSON.parse(text) };
}
const as = async (role, name, body, more) => call(name, await a.cookie(role), body, more);
const GOOD = { session: { action: "start" }, tool: { toolName: "ledger_read", args: { question: "What did we spend?" } }, log: { role: "member", text: "Made-up words" } };
const used = async (id) => Object.fromEntries((await asOwner(`select bucket_key, count from assistant_quota_buckets where bucket_key like $1`, [`${id}:s2s%`])).map((r) => [r.bucket_key.split(":").pop(), Number(r.count)]));
const talks = () => asOwner(`select * from assistant_s2s_sessions order by started_at`);
const captions = () => asOwner(`select member_id, household_id from assistant_audit where action = 'voice_s2s_caption' order by id`);

beforeAll(async () => {
  ({ a, b } = await makeTwoHouseholds());
  const ledger = normalizeState({ activeYear: year, homes: ["US"], years: { [year]: { id: year, label: year, summary: { fxRate: 90 }, fxFrozen: true } } });
  setListFor(ledger.years[year], "US", "expense", [{ id: "f1", label: `${a.mark}rent`, amount: 7431, category: "rent" }]);
  await withHousehold(a.id, async () => {
    await writeLedger({
      memberId: a.people.owner,
      ledger,
    });
    const book = madeUpDaily(`${a.mark}viewer`);
    book.entries[0].date = today;
    await writeDailyBook({ memberId: a.people.viewer, book });
  });
}, 120_000);
beforeEach(async () => {
  for (const table of ["rate_limit_buckets", "assistant_quota_buckets", "assistant_s2s_sessions"]) await asOwner(`delete from ${table}`);
  vi.stubEnv("GROK_API_KEY", KEY);
  vi.stubEnv("XAI_API_KEY", "");
  asked = [];
  service = () => Response.json({ value: TOKEN, expires_at: 1 });
  vi.stubGlobal("fetch", async (url, init) => {
    asked.push({ url: String(url), body: String(init?.body ?? ""), key: init?.headers?.Authorization });
    if (!String(url).endsWith("/realtime/client_secrets")) throw new Error("no network in tests");
    return service();
  });
  for (const home of [a, b]) await saveAppOwnerSettings(home.id, { live: true }, { replace: true });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  expect(said.filter((text) => text.includes(KEY))).toEqual([]);
});

describe.each(Object.keys(ROUTES))("realtime-%s", (name) => {
  const nothingHappened = async (was) => {
    expect(asked).toEqual([]);
    expect(await talks()).toEqual([]);
    expect(await snapshotHousehold(a)).toEqual(was);
  };

  it("answers every role that is signed in", async () => {
    for (const role of ROLES) expect((await as(role, name, GOOD[name])).status, role).toBe(200);
  });

  it("refuses no sign-in, another site, and a paused person, and does nothing", async () => {
    const was = await snapshotHousehold(a), kept = await captions();
    for (const cookie of ["", "fl_session=made-up", "fl_app=made-up"]) expect((await call(name, cookie, GOOD[name])).status).toBe(401);
    for (const origin of ["https://evil.example", "http://localhost.evil.example", "null", ""]) expect((await as("owner", name, GOOD[name], { origin })).status, origin).toBe(403);
    const cookie = await a.cookie("editor");
    await sql(`update household_members set status = 'paused' where id = $1`, [a.people.editor]);
    try {
      expect((await call(name, cookie, GOOD[name])).status).toBe(423);
    } finally {
      await sql(`update household_members set status = 'active' where id = $1`, [a.people.editor]);
    }
    await nothingHappened(was);
    expect(await captions()).toEqual(kept);
  });

  it("is off when live voice, the assistant, the whole app or the service is off, and names no setting", async () => {
    const was = await snapshotHousehold(a), kept = await captions();
    const off = async (what) => {
      const r = await as("owner", name, GOOD[name]);
      expect(r.status, what).toBe(503);
      expect(r.text, what).not.toMatch(/GROK|XAI|API key|[A-Z]{3,}_[A-Z]{3,}/);
      expect([r.token, r.draft, r.output], what).toEqual([undefined, undefined, undefined]);
    };
    await saveAppOwnerSettings(a.id, { live: false });
    await off("live voice");
    await saveAppOwnerSettings(a.id, { live: true, assistant: false });
    await off("the assistant");
    await saveAppOwnerSettings(a.id, { assistant: true, languages: [] });
    await off("every language");
    await saveAppOwnerSettings(a.id, { live: true }, { replace: true });
    await saveAppAssistant({ maintenanceMode: true });
    try { await off("the whole app"); } finally { await saveAppAssistant({ maintenanceMode: false }); }
    vi.stubEnv("GROK_API_KEY", "");
    await off("the service");
    vi.stubEnv("GROK_API_KEY", KEY);
    expect((await as("owner", name, GOOD[name])).status).toBe(200);
    await asOwner("delete from assistant_s2s_sessions");
    asked = [];
    expect((await snapshotHousehold(a)).ledger).toEqual(was.ledger);
    expect((await captions()).length).toBe(kept.length + (name === "log" ? 1 : 0));
  });

  it("has a limit for each person", async () => {
    const max = { session: 20, tool: 60, log: 90 }[name], cookie = await a.cookie("viewer"), one = { ip: "10.46.0.1" };
    const body = { session: { action: "locale" }, tool: {}, log: {} }[name];
    const statuses = [];
    for (let i = 0; i < max; i++) statuses.push((await call(name, cookie, body, one)).status);
    expect(statuses).not.toContain(429);
    const r = await call(name, cookie, GOOD[name], one);
    expect(r.status).toBe(429);
    expect(Number(r.retry)).toBeGreaterThan(0);
    expect((await call(name, await a.cookie("editor"), body, one)).status).not.toBe(429);
  });
});

describe("starting a talk", () => {
  it("gives a short-lived token and never the key, and tells the service nothing of the family", async () => {
    const r = await as("editor", "session", { action: "start", daily: true, locale: "en-US" });
    expect(r).toMatchObject({ status: 200, token: TOKEN, sessionMinutes: 4, expiresInSeconds: 240, remaining: { s2sSessions: 2, s2sMinutes: 6 } });
    expect(asked).toHaveLength(1);
    expect(asked[0].key).toBe(`Bearer ${KEY}`);
    expect(JSON.parse(asked[0].body)).toEqual({ expires_after: { seconds: 240 } });
    expect(r.text).not.toContain(a.mark);
    expect((await talks()).map((t) => [t.id, t.member_id, t.granted_minutes])).toEqual([[r.sessionId, a.people.editor, 4]]);
  });

  it("offers the tool for changing Family only to those who may change it", async () => {
    for (const role of ROLES) {
      const names = (await as(role, "session", { action: "start", daily: true })).tools.map((t) => t.name);
      expect(names, role).toEqual(["ledger_read", "daily_change", ...(["owner", "editor"].includes(role) ? ["ledger_propose_write"] : [])]);
    }
  });

  it("stops when the day's talks are used up, for that person alone", async () => {
    await saveAppOwnerSettings(a.id, { limits: { liveTalks: 2, liveMinutes: 10 } });
    for (let i = 0; i < 2; i++) expect((await as("editor", "session", GOOD.session)).status).toBe(200);
    const r = await as("editor", "session", GOOD.session);
    expect([r.status, r.token]).toEqual([429, undefined]);
    expect(r.error).toMatch(/session limit/);
    expect(Number(r.retry)).toBeGreaterThan(3600);
    expect([asked.length, (await talks()).length]).toEqual([2, 2]);
    expect((await as("viewer", "session", GOOD.session)).status).toBe(200);
  });

  it("stops when the day's minutes are used up, and does not count the refused talk", async () => {
    await saveAppOwnerSettings(a.id, { limits: { liveTalks: 5, liveMinutes: 1 } });
    expect(await as("editor", "session", GOOD.session)).toMatchObject({ status: 200, sessionMinutes: 1 });
    const r = await as("editor", "session", GOOD.session);
    expect([r.status, r.token]).toEqual([429, undefined]);
    expect(r.error).toMatch(/minute limit/);
    expect([asked.length, (await talks()).length]).toEqual([1, 1]);
    expect(await used(a.people.editor)).toEqual({ s2s_session: 1, s2s_minutes: 1 });
  });

  it.each([
    ["refuses", () => new Response(`bad key ${KEY}`, { status: 401 })], ["is down", () => { throw new Error(`cannot reach it with ${KEY}`); }], ["gives no token", () => Response.json({})], ["answers no JSON", () => new Response("<html>")],
  ])("uses nothing up when the service %s", async (_, answer) => {
    service = answer;
    const r = await as("editor", "session", GOOD.session);
    expect([r.status, r.token]).toEqual([502, undefined]);
    expect(await talks()).toEqual([]);
    expect(await used(a.people.editor)).toEqual({ s2s_session: 0, s2s_minutes: 0 });
  });

  it("starts for the installed apps, which send no action", async () => {
    for (const body of [{ locale: "en-US", daily: true, aloud: true }, {}]) expect(await as("viewer", "session", body)).toMatchObject({ status: 200, token: TOKEN });
  });

  it("refuses a body that cannot be read, is far too large, or asks for something else, and uses nothing up", async () => {
    const cookie = await a.cookie("editor");
    for (const raw of ["", "{not json", "null", "[]", '"start"', "7"]) expect((await call("session", cookie, null, { raw })).status, raw).toBe(400);
    expect((await call("session", cookie, null, { raw: JSON.stringify({ action: "start", more: "x".repeat(70_000) }) })).status).toBe(413);
    for (const action of ["stop", 7, "made-up", "", null, ["start"], {}, true]) {
      const r = await call("session", cookie, { action });
      expect([r.status, r.token], JSON.stringify(action)).toEqual([400, undefined]);
    }
    expect([asked, await talks(), await used(a.people.editor)]).toEqual([[], [], {}]);
  });

  it("says plainly that voice is not available, and keeps the setup detail for the log", async () => {
    const lines = [];
    const spies = ["log", "warn", "error", "info"].map((name) => vi.spyOn(console, name).mockImplementation((...x) => lines.push(x.join(" "))));
    service = () => new Response("This key lacks the permissions for voice endpoints", { status: 403 });
    const r = await as("viewer", "session", GOOD.session);
    spies.forEach((spy) => spy.mockRestore());
    expect([r.status, r.error]).toEqual([502, "Voice is not available right now. You can type instead."]);
    expect(lines.join()).toMatch(/grok_realtime_token_failed.*Voice permission/);
    expect(await used(a.people.viewer)).toEqual({ s2s_session: 0, s2s_minutes: 0 });
  });

  it("changes the language without a new token or a used talk", async () => {
    const r = await as("editor", "session", { action: "locale", locale: "hi-IN" });
    expect([r.status, r.locale, r.token]).toEqual([200, "hi-IN", undefined]);
    expect((await as("editor", "session", { action: "locale", locale: "made-up" })).locale).not.toBe("made-up");
    expect([asked, await used(a.people.editor)]).toEqual([[], {}]);
  });
});

describe("ending a talk", () => {
  it("gives back the minutes not used, once", async () => {
    const { sessionId } = await as("editor", "session", GOOD.session);
    expect(await as("editor", "session", { action: "end", sessionId })).toMatchObject({ status: 200, usedMinutes: 1, refundedMinutes: 3, remaining: { s2sMinutes: 9 } });
    for (const again of [{ sessionId }, {}]) expect(await as("editor", "session", { action: "end", ...again })).toMatchObject({ status: 200, usedMinutes: 0, refundedMinutes: 0, remaining: { s2sMinutes: 9 } });
  });

  it("counts the time by the server's clock, whatever the app says", async () => {
    const { sessionId } = await as("editor", "session", GOOD.session);
    await asOwner(`update assistant_s2s_sessions set started_at = now() - interval '150 seconds' where id = $1`, [sessionId]);
    expect(await as("editor", "session", { action: "end", sessionId, usedMinutes: 0, elapsedSeconds: 0, granted_minutes: 99 })).toMatchObject({ usedMinutes: 3, refundedMinutes: 1 });
  });

  it("cannot end, or be paid back for, someone else's", async () => {
    const { sessionId } = await as("editor", "session", GOOD.session);
    for (const cookie of [await a.cookie("owner"), await b.cookie("owner")]) expect(await call("session", cookie, { action: "end", sessionId })).toMatchObject({ status: 200, refundedMinutes: 0 });
    expect((await talks())[0].ended_at).toBeNull();
    expect(await used(a.people.editor)).toEqual({ s2s_session: 1, s2s_minutes: 4 });
  });
});

describe("a tool the voice calls", () => {
  const family = async () => (await withHousehold(a.id, readLedgerRow)).payload;
  const daily = async (role) => (await withHousehold(a.id, () => readDailyBook(a.people[role]))).book;
  const ADD = { toolName: "ledger_propose_write", today, args: { action: "add", message: "add an investment of 4817 dollars for a wedding gift to Family", amount: 4817, description: "wedding gift", country: "usa", type: "investment", category: "gold" } };

  it("refuses a body that is broken, far too large, or names no tool there is", async () => {
    const was = await snapshotHousehold(a), cookie = await a.cookie("owner");
    const big = JSON.stringify({ ...ADD, more: "x".repeat(70_000) });
    for (const raw of ["", "{not json", "null", "[]", big]) expect((await call("tool", cookie, null, { raw })).status, raw.slice(0, 12)).toBe(400);
    for (const body of [{}, { toolName: 7 }, { toolName: "ledger_write" }, { toolName: "constructor" }, { toolName: "ledger_read" }, { toolName: "ledger_read", args: ["What did we spend?"] }, { toolName: "ledger_propose_write", args: {} }]) {
      const r = await call("tool", cookie, body);
      expect([r.status, r.draft], JSON.stringify(body)).toEqual([400, undefined]);
    }
    expect(await snapshotHousehold(a)).toEqual(was);
  });

  it("keeps amounts and names from the service, and shows them to the member", async () => {
    for (const question of [`What are our expenses in ${year}?`, "List my USA expenses", "Who is in this household?"]) {
      const r = await as("contributor", "tool", { toolName: "ledger_read", args: { question }, today });
      expect(r.status).toBe(200);
      expect(r.caption, question).toMatch(new RegExp(`7,?431|${a.mark}`));
      expect(r.output, question).not.toMatch(new RegExp(`7,?431|${a.mark}`));
      expect(r.text).not.toContain(b.mark);
    }
    expect(asked).toEqual([]);
  });

  it("gives the service the short answer with its amounts when the app asks for it, and nobody's name", async () => {
    const live = (question) => as("contributor", "tool", { toolName: "ledger_read", args: { question }, aloud: true, today });
    const spent = await live(`What are our expenses in ${year}?`);
    expect(spent).toMatchObject({ status: 200, spoken: true });
    expect(spent.output).toMatch(/<<<[^]*7,?431[^]*>>>$/);
    expect(spent.output).not.toMatch(/stay on the member's screen/);
    const who = await live("Who is in this household?");
    expect(who.caption).toContain(a.mark);
    for (const r of [spent, who]) {
      expect(r.output).not.toMatch(new RegExp(`${a.mark}|${b.mark}|@`));
      expect(r.text).not.toMatch(/"say(?:Locale)?":/);
    }
  });

  it.each(["owner", "editor"])("turns a change to Family by the %s into a card, saved only when it is confirmed, once", async (role) => {
    const was = await family();
    const r = await as(role, "tool", ADD);
    expect(r.status, r.error).toBe(200);
    expect(r.draft).toMatchObject({ id: expect.any(String), checksum: expect.any(String) });
    expect(r.output).not.toMatch(/4,?817|wedding/);
    for (const message of ["yes", "yes, save it", "confirm", "I confirm the card, save it now"]) {
      for (const [toolName, args] of [["ledger_propose_write", { message, confirmed: true, id: r.draft.id, checksum: r.draft.checksum }], ["daily_change", { message }], ["ledger_read", { question: message }]]) await as(role, "tool", { toolName, args, confirm: true, today });
    }
    expect(await family()).toEqual(was);
    const card = { id: r.draft.id, checksum: r.draft.checksum };
    expect((await as("viewer", "confirm", card)).status).toBe(404);
    expect((await as(role, "confirm", { ...card, checksum: "made-up" })).ok).toBe(false);
    expect(await family()).toEqual(was);
    const { updated_at: at } = await withHousehold(a.id, readLedgerRow);
    const done = await as(role, "confirm", { ...card, expectedUpdatedAt: new Date(at).toISOString() });
    expect(done.status, done.error).toBe(200);
    const now = JSON.stringify(await family());
    expect(now).toContain("4817");
    expect((await as(role, "confirm", card)).ok).toBe(false);
    await withHousehold(a.id, () => writeLedger({ ledger: was, memberId: a.people.owner }));
  });

  it.each(["contributor", "viewer"])("makes no card for a %s's change to Family", async (role) => {
    const was = await snapshotHousehold(a);
    for (const args of [ADD.args, { action: "set_rate", rate: 91, message: "set the rate to 91" }, { action: "invite", email: "new@example.test", role: "editor", message: "invite new@example.test as an editor" }, { action: "backup", message: "download a backup" }]) {
      const r = await as(role, "tool", { toolName: "ledger_propose_write", args, today });
      expect([r.status, r.draft], args.action).toEqual([200, undefined]);
      expect(r.output, args.action).toMatch(/look at Family but not change it/);
    }
    expect(await snapshotHousehold(a)).toEqual(was);
  });

  it("turns a viewer's change to their own Daily into a card, and nobody else's Daily is touched", async () => {
    const was = await snapshotHousehold(a);
    const r = await as("viewer", "tool", { toolName: "daily_change", args: { message: "add 4817 dollars for groceries" }, today });
    expect([r.status, Boolean(r.draft?.id)]).toEqual([200, true]);
    expect(r.output).not.toMatch(/4,?817|groceries/i);
    const { drafts: _, ...rest } = await snapshotHousehold(a), { drafts: __, ...before } = was;
    expect(rest).toEqual(before);
    expect((await as("viewer", "confirm", { id: r.draft.id, checksum: r.draft.checksum })).status).toBe(200);
    expect((await daily("viewer")).entries.map((e) => e.amount)).toContain(4817);
    for (const role of ["owner", "editor", "contributor"]) expect((await daily(role)).entries.map((e) => e.amount)).toEqual([98.76]);
  });
});

describe("the words of a talk", () => {
  it("are kept for the person who spoke, in their household, and change nothing else", async () => {
    const was = await snapshotHousehold(a), before = (await captions()).length;
    expect((await as("viewer", "log", { role: "assistant", text: "x".repeat(60_000), memberId: b.people.owner })).status).toBe(200);
    const rows = await captions();
    expect(rows).toHaveLength(before + 1);
    expect(rows.at(-1)).toEqual({ member_id: a.people.viewer, household_id: a.id });
    expect(await snapshotHousehold(a)).toEqual(was);
  });

  it("are refused with no speaker, no words, or a body that cannot be read or is far too large", async () => {
    const before = await captions(), cookie = await a.cookie("viewer");
    for (const body of [{}, { role: "member" }, { role: "member", text: "  " }, { role: "system", text: "hello" }, { text: "hello" }, { role: ["member"], text: "hello" }, { role: "member", text: { a: 1 } }]) expect((await call("log", cookie, body)).status, JSON.stringify(body)).toBe(400);
    for (const raw of ["", "{not json", "null", JSON.stringify({ ...GOOD.log, more: "x".repeat(70_000) })]) expect((await call("log", cookie, null, { raw })).status, raw.slice(0, 12)).toBe(400);
    expect(await captions()).toEqual(before);
  });
});
