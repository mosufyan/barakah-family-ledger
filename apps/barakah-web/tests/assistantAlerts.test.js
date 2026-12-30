import { describe, expect, it, vi } from "vitest";
import { maybeAlertFailedWrite, maybeAlertOwnerLiveAgent, maybeAlertQuotaHit } from "../lib/assistant/alerts.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";

const member = { id: "m1", name: "<b>Sara</b>", email: "sara@example.test" };
const first = { first: true, max: 40, retryAfterSec: 3600 };
const sender = () => vi.fn().mockResolvedValue({ ok: true });
const alerts = {
  alertEmailQuotaHit: (more) => maybeAlertQuotaHit({ member, kind: "question", quota: first, ...more }),
  alertEmailFailedWrite: (more) => maybeAlertFailedWrite({ member, summary: "Rent 1,200 failed", ...more }),
  alertEmailLiveAgent: (more) => maybeAlertOwnerLiveAgent({ member, preview: "my salary is 5,000", ...more }),
};

describe("the assistant's emails to the owner", () => {
  for (const [setting, alert] of Object.entries(alerts)) {
    it(`${setting}: has the design, the person's name made safe, and nothing private`, async () => {
      const sendOwnerEmail = sender();
      await alert({ policy: DEFAULT_ASSISTANT_POLICY, sendOwnerEmail });
      const mail = sendOwnerEmail.mock.calls[0][0];
      expect(mail.html).toContain("/pwa-192x192.png");
      expect(mail.html).toContain("&lt;b&gt;Sara&lt;/b&gt;");
      expect(mail.html).not.toContain("<b>Sara");
      expect(mail.html + mail.text).not.toMatch(/1,200|5,000|salary|quota/);
    });
    it(`${setting}: is not sent when it is switched off`, async () => {
      const sendOwnerEmail = sender();
      await alert({ policy: { ...DEFAULT_ASSISTANT_POLICY, [setting]: false }, sendOwnerEmail });
      await alert({ policy: { ...DEFAULT_ASSISTANT_POLICY, alertEmailEnabled: false }, sendOwnerEmail });
      expect(sendOwnerEmail).not.toHaveBeenCalled();
    });
    it(`${setting}: a failed send never reaches the caller`, async () => {
      const sendOwnerEmail = vi.fn().mockRejectedValue(new Error("mail is down"));
      expect(await alert({ policy: DEFAULT_ASSISTANT_POLICY, sendOwnerEmail })).toEqual({ ok: false, reason: "send_failed" });
    });
  }
  it("a limit is told once, not for every question after it", async () => {
    const sendOwnerEmail = sender();
    for (const quota of [first, { ...first, first: false }, { ...first, first: false }, undefined]) await maybeAlertQuotaHit({ policy: DEFAULT_ASSISTANT_POLICY, member, kind: "question", quota, sendOwnerEmail });
    expect(sendOwnerEmail).toHaveBeenCalledTimes(1);
  });
});
