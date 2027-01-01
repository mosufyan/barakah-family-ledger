import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { GET as ACTIVITY } from "../api/activity.js";
import { activityKind, activityList, kindsFor } from "../src/activity.js";
import { activityHtml } from "../src/pages.js";
import { normalizeState } from "../src/model.js";
import { buildActivity } from "../lib/activityFeed.js";
import { createSession, hashPassword } from "../lib/auth.js";
import { sql } from "../lib/db.js";
import { readLedgerRow, stampAudit, writeLedger } from "../lib/ledgerStore.js";
import { hashExtra } from "../lib/rateLimit.js";

const TOP = { years: ["2026"], year: "2026" };
const DAY = 24 * 60 * 60 * 1000;
const ago = (days) => new Date(Date.now() - days * DAY).toISOString();

describe("what a ledger change is about", () => {
  it("puts each change in one of the five kinds", () => {
    expect(activityKind("Added USA expense: Rent")).toBe("money");
    expect(activityKind("Changed Rent: 100 → 120")).toBe("money");
    expect(activityKind("FX 2026 (latest): ₹92/$ via ECB")).toBe("money");
    expect(activityKind("Restored backup")).toBe("money");
    expect(activityKind("Daily brought USA 2026 up to date")).toBe("daily");
    expect(activityKind("Sent Groceries expense from Daily to USA: $120")).toBe("daily");
    expect(activityKind("Updated owner PIN")).toBe("security");
    expect(activityKind("Logged out · edits locked")).toBe("security");
    expect(activityKind("Countries: USA, India")).toBe("settings");
    expect(activityKind("Switched active year to 2025")).toBe("settings");
    expect(activityKind("")).toBe("money");
  });

  it("does not show viewers the settings", () => {
    expect(kindsFor("viewer")).not.toContain("settings");
    expect(kindsFor("editor")).toEqual(["money", "daily", "sharing", "security", "settings"]);
  });
});

describe("the list", () => {
  const audit = [
    { id: "a1", at: ago(1), message: "Added USA expense: Rent", by: "Maryam", member: "m-editor" },
    { id: "a2", at: ago(2), message: "Updated owner PIN", by: "The owner", member: "m-owner" },
    { id: "a3", at: ago(0.5), message: "Countries: USA, India", by: "The owner", member: "m-owner" },
    { id: "a4", at: "not a date", message: "Broken" },
  ];
  const server = [
    { kind: "security", at: ago(0.1), message: "You signed in", by: "You", mine: true },
    { kind: "sharing", at: ago(3), message: "Maryam joined as editor", by: "Maryam", mine: false },
    { kind: "nonsense", at: ago(4), message: "Odd", mine: false },
  ];

  it("is newest first, drops bad dates, and marks your own changes", () => {
    const list = activityList({ audit, server, role: "owner", me: "m-owner" });
    expect(list.map((e) => e.message)).toEqual([
      "You signed in", "Countries: USA, India", "Added USA expense: Rent", "Updated owner PIN", "Maryam joined as editor", "Odd",
    ]);
    expect(list.find((e) => e.message === "Updated owner PIN")).toMatchObject({ by: "You", mine: true });
    expect(list.find((e) => e.message === "Odd").kind).toBe("security");
  });

  it("filters by kind and by whose", () => {
    expect(activityList({ audit, server, role: "owner", me: "m-owner", kind: "money" }).map((e) => e.message)).toEqual(["Added USA expense: Rent"]);
    expect(activityList({ audit, server, role: "owner", me: "m-owner", who: "me" }).every((e) => e.mine)).toBe(true);
    expect(activityList({ audit, server, role: "owner", me: "m-owner", who: "others" }).some((e) => e.mine)).toBe(false);
  });

  it("keeps the owner's PIN and the settings from a viewer", () => {
    const list = activityList({ audit, server, role: "viewer", me: "m-viewer" });
    expect(list.map((e) => e.message)).not.toContain("Updated owner PIN");
    expect(list.map((e) => e.message)).not.toContain("Countries: USA, India");
  });

  it("shows on the page with a chip for each kind that has something, and escapes words", () => {
    const html = activityHtml({
      top: TOP, kind: "all", who: "all",
      all: activityList({ audit: [{ at: ago(0), message: "Added <b>x</b>", by: "<i>Maryam</i>" }], server, role: "owner", me: "m-owner" }),
    });
    expect(html).toContain('data-action="activity-kind"');
    expect(html).toContain('data-action="activity-who"');
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(html).toContain("&lt;i&gt;Maryam&lt;/i&gt;");
    expect(html).not.toContain("<b>x</b>");
    expect(html).not.toContain('data-value="settings"');
  });

  it("on a device with no household, has no whose filter", () => {
    const html = activityHtml({ top: TOP, all: activityList({ audit }), kind: "all", who: "" });
    expect(html).not.toContain('data-action="activity-who"');
    expect(html).toContain("Countries: USA, India");
  });
});

describe("who made a change is written by the server", () => {
  const owner = { id: "m-owner", name: "", role: "owner" };
  const editor = { id: "m-editor", name: "Maryam", role: "editor" };

  it("names new changes after whoever saved them, whatever the device said", () => {
    const out = stampAudit({ audit: [] }, { audit: [{ id: "n1", at: ago(0), message: "Added x", by: "The owner", role: "owner", member: "m-owner" }] }, editor);
    expect(out.audit[0]).toMatchObject({ by: "Maryam", role: "editor", member: "m-editor" });
    expect(stampAudit({}, { audit: [{ id: "n2", message: "y" }] }, owner).audit[0].by).toBe("The owner");
  });

  it("keeps who made an older change, so nobody can rename it", () => {
    const before = { audit: [{ id: "o1", message: "Added x", by: "Maryam", role: "editor", member: "m-editor" }] };
    const out = stampAudit(before, { audit: [{ id: "o1", message: "Added x", by: "Someone else", role: "owner", member: "m-owner" }] }, owner);
    expect(out.audit[0]).toMatchObject({ by: "Maryam", role: "editor", member: "m-editor" });
    const unnamed = stampAudit({ audit: [{ id: "o2", message: "z" }] }, { audit: [{ id: "o2", message: "z", by: "Faked" }] }, owner);
    expect(unnamed.audit[0].by).toBeUndefined();
  });

  it("keeps an older change's words and time, so nobody can reword the history", () => {
    const before = { audit: [{ id: "o3", at: "2026-01-02T00:00:00.000Z", message: "Deleted Rent", by: "Maryam", role: "editor", member: "m-editor" }] };
    const out = stampAudit(before, { audit: [{ id: "o3", at: "2026-06-01T00:00:00.000Z", message: "Added a gift" }] }, owner);
    expect(out.audit[0]).toEqual(before.audit[0]);
  });

  it("keeps every recorded change when an Editor saves without them, and lets the Owner start over", () => {
    const before = { audit: [{ id: "k1", message: "Added rent", by: "The owner", role: "owner" }, { id: "k2", message: "Added salary", by: "The owner", role: "owner" }] };
    const editor = { id: "m-editor", name: "Made-up Editor", role: "editor" };
    const wiped = stampAudit(before, { audit: [] }, editor);
    expect(wiped.audit.map((e) => e.id)).toEqual(["k1", "k2"]);
    const partly = stampAudit(before, { audit: [{ id: "n9", message: "Removed rent" }, { id: "k2", message: "Reworded" }] }, editor);
    expect(partly.audit.map((e) => e.id)).toEqual(["n9", "k1", "k2"]);
    expect(partly.audit[0]).toMatchObject({ by: "Made-up Editor", role: "editor" });
    expect(partly.audit[2].message).toBe("Added salary");
    expect(stampAudit(before, {}, editor).audit).toHaveLength(2);
    const many = stampAudit({ audit: Array.from({ length: 200 }, (_, n) => ({ id: `old${n}`, message: "x" })) }, { audit: [{ id: "new", message: "y" }] }, editor);
    expect(many.audit).toHaveLength(200);
    expect(many.audit[0].id).toBe("new");
    expect(stampAudit(before, { audit: [] }, { id: "m-owner", name: "Made-up Owner", role: "owner" }).audit).toEqual([]);
  });

  it("survives a round trip through the ledger's own clean-up", () => {
    const state = normalizeState({ audit: [{ id: "k1", at: ago(0), message: "Added x", by: "Maryam", role: "editor", member: "m-editor" }, { id: "k2", at: ago(0), message: "y", member: "" }] });
    expect(state.audit.find((e) => e.id === "k1")).toMatchObject({ by: "Maryam", role: "editor", member: "m-editor" });
    expect(state.audit.find((e) => e.id === "k2").member).toBeUndefined();
  });
});

describe("sign-ins, security and sharing, by role", () => {
  const members = [
    { id: "o", email: "Owner@Test.local", name: "Sufi", role: "owner", created_at: ago(30), totp_enabled_at: ago(29) },
    { id: "e", email: "ed@test.local", name: "Maryam", role: "editor", created_at: ago(20) },
    { id: "v", email: "view@test.local", name: "", role: "viewer", created_at: ago(10) },
  ];
  const given = {
    members,
    sessions: [{ member_id: "o", created_at: ago(1) }, { member_id: "e", created_at: ago(2) }, { member_id: "v", created_at: ago(3) }],
    events: [
      { kind: "login_failed", subject_hash: hashExtra("ed@test.local"), created_at: ago(1) },
      { kind: "login_failed", subject_hash: hashExtra("owner@test.local"), created_at: ago(1) },
      { kind: "login_failed", subject_hash: hashExtra("stranger@test.local"), created_at: ago(1) },
      { kind: "mfa_reset_by_owner", member_id: "v", created_at: ago(4) },
      { kind: "made_up", member_id: "o", created_at: ago(4) },
    ],
    invites: [{ name: "Aunt", role: "viewer", invited_by: "o", created_at: ago(5), revoked_at: ago(4) }],
    shares: [{ member_id: "e", created_at: ago(6), revoked_at: null }, { member_id: "o", created_at: ago(7), revoked_at: ago(6) }],
    requests: [{ status: "dismissed", created_at: ago(8), reviewed_at: ago(7), reviewed_by: "o" }],
  };
  const words = (list) => list.map((e) => e.message);

  it("the owner sees the whole household, and never an email", () => {
    const list = buildActivity({ me: members[0], ...given });
    expect(words(list)).toEqual(expect.arrayContaining([
      "You signed in", "Maryam signed in", "A viewer signed in", "A wrong password was tried for Maryam", "A wrong password was tried for you",
      "The owner reset A viewer's authenticator", "You invited Aunt as viewer", "The invite for Aunt was withdrawn", "Maryam made a private link",
      "You stopped a private link", "Someone asked to join the household", "A request to join was turned down", "You turned on the authenticator",
    ]));
    expect(JSON.stringify(list)).not.toMatch(/@|test\.local/);
    expect(words(list).some((w) => /stranger|made_up/.test(w))).toBe(false);
    expect(list.every((e, i) => i === 0 || list[i - 1].at >= e.at)).toBe(true);
  });

  it("an editor sees the household's sharing, and only their own security", () => {
    const list = buildActivity({ me: members[1], ...given });
    const security = list.filter((e) => e.kind === "security");
    expect(words(security).sort()).toEqual(["A wrong password was tried for you", "You signed in"]);
    expect(words(list)).toEqual(expect.arrayContaining(["Sufi invited Aunt as viewer", "Sufi set up the household", "You made a private link"]));
    expect(words(list)).not.toContain("Sufi stopped a private link");
    expect(words(list).some((w) => /asked to join|request/.test(w))).toBe(false);
  });

  it("a viewer sees only their own", () => {
    const list = buildActivity({ me: members[2], ...given });
    expect(words(list).sort()).toEqual(["The owner reset your authenticator", "You joined as viewer", "You signed in"]);
    expect(list.every((e) => e.mine)).toBe(true);
  });

  it("what a person became or stopped is theirs, and what the Barakah admin did is not", () => {
    const events = ["became_app_owner", "handover_done", "handover_stopped_by_owner", "handover"].map((subject_hash) => ({ kind: "app_owner_action", subject_hash, member_id: "o", created_at: ago(1) }));
    const of = (me) => Object.fromEntries(buildActivity({ me, members, events }).filter((e) => e.kind === "security").map((e) => [e.message, [e.by, e.mine]]));
    expect(of(members[0])).toMatchObject({
      "You became the Barakah admin": ["You", true], "You became the owner": ["You", true], "You stopped the handover": ["You", true],
      "The Barakah admin arranged for you to become the owner in 7 days": ["", false],
    });
    expect(of(members[1])["Sufi became the Barakah admin"]).toEqual(["Sufi", false]);
  });

  it("everyone sees what the Barakah admin did here, and when help with money was given or taken back", () => {
    const appOwner = [
      { kind: "app_owner_action", subject_hash: "pause", created_at: ago(1) },
      { kind: "app_owner_action", subject_hash: "sign-out", member_id: "e", created_at: ago(1) },
      { kind: "app_owner_action", subject_hash: "handover", member_id: "e", created_at: ago(1) },
      { kind: "app_owner_action", subject_hash: "money_viewed", created_at: ago(1) },
      { kind: "app_owner_action", subject_hash: "unknown_thing", created_at: ago(1) },
      { kind: "grant_given", member_id: "o", created_at: ago(2) },
      { kind: "grant_stopped", member_id: "o", created_at: ago(1) },
    ];
    for (const me of members) {
      const list = buildActivity({ me, ...given, events: appOwner });
      const said = words(list);
      expect(said).toEqual(expect.arrayContaining([
        "The Barakah admin paused the household",
        `The Barakah admin signed ${me.id === "e" ? "you" : "Maryam"} out everywhere`,
        `The Barakah admin arranged for ${me.id === "e" ? "you" : "Maryam"} to become the owner in 7 days`,
        "The Barakah admin looked at the yearly totals",
        `${me.id === "o" ? "You" : "Sufi"} let the Barakah admin see the yearly totals for a while`,
        `${me.id === "o" ? "You" : "Sufi"} stopped the Barakah admin seeing the yearly totals`,
      ]));
      expect(said.some((w) => /unknown_thing/.test(w))).toBe(false);
      expect(list.filter((x) => /Barakah admin/.test(x.message)).every((x) => x.kind === "security" || x.kind === "sharing")).toBe(true);
    }
  });

  it("gives nothing to someone with no role", () => {
    expect(buildActivity({ me: { id: "x", role: "stranger" }, ...given })).toEqual([]);
    expect(buildActivity({ me: null, ...given })).toEqual([]);
  });
});

describe("the Activity route", () => {
  const cookies = {};
  const call = async (who) => {
    const res = await ACTIVITY(new Request("http://localhost/api/activity", {
      headers: { host: "localhost", cookie: cookies[who] || "", "x-real-ip": randomBytes(4).toString("hex") },
    }));
    return { status: res.status, cache: res.headers.get("cache-control"), ...(await res.json()) };
  };

  beforeEach(async () => {
    await sql(`delete from household_members`);
    await sql(`delete from rate_limit_buckets`);
    for (const role of ["owner", "editor", "viewer"]) {
      await sql(`insert into household_members (id, email, name, password_hash, role) values ($1, $2, $3, $4, $5)`,
        [`r-${role}`, `${role}@test.local`, role === "editor" ? "Maryam" : "", hashPassword("correct horse battery"), role]);
      cookies[role] = (await createSession(`r-${role}`)).cookie.split(";")[0];
    }
  });

  it("needs a sign-in, and is never cached", async () => {
    expect((await call("nobody")).status).toBe(401);
    const got = await call("viewer");
    expect(got.status).toBe(200);
    expect(got.cache).toContain("no-store");
  });

  it("gives each role what it may see", async () => {
    const owner = await call("owner");
    expect(owner.events.filter((e) => /signed in/.test(e.message))).toHaveLength(3);
    const viewer = await call("viewer");
    expect(viewer.events.map((e) => e.message).sort()).toEqual(["You joined as viewer", "You signed in"]);
    expect(JSON.stringify([owner, viewer])).not.toContain("@test.local");
  });

  it("names a saved change after the person who saved it", async () => {
    await sql(`delete from household_ledger`);
    await sql(`insert into household_ledger (id, payload) values (1, '{}'::jsonb)`);
    await writeLedger({ ledger: { audit: [{ id: "s1", at: ago(0), message: "Added x", by: "The owner" }] }, memberId: "r-editor" });
    await writeLedger({ ledger: { audit: [{ id: "s2", at: ago(0), message: "Added y" }, { id: "s1", at: ago(0), message: "Added x", by: "Faked" }] }, memberId: "r-owner" });
    const { audit } = (await readLedgerRow()).payload;
    expect(audit.find((e) => e.id === "s1")).toMatchObject({ by: "Maryam", role: "editor", member: "r-editor" });
    expect(audit.find((e) => e.id === "s2")).toMatchObject({ by: "The owner", role: "owner", member: "r-owner" });
  });
});
