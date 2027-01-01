/**
 * Every route, every method, against what must be refused: no sign-in, the wrong role, the
 * Admin console reached with a household sign-in, a request from another site, and every kind
 * of broken input. A refusal is a plain 4xx with a plain message, never a 5xx, never code or
 * database words, and leaves both households exactly as they were.
 *
 * Who may call what lives in tests/helpers/routeTable.js; a new route fails here until it is listed.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createSession, hashPassword } from "../lib/auth.js";
import { createAppSession } from "../lib/appOwner.js";
import { sql } from "../lib/db.js";
import { makeTwoHouseholds, snapshotHousehold } from "./helpers/households.js";
import { INTERNALS, METHODS, ROUTES, everyHandler, routeFiles } from "./helpers/routeTable.js";

// These tests choose their household themselves.
globalThis.ownHouseholds = true;
// Nothing here may reach the internet (exchange rates, email, push).
vi.stubGlobal("fetch", async () => {
  throw new Error("no network in tests");
});

const ORIGIN = "http://localhost";
let a;
let b;
let handlers;
let appCookie;
let lastIp = 0;
/** A new address for each request, so one route's limits never decide another's answer. */
const nextIp = () => `10.${(lastIp >> 16) & 255}.${(lastIp >> 8) & 255}.${lastIp++ & 255}`;

function call({ handler, path, method }, { cookie = "", origin = ORIGIN, referer, body, raw, query = "", headers = {} } = {}) {
  const init = { method, headers: { "content-type": "application/json", "x-real-ip": nextIp(), ...headers } };
  if (cookie) init.headers.cookie = cookie;
  if (origin) init.headers.origin = origin;
  if (referer) init.headers.referer = referer;
  if (method !== "GET" && method !== "HEAD") {
    if (raw !== undefined) init.body = raw;
    else init.body = JSON.stringify(body ?? {});
  }
  return handler(new Request(`${ORIGIN}${path}${query}`, init));
}

/** The answer as text and, when it is JSON, as an object. */
async function read(res) {
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  return { status: res.status, text, body };
}

/** A refusal must say why, in words a person can read. */
function plainRefusal(r, where) {
  const problems = [];
  if (!r.body || r.body.ok !== false) problems.push(`${where}: not a JSON refusal (${r.text.slice(0, 80)})`);
  else if (typeof r.body.error !== "string" || !r.body.error.trim()) problems.push(`${where}: no message`);
  else if (INTERNALS.test(r.body.error)) problems.push(`${where}: message shows internals: ${r.body.error}`);
  if (INTERNALS.test(r.text) && /stack|\.js:\d|node_modules|pglite|postgres/i.test(r.text)) problems.push(`${where}: answer shows internals`);
  return problems;
}

/** A sign-in that is allowed to call this route, so only the thing under test can refuse it. */
async function allowedCookie(who) {
  if (who === "app") return appCookie;
  if (who === "public") return "";
  return a.cookie("owner");
}

const both = async () => ({ a: await snapshotHousehold(a), b: await snapshotHousehold(b) });
const DISABLED = new Set(["/api/auth/apple/callback", "/api/auth/apple/start", "/api/auth/google/callback", "/api/auth/google/start"]);

beforeAll(async () => {
  ({ a, b } = await makeTwoHouseholds());
  handlers = await everyHandler();
  await sql(`insert into app_owners (id, email, password_hash, totp_secret) values (1, 'app@example.test', $1, 'x') on conflict do nothing`, [hashPassword("made-up console password")]);
  appCookie = (await createAppSession()).cookie.split(";")[0];
}, 120_000);

describe("the route table", () => {
  it("says who may call every route and method there is, and nothing that is not there", () => {
    const files = routeFiles();
    expect(files.filter((f) => !(f in ROUTES))).toEqual([]);
    expect(Object.keys(ROUTES).filter((f) => !files.includes(f))).toEqual([]);
    const listed = Object.entries(ROUTES).flatMap(([file, methods]) => Object.keys(methods).map((m) => `${m} ${file}`)).sort();
    const real = handlers.map((h) => `${h.method} ${h.file}`).sort();
    expect(real).toEqual(listed);
    expect(handlers.every((h) => METHODS.includes(h.method))).toBe(true);
  });

  it("is written down in docs/route-test-matrix.md, route by route", () => {
    const doc = readFileSync(join(import.meta.dirname, "..", "docs", "route-test-matrix.md"), "utf8");
    const missing = handlers.filter((h) => !new RegExp(`\\|\\s*\`${h.path}\`\\s*\\|\\s*${h.method}\\s*\\|`).test(doc)).map((h) => `${h.method} ${h.path}`);
    expect(missing).toEqual([]);
  });
});

describe("without a sign-in", () => {
  it("refuses every route that needs one with 401 and a plain message, and changes nothing", { timeout: 120_000 }, async () => {
    const before = await both();
    const problems = [];
    for (const h of handlers.filter((x) => x.who !== "public")) {
      for (const [label, cookie] of [
        ["no cookie", ""],
        ["made-up household cookie", "fl_session=not-a-real-session"],
        ["broken cookie", "fl_session=%E0%A4%A; fl_app=%"],
        ["made-up console cookie", `fl_app=${"0".repeat(64)}`],
      ]) {
        const r = await read(await call(h, { cookie, body: { id: a.people.owner, ledger: {}, expectedUpdatedAt: new Date().toISOString() } }));
        if (r.status !== 401) problems.push(`${h.method} ${h.path} (${label}): ${r.status} ${r.text.slice(0, 80)}`);
        else problems.push(...plainRefusal(r, `${h.method} ${h.path} (${label})`));
      }
    }
    expect(problems).toEqual([]);
    expect(await both()).toEqual(before);
  });

  it("refuses a console sign-in that has run out", async () => {
    const stale = (await createAppSession()).cookie.split(";")[0];
    await sql(`update app_owner_sessions set expires_at = now() - interval '1 second'`);
    const me = handlers.find((h) => h.path === "/api/console/me");
    expect((await call(me, { cookie: stale })).status).toBe(401);
    expect((await call(me, { cookie: appCookie })).status).toBe(401);
    appCookie = (await createAppSession()).cookie.split(";")[0];
    expect((await call(me, { cookie: appCookie })).status).toBe(200);
  });
});

describe("the wrong role", () => {
  /** Who must be refused for each kind of route, and with what. */
  const refused = {
    write: [["contributor", 403], ["viewer", 403]],
    owner: [["editor", 403], ["contributor", 403], ["viewer", 403]],
    founder: [["owner", 403], ["editor", 403], ["contributor", 403], ["viewer", 403]],
    app: [["owner", 401], ["editor", 401], ["contributor", 401], ["viewer", 401]],
  };

  it("refuses viewers and contributors writing, editors doing the owner's work, and households in the Admin console; nothing changes", { timeout: 180_000 }, async () => {
    const before = await both();
    const problems = [];
    let probed = 0;
    for (const h of handlers) {
      for (const [role, status] of refused[h.who] || []) {
        probed += 1;
        const body = { id: b.people.editor, memberId: a.people.editor, role: "owner", hours: 24, ledger: { years: {} }, expectedUpdatedAt: new Date().toISOString(), email: "made-up@example.test", household: b.id };
        const r = await read(await call(h, { cookie: await a.cookie(role), body, query: `?household=${b.id}&id=${b.people.owner}` }));
        if (r.status !== status) problems.push(`${h.method} ${h.path} as ${role}: ${r.status}, wanted ${status} (${r.text.slice(0, 80)})`);
        else problems.push(...plainRefusal(r, `${h.method} ${h.path} as ${role}`));
      }
    }
    expect(probed).toBeGreaterThan(80);
    expect(problems).toEqual([]);
    expect(await both()).toEqual(before);
  });

  it("refuses the Barakah admin's console sign-in on every household route", { timeout: 120_000 }, async () => {
    const before = await both();
    const problems = [];
    for (const h of handlers.filter((x) => ["member", "write", "owner", "founder"].includes(x.who))) {
      const r = await read(await call(h, { cookie: appCookie, body: {} }));
      if (r.status !== 401) problems.push(`${h.method} ${h.path}: ${r.status}`);
    }
    expect(problems).toEqual([]);
    expect(await both()).toEqual(before);
  });
});

describe("a request from another site", () => {
  const mutating = () => handlers.filter((h) => h.method !== "GET" && !DISABLED.has(h.path));

  it("is refused on every route that changes anything, whoever is signed in, and changes nothing", { timeout: 180_000 }, async () => {
    const before = await both();
    const problems = [];
    for (const h of mutating()) {
      for (const [label, headers] of [
        ["another site", { origin: "https://evil.example" }],
        ["a look-alike site", { origin: "http://localhost.evil.example" }],
        ["the same host on another port", { origin: "http://localhost:4444" }],
        ["a null origin", { origin: "null" }],
        ["another site's page", { origin: "", referer: "https://evil.example/page" }],
        ["a broken page address", { origin: "", referer: "not a url" }],
        ["no origin at all", { origin: "" }],
      ]) {
        const r = await read(await call(h, { cookie: await allowedCookie(h.who), ...headers, body: { id: a.people.editor, email: "made-up@example.test", password: "made-up-password-1", hours: 24 } }));
        if (r.status !== 403) problems.push(`${h.method} ${h.path} from ${label}: ${r.status} ${r.text.slice(0, 80)}`);
        else problems.push(...plainRefusal(r, `${h.method} ${h.path} from ${label}`));
      }
    }
    expect(problems).toEqual([]);
    expect(await both()).toEqual(before);
  });

  it("the routes left out of that check only answer that they are turned off", async () => {
    for (const h of handlers.filter((x) => DISABLED.has(x.path))) {
      const r = await read(await call(h, { origin: "https://evil.example" }));
      expect(r.status, `${h.method} ${h.path}`).toBe(503);
      expect(r.body.error).toMatch(/not enabled/i);
    }
  });
});

describe("broken input", () => {
  const FIELDS = [
    "id", "ids", "memberId", "member", "email", "emails", "password", "newPassword", "currentPassword", "code", "recoveryCode", "token", "inviteToken",
    "mfaToken", "name", "role", "action", "amount", "hours", "ledger", "book", "expectedUpdatedAt", "of", "today", "on", "private", "subscription",
    "topics", "question", "message", "text", "sessionId", "draftId", "checksum", "typedConfirm", "entry", "kind", "type", "data", "avatarData", "household",
    "householdId", "status", "settings", "policy", "reason", "note", "date", "locale", "title", "answer", "csrf", "challengeId", "turnstileToken", "intent",
    "payload", "months", "years", "body", "salt", "maxOpens", "hasPassword", "emailKey", "theme", "daily", "history", "audio", "transcript", "tool", "args",
    "callId", "enabled", "liveAgentEnabled", "shares", "approve", "proof", "confirm", "phrase", "to", "due", "key", "assistant", "defaults", "validateOnly", "pendingWrite", "place", "country",
  ];
  const every = (value) => Object.fromEntries(FIELDS.map((f) => [f, value]));
  const DEEP = `${"[".repeat(5000)}${"]".repeat(5000)}`;
  const VALUES = {
    "an over-long word": "x".repeat(5000),
    "a negative number": -1,
    "zero": 0,
    "a huge number": 1e308,
    "NaN as text": "NaN",
    "Infinity as text": "Infinity",
    "a nested object": { $gt: "", toString: "x", __proto__: { admin: true } },
    "a list": ["a", { b: 1 }, null],
    "true": true,
    "null": null,
    "an impossible date": "2026-02-30T25:61:00Z",
    "markup and a path": "../../etc/passwd\u0000<script>alert(1)</script>",
    "an empty word": "",
  };
  const RAW = {
    "broken JSON": "{not json",
    "an empty body": "",
    "a JSON list": "[1,2,3]",
    "a JSON word": "\"just text\"",
    "JSON null": "null",
    "a JSON number": "123",
    "deep nesting": DEEP,
    "bytes that are not UTF-8": new Uint8Array([0x7b, 0x22, 0xff, 0xfe, 0x22, 0x3a, 0x31, 0x7d]),
    "a prototype trick": "{\"__proto__\":{\"role\":\"owner\"},\"constructor\":{\"prototype\":{\"admin\":true}}}",
  };
  /** Routes that do the same thing whatever the body says, so success is the right answer. */
  const IGNORES_BODY = {
    "POST /api/auth/logout": "signs out whoever is signed in",
    "POST /api/auth/logout-all": "signs out every device of whoever is signed in",
    "POST /api/console/logout": "ends the console sign-in, if any",
    "DELETE /api/auth/avatar": "clears the picture",
    "DELETE /api/grant": "ends the grant, if any",
    "DELETE /api/handover": "stops the handover, if any",
    "POST /api/console/health": "sends the operator a test alert",
    "POST /api/console/assistant": "tests the connections to the chat services",
    "POST /api/access-request/challenge": "hands out a new question for the access form",
    "POST /api/auth/passkeys/sign-in-options": "hands out a new question for a device; the same for everyone",
    "POST /api/auth/bootstrap/start": "answers the same whatever is sent, so no one learns the owner's address",
    "POST /api/auth/mfa/disable": "the authenticator is already off for these made-up people, so there is nothing to check",
  };
  /** Settings saved part by part: what is not valid is left as it was, and the answer shows what is kept. */
  const KEEPS_WHAT_IS_VALID = {
    "PUT /api/owner/assistant/policy": "household assistant settings",
    "PUT /api/console/assistant": "Barakah admin assistant settings",
  };
  /** Routes where any words at all are good input: a question is a question. */
  const ANY_TEXT = { "POST /api/assistant/ask": "answers whatever was asked" };
  /** Turned off, or waiting for an outside service, on this test server: 503 with a plain message. */
  const SERVICE_OFF = new Set([
    ...DISABLED,
    "/api/assistant/voice/turn", "/api/assistant/voice/realtime-session", "/api/assistant/voice/realtime-tool", "/api/assistant/voice/realtime-log",
    "/api/console/ask", "/api/auth/bootstrap",
  ]);

  function judge(h, label, r, problems, value) {
    const where = `${h.method} ${h.path} with ${label}`;
    if (r.status >= 500 && !(SERVICE_OFF.has(h.path) && r.status === 503)) {
      problems.push(`${where}: ${r.status} ${r.text.slice(0, 120)}`);
      return;
    }
    if (r.status < 400) {
      const key = `${h.method} ${h.path}`;
      if (!(key in IGNORES_BODY) && !(key in KEEPS_WHAT_IS_VALID) && !(key in ANY_TEXT && typeof value === "string")) problems.push(`${where}: accepted (${r.status}) ${r.text.slice(0, 120)}`);
      return;
    }
    problems.push(...plainRefusal(r, where));
  }

  it("never fails, never shows internals and never takes broken input as good, on any route", { timeout: 300_000 }, async () => {
    // Settings are stored whole on their first save; save them once, so a refused change can be seen as no change.
    const policy = handlers.find((h) => h.method === "PUT" && h.path === "/api/owner/assistant/policy");
    expect((await call(policy, { cookie: await a.cookie("owner"), body: {} })).status).toBe(200);
    const before = await both();
    const problems = [];
    for (const h of handlers.filter((x) => x.method !== "GET")) {
      for (const [label, value] of Object.entries(VALUES)) {
        judge(h, label, await read(await call(h, { cookie: await allowedCookie(h.who), body: every(value) })), problems, value);
      }
      for (const [label, raw] of Object.entries(RAW)) {
        judge(h, label, await read(await call(h, { cookie: await allowedCookie(h.who), raw })), problems);
      }
    }
    expect(problems).toEqual([]);
    expect(await both()).toEqual(before);
  });

  /** Routes that refuse an unreadable body for a reason that comes first, with that reason. */
  const REFUSED_FIRST = {
    "POST /api/console/become": [403, "only the first household's owner may ask, so who is asking is checked before the body"],
    "POST /api/start": [410, "no readable link in the body is the same as a link that no longer works"],
    "POST /api/auth/confirm": [401, "no readable password is a wrong password"],
    "POST /api/auth/mfa/setup": [401, "no readable password is a wrong password"],
    "DELETE /api/console/starts": [404, "the link to withdraw is named in the address, not the body"],
  };

  it("refuses a body that is too large with 400 or 413, before reading it all", { timeout: 120_000 }, async () => {
    // The tests above have used up this one person's tries at their password.
    await sql(`delete from rate_limit_buckets where bucket_key like 'global:confirm-password:%'`);
    const before = await both();
    const problems = [];
    const bigger = (size) => JSON.stringify({ ledger: { years: {} }, book: {}, data: "x".repeat(size), expectedUpdatedAt: new Date().toISOString() });
    const [big, huge] = [bigger(4_200_000), bigger(26_000_000)];
    // A household's books and a Daily may be larger than anything else that is sent.
    const BOOKS = ["/api/ledger", "/api/daily"];
    for (const h of handlers.filter((x) => x.method !== "GET" && !(`${x.method} ${x.path}` in IGNORES_BODY))) {
      const r = await read(await call(h, { cookie: await allowedCookie(h.who), raw: BOOKS.includes(h.path) ? huge : big }));
      const wanted = SERVICE_OFF.has(h.path) ? [400, 413, 503] : REFUSED_FIRST[`${h.method} ${h.path}`] ? [REFUSED_FIRST[`${h.method} ${h.path}`][0]] : [400, 413];
      if (!wanted.includes(r.status)) problems.push(`${h.method} ${h.path}: ${r.status} ${r.text.slice(0, 80)}`);
      else problems.push(...plainRefusal(r, `${h.method} ${h.path} too large`));
    }
    expect(problems).toEqual([]);
    expect(await both()).toEqual(before);
  });

  it("never fails on a strange address, on any route that reads one", { timeout: 120_000 }, async () => {
    const problems = [];
    const queries = [
      `?${FIELDS.map((f) => `${f}=${"x".repeat(3000)}`).slice(0, 10).join("&")}`,
      `?id=%E0%A4%A&of=%FF&household=%00&token=..%2F..%2F&entry=-1&today=2026-13-45&limit=-5&before=NaN&after=1e308&page=abc`,
      `?id[]=1&id[]=2&of[$gt]=&household=${b.id}&token=${"0".repeat(200)}`,
    ];
    for (const h of handlers.filter((x) => x.method === "GET")) {
      for (const query of queries) {
        const r = await read(await call(h, { cookie: await allowedCookie(h.who), query }));
        if (r.status >= 500 && !(DISABLED.has(h.path) && r.status === 503)) problems.push(`GET ${h.path}${query.slice(0, 40)}: ${r.status} ${r.text.slice(0, 120)}`);
        else if (r.status >= 400) problems.push(...plainRefusal(r, `GET ${h.path}${query.slice(0, 40)}`));
        // The Barakah admin sees every household's name and people, never their money; a household sees only its own.
        if (h.who !== "app" && r.text.includes(b.mark)) problems.push(`GET ${h.path}: shows the other household`);
      }
    }
    expect(problems).toEqual([]);
  });
});

describe("a NUL character in the address", () => {
  it("is refused with 400 on every route, before it reaches the database", { timeout: 120_000 }, async () => {
    const before = await both();
    const problems = [];
    for (const h of handlers) {
      const r = await read(await call(h, { cookie: await allowedCookie(h.who), query: "?id=%00&household=a%00b&sessionId=%00&token=%00&before=%00", body: {} }));
      if (r.status !== 400) problems.push(`${h.method} ${h.path}: ${r.status} ${r.text.slice(0, 80)}`);
      else problems.push(...plainRefusal(r, `${h.method} ${h.path}`));
    }
    expect(problems).toEqual([]);
    expect(await both()).toEqual(before);
  });
});

describe("a household sign-in for a person who was paused", () => {
  it("stops working at once on every household route, with 423 and a plain message, and changes nothing", { timeout: 120_000 }, async () => {
    const cookie = (await createSession(a.people.editor)).cookie.split(";")[0];
    await sql(`update household_members set status = 'paused' where id = $1`, [a.people.editor]);
    const before = await both();
    const problems = [];
    try {
      for (const h of handlers.filter((x) => ["member", "write"].includes(x.who))) {
        const r = await read(await call(h, { cookie, body: { ledger: {}, expectedUpdatedAt: new Date().toISOString() } }));
        if (r.status !== 423) problems.push(`${h.method} ${h.path}: ${r.status}`);
        else problems.push(...plainRefusal(r, `${h.method} ${h.path} paused`));
      }
      expect(await both()).toEqual(before);
    } finally {
      await sql(`update household_members set status = 'active' where id = $1`, [a.people.editor]);
    }
    expect(problems).toEqual([]);
  });
});
