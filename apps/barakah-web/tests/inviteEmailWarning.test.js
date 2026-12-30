/**
 * When an invite email cannot be sent, the owner is told in plain words and handed the link;
 * what went wrong inside goes to the operator's alert, never to the page.
 */
import { randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";

const mail = vi.hoisted(() => ({ configured: true, fail: null }));
vi.mock("../lib/email.js", async (real) => ({
  ...(await real()),
  emailConfigured: () => mail.configured,
  sendEmail: async () => {
    if (mail.fail === "skip") return { skipped: true };
    throw new Error("TypeError: Cannot read properties of undefined (reading 'apiKey') at /srv/app/lib/email.js:301 RESEND_API_KEY");
  },
}));

const { POST: invite } = await import("../api/invites.js");
const { POST: review } = await import("../api/access-request/review.js");
const { sql, withHousehold } = await import("../lib/db.js");
const { makeTwoHouseholds } = await import("./helpers/households.js");
const { INTERNALS } = await import("./helpers/routeTable.js");

// These tests choose their household themselves.
globalThis.ownHouseholds = true;

const ORIGIN = "http://localhost";
const SETTINGS = /RESEND|GMAIL|SMTP|Secrets|API key|apiKey/i;
let a;

const post = async (handler, path, body) => {
  const res = await handler(new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, cookie: await a.cookie("owner"), "x-real-ip": randomBytes(4).join(".") },
    body: JSON.stringify(body),
  }));
  return { status: res.status, ...(await res.json()) };
};

beforeAll(async () => {
  ({ a } = await makeTwoHouseholds());
}, 120_000);

describe("an invite whose email does not go", () => {
  for (const [label, setup] of [
    ["fails inside", () => Object.assign(mail, { configured: true, fail: "throw" })],
    ["is skipped", () => Object.assign(mail, { configured: true, fail: "skip" })],
    ["has no email set up", () => Object.assign(mail, { configured: false, fail: null })],
  ]) {
    it(`${label}: is still saved, gives the link, and says so without code or setting names`, async () => {
      setup();
      const email = `mail-${randomBytes(3).toString("hex")}@example.test`;
      const r = await post(invite, "/api/invites", { email, role: "viewer", name: "Made-up" });
      expect(r).toMatchObject({ status: 201, ok: true, emailed: false });
      expect(r.invite.link).toContain("#invite=");
      expect(typeof r.warning).toBe("string");
      expect(r.warning).not.toMatch(INTERNALS);
      expect(r.warning).not.toMatch(SETTINGS);
    });

    it(`${label}: approving an access request says so the same way`, async () => {
      setup();
      const email = `asked-${randomBytes(3).toString("hex")}@example.test`;
      const id = `req-${randomBytes(4).toString("hex")}`;
      await withHousehold(a.id, () => sql(
        `insert into access_requests (id, first_name, last_name, email, reason, status, household_id) values ($1, 'Made', 'Up', $2, 'A made-up reason to ask', 'pending', $3)`,
        [id, email, a.id]
      ));
      const r = await post(review, "/api/access-request/review", { id, action: "approve", role: "viewer" });
      expect(r).toMatchObject({ status: 200, ok: true, emailed: false });
      expect(JSON.stringify(r)).not.toMatch(SETTINGS);
      if (r.warning) expect(r.warning).not.toMatch(INTERNALS);
    });
  }
});
