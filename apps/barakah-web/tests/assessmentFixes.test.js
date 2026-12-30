/** One test for each weakness the December 2026 assessment found, so none comes back. */
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as changePassword } from "../api/auth/change-password.js";
import { POST as confirm } from "../api/auth/confirm.js";
import { POST as verify } from "../api/auth/mfa/verify.js";
import { POST as setup } from "../api/auth/mfa/setup.js";
import { POST as enable } from "../api/auth/mfa/enable.js";
import * as sharesRoute from "../api/shares.js";
import { createSession, hashPassword, hashToken } from "../lib/auth.js";
import { prepareOutboundLlmPayload } from "../lib/assistant/llmPrivacy.js";
import { parseWriteRequest } from "../lib/assistant/writeParse.js";
import { sql, withEveryHousehold, withHousehold } from "../lib/db.js";
import * as observability from "../lib/observability.js";
import { takeToken } from "../lib/rateLimit.js";
import { SHARE_MAX_BODY } from "../lib/shares.js";
import { consumeRecoveryHash, generateRecoveryCodes, generateTotpSecret, hashRecoveryCodes } from "../lib/totp.js";
import { encryptTotpSecret } from "../lib/totpCrypto.js";
import { makeTwoHouseholds } from "./helpers/households.js";
import { codeFor } from "./helpers/totp.js";

globalThis.ownHouseholds = true;
const PASSWORD = "made-up-password-1";
const SITE = "http://local";
let home;
beforeAll(async () => {
  home = (await makeTwoHouseholds()).a;
});
afterEach(() => vi.restoreAllMocks());

const ask = (body, { cookie = "", ip = randomBytes(4).join(".") } = {}) =>
  new Request(`${SITE}/api/x`, { method: "POST", headers: { "content-type": "application/json", origin: SITE, "x-real-ip": ip, ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
let made = 0;
async function someone() {
  const id = `fix-${++made}`;
  const session = await withHousehold(home.id, async () => {
    await sql(`insert into household_members (id, household_id, email, name, password_hash, role) values ($1, $2, $3, 'Made Up', $4, 'viewer')`, [id, home.id, `${id}@example.test`, hashPassword(PASSWORD)]);
    return createSession(id);
  });
  return { id, cookie: session.cookie.split(";")[0] };
}
const events = async (id, kind) => (await withEveryHousehold(() => sql(`select 1 from security_events where member_id = $1 and kind = $2`, [id, kind]))).length;

describe("limits cannot be wiped", () => {
  it("one visitor inventing sign-in tokens is stopped", async () => {
    const ip = "203.0.113.7";
    const seen = [];
    for (let i = 0; i < 62; i++) seen.push((await verify(ask({ mfaToken: randomBytes(24).toString("hex"), code: "123456" }, { ip }))).status);
    expect(seen.slice(0, 60).every((s) => s === 401)).toBe(true);
    expect(seen.slice(60)).toEqual([429, 429]);
  });

  it("a flood of new rows leaves a limit someone reached in place", async () => {
    const victim = new Request(SITE, { headers: { "x-real-ip": "198.51.100.9" } });
    const limit = { label: "flood-test", max: 3 };
    for (let i = 0; i < 4; i++) await takeToken(victim, limit);
    await sql(`update rate_limit_buckets set window_started_at = now() - interval '5 minutes' where bucket_key like 'flood-test:%'`);
    await sql(`insert into rate_limit_buckets (bucket_key, window_started_at, hit_count) select 'flood:' || n, now(), 1 from generate_series(1, 8200) n`);
    expect((await takeToken(victim, limit)).ok).toBe(false);
    await sql(`delete from rate_limit_buckets where bucket_key like 'flood:%'`);
  });
});

describe("a stolen session cannot guess the password quietly", () => {
  it("counts tries for the person over every address, and records them", async () => {
    const { id, cookie } = await someone();
    const alert = vi.spyOn(observability, "alertFailure").mockResolvedValue(undefined);
    for (let i = 0; i < 20; i++) {
      const handler = [confirm, setup, changePassword][i % 3];
      const res = await handler(ask({ password: "wrong", currentPassword: "wrong", newPassword: "another-made-up-2" }, { cookie }));
      expect(res.status).toBe(401);
    }
    expect(await events(id, "password_failed")).toBe(20);
    expect(alert.mock.calls.map(([one]) => one.message)).toEqual(["Many wrong passwords from a signed-in device"]);
    const right = await confirm(ask({ password: PASSWORD }, { cookie }));
    expect(right.status).toBe(429);
    expect(right.headers.get("retry-after")).toBe("900");
    expect((await right.json()).error).toMatch(/Too many tries/);
  });

  it("knowing the password does not buy endless guesses at the code", async () => {
    const { id, cookie } = await someone();
    await withHousehold(home.id, () => sql(`update household_members set totp_enabled_at = now(), totp_secret = $2 where id = $1`, [id, encryptTotpSecret(generateTotpSecret())]));
    const seen = [];
    for (let i = 0; i < 12; i++) seen.push((await confirm(ask({ password: PASSWORD, code: "000000" }, { cookie }))).status);
    expect(seen).toEqual([...Array(10).fill(401), 429, 429]);
  });

  it("typing the right password many times never shuts the person out", async () => {
    const { cookie } = await someone();
    for (let i = 0; i < 25; i++) expect((await confirm(ask({ password: PASSWORD }, { cookie, "x-forwarded-for": `198.51.100.${i}` }))).status).toBe(200);
  });

  it("the right password still works and records nothing", async () => {
    const { id, cookie } = await someone();
    expect((await confirm(ask({ password: PASSWORD }, { cookie }))).status).toBe(200);
    expect(await events(id, "password_failed")).toBe(0);
  });
});

describe("backup codes", () => {
  it("are 80 random bits, and shorter codes given out earlier still work once", () => {
    const codes = generateRecoveryCodes(8);
    expect(new Set(codes).size).toBe(8);
    for (const code of codes) expect(code).toMatch(/^[0-9a-f]{5}(-[0-9a-f]{5}){3}$/);
    expect(consumeRecoveryHash(hashRecoveryCodes(codes), ` ${codes[3].toUpperCase()} `)).toHaveLength(7);
    expect(consumeRecoveryHash(hashRecoveryCodes(codes), codes[0].replaceAll("-", ""))).toHaveLength(7);
    expect(consumeRecoveryHash([hashToken("ab12c-3de4f")], "AB12C 3DE4F")).toEqual([]);
    const old = [hashToken("ab12c-3de4f")];
    expect(consumeRecoveryHash(old, "ab12c-3de4f")).toEqual([]);
    expect(consumeRecoveryHash(old, "ab12c-3de40")).toBe(null);
  });

  it("the code that turned the authenticator on is used up", async () => {
    const { id, cookie } = await someone();
    const started = await (await setup(ask({ password: PASSWORD }, { cookie }))).json();
    expect((await enable(ask({ code: codeFor(started.secret) }, { cookie }))).status).toBe(200);
    const [row] = await withEveryHousehold(() => sql(`select totp_last_step from household_members where id = $1`, [id]));
    expect(Number(row.totp_last_step)).toBeGreaterThan(0);
  });
});

describe("amounts in a typed question stay on this server", () => {
  const sent = (userMessage) => prepareOutboundLlmPayload({ userMessage, grounded: "Rent: $900" });
  it.each([
    "I paid €50 for food", "Is €2000 a lot?", "AED 45 for a taxi", "aed 45 for a taxi", "I spent 1950 dirhams", "5 lakh rupees for the house",
    "it cost fifty thousand rupees", "two lakh for school", "about twenty dollars", "Rs. 500 to a friend", "rs 75 for tea", "10k on travel", "2.5 crore flat",
    "£20 lunch", "SAR 90", "45 SAR", "50 €", "$5000", "25000 for rent", "₹3,18,400", "٥٠٠ درهم", "५०० रुपये", "one hundred and fifty dollars", "US$ 20",
    "AED: 45 taxi", "45  dirhams", "50 zł", "kr 50 for coffee", "50 grand", "₹5L for a car", "50 thou for tiles", "50 টাকা চা", "45 रू चाय", "45 ر.س", "45/- rs", "1.234,50 €", "5 लाख रुपये घर", "45 درهم", "500 రూపాయలు", "300 ரூபாய்", "५० रुपये",
  ])("%s", (question) => {
    const out = sent(question);
    expect(out.userMessage).toMatch(/⟦L\d+⟧/);
    expect(out.userMessage.replace(/⟦L\d+⟧/g, "")).not.toMatch(/\p{Nd}|\b(?:fifty|twenty|two|hundred|thousand|lakh|crore|grand)\b/u);
    // The amount in the facts must be used for an answer to count, as before.
    expect(out.restore(`${out.grounded} ${out.userMessage}`)).toBe(`Rent: $900 ${question}`);
  });

  it.each(["show my top 5 categories", "try one more time", "what did we spend in 2026?", "compare all 3 countries", "two of us share this"])("leaves ordinary words alone: %s", (question) => {
    expect(sent(question).userMessage).toBe(question);
  });
});

it("an amount hidden from the model comes back as a number it can be saved as", () => {
  for (const [said, amount] of [["₹500 किराया", 500], ["5 लाख रुपये किराया", 500000], ["५०० रुपये", 500], ["٤٥٫٥ درهم", 45.5], ["1.234,50 €", 1234.5], ["₹3,46,000", 346000], ["10k", 10000], ["₹5L", 500000], ["2 लाख 50 हज़ार किराया", 250000], ["2 lakh and 50 thousand rupees", 250000], ["1 234,50 €", 1234.5], ["$1e5", 100000], ["1’234.50 CHF", 1234.5]]) {
    const out = prepareOutboundLlmPayload({ userMessage: said });
    const token = out.userMessage.match(/⟦L\d+⟧/)[0];
    expect(JSON.parse(out.restoreJson(`{"action":"add","amount":${token}}`)).amount).toBe(amount);
    expect(JSON.parse(out.restoreJson(`{"amount":"${token}","description":"x"}`)).amount).toBe(String(amount));
  }
});

it("digits split by a space are asked about, never guessed", () => {
  for (const said of ["add 5 500 rupees for groceries", "add groceries 12 500 rupees", "add iPhone 17 800 dollars", "I spent 5 500 on groceries", "add rent 1 234,50 euros"]) {
    expect(parseWriteRequest(said), said).toMatchObject({ action: "add", amount: null });
  }
  expect(parseWriteRequest("add 5 500 rupees for groceries").description).toBe("groceries");
  expect(parseWriteRequest("add 5,500 rupees for groceries").amount).toBe(5500);
  expect(parseWriteRequest("add 5 500 rupees for groceries 5500").amount).toBe(5500);
  const out = prepareOutboundLlmPayload({ userMessage: "12 500 रुपये किराना" });
  expect(out.userMessage).toBe("⟦L1⟧ किराना");
  expect(JSON.parse(out.restoreJson('{"amount":⟦L1⟧}')).amount).not.toBe(500);
});

it("a range keeps both its amounts, and neither turns negative", () => {
  const out = prepareOutboundLlmPayload({ userMessage: "₹5,000-6,000 किराया" });
  expect(out.userMessage).toBe("⟦L1⟧-⟦L2⟧ किराया");
  expect(JSON.parse(out.restoreJson('{"a":⟦L1⟧,"b":⟦L2⟧}'))).toEqual({ a: 5000, b: 6000 });
});

it("leaves ordinary words and measures alone", () => {
  for (const said of ["the grand total", "a tree 5 m tall", "2 L of milk", "one of the two cars", "top 5 trips"]) {
    expect(prepareOutboundLlmPayload({ userMessage: said }).userMessage).toBe(said);
  }
});

it.skipIf(process.env.COVERAGE)("a long hostile text is cleaned in a moment", () => {
  for (const piece of ["a.", "one-", "key-", "1 ", "1,", "₹1 ", "2 lakh ", "1(", "a@", "५"]) {
    const started = performance.now();
    prepareOutboundLlmPayload({ userMessage: piece.repeat(40_000), grounded: piece.repeat(40_000) });
    expect(performance.now() - started, piece).toBeLessThan(1500);
  }
});

it("every box for a backup code has room for one, with spaces", () => {
  const files = ["src/landing.js", "src/main.js", "src/recovery/ui.js", "src/console/main.js", "src/daily/forms.js"];
  const boxes = files.flatMap((file) => readFileSync(file, "utf8").match(/<input[^>]*autocomplete="one-time-code"[^>]*>/g) || []);
  const forBackup = boxes.filter((box) => !/maxlength="6"|data-mfa-enable-code/.test(box));
  expect(forBackup.length).toBeGreaterThanOrEqual(5);
  for (const box of forBackup) expect(Number(box.match(/maxlength="(\d+)"/)?.[1] ?? 99), box).toBeGreaterThanOrEqual(40);
});

it("a shared file up to the advertised size gets past the front door", () => {
  expect(sharesRoute.BODY_MAX_BYTES).toBeGreaterThan(SHARE_MAX_BODY);
  expect(SHARE_MAX_BODY).toBeGreaterThanOrEqual((3 * 1024 * 1024 * 4) / 3);
});

it("every outside step in the GitHub checks is pinned to one exact version", () => {
  const steps = [...readFileSync("../../.github/workflows/barakah-web-ci.yml", "utf8").matchAll(/uses: (\S+)/g)].map((m) => m[1]);
  expect(steps.length).toBeGreaterThan(5);
  for (const step of steps) expect(step).toMatch(/@[0-9a-f]{40}$/);
});
