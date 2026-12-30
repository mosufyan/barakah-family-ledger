import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_ASSISTANT_POLICY,
  sanitizeAssistantPolicy,
} from "../lib/assistant/policy.js";
import { consumeQuota } from "../lib/assistant/quotas.js";
import {
  appendLiveMessage,
  closeLiveSession,
  deleteLiveSession,
  createLiveSession,
  gateAssistantEscalate,
  gateOwnerLiveInbox,
  listOwnerLiveSessions,
  pollLiveSession,
} from "../lib/assistant/liveSessions.js";
import { renderLiveAgentEscalatePanel } from "../src/assistant/liveAgent.js";
import { renderOwnerLiveInboxPanel } from "../src/assistant/ownerChatUi.js";
import { madeUpMember } from "./helpers/owner.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const memberViewer = { id: "v1", role: "viewer", name: "V", email: "v@example.com" };
const memberOwner = { id: "o1", role: "owner", name: "O", email: "o@example.com" };

const policy = sanitizeAssistantPolicy(DEFAULT_ASSISTANT_POLICY);

function miniEsc(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

describe("live agent API routes", () => {
  it("member routes enforce escalate cap, CSRF, and live quota", () => {
    const escalate = readFileSync(join(root, "api/assistant/live/escalate.js"), "utf8");
    const session = readFileSync(join(root, "api/assistant/live/session.js"), "utf8");
    expect(escalate).toMatch(/gateAssistantEscalate/);
    expect(escalate).toMatch(/consumeQuota/);
    expect(escalate).toMatch(/kind:\s*["']live["']/);
    expect(escalate).toMatch(/rejectCrossOrigin/);
    expect(session).toMatch(/pollLiveSession/);
    expect(session).toMatch(/appendLiveMessage/);
  });

  it("owner inbox routes are owner-only", () => {
    const sessions = readFileSync(join(root, "api/owner/assistant/sessions.js"), "utf8");
    const reply = readFileSync(join(root, "api/owner/assistant/reply.js"), "utf8");
    const close = readFileSync(join(root, "api/owner/assistant/close.js"), "utf8");
    const remove = readFileSync(join(root, "api/owner/assistant/delete.js"), "utf8");
    expect(remove).toMatch(/rejectCrossOrigin/);
    for (const src of [sessions, reply, close, remove]) {
      expect(src).toMatch(/roles:\s*\[["']owner["']\]/);
      expect(src).toMatch(/gateOwnerLiveInbox/);
    }
    expect(reply).toMatch(/appendLiveMessage/);
    expect(close).toMatch(/closeLiveSession/);
  });
});

describe("gateAssistantEscalate", () => {
  it("rejects owners even when escalate is forced on", () => {
    const gate = gateAssistantEscalate({
      member: memberOwner,
      policy: {
        ...policy,
        roleDefaults: {
          ...policy.roleDefaults,
          owner: { ...policy.roleDefaults.owner, escalate: true },
        },
      },
      quota: { ok: true, remaining: 3 },
    });
    expect(gate.ok).toBe(false);
    expect(gate.status).toBe(403);
    expect(gate.message).toMatch(/viewers and editors/i);
  });

  it("requires escalate capability", () => {
    const gate = gateAssistantEscalate({
      member: memberViewer,
      policy: {
        ...policy,
        memberOverrides: { v1: { escalate: false } },
      },
      quota: { ok: true, remaining: 3 },
    });
    expect(gate.ok).toBe(false);
    expect(gate.status).toBe(403);
  });

  it("blocks when live session quota exhausted", () => {
    const gate = gateAssistantEscalate({
      member: memberViewer,
      policy,
      quota: { ok: false, remaining: 0 },
    });
    expect(gate.ok).toBe(false);
    expect(gate.status).toBe(429);
  });

  it("blocks when live handoff disabled", () => {
    const gate = gateAssistantEscalate({
      member: memberViewer,
      policy: { ...policy, chatOfferLiveAgent: false },
      quota: { ok: true, remaining: 2 },
    });
    expect(gate.ok).toBe(false);
    expect(gate.status).toBe(503);
  });
});

describe("gateOwnerLiveInbox", () => {
  it("allows owner when inbox enabled", () => {
    const gate = gateOwnerLiveInbox({ member: memberOwner, policy });
    expect(gate.ok).toBe(true);
  });

  it("denies non-owner", () => {
    const gate = gateOwnerLiveInbox({ member: { ...memberViewer, role: "editor" }, policy });
    expect(gate.ok).toBe(false);
    expect(gate.status).toBe(403);
  });
});

describe("live session persistence", () => {
  it("creates session, polls messages, owner replies, closes", async () => {
    const memberId = await madeUpMember(`live-m-${Date.now()}`);
    const livePolicy = sanitizeAssistantPolicy({
      ...DEFAULT_ASSISTANT_POLICY,
      chatMaxLiveSessionsPerMember: 5,
    });
    await consumeQuota({ memberId, kind: "live", policy: livePolicy });

    const created = await createLiveSession({
      memberId,
      locale: "en-US",
      message: "Need help with zakat",
      policy: livePolicy,
    });
    expect(created.sessionId).toMatch(/^[a-f0-9]{32}$/);
    expect(created.status).toBe("open");

    const poll1 = await pollLiveSession({
      sessionId: created.sessionId,
      memberId,
      afterId: 0,
    });
    expect(poll1.ok).toBe(true);
    expect(poll1.messages.length).toBe(1);
    expect(poll1.messages[0].sender).toBe("member");
    expect(poll1.messages[0].body).toMatch(/zakat/i);

    await appendLiveMessage({
      sessionId: created.sessionId,
      sender: "owner",
      body: "Happy to help — which year?",
    });

    const poll2 = await pollLiveSession({
      sessionId: created.sessionId,
      memberId,
      afterId: poll1.messages[0].id,
    });
    expect(poll2.messages[0].sender).toBe("owner");

    const inbox = await listOwnerLiveSessions();
    expect(inbox.find((s) => s.id === created.sessionId)?.lastSender).toBe("owner");

    const closed = await closeLiveSession({
      sessionId: created.sessionId,
      ownerMemberId: memberOwner.id,
    });
    expect(closed.ok).toBe(true);

    const pollClosed = await pollLiveSession({
      sessionId: created.sessionId,
      memberId,
      afterId: 0,
    });
    expect(pollClosed.status).toBe("closed");

    const target = { sessionId: created.sessionId, ownerMemberId: memberOwner.id };
    expect((await deleteLiveSession(target)).ok).toBe(true);
    expect((await deleteLiveSession(target)).reason).toBe("not_found");
    expect(
      (await pollLiveSession({ sessionId: created.sessionId, memberId, afterId: 0 })).reason
    ).toBe("not_found");
  });
});

describe("live agent UI contracts", () => {
  it("member escalate panel exposes poll hooks", () => {
    const html = renderLiveAgentEscalatePanel({ escapeHtml: miniEsc, escapeAttr: miniEsc });
    expect(html).toContain('data-assistant-live-escalate="1"');
    expect(html).toContain('data-assistant-live-session');
    expect(html).toContain('data-assistant-live-messages="1"');
  });

  it("owner inbox panel exposes session list and reply composer", () => {
    const html = renderOwnerLiveInboxPanel({
      sessions: [{ id: "s1", memberId: "v1", preview: "Hi", status: "open" }],
      escapeHtml: miniEsc,
      escapeAttr: miniEsc,
    });
    expect(html).toContain('data-owner-live-inbox="1"');
    expect(html).toContain('data-owner-live-session-id="s1"');
    expect(html).toContain('data-owner-live-reply="1"');
    expect(html).toContain('data-owner-live-close="1"');
  });

  it("owner inbox shows names and who is waiting, and escapes messages", () => {
    const html = renderOwnerLiveInboxPanel({
      sessions: [
        { id: "s1", memberId: "v1", preview: "<img src=x>", status: "open", lastSender: "member" },
        { id: "s2", memberId: "gone", preview: "Done", status: "open", lastSender: "owner" },
        { id: "s3", memberId: "v1", preview: "Old", status: "closed", lastSender: "member" },
      ],
      getMember: (id) => (id === "v1" ? { name: "Aunt V" } : { name: "Former member" }),
      escapeHtml: miniEsc,
      escapeAttr: miniEsc,
    });
    expect(html).toContain("Aunt V");
    expect(html).toContain("Former member");
    expect(html).toContain("&lt;img src=x&gt;");
    expect(html).not.toContain("<img src=x>");
    expect(html).toMatch(/Need a reply<\/dt><dd>1</);
    expect(html).toMatch(/Open now<\/dt><dd>2</);
    expect(html).toMatch(/Closed<\/dt><dd>1</);
  });
});