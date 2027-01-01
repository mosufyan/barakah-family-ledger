/** First setup: the very first owner, once, and on the real site only with the link sent to the owner's address. */
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "../api/auth/bootstrap.js";
import { GET as LEDGER } from "../api/ledger.js";
import { createBootstrapToken } from "../lib/bootstrapGate.js";
import { sql, withHousehold } from "../lib/db.js";
import { readLedgerRow } from "../lib/ledgerStore.js";
import { withDetails } from "../lib/personal.js";
import { INTERNALS } from "./helpers/routeTable.js";
import { asOwner } from "./helpers/owner.js";

globalThis.ownHouseholds = true;
vi.stubGlobal("fetch", async () => { throw new Error("no network in tests"); });
const LIVE = "https://barakah.mohammedsufyan.com", LOCAL = "http://localhost";
const OWNER = "first-owner@example.test", PASSWORD = "made-up-password-1", GONE = "This setup link has expired or was already used. Ask for a new one.";

async function post(body, { raw, at = LOCAL, origin = at, ip = randomBytes(4).join(".") } = {}) {
  const res = await POST(new Request(`${at}/api/auth/bootstrap`, { method: "POST", headers: { "content-type": "application/json", "x-real-ip": ip, ...(origin ? { origin } : {}) }, body: raw ?? JSON.stringify(body ?? {}) }));
  const text = await res.text();
  return { status: res.status, text, retry: res.headers.get("retry-after"), cookies: res.headers.getSetCookie(), ...JSON.parse(text) };
}
const live = (body, more) => post(body, { at: LIVE, ...more });
const people = async () => (await sql(`select * from household_members`)).map((r) => withDetails("member", r));
const good = (more = {}) => ({ name: "Made-up Owner", email: OWNER, password: PASSWORD, ...more });
const real = () => vi.stubEnv("CURSOR_APP_ID", "made-up");

beforeEach(async () => {
  for (const key of ["RESEND_API_KEY", "GMAIL_APP_PASSWORD", "SMTP_PASS", "BOOTSTRAP_OWNER_EMAIL"]) vi.stubEnv(key, "");
  vi.stubEnv("OWNER_NOTIFY_EMAIL", OWNER);
  vi.stubEnv("DATA_ENCRYPTION_KEY", "made-up-data-key-for-these-tests-only");
  vi.stubEnv("TOTP_ENCRYPTION_KEY", "made-up-totp-key-for-these-tests-only");
  await asOwner("delete from household_members");
  await asOwner("delete from household_bootstrap_tokens");
  await asOwner("delete from rate_limit_buckets");
});
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/auth/bootstrap", () => {
  const get = async (at = LOCAL) => { const r = await GET(new Request(`${at}/api/auth/bootstrap`)); return { status: r.status, body: await r.json() }; };
  it("says only whether the emailed link is needed, the same before and after there is an owner", async () => {
    const local = { status: 200, body: { ok: true, bootstrapRequiresEmailProof: false } };
    expect(await get()).toEqual(local);
    expect((await post(good())).status).toBe(201);
    expect(await get()).toEqual(local);
    real();
    expect(await get(LIVE)).toEqual({ status: 200, body: { ok: true, bootstrapRequiresEmailProof: true } });
  });
});

describe("the first owner", () => {
  it("is made with the emailed link, signed in safely, and the link is then used up", async () => {
    real();
    const { token } = await createBootstrapToken(OWNER);
    expect(await live({ validateOnly: true, token })).toMatchObject({ status: 200, valid: true, email: OWNER });
    expect(await people()).toEqual([]);
    const r = await live(good({ token }));
    expect(r).toMatchObject({ status: 201, bootstrap: true, member: { email: OWNER, name: "Made-up Owner", role: "owner", isOwner: true } });
    expect(r.text).not.toMatch(/password_hash|made-up-password/);
    const session = r.cookies.find((c) => c.includes("fl_session="));
    expect(session).toMatch(/^__Host-fl_session=[^;]+;.*HttpOnly.*Secure/);
    expect((await people()).map((p) => [p.role, p.email, p.household_id])).toEqual([["owner", OWNER, "home-1"]]);
    expect(await live({ validateOnly: true, token })).toMatchObject({ status: 400, error: GONE });
    expect(await live(good({ token }))).toMatchObject({ status: 400, error: GONE });
    // Nor does a new link make a second owner.
    const { token: next } = await createBootstrapToken(OWNER);
    expect((await live(good({ token: next }))).status).toBe(409);
    expect(await people()).toHaveLength(1);
  });

  it("is made once when the same link is sent twice at the same moment", async () => {
    real();
    const { token } = await createBootstrapToken(OWNER);
    const both = await Promise.all([live(good({ token })), live(good({ token, name: "Second" }))]);
    expect(both.filter((r) => r.status === 201)).toHaveLength(1);
    expect([400, 409]).toContain(both.find((r) => r.status !== 201).status);
    expect(await people()).toHaveLength(1);
  });

  it("can bring a backup, which is theirs to open", async () => {
    const r = await post(good({ ledger: { homes: ["US"], years: { 2026: { id: "2026", label: "2026", summary: { fxRate: 90 }, usaItems: [{ id: "f1", label: "Made-up rent", amount: 50, category: "groceries" }] } } } }));
    expect(r.status, r.error).toBe(201);
    const seen = await LEDGER(new Request(`${LOCAL}/api/ledger`, { headers: { cookie: r.cookies.find((c) => c.startsWith("fl_session=")).split(";")[0] } }));
    expect(await seen.text()).toContain("Made-up rent");
  });

  it("is not made with a backup that is too large, so it can be tried again", async () => {
    const was = await withHousehold("home-1", readLedgerRow);
    // Under what may be sent, over what may be kept.
    const usaItems = Array.from({ length: 50_000 }, (_, i) => ({ id: `i${i}`, label: `Made-up line ${i}`, amount: 1, category: "groceries" }));
    const tooBig = { homes: ["US"], years: Object.fromEntries([2021, 2022, 2023, 2024, 2025, 2026].map((y) => [y, { id: String(y), label: String(y), summary: { fxRate: 90 }, usaItems }])) };
    expect(JSON.stringify(tooBig).length).toBeLessThan(24_900_000);
    const r = await post(good({ ledger: tooBig }));
    expect([r.status, await people()]).toEqual([413, []]);
    expect(await withHousehold("home-1", readLedgerRow)).toEqual(was);
    expect((await post(good())).status).toBe(201);
  });

  it("is refused whole rather than losing lines or countries", async () => {
    const lines = Array.from({ length: 60_001 }, (_, i) => ({ id: `i${i}`, label: "x", amount: 1, category: "groceries" }));
    const long = await post(good({ ledger: { homes: ["US"], years: { 2026: { id: "2026", label: "2026", summary: { fxRate: 90 }, usaItems: lines } } } }));
    expect([long.status, await people()]).toEqual([413, []]);
    const wide = await post(good({ ledger: { homes: ["US", "IN", "GB", "FR", "DE", "ES", "IT", "AE", "SA", "PK", "BD", "MY", "SG"], years: { 2026: { id: "2026", label: "2026" } } } }));
    expect([wide.status, await people()]).toEqual([413, []]);
  });
});

describe("refused, and nobody is made", () => {
  afterEach(async () => expect(await people()).toEqual([]));

  it("from another site, a look-alike, or no site at all", async () => {
    for (const origin of ["https://evil.example", "http://localhost.evil.example", "null", ""]) expect((await post(good(), { origin })).status, origin).toBe(403);
  });

  it("on the real site without the link, or with one that is made up, old, or for someone else", async () => {
    real();
    const { token: old } = await createBootstrapToken(OWNER);
    await sql(`update household_bootstrap_tokens set expires_at = now() - interval '1 second'`);
    const { token: theirs } = await createBootstrapToken("someone-else@example.test");
    for (const [token, status] of [[undefined, 403], ["", 403], ["0".repeat(64), 400], [old, 400], [{ $gt: "" }, 400], [theirs, 403]]) {
      const r = await live(good({ token }));
      expect(r.status, String(token)).toBe(status);
      expect(r.text).not.toContain(OWNER);
    }
    for (const token of [undefined, old, theirs, "0".repeat(64)]) expect(await live({ validateOnly: true, token })).toMatchObject({ status: 400, error: GONE });
  });

  it("when a newer link has taken the place of this one", async () => {
    real();
    const { token } = await createBootstrapToken(OWNER);
    await createBootstrapToken(OWNER);
    expect((await live(good({ token }))).status).toBe(400);
  });

  it("for another address, and when no owner's address is set", async () => {
    expect((await post(good({ email: "someone-else@example.test" }))).status).toBe(403);
    real();
    const { token } = await createBootstrapToken(OWNER);
    expect((await live(good({ token, email: "someone-else@example.test" }))).status).toBe(403);
    vi.stubEnv("OWNER_NOTIFY_EMAIL", "");
    expect((await live(good({ token }))).status).toBe(503);
  });

  it("with a weak password, a long name, or a body that cannot be read or is far too large", async () => {
    for (const change of [{ password: "" }, { password: "short" }, { password: "x".repeat(129) }, { name: "x".repeat(81) }]) {
      const r = await post(good(change));
      expect(r.status, JSON.stringify(change).slice(0, 30)).toBe(400);
      expect(r.error).not.toMatch(INTERNALS);
    }
    for (const raw of ["", "{not json", "null", "7", JSON.stringify(good({ more: "x".repeat(25_000_001) }))]) expect((await post(null, { raw })).status).toBe(400);
  });

  it("the sixth time in an hour from one address", async () => {
    const one = { ip: "10.45.0.1" };
    for (let i = 0; i < 5; i++) expect((await post(good({ password: "short" }), one)).status).toBe(400);
    const r = await post(good(), one);
    expect(r.status).toBe(429);
    expect(Number(r.retry)).toBeGreaterThan(0);
  });
});
