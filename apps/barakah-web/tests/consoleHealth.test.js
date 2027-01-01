import { beforeAll, describe, expect, it } from "vitest";
import { GET as health, POST as alertTest } from "../api/console/health.js";
import { GET as signIns } from "../api/owner/sign-ins.js";
import { createAppSession } from "../lib/appOwner.js";
import { sql, withHousehold } from "../lib/db.js";
import { recordSecurityEvent } from "../lib/securityEvents.js";
import { makeTwoHouseholds } from "./helpers/households.js";
import { asOwner, madeUpMember } from "./helpers/owner.js";

globalThis.ownHouseholds = true;

let a;
let b;
let app;
const ORIGIN = "http://localhost";
const send = (route, url, { method = "GET", cookie = app, origin = ORIGIN } = {}) =>
  route(new Request(`${ORIGIN}${url}`, { method, headers: { "content-type": "application/json", origin, cookie }, body: method === "GET" ? undefined : "{}" }));

beforeAll(async () => {
  ({ a, b } = await makeTwoHouseholds());
  await sql(`insert into app_owners (id, email, password_hash, totp_secret) values (1, 'app@example.test', 'x', 'x') on conflict do nothing`);
  app = (await createAppSession()).cookie.split(";")[0];
  await withHousehold(a.id, () => recordSecurityEvent({ kind: "login_failed", subject: "someone@example.test" }));
  await asOwner(`update security_events set household_id = $1 where household_id is null or household_id = 'home-1'`, [a.id]);
}, 120_000);

describe("App health and metrics are the Barakah admin's", () => {
  it("refuses a household owner, and anyone signed out", async () => {
    expect((await send(health, "/api/console/health", { cookie: await a.cookie("owner") })).status).toBe(401);
    expect((await send(health, "/api/console/health", { cookie: "" })).status).toBe(401);
    expect((await send(alertTest, "/api/console/health", { method: "POST", cookie: await a.cookie("owner") })).status).toBe(401);
    expect((await send(alertTest, "/api/console/health", { method: "POST", origin: "https://evil.example" })).status).toBe(403);
  });

  it("gives the Barakah admin health and counts for every household, and never money or words", async () => {
    const res = await send(health, "/api/console/health");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.metrics.households.total).toBeGreaterThanOrEqual(2);
    expect(body.metrics.byHousehold.map((h) => h.id)).toEqual(expect.arrayContaining([a.id, b.id]));
    expect(typeof body.health.recent5xx).toBe("number");
    const text = JSON.stringify(body);
    expect(text).not.toMatch(/payload|amount|summary|subject_hash|subjectHash|password|email/i);
  });

  it("counts what the assistant was used for: confirmed changes, and the day's questions and spoken turns", async () => {
    const { appendAssistantAudit } = await import("../lib/assistant/audit.js");
    const { consumeQuota } = await import("../lib/assistant/quotas.js");
    // A count belongs to a member of a household.
    await madeUpMember("made-up-member", a.id);
    await madeUpMember("another-made-up", b.id);
    const before = (await (await send(health, "/api/console/health")).json()).metrics.assistant;
    const had = (kind) => before.usedToday.find((k) => k.kind === kind)?.count || 0;
    await withHousehold(a.id, async () => {
      await appendAssistantAudit({ memberId: "made-up-member", action: "draft_confirmed", summary: "A made-up change", meta: {} });
      for (const kind of ["question", "question", "question", "voice"]) await consumeQuota({ memberId: "made-up-member", kind, policy: {} });
    });
    await withHousehold(b.id, () => consumeQuota({ memberId: "another-made-up", kind: "question", policy: {} }));
    const { assistant } = (await (await send(health, "/api/console/health")).json()).metrics;
    expect(assistant.last30).toBe(before.last30 + 1);
    expect(assistant.byKind.find((k) => k.kind === "draft_confirmed").count).toBe((before.byKind.find((k) => k.kind === "draft_confirmed")?.count || 0) + 1);
    const used = (kind) => assistant.usedToday.find((k) => k.kind === kind)?.count || 0;
    expect([used("question") - had("question"), used("voice") - had("voice")]).toEqual([4, 1]);
    // Kinds and counts only: never who asked.
    expect(JSON.stringify(assistant)).not.toMatch(/made-up/);
  });

  it("shows a household owner only their own household's sign-in activity", async () => {
    const mine = await (await send(signIns, "/api/owner/sign-ins", { cookie: await a.cookie("owner") })).json();
    const theirs = await (await send(signIns, "/api/owner/sign-ins", { cookie: await b.cookie("owner") })).json();
    expect(mine.events.length).toBeGreaterThan(0);
    expect(theirs.events.length).toBe(0);
    expect((await send(signIns, "/api/owner/sign-ins", { cookie: await a.cookie("editor") })).status).toBe(403);
  });
});
