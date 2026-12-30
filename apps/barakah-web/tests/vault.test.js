import { randomBytes, randomInt } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as NEW_CODES } from "../api/auth/mfa/recovery-codes.js";
import { POST as VERIFY } from "../api/auth/mfa/verify.js";
import { POST as MEMBER } from "../api/members.js";
import { GET as STATUS, POST as RECOVER } from "../api/owner/recovery.js";
import { createMfaChallenge, createSession, hashPassword } from "../lib/auth.js";
import { DataLocked, isSealed, keyPair, newRecoveryCode, open, openText, recoveryPair, seal, sealText } from "../lib/dataCrypto.js";
import { readDailyBook, writeDailyBook } from "../lib/dailyBook.js";
import { sql } from "../lib/db.js";
import { readLedgerRow, writeLedger } from "../lib/ledgerStore.js";
import { hashRecoveryCodes } from "../lib/totp.js";
import { isRecoveryCode, makeRecovery, protectAll, recoveryKey, sealed, useRecovery } from "../lib/vault.js";
import { putLedger, savedLedger } from "./helpers/ledger.js";

const ORIGIN = "http://localhost";
const PASSWORD = "correct horse battery";
const FACTOR = "ABCD-EFGH";
const cookies = {};
const KEY = (n) => `test-only-server-key-number-${n}-`.padEnd(64, String(n));
const call = async (handler, path, body, who) => {
  const res = await handler(new Request(`${ORIGIN}${path}`, {
    method: body ? "POST" : "GET",
    headers: { origin: ORIGIN, host: "localhost", "content-type": "application/json", cookie: cookies[who] || "", "x-real-ip": randomBytes(4).toString("hex") },
    body: body ? JSON.stringify(body) : undefined,
  }));
  return { status: res.status, ...(await res.json()) };
};

beforeEach(async () => {
  vi.stubEnv("DATA_ENCRYPTION_KEY", KEY(1));
  await sql(`delete from data_recovery`);
  await sql(`delete from household_members`);
  await sql(`delete from rate_limit_buckets`);
  // The database rule against readable data only guards updates, so start clean.
  await sql(`delete from household_ledger`);
  await sql(`insert into household_ledger (id, payload) values (1, '{}'::jsonb)`);
  for (const role of ["owner", "editor"]) {
    await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at, totp_secret, totp_recovery_hashes) values ($1, $2, $3, $4, $5, now(), 'x', $6::jsonb)`,
      [`v-${role}`, `${role}@test.local`, role, hashPassword(PASSWORD), role, JSON.stringify(hashRecoveryCodes([FACTOR]))]);
    cookies[role] = (await createSession(`v-${role}`)).cookie.split(";")[0];
  }
});
afterEach(() => vi.unstubAllEnvs());

const someValue = (depth = 0) => {
  const pick = randomInt(depth > 3 ? 5 : 7);
  if (pick === 0) return null;
  if (pick === 1) return randomInt(1e9) / 100 - 5e6;
  if (pick === 2) return randomInt(2) === 1;
  if (pick === 3) return randomBytes(randomInt(200)).toString("base64");
  if (pick === 4) return ["₹ रुपये", "زكاة", "🧾\u0000\"\\", ""][randomInt(4)];
  if (pick === 5) return Array.from({ length: randomInt(6) }, () => someValue(depth + 1));
  return Object.fromEntries(Array.from({ length: randomInt(6) }, (_, i) => [`k${i}`, someValue(depth + 1)]));
};

describe("one encrypted record", () => {
  it("comes back the same, opens nowhere else, and shows any change: 1,000 random records", { timeout: 120_000 }, () => {
    const recovery = recoveryPair(newRecoveryCode());
    for (let i = 0; i < 1000; i++) {
      const value = someValue();
      const one = seal(`p:${i}`, value, i % 2 ? recovery : null);
      expect(open(`p:${i}`, one)).toEqual(value);
      if (i % 2) expect(open(`p:${i}`, one, [recovery])).toEqual(value);
      else expect(() => open(`p:${i}`, one, [recovery])).toThrow(DataLocked);
      expect(() => open(`p:${i + 1}`, one)).toThrow(DataLocked);
      const bad = structuredClone(one);
      const [holder, name] = [[bad, "data"], [bad.keys[0], "kem"], [bad.keys[0], "key"]][i % 3];
      const bytes = Buffer.from(holder[name], "base64");
      bytes[randomInt(bytes.length)] ^= 1 << randomInt(8);
      holder[name] = bytes.toString("base64");
      expect(() => open(`p:${i}`, bad)).toThrow(DataLocked);
    }
  });

  it("never writes the same thing twice the same way", () => {
    const seen = new Set(Array.from({ length: 100 }, () => seal("p", "same").data));
    expect(seen.size).toBe(100);
  });

  it("refuses to run hosted without a key, instead of making one up", () => {
    for (const name of ["DATA_ENCRYPTION_KEY", "DATA_ENCRYPTION_KEY_OLD", "TOTP_ENCRYPTION_KEY"]) vi.stubEnv(name, "");
    vi.stubEnv("DATABASE_URL", "postgres://example.invalid/x");
    expect(() => seal("p", 1)).toThrow(DataLocked);
  });
});

describe("the recovery key a person writes down", () => {
  it("is read back however it is typed, and a mistake is noticed: 1,000 keys", () => {
    for (let i = 0; i < 1000; i++) {
      const code = newRecoveryCode();
      expect(code).toMatch(/^([A-HJKMNP-Z2-9]{6}-){8}[A-HJKMNP-Z2-9]{6}$/);
      if (i < 100) expect(recoveryPair(` ${code.toLowerCase().replaceAll("-", " ")} `).id).toBe(recoveryPair(code).id);
      expect(recoveryPair(code.slice(0, -1))).toBe(null);
    }
    let missed = 0;
    for (let i = 0; i < 1000; i++) {
      const code = newRecoveryCode();
      const at = randomInt(5);
      if (recoveryPair(code.slice(0, at) + (code[at] === "A" ? "B" : "A") + code.slice(at + 1))) missed += 1;
    }
    expect(missed).toBeLessThan(8); // About one in a thousand.
  });
});

describe("the stored household", () => {
  const secret = { years: { 2026: { note: "SECRET-SALARY 12345" } } };

  it("encrypts what was stored before, and the database refuses to go back", async () => {
    await sql(`update household_ledger set payload = $1::jsonb`, [JSON.stringify(secret)]);
    await sql(`update household_members set avatar_data = 'data:image/png;base64,SECRETFACE' where id = 'v-owner'`);
    expect(await savedLedger()).toEqual(secret);
    expect((await protectAll()).written).toBeGreaterThanOrEqual(2);
    const stored = JSON.stringify([await sql(`select * from household_ledger`), await sql(`select avatar_data from household_members`)]);
    expect(stored).not.toMatch(/SECRET/);
    expect(await savedLedger()).toEqual(secret);
    expect((await protectAll()).written).toBe(0);
    await expect(sql(`update household_ledger set payload = $1::jsonb`, [JSON.stringify(secret)])).rejects.toThrow(/encrypted data/);
  });

  it("does not open one person's Daily for another when rows are swapped", async () => {
    await sql(`insert into daily_books (member_id, payload) values ('v-owner', $1::jsonb), ('v-editor', $2::jsonb)`,
      [JSON.stringify(await sealed("daily:v-owner", { version: 1, mine: "owner" })), JSON.stringify(await sealed("daily:v-editor", { version: 1, mine: "editor" }))]);
    await sql(`update daily_books set payload = (select payload from daily_books where member_id = 'v-owner') where member_id = 'v-editor'`);
    await expect(readDailyBook("v-editor")).rejects.toThrow(DataLocked);
  });

  it("changes to a new server key without losing anything", async () => {
    await putLedger(secret);
    vi.stubEnv("DATA_ENCRYPTION_KEY", KEY(2));
    await expect(savedLedger()).rejects.toThrow(DataLocked);
    vi.stubEnv("DATA_ENCRYPTION_KEY_OLD", KEY(1));
    expect(await savedLedger()).toEqual(secret);
    expect((await protectAll()).written).toBeGreaterThan(0);
    vi.stubEnv("DATA_ENCRYPTION_KEY_OLD", "");
    expect(await savedLedger()).toEqual(secret);
  });

  it("is never overwritten while it cannot be opened", async () => {
    const { updatedAt } = await writeLedger({ ledger: secret, memberId: "v-owner" });
    vi.stubEnv("DATA_ENCRYPTION_KEY", KEY(2));
    await expect(writeLedger({ ledger: { years: {} }, memberId: "v-owner" })).rejects.toThrow(DataLocked);
    await expect(writeLedger({ ledger: { years: {} }, memberId: "v-owner", baseUpdatedAt: updatedAt })).rejects.toThrow(DataLocked);
    vi.stubEnv("DATA_ENCRYPTION_KEY", KEY(1));
    const daily = await writeDailyBook({ memberId: "v-owner", book: { version: 1 }, baseUpdatedAt: null });
    vi.stubEnv("DATA_ENCRYPTION_KEY", KEY(2));
    await expect(writeDailyBook({ memberId: "v-owner", book: { version: 1 }, baseUpdatedAt: daily.updatedAt })).rejects.toThrow(DataLocked);
    vi.stubEnv("DATA_ENCRYPTION_KEY", KEY(1));
    expect(await savedLedger()).toEqual(secret);
  });

  it("comes back with the recovery key after the server lost its own", async () => {
    await putLedger(secret);
    const first = await makeRecovery("v-owner");
    const code = await makeRecovery("v-owner");
    vi.stubEnv("DATA_ENCRYPTION_KEY", KEY(3));
    await expect(readLedgerRow()).rejects.toThrow(DataLocked);
    expect(await useRecovery(first)).toBe(null);
    expect(await useRecovery(newRecoveryCode())).toBe(null);
    expect(await useRecovery(code)).toMatchObject({ locked: 0 });
    expect(await savedLedger()).toEqual(secret);
    expect(await recoveryKey()).toMatchObject({ id: recoveryPair(code).id });
  });

  it("ignores a recovery key that someone slipped into the database", async () => {
    await makeRecovery("v-owner");
    const thief = keyPair(randomBytes(32));
    await sql(`update data_recovery set key_id = $1, public_key = $2`, [thief.id, Buffer.from(thief.publicKey).toString("base64")]);
    expect(await recoveryKey()).toBe(null);
    expect((await sealed("p", 1)).keys).toHaveLength(1);
  });

  it("keeps text columns closed too", async () => {
    const stored = sealText("p", "hello");
    expect(stored).toMatch(/^pq1:/);
    expect(openText("p", stored)).toBe("hello");
    expect(openText("p", "from before")).toBe("from before");
    expect(isSealed({ pq: 1 })).toBe(false);
  });
});

describe("recovery for people", () => {
  it("makes a key only for the owner, with password and code", async () => {
    const make = (who, more) => call(RECOVER, "/api/owner/recovery", { action: "create", password: PASSWORD, code: FACTOR, ...more }, who);
    expect((await make("nobody")).status).toBe(401);
    expect((await make("editor")).status).toBe(403);
    expect((await make("owner", { password: "wrong" })).status).toBe(401);
    expect((await make("owner", { code: "" })).status).toBe(401);
    expect((await call(STATUS, "/api/owner/recovery", null, "owner"))).toMatchObject({ ready: false, locked: false });
    const made = await make("owner");
    expect(made.status).toBe(200);
    expect(await isRecoveryCode(made.code)).toBe(true);
    expect(JSON.stringify(await sql(`select * from data_recovery`))).not.toContain(made.code.slice(0, 13));
    expect((await call(STATUS, "/api/owner/recovery", null, "owner"))).toMatchObject({ ready: true, locked: false });
  });

  it("unlocks a locked household", async () => {
    await putLedger({ years: { 2026: { a: 1 } } });
    const code = await makeRecovery("v-owner");
    vi.stubEnv("DATA_ENCRYPTION_KEY", KEY(4));
    expect(await call(STATUS, "/api/owner/recovery", null, "owner")).toMatchObject({ locked: true });
    const unlock = (value) => call(RECOVER, "/api/owner/recovery", { action: "unlock", code: value }, "owner");
    expect((await unlock("nope")).status).toBe(400);
    expect((await unlock(code)).status).toBe(200);
    expect(await call(STATUS, "/api/owner/recovery", null, "owner")).toMatchObject({ locked: false, ready: true });
    expect(await savedLedger()).toEqual({ years: { 2026: { a: 1 } } });
  });

  it("lets the owner, and nobody else, sign in with the recovery key when the phone is lost", async () => {
    const code = await makeRecovery("v-owner");
    const verify = async (id, value) => {
      const { mfaToken: token } = await createMfaChallenge(id);
      return (await call(VERIFY, "/api/auth/mfa/verify", { mfaToken: token, code: value })).status;
    };
    expect(await verify("v-editor", code)).toBe(401);
    expect(await verify("v-owner", newRecoveryCode())).toBe(401);
    expect(await verify("v-owner", code)).toBe(200);
  });

  it("replaces the sign-in codes, and the old ones stop", async () => {
    const ask = (body) => call(NEW_CODES, "/api/auth/mfa/recovery-codes", body, "editor");
    expect((await ask({ password: "wrong", code: FACTOR })).status).toBe(401);
    const made = await ask({ password: PASSWORD, code: FACTOR });
    expect(made.recoveryCodes).toHaveLength(8);
    expect((await ask({ password: PASSWORD, code: FACTOR })).status).toBe(401);
    expect((await ask({ password: PASSWORD, code: made.recoveryCodes[0] })).status).toBe(200);
  });

  it("lets only the owner reset someone's lost authenticator, never their own", async () => {
    const reset = (who, id, more = {}) => call(MEMBER, "/api/members", { id, action: "reset-mfa", password: PASSWORD, code: FACTOR, ...more }, who);
    expect((await reset("editor", "v-owner")).status).toBe(403);
    expect((await reset("owner", "v-owner")).status).toBe(400);
    expect((await reset("owner", "v-editor", { password: "wrong" })).status).toBe(401);
    expect((await reset("owner", "v-editor")).status).toBe(200);
    const [row] = await sql(`select totp_enabled_at, totp_secret from household_members where id = 'v-editor'`);
    expect(row).toEqual({ totp_enabled_at: null, totp_secret: null });
    expect((await sql(`select 1 from household_sessions where member_id = 'v-editor'`))).toHaveLength(0);
  });
});

describe("saving, over and over", () => {
  it("keeps exactly one of several saves made at once, 200 rounds", { timeout: 120_000 }, async () => {
    let { updatedAt } = await writeLedger({ ledger: { n: 0 }, memberId: "v-owner" });
    for (let round = 1; round <= 200; round++) {
      const saves = await Promise.all([1, 2, 3].map((k) => writeLedger({ ledger: { n: round, k }, memberId: "v-owner", baseUpdatedAt: updatedAt }).then((r) => r && { k, ...r })));
      const kept = saves.filter(Boolean);
      expect(kept).toHaveLength(1);
      expect(await savedLedger()).toEqual({ n: round, k: kept[0].k });
      updatedAt = kept[0].updatedAt;
    }
  });
});
