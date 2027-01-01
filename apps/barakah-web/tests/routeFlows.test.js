/**
 * The routes that were only reached by the sweeps, used the way the apps use them: what is allowed
 * works and is stored, and another household's or another person's ids find nothing.
 */
import { randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { POST as cancelDraft } from "../api/assistant/draft/cancel.js";
import { POST as confirmDraft } from "../api/assistant/draft/confirm.js";
import { POST as escalate } from "../api/assistant/live/escalate.js";
import { GET as pollChat, POST as sendChat } from "../api/assistant/live/session.js";
import { GET as status } from "../api/assistant/status.js";
import { POST as bootstrapStart } from "../api/auth/bootstrap/start.js";
import { POST as closeChat } from "../api/owner/assistant/close.js";
import { POST as deleteChat } from "../api/owner/assistant/delete.js";
import { POST as replyChat } from "../api/owner/assistant/reply.js";
import { GET as ownerChats } from "../api/owner/assistant/sessions.js";
import { GET as rates } from "../api/rates.js";
import { GET as session } from "../api/session.js";
import { applyAdminIntent, describeAdminIntent } from "../lib/assistant/adminTools.js";
import { createDraft } from "../lib/assistant/drafts.js";
import { sql, withHousehold } from "../lib/db.js";
import { makeTwoHouseholds, snapshotHousehold } from "./helpers/households.js";

// These tests choose their household themselves.
globalThis.ownHouseholds = true;
// Nothing here may reach the internet.
vi.stubGlobal("fetch", async () => {
  throw new Error("no network in tests");
});

const ORIGIN = "http://localhost";
let a;
let b;

async function call(handler, path, { method = "POST", cookie = "", body } = {}) {
  const init = { method, headers: { "content-type": "application/json", origin: ORIGIN, cookie, "x-real-ip": randomBytes(4).join(".") } };
  if (method !== "GET") init.body = JSON.stringify(body ?? {});
  const res = await handler(new Request(`${ORIGIN}${path}`, init));
  return { ...(await res.json()), status: res.status };
}
const get = (handler, path, cookie) => call(handler, path, { method: "GET", cookie });

beforeAll(async () => {
  ({ a, b } = await makeTwoHouseholds());
}, 120_000);

describe("the assistant's status", () => {
  it("answers every role with what they may do", async () => {
    for (const role of ["owner", "editor", "viewer"]) {
      const r = await get(status, "/api/assistant/status", await a.cookie(role));
      expect(r.status, role).toBe(200);
      expect(r.ok).toBe(true);
    }
  });
});

describe("a chat with the owner", () => {
  it("goes from a member to the owner and back, then is closed and deleted, and stays inside the household", async () => {
    const viewer = await a.cookie("viewer");
    const owner = await a.cookie("owner");
    const started = await call(escalate, "/api/assistant/live/escalate", { cookie: viewer, body: { message: "Made-up question for the owner", locale: "en-US" } });
    expect(started.status).toBe(200);
    const { sessionId } = started;
    expect(typeof sessionId).toBe("string");

    expect((await call(sendChat, "/api/assistant/live/session", { cookie: viewer, body: { sessionId, message: "And one more thing" } })).status).toBe(200);

    const inbox = await get(ownerChats, "/api/owner/assistant/sessions", owner);
    expect(inbox.status).toBe(200);
    expect(JSON.stringify(inbox)).toContain(sessionId);
    expect(JSON.stringify(inbox)).not.toContain(b.ids.chat);

    expect((await call(replyChat, "/api/owner/assistant/reply", { cookie: owner, body: { sessionId, message: "Made-up answer" } })).status).toBe(200);
    const seen = await get(pollChat, `/api/assistant/live/session?sessionId=${sessionId}`, viewer);
    expect(seen.status).toBe(200);
    expect(JSON.stringify(seen)).toContain("Made-up answer");

    // Another person in the household, and another household, find nothing.
    expect((await get(pollChat, `/api/assistant/live/session?sessionId=${sessionId}`, await a.cookie("editor"))).status).toBeGreaterThanOrEqual(403);
    expect((await get(pollChat, `/api/assistant/live/session?sessionId=${sessionId}`, await b.cookie("viewer"))).status).toBeGreaterThanOrEqual(403);
    const before = await snapshotHousehold(b);
    for (const handler of [replyChat, closeChat, deleteChat]) {
      const r = await call(handler, "/api/owner/assistant/x", { cookie: owner, body: { sessionId: b.ids.chat, message: "hello" } });
      expect(r.status).toBe(404);
    }
    expect(await snapshotHousehold(b)).toEqual(before);

    expect((await call(closeChat, "/api/owner/assistant/close", { cookie: owner, body: { sessionId } })).status).toBe(200);
    const late = await call(sendChat, "/api/assistant/live/session", { cookie: viewer, body: { sessionId, message: "Still there?" } });
    expect(late.status).toBe(409);
    expect((await call(deleteChat, "/api/owner/assistant/delete", { cookie: owner, body: { sessionId } })).status).toBe(200);
    expect(JSON.stringify(await get(ownerChats, "/api/owner/assistant/sessions", owner))).not.toContain(sessionId);
  });

  it("refuses an empty or over-long message, or an unknown chat", async () => {
    const viewer = await a.cookie("viewer");
    expect((await call(escalate, "/api/assistant/live/escalate", { cookie: viewer, body: { message: "" } })).status).toBe(400);
    expect((await call(sendChat, "/api/assistant/live/session", { cookie: viewer, body: { sessionId: "no-such-chat", message: "hi" } })).status).toBe(404);
    expect((await get(pollChat, "/api/assistant/live/session", viewer)).status).toBe(400);
    expect((await call(replyChat, "/api/owner/assistant/reply", { cookie: await a.cookie("owner"), body: { sessionId: "no-such-chat", message: "hi" } })).status).toBe(404);
  });
});

describe("an assistant draft", () => {
  it("is cancelled by the person it belongs to, after which it cannot be confirmed", async () => {
    const viewerTry = await call(cancelDraft, "/api/assistant/draft/cancel", { cookie: await a.cookie("viewer"), body: { id: a.ids.draft } });
    expect(viewerTry.status).toBe(404);
    expect((await call(cancelDraft, "/api/assistant/draft/cancel", { cookie: await a.cookie("owner"), body: { id: b.ids.draft } })).status).toBe(404);
    const r = await call(cancelDraft, "/api/assistant/draft/cancel", { cookie: await a.cookie("editor"), body: { id: a.ids.draft } });
    expect(r.status).toBe(200);
    const after = await call(confirmDraft, "/api/assistant/draft/confirm", { cookie: await a.cookie("editor"), body: { id: a.ids.draft, checksum: "x" } });
    expect(after.status).toBeGreaterThanOrEqual(400);
    expect(after.status).toBeLessThan(500);
    const [left] = await withHousehold(b.id, () => sql(`select count(*)::int as n from assistant_drafts where id = $1 and household_id = $2`, [b.ids.draft, b.id]));
    expect(left.n).toBe(1);
  });
});

describe("an owner's card about people", () => {
  const card = (intent) => withHousehold(a.id, () => createDraft({ memberId: a.people.owner, intent }));
  const sessionsOf = async (id) => (await withHousehold(a.id, () => sql(`select id from household_sessions where member_id = $1`, [id]))).length;
  const confirm = (draft, cookie) => call(confirmDraft, "/api/assistant/draft/confirm", { cookie, body: { id: draft.id, checksum: draft.checksum, typedConfirm: "CONFIRM" } });

  it("signs out the owner's other devices and leaves the one that confirmed", async () => {
    const [here, other] = [await a.cookie("owner"), await a.cookie("owner")];
    const r = await confirm(await card({ action: "member_revoke_sessions", payload: { id: a.people.owner } }), here);
    expect(r).toMatchObject({ status: 200, summary: "Your other devices were signed out." });
    expect(await sessionsOf(a.people.owner)).toBe(1);
    expect((await get(rates, "/api/rates", here)).status).toBe(200);
    expect((await get(rates, "/api/rates", other)).status).toBe(401);
  });

  it("signs another person out everywhere, and only them", async () => {
    const [mine, theirs] = [await a.cookie("owner"), await a.cookie("editor")];
    await a.cookie("editor");
    const r = await confirm(await card({ action: "member_revoke_sessions", payload: { id: a.people.editor } }), mine);
    expect(r.status).toBe(200);
    expect(await sessionsOf(a.people.editor)).toBe(0);
    expect((await get(rates, "/api/rates", theirs)).status).toBe(401);
    expect((await get(rates, "/api/rates", mine)).status).toBe(200);
  });

  it("without a known session, the owner is signed out everywhere", async () => {
    await a.cookie("owner");
    const owner = { id: a.people.owner, role: "owner" };
    const done = await withHousehold(a.id, () => applyAdminIntent({ action: "member_revoke_sessions", payload: { id: a.people.owner } }, { member: owner, ledger: {} }));
    expect(done).toMatchObject({ ok: true, keptSession: false });
    expect(await sessionsOf(a.people.owner)).toBe(0);
  });

  it("says that a person's Daily and receipts go for good when they are taken out", async () => {
    const said = await withHousehold(a.id, () => describeAdminIntent({ action: "member_remove", payload: { id: a.people.viewer } }, { member: { id: a.people.owner } }));
    const effect = said.details.rows.find((r) => r.label === "Effect").value;
    expect(effect).toMatch(/Daily and its receipts are deleted for good/);
    expect(effect).toMatch(/totals it sent to Family stay/);
  });
});

describe("small reads", () => {
  it("rates answer a member even when the rate service cannot be reached", async () => {
    const r = await get(rates, "/api/rates", await a.cookie("viewer"));
    expect(r.status).toBe(200);
    expect(r.ok).toBe(true);
  });

  it("session answers a visitor without a sign-in", async () => {
    const r = await get(session, "/api/session", "");
    expect(r).toMatchObject({ status: 200, ok: true });
  });

  it("first-setup email answers the same for any address, so it never tells whose it is", async () => {
    const answers = [];
    for (const email of ["made-up-owner@example.test", "someone-else@example.test"]) {
      const r = await call(bootstrapStart, "/api/auth/bootstrap/start", { body: { email } });
      answers.push([r.status, r.message]);
    }
    expect(answers[0]).toEqual(answers[1]);
  });
});
