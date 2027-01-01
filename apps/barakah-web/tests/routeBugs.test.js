/**
 * Bugs found by the route sweep (tests/routeMatrix.test.js), each pinned down on its own.
 */
import { randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { POST as ask } from "../api/assistant/ask.js";
import { POST as login } from "../api/auth/login.js";
import { POST as bootstrap } from "../api/auth/bootstrap.js";
import { POST as forgot } from "../api/auth/forgot-password.js";
import { gateAssistantVoiceS2s } from "../lib/assistant/voiceRealtime.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";
import { GET as consoleLog } from "../api/console/log.js";
import { POST as grant } from "../api/grant.js";
import { GET as getLedger, PUT as putLedger } from "../api/ledger.js";
import { POST as changeMember } from "../api/members.js";
import { createAppSession } from "../lib/appOwner.js";
import { sql, withHousehold } from "../lib/db.js";
import { activeGrant } from "../lib/grants.js";
import { readJson } from "../lib/http.js";
import { writeLedger } from "../lib/ledgerStore.js";
import { validateEmail } from "../lib/validate.js";
import { yearMetrics } from "../src/calc.js";
import { makeTwoHouseholds } from "./helpers/households.js";

// These tests choose their household themselves.
globalThis.ownHouseholds = true;

const ORIGIN = "http://localhost";
let a;

async function call(handler, path, { method = "POST", cookie = "", body, raw } = {}) {
  const init = { method, headers: { "content-type": "application/json", origin: ORIGIN, cookie, "x-real-ip": randomBytes(4).join(".") } };
  if (method !== "GET") init.body = raw ?? JSON.stringify(body ?? {});
  const res = await handler(new Request(`${ORIGIN}${path}`, init));
  return { ...(await res.json()), status: res.status };
}

beforeAll(async () => {
  ({ a } = await makeTwoHouseholds());
}, 120_000);

describe("a value named toString, valueOf or __proto__", () => {
  it("is dropped when a body is read, so String() on it cannot fail", async () => {
    const req = new Request(`${ORIGIN}/x`, { method: "POST", body: '{"email":{"toString":"x","valueOf":1,"__proto__":{"admin":true}},"ok":1}' });
    const body = await readJson(req);
    expect(body).toEqual({ email: {}, ok: 1 });
    expect(String(body.email)).toBe("[object Object]");
    expect(Object.getPrototypeOf(body.email)).toBe(Object.prototype);
  });

  it("in a sign-in is a plain 400, not a 500", async () => {
    const r = await call(login, "/api/auth/login", { raw: '{"email":{"toString":"x"},"password":{"toString":"x"}}' });
    expect(r.status).toBe(400);
    expect(r.error).not.toMatch(/went wrong|could not/i);
  });
});

describe("the NUL character", () => {
  it("is taken out of words in a body, since the database cannot store it", async () => {
    const body = await readJson(new Request(`${ORIGIN}/x`, { method: "POST", body: JSON.stringify({ note: "Rent\u0000 paid", list: ["a\u0000b"] }) }));
    expect(body).toEqual({ note: "Rent paid", list: ["ab"] });
  });

  it("in a ledger line is saved without it, not refused with a 500", async () => {
    const cookie = await a.cookie("owner");
    const { updatedAt } = await call(getLedger, "/api/ledger", { method: "GET", cookie });
    const ledger = { years: { 2026: { summary: { fxRate: 83 }, items: [{ id: "nul1", label: "School\u0000 fees", amount: 5, category: "education" }] } } };
    const r = await call(putLedger, "/api/ledger", { method: "PUT", cookie, body: { ledger, expectedUpdatedAt: updatedAt } });
    expect(r.status).toBe(200);
    const after = await call(getLedger, "/api/ledger", { method: "GET", cookie });
    expect(after.ledger.years["2026"].items[0].label).toBe("School fees");
  });

  it("in a member change is a plain 4xx, not a 500", async () => {
    const r = await call(changeMember, "/api/members", { cookie: await a.cookie("owner"), body: { id: "x\u0000y", role: "editor" } });
    expect(r.status).toBe(404);
  });

  it("in the address is refused with 400 before any route reads it", async () => {
    await sql(`insert into app_owners (id, email, password_hash, totp_secret) values (1, 'app@example.test', 'x', 'x') on conflict do nothing`);
    const app = (await createAppSession()).cookie.split(";")[0];
    const r = await call(consoleLog, "/api/console/log?household=%00", { method: "GET", cookie: app });
    expect(r).toMatchObject({ status: 400, error: "That address is not valid." });
    expect((await call(consoleLog, "/api/console/log?household=home-1", { method: "GET", cookie: app })).status).toBe(200);
  });
});

describe("values of the wrong kind", () => {
  it("a grant is given only for a number of hours, not true, \"24\" or [24]", async () => {
    const cookie = await a.cookie("owner");
    for (const hours of [true, "24", [24], { valueOf: 24 }]) {
      expect((await call(grant, "/api/grant", { cookie, body: { hours } })).status).toBe(400);
    }
    expect(await activeGrant(a.id)).toBeNull();
    expect((await call(grant, "/api/grant", { cookie, body: { hours: 24 } })).status).toBe(200);
    expect(await activeGrant(a.id)).not.toBeNull();
    await sql(`delete from household_grants where household_id = $1`, [a.id]);
  });

  it("a role is a word, not a list holding one", async () => {
    const r = await call(changeMember, "/api/members", { cookie: await a.cookie("owner"), body: { id: a.people.viewer, role: ["editor"] } });
    expect(r.status).toBe(400);
    const [row] = await sql(`select role from household_members where id = $1`, [a.people.viewer]);
    expect(row.role).toBe("viewer");
  });

  it("an email is words, not a list holding one", () => {
    expect(validateEmail(["made-up@example.test"]).ok).toBe(false);
    expect(validateEmail({ toString: () => "made-up@example.test" }).ok).toBe(false);
    expect(validateEmail(" Made-Up@Example.test ")).toEqual({ ok: true, email: "made-up@example.test" });
  });
});

describe("messages a signed-out visitor can see", () => {
  it("do not name the server's settings when first setup is not available", async () => {
    const saved = process.env.OWNER_NOTIFY_EMAIL;
    delete process.env.OWNER_NOTIFY_EMAIL;
    try {
      const r = await call(bootstrap, "/api/auth/bootstrap", { body: { email: "made-up@example.test", password: "made-up-password-1", name: "Made-up" } });
      if (r.status === 503) expect(r.error).toBe("This isn't available yet. Ask the Barakah admin.");
      expect(JSON.stringify(r)).not.toMatch(/OWNER_NOTIFY|Secrets|RESEND|GMAIL/);
    } finally {
      if (saved !== undefined) process.env.OWNER_NOTIFY_EMAIL = saved;
    }
  });
});

describe("messages that name no server settings", () => {
  const SETTINGS = /[A-Z]{3,}_[A-Z_]{3,}|Secrets/;

  it("a password reset when email is not set up", async () => {
    const saved = ["RESEND_API_KEY", "GMAIL_APP_PASSWORD", "SMTP_PASS"].map((k) => [k, process.env[k]]);
    for (const [k] of saved) delete process.env[k];
    try {
      const r = await call(forgot, "/api/auth/forgot-password", { body: { email: "made-up@example.test" } });
      expect(JSON.stringify(r)).not.toMatch(SETTINGS);
    } finally {
      for (const [k, v] of saved) if (v !== undefined) process.env[k] = v;
    }
  });

  it("live voice turned on without its service", () => {
    const saved = [process.env.GROK_API_KEY, process.env.XAI_API_KEY];
    delete process.env.GROK_API_KEY;
    delete process.env.XAI_API_KEY;
    try {
      const gate = gateAssistantVoiceS2s({ member: { id: "m", role: "owner" }, policy: { ...DEFAULT_ASSISTANT_POLICY, enableVoiceS2s: true } });
      expect(gate.ok).toBe(false);
      expect(gate.message).not.toMatch(SETTINGS);
    } finally {
      if (saved[0] !== undefined) process.env.GROK_API_KEY = saved[0];
      if (saved[1] !== undefined) process.env.XAI_API_KEY = saved[1];
    }
  });
});

describe("a ledger year saved without its summary", () => {
  it("is counted with a rate of 1 instead of failing", () => {
    expect(yearMetrics({ items: [{ amount: 10 }], income: [{ amount: 30 }] })).toMatchObject({ incomePool: expect.any(Number) });
  });

  it("does not stop the assistant answering", async () => {
    await withHousehold(a.id, () => writeLedger({ ledger: { years: { 2026: { items: [{ id: "s1", label: "Rent", amount: 10, category: "housing" }] } } }, memberId: a.people.owner }));
    const r = await call(ask, "/api/assistant/ask", { cookie: await a.cookie("owner"), body: { message: "How did 2026 go?" } });
    expect(r.status).toBe(200);
    expect(typeof r.answer).toBe("string");
  });
});
