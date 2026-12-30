import { describe, expect, it } from "vitest";
import { sql } from "../lib/db.js";
import { DEFAULT_ASSISTANT_POLICY, sanitizeAssistantPolicy } from "../lib/assistant/policy.js";
import { consumeQuota } from "../lib/assistant/quotas.js";
import { madeUpMember } from "./helpers/owner.js";

const policy = sanitizeAssistantPolicy({
  ...DEFAULT_ASSISTANT_POLICY,
  chatMaxQuestionsPerMember: 3,
  chatMaxLlmPerMember: 2,
  chatRateWindowHours: 24,
});

describe("assistant quotas", () => {
  it("marks only the first refusal, so its email goes once", async () => {
    const two = { ...policy, chatMaxQuestionsPerMember: 2 };
    const memberId = await madeUpMember(`quota-first-${Date.now()}`);
    const seen = [];
    for (let i = 0; i < 5; i++) seen.push(await consumeQuota({ memberId, kind: "question", policy: two }));
    expect(seen.map((q) => [q.ok, q.first])).toEqual([[true, false], [true, false], [false, true], [false, false], [false, false]]);
    expect(seen[2].max).toBe(2);
  });

  it("counts question usage and returns remaining", async () => {
    // A count belongs to a member of this household.
    const memberId = await madeUpMember(`quota-q-${Date.now()}`);
    const first = await consumeQuota({ memberId, kind: "question", policy });
    expect(first.ok).toBe(true);
    expect(first.remaining).toBe(2);

    const second = await consumeQuota({ memberId, kind: "question", policy });
    expect(second.ok).toBe(true);
    expect(second.remaining).toBe(1);

    const third = await consumeQuota({ memberId, kind: "question", policy });
    expect(third.ok).toBe(true);
    expect(third.remaining).toBe(0);

    const fourth = await consumeQuota({ memberId, kind: "question", policy });
    expect(fourth.ok).toBe(false);
    expect(fourth.remaining).toBe(0);
  });

  it("tracks kinds independently (llm vs question)", async () => {
    // A count belongs to a member of this household.
    const memberId = await madeUpMember(`quota-k-${Date.now()}`);
    const q = await consumeQuota({ memberId, kind: "question", policy });
    expect(q.ok).toBe(true);
    expect(q.remaining).toBe(2);

    const llmPolicy = sanitizeAssistantPolicy({
      ...DEFAULT_ASSISTANT_POLICY,
      chatMaxLlmPerMember: 1,
    });
    const l1 = await consumeQuota({ memberId, kind: "llm", policy: llmPolicy });
    expect(l1.ok).toBe(true);
    expect(l1.remaining).toBe(0);
    const l2 = await consumeQuota({ memberId, kind: "llm", policy: llmPolicy });
    expect(l2.ok).toBe(false);
  });

  it("resets count after sliding window elapses", async () => {
    // A count belongs to a member of this household.
    const memberId = await madeUpMember(`quota-w-${Date.now()}`);
    const tight = sanitizeAssistantPolicy({
      ...DEFAULT_ASSISTANT_POLICY,
      chatMaxQuestionsPerMember: 2,
      chatRateWindowHours: 1,
    });
    await consumeQuota({ memberId, kind: "question", policy: tight });
    await consumeQuota({ memberId, kind: "question", policy: tight });
    const exhausted = await consumeQuota({ memberId, kind: "question", policy: tight });
    expect(exhausted.ok).toBe(false);

    const key = `${memberId}:question`.slice(0, 320);
    await sql(
      `update assistant_quota_buckets
       set window_start = now() - interval '2 hours', count = 99
       where bucket_key = $1`,
      [key]
    );

    const afterReset = await consumeQuota({ memberId, kind: "question", policy: tight });
    expect(afterReset.ok).toBe(true);
    expect(afterReset.remaining).toBe(1);
  });

  it("supports live, voice, s2s_session, s2s_minutes kinds", async () => {
    // A count belongs to a member of this household.
    const memberId = await madeUpMember(`quota-all-${Date.now()}`);
    const p = sanitizeAssistantPolicy({
      ...DEFAULT_ASSISTANT_POLICY,
      chatMaxLiveSessionsPerMember: 1,
      chatMaxVoiceTurnsPerMember: 1,
      chatMaxVoiceRealtimeSessionsPerMember: 1,
      chatMaxVoiceRealtimeMinutesPerMember: 2,
    });
    for (const kind of ["live", "voice", "s2s_session", "s2s_minutes"]) {
      const r = await consumeQuota({ memberId, kind, policy: p });
      expect(r.ok).toBe(true);
    }
    const minutesAgain = await consumeQuota({ memberId, kind: "s2s_minutes", policy: p });
    expect(minutesAgain.ok).toBe(true);
    expect(minutesAgain.remaining).toBe(0);
    const minutesOver = await consumeQuota({ memberId, kind: "s2s_minutes", policy: p });
    expect(minutesOver.ok).toBe(false);
  });
});