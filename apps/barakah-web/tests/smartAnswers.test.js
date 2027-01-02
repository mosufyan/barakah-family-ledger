/**
 * "Understand me better": a person's own yes to sending a question's words to an AI service. Off for everyone, theirs
 * alone to change, and only for the notice they read.
 */
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, PUT } from "../api/smart-answers.js";
import { CHAT_PROVIDERS } from "../lib/assistant/policy.js";
import { publicMember, requireMember } from "../lib/auth.js";
import { sql, withHousehold } from "../lib/db.js";
import { saveAppOwnerSettings, saveHouseholdDefaults } from "../lib/householdControls.js";
import { readLedgerRow } from "../lib/ledgerStore.js";
import { NOTICE, NOTICE_VERSION, saidYes, servicesInUse } from "../lib/smartAnswers.js";
import { makeTwoHouseholds, snapshotHousehold } from "./helpers/households.js";
import { asOwner } from "./helpers/owner.js";

globalThis.ownHouseholds = true;
vi.stubEnv("GROK_API_KEY", "made-up-not-a-key");
vi.stubEnv("ANTHROPIC_API_KEY", "");
vi.stubGlobal("fetch", async () => { throw new Error("no network in tests"); });

const ORIGIN = "http://localhost";
let a;
let b;

async function call(method, cookie, body, headers = {}) {
  const init = { method, headers: { "content-type": "application/json", origin: ORIGIN, cookie, "x-real-ip": randomBytes(4).join("."), ...headers } };
  if (method !== "GET") init.body = typeof body === "string" ? body : JSON.stringify(body);
  const res = await (method === "GET" ? GET : PUT)(new Request(`${ORIGIN}/api/smart-answers`, init));
  return { ...(await res.json()), status: res.status, headers: res.headers };
}
const yes = (cookie, more = {}) => call("PUT", cookie, { on: true, notice: NOTICE_VERSION, ...more });
const rowOf = async (id) => (await sql(`select smart_answers_at, smart_answers_notice from household_members where id = $1`, [id]))[0];
const memberOf = async (cookie) => (await requireMember(new Request(`${ORIGIN}/api/ledger`, { headers: { cookie } }))).member;

beforeAll(async () => { ({ a, b } = await makeTwoHouseholds()); });
beforeEach(async () => {
  await saveHouseholdDefaults({ assistant: true, smart: true });
  await sql(`update household_members set smart_answers_at = null, smart_answers_notice = null`);
});

describe("the notice", () => {
  it("has a new number when its words change, so everyone is asked again", () => {
    const words = createHash("sha256").update(JSON.stringify([NOTICE.title, NOTICE.about, NOTICE.parts.map((x) => [x.id, x.title, x.words])])).digest("hex").slice(0, 16);
    // Changed the words? Raise NOTICE_NUMBER in lib/smartAnswers.js, then write the new pair here.
    expect({ [NOTICE_VERSION]: words }).toEqual({ "2-grok-claude": "2d615d4fcb48b51b" });
  });

  it("names every service a question may go to", () => {
    const all = servicesInUse({ chatProvider: CHAT_PROVIDERS[0], chatFallbackEnabled: true }, Object.fromEntries(CHAT_PROVIDERS.map((id) => [id, true])));
    expect(all.map((x) => x.id)).toEqual(CHAT_PROVIDERS);
    const said = NOTICE.parts.find((x) => x.id === "service").words;
    for (const { id, name, by } of all) {
      expect(said).toContain(`${name}, made by ${by}`);
      expect(NOTICE_VERSION.split("-")).toContain(id);
    }
  });

  it("says which are in use: the chosen one, the backup only when it is on, and none without a key", () => {
    const both = { grok: true, claude: true };
    const ids = (...given) => servicesInUse(...given).map((x) => x.id);
    expect(ids({ chatProvider: "claude", chatFallbackEnabled: true }, both)).toEqual(["claude", "grok"]);
    expect(ids({ chatProvider: "claude", chatFallbackEnabled: false }, both)).toEqual(["claude"]);
    expect(ids({ chatProvider: "claude", chatFallbackEnabled: true }, { grok: true, claude: false })).toEqual(["grok"]);
    expect(ids({ chatProvider: "claude", chatFallbackEnabled: false }, { grok: true, claude: false })).toEqual([]);
  });
});

describe("whether somebody said yes", () => {
  it("is no for anything unexpected", () => {
    const now = new Date();
    expect(saidYes({ smart_answers_at: now, smart_answers_notice: NOTICE_VERSION })).toBe(true);
    expect(saidYes({ smart_answers_at: now.toISOString(), smart_answers_notice: NOTICE_VERSION })).toBe(true);
    for (const row of [null, undefined, {}, { smartAnswers: true }, { smart_answers_at: now }, { smart_answers_notice: NOTICE_VERSION }, { smart_answers_at: now, smart_answers_notice: "0" },
      { smart_answers_at: true, smart_answers_notice: NOTICE_VERSION }, { smart_answers_at: 1, smart_answers_notice: NOTICE_VERSION }, { smart_answers_at: "soon", smart_answers_notice: NOTICE_VERSION },
      { smart_answers_at: new Date("x"), smart_answers_notice: NOTICE_VERSION }, { smart_answers_at: now, smart_answers_notice: [NOTICE_VERSION] }]) expect(saidYes(row)).toBe(false);
  });

  it("is on the signed-in member for every route, always true or false", async () => {
    const cookie = await a.cookie("editor");
    expect((await memberOf(cookie)).smartAnswers).toBe(false);
    await yes(cookie);
    expect((await memberOf(cookie)).smartAnswers).toBe(true);
    await sql(`update household_members set smart_answers_notice = '0-grok' where id = $1`, [a.people.editor]);
    expect((await memberOf(cookie)).smartAnswers).toBe(false);
  });

  it("is not told to anyone else in the household", async () => {
    await yes(await a.cookie("editor"));
    const member = await memberOf(await a.cookie("editor"));
    expect(JSON.stringify(publicMember(member))).not.toMatch(/smart/i);
    const { GET: people } = await import("../api/members.js");
    const list = await (await people(new Request(`${ORIGIN}/api/members`, { headers: { cookie: await a.cookie("owner") } }))).text();
    expect(list).toContain(a.people.editor);
    expect(list).not.toMatch(/smart_?answers/i);
    // Nor in the household's history or its sign-in activity.
    expect(JSON.stringify(await withHousehold(a.id, () => readLedgerRow()))).not.toMatch(/smart_?answers|understand/i);
    expect(JSON.stringify(await asOwner(`select * from security_events`))).not.toMatch(/smart|understand/i);
  });
});

describe("/api/smart-answers", () => {
  it("is off until the person says yes, and turns off again", async () => {
    const cookie = await a.cookie("editor");
    const first = await call("GET", cookie);
    expect(first).toMatchObject({ status: 200, ok: true, on: false, askAgain: false, available: true, services: [{ id: "grok", name: "Grok", by: "xAI" }], notice: { version: NOTICE_VERSION, title: "Understand me better" } });
    expect(first.headers.get("cache-control")).toContain("no-store");
    expect(await yes(cookie)).toMatchObject({ status: 200, on: true });
    expect(await call("GET", cookie)).toMatchObject({ on: true });
    expect((await rowOf(a.people.editor)).smart_answers_at).toBeTruthy();
    expect(await call("PUT", cookie, { on: false })).toMatchObject({ status: 200, on: false });
    expect(await rowOf(a.people.editor)).toEqual({ smart_answers_at: null, smart_answers_notice: null });
  });

  it("works for every role, viewers too", async () => {
    for (const role of ["owner", "editor", "contributor", "viewer"]) {
      expect(await yes(await a.cookie(role))).toMatchObject({ status: 200, on: true });
      expect((await rowOf(a.people[role])).smart_answers_notice).toBe(NOTICE_VERSION);
    }
  });

  it("changes only the person signed in, whatever ids are sent", async () => {
    const before = await snapshotHousehold(b);
    const given = { id: a.people.viewer, memberId: a.people.viewer, member: a.people.viewer, householdId: b.id, household_id: b.id };
    expect(await yes(await a.cookie("owner"), given)).toMatchObject({ status: 200, on: true });
    const on = await sql(`select id from household_members where smart_answers_at is not null`);
    expect(on.map((x) => x.id)).toEqual([a.people.owner]);
    expect(await yes(await b.cookie("owner"), { id: a.people.viewer })).toMatchObject({ on: true });
    expect((await rowOf(a.people.viewer)).smart_answers_at).toBeNull();
    expect(await snapshotHousehold(b)).toEqual(before);
  });

  it("asks again when the notice has changed", async () => {
    const cookie = await a.cookie("viewer");
    await sql(`update household_members set smart_answers_at = now(), smart_answers_notice = '0-grok' where id = $1`, [a.people.viewer]);
    expect(await call("GET", cookie)).toMatchObject({ on: false, askAgain: true });
    for (const notice of ["0-grok", undefined, null, 1, [NOTICE_VERSION], `${NOTICE_VERSION} `]) expect((await yes(cookie, { notice })).status).toBe(409);
    expect((await rowOf(a.people.viewer)).smart_answers_notice).toBe("0-grok");
    expect(await yes(cookie)).toMatchObject({ on: true, askAgain: false });
    await sql(`update household_members set smart_answers_at = now(), smart_answers_notice = '0-grok' where id = $1`, [a.people.viewer]);
    expect(await call("PUT", cookie, { on: false })).toMatchObject({ on: false, askAgain: false });
  });

  it("refuses a yes when the household does not have it, and still takes a no", async () => {
    const cookie = await a.cookie("editor");
    await yes(cookie);
    for (const off of [{ smart: false }, { assistant: false }]) {
      await saveAppOwnerSettings(a.id, off);
      expect(await call("GET", cookie)).toMatchObject({ on: true, available: false });
      expect(await yes(await a.cookie("viewer"))).toMatchObject({ status: 403 });
      expect((await rowOf(a.people.viewer)).smart_answers_at).toBeNull();
      expect(await call("GET", await b.cookie("editor"))).toMatchObject({ available: true });
      await saveAppOwnerSettings(a.id, { smart: true, assistant: true });
    }
    await saveAppOwnerSettings(a.id, { smart: false });
    expect(await call("PUT", cookie, { on: false })).toMatchObject({ status: 200, on: false });
    await saveAppOwnerSettings(a.id, { smart: true });
  });

  it("is not there while no service has a key", async () => {
    vi.stubEnv("GROK_API_KEY", "");
    vi.stubEnv("XAI_API_KEY", "");
    const cookie = await a.cookie("editor");
    expect(await call("GET", cookie)).toMatchObject({ available: false, services: [] });
    expect((await yes(cookie)).status).toBe(403);
    vi.stubEnv("GROK_API_KEY", "made-up-not-a-key");
  });

  it("refuses other sites, people who are not signed in, and bad input", async () => {
    const cookie = await a.cookie("editor");
    expect((await call("PUT", cookie, { on: true, notice: NOTICE_VERSION }, { origin: "https://elsewhere.example" })).status).toBe(403);
    expect((await call("GET", "")).status).toBe(401);
    expect((await yes("")).status).toBe(401);
    for (const body of [{}, { on: "true", notice: NOTICE_VERSION }, { on: 1, notice: NOTICE_VERSION }, { on: null }, [], [true], "null", "{", "", "true"]) expect((await call("PUT", cookie, body)).status, JSON.stringify(body)).toBe(400);
    expect((await rowOf(a.people.editor)).smart_answers_at).toBeNull();
  });

  it("limits how often it can be changed", async () => {
    const cookie = await b.cookie("contributor");
    const ip = { "x-real-ip": "198.51.100.77" };
    const said = [];
    for (let i = 0; i < 31; i += 1) said.push((await call("PUT", cookie, { on: false }, ip)).status);
    expect([said[29], said[30]]).toEqual([200, 429]);
  });

  it("goes with the person when they are removed", async () => {
    const cookie = await b.cookie("viewer");
    await yes(cookie);
    await sql(`delete from household_members where id = $1`, [b.people.viewer]);
    expect(await rowOf(b.people.viewer)).toBeUndefined();
    expect((await call("GET", cookie)).status).toBe(401);
    expect((await yes(cookie)).status).toBe(401);
  });
});

it("the migration can run twice, keeps a yes, and refuses half of one", async () => {
  await yes(await a.cookie("editor"));
  const file = fs.readFileSync(new URL("../migrations/047_smart_answers_choice.sql", import.meta.url), "utf8").replace(/^\s*--.*$/gm, "");
  for (const one of file.split(";").filter((x) => x.trim())) await asOwner(one);
  expect((await rowOf(a.people.editor)).smart_answers_notice).toBe(NOTICE_VERSION);
  await expect(sql(`update household_members set smart_answers_at = null where id = $1`, [a.people.editor])).rejects.toThrow();
});
