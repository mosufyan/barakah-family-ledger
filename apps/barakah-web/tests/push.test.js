import { createECDH, randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as accessOrPush, GET as getKey } from "../api/push.js";
import { PUT as putLedger } from "../api/ledger.js";
import { createSession, destroyAllSessionsForMember, destroySession } from "../lib/auth.js";
import { sql } from "../lib/db.js";
import { cleanSubscription, notify, pushKeys } from "../lib/push.js";
import { alertAccessRequest, alertChatToMember, alertChatToOwner, describeLedgerChange } from "../lib/pushEvents.js";
import { emptyYear } from "../src/seed.js";

const ece = createRequire(createRequire(import.meta.url).resolve("web-push"))("http_ece");
const ORIGIN = "http://localhost";
const owner = { id: "p-owner", email: "p-owner@test.local", name: "Olive", role: "owner" };
const maryam = { id: "p-maryam", email: "p-maryam@test.local", name: "Maryam", role: "editor" };
const sent = [];
let pushStatus = 201;

function device(name, host = "fcm.googleapis.com") {
  const ecdh = createECDH("prime256v1");
  const p256dh = ecdh.generateKeys().toString("base64url");
  const auth = randomBytes(16).toString("base64url");
  return { ecdh, auth, sub: { endpoint: `https://${host}/fcm/send/${name}`, keys: { p256dh, auth } } };
}
const read = (dev, { body }) =>
  JSON.parse(ece.decrypt(body, { version: "aes128gcm", privateKey: dev.ecdh, authSecret: dev.auth }).toString());

const call = (cookie, body) =>
  accessOrPush(new Request(`${ORIGIN}/api/push`, {
    method: "POST",
    headers: { origin: ORIGIN, host: "localhost", "content-type": "application/json", cookie, "x-real-ip": randomBytes(4).toString("hex") },
    body: JSON.stringify(body),
  }));
async function signIn(member) {
  return (await createSession(member.id)).cookie.split(";")[0];
}
async function turnOn(member, name, topics) {
  const dev = device(name);
  const cookie = await signIn(member);
  const res = await call(cookie, { action: "save", subscription: dev.sub, topics });
  expect(res.status, await res.clone().text()).toBe(200);
  return { ...dev, cookie };
}

beforeEach(async () => {
  sent.length = 0;
  pushStatus = 201;
  await sql(`delete from push_subscriptions`);
  await sql(`delete from rate_limit_buckets`);
  for (const m of [owner, maryam]) {
    await sql(
      `insert into household_members (id, email, name, password_hash, role) values ($1, $2, $3, 'x', $4) on conflict (id) do nothing`,
      [m.id, m.email, m.name, m.role]
    );
  }
  vi.stubGlobal("fetch", vi.fn(async (url, init) => {
    sent.push({ url: String(url), headers: init.headers, body: init.body });
    return new Response(null, { status: pushStatus });
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe("subscriptions", () => {
  it("only accepts real browser push services", () => {
    const ok = device("a").sub;
    for (const host of ["fcm.googleapis.com", "web.push.apple.com", "updates.push.services.mozilla.com", "wns2-by3p.notify.windows.com"]) {
      expect(cleanSubscription({ ...ok, endpoint: `https://${host}/x` }), host).toBeTruthy();
    }
    for (const endpoint of [
      "http://fcm.googleapis.com/x", "https://127.0.0.1/x", "https://evil.test/x", "https://fcm.googleapis.com.evil.test/x",
      "https://evilpush.apple.com/x", "https://fcm.googleapis.com:8443/x", "https://u:p@fcm.googleapis.com/x", "nope",
    ]) {
      expect(cleanSubscription({ ...ok, endpoint }), endpoint).toBeNull();
    }
    expect(cleanSubscription({ ...ok, keys: { ...ok.keys, p256dh: "A".repeat(87) } })).toBeNull();
  });

  it("needs a signed-in member and a same-site request", async () => {
    expect((await getKey(new Request(`${ORIGIN}/api/push`))).status).toBe(401);
    expect((await call("", { action: "save", subscription: device("x").sub })).status).toBe(401);
    const res = await accessOrPush(new Request(`${ORIGIN}/api/push`, {
      method: "POST", headers: { origin: "https://evil.test", host: "localhost", cookie: await signIn(owner) }, body: "{}",
    }));
    expect(res.status).toBe(403);
  });

  it("keeps one pair of keys and never shares the private one", async () => {
    const pairs = await Promise.all([pushKeys(), pushKeys(), pushKeys()]);
    expect(new Set(pairs.map((p) => p.privateKey)).size).toBe(1);
    const body = await (await getKey(new Request(`${ORIGIN}/api/push`, { headers: { cookie: await signIn(owner) } }))).text();
    expect(body).toContain(pairs[0].publicKey);
    expect(body).not.toContain(pairs[0].privateKey);
  });

  it("ends with the sign-in on that device, and only there", async () => {
    const phone = await turnOn(owner, "phone");
    await turnOn(owner, "laptop");
    await destroySession(new Request(ORIGIN, { headers: { cookie: phone.cookie } }));
    const left = await sql(`select endpoint from push_subscriptions`);
    expect(left.map((r) => r.endpoint)).toEqual([expect.stringMatching(/laptop$/)]);
    await destroyAllSessionsForMember(owner.id);
    expect(await sql(`select id from push_subscriptions`)).toHaveLength(0);
  });

  it("does not follow the next person who signs in on the device", async () => {
    const phone = await turnOn(owner, "shared");
    const again = await (await call(await signIn(owner), { action: "resume", subscription: phone.sub })).json();
    expect(again.topics).toEqual({ ledger: true, access: true, chat: true });
    const other = await (await call(await signIn(maryam), { action: "resume", subscription: phone.sub })).json();
    expect(other.topics).toBeNull();
    expect(await sql(`select id from push_subscriptions`)).toHaveLength(0);
  });
});

describe("delivery", () => {
  it("sends an encrypted alert only that device can read", async () => {
    const phone = await turnOn(owner, "enc");
    expect((await call(phone.cookie, { action: "test", subscription: phone.sub })).status).toBe(200);
    expect(sent[0].url).toBe(phone.sub.endpoint);
    expect(sent[0].headers.Authorization).toMatch(/^vapid t=/);
    expect(Buffer.from(sent[0].body).toString("latin1")).not.toContain("working");
    expect(read(phone, sent[0]).title).toBe("Notifications are working");
  });

  it("forgets a device the push service says is gone", async () => {
    const phone = await turnOn(owner, "gone");
    pushStatus = 410;
    expect((await call(phone.cookie, { action: "test", subscription: phone.sub })).status).toBe(502);
    expect(await sql(`select id from push_subscriptions`)).toHaveLength(0);
  });

  it("never throws when the push service is down", async () => {
    await turnOn(owner, "down");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    expect(await notify({ topic: "chat", payload: { title: "t", body: "b", open: "", tag: "t" } })).toBe(0);
  });
});

describe("what people are told", () => {
  const ledger = (items, extra = {}) => ({ activeYear: "2026", years: { 2026: { ...emptyYear(2026), items, ...extra } } });
  const rent = { id: "r", label: "Rent", amount: 900, category: "home" };

  it("names the change without amounts", () => {
    const one = describeLedgerChange(ledger([]), ledger([rent]));
    expect(one).toBe("Added Rent in 2026");
    expect(describeLedgerChange(ledger([rent]), ledger([{ ...rent, amount: 1234 }]))).toBe("Edited Rent in 2026");
    expect(describeLedgerChange(ledger([rent]), ledger([{ id: "a", label: "A", amount: 1 }, { id: "b", label: "B", amount: 2 }]))).toBe("Added 2, deleted 1 transactions");
    expect(describeLedgerChange(ledger([rent]), ledger([rent], { fxFrozen: true }))).toBe("Changed Family settings");
    expect(describeLedgerChange(ledger([rent]), { ...ledger([rent]), audit: [{ id: "x", message: "m" }], lastSavedAt: "now" })).toBe("");
  });

  it("a saved change reaches everyone else once, then waits", async () => {
    const mine = await turnOn(owner, "o1");
    const theirs = await turnOn(maryam, "h1");
    const save = async (items) => {
      const current = await sql(`select updated_at from household_ledger where id = 1`);
      return putLedger(new Request(`${ORIGIN}/api/ledger`, {
        method: "PUT",
        headers: { origin: ORIGIN, host: "localhost", "content-type": "application/json", cookie: theirs.cookie },
        body: JSON.stringify({ ledger: ledger(items), expectedUpdatedAt: current[0].updated_at }),
      }));
    };
    expect((await save([])).status).toBe(200);
    await sql(`delete from rate_limit_buckets`);
    sent.length = 0;
    expect((await save([rent])).status).toBe(200);
    expect(sent.map((s) => s.url)).toEqual([mine.sub.endpoint]);
    expect(read(mine, sent[0])).toMatchObject({ title: "Maryam changed Family", body: "Added Rent in 2026", open: "activity" });
    await save([{ ...rent, amount: 5 }]);
    expect(sent).toHaveLength(1);
  });

  it("access requests and chats go to the right side, and topics are respected", async () => {
    const mine = await turnOn(owner, "o2", { ledger: false });
    const theirs = await turnOn(maryam, "h2");
    await alertAccessRequest();
    await alertChatToOwner({ member: maryam, sessionId: "s1" });
    await alertChatToMember({ owner, memberId: maryam.id, sessionId: "s1" });
    expect(sent.map((s) => s.url)).toEqual([mine.sub.endpoint, mine.sub.endpoint, theirs.sub.endpoint]);
    expect(read(mine, sent[1]).title).toBe("Maryam sent you a message");
    expect(await notify({ topic: "ledger", to: { role: "owner" }, payload: { title: "t", body: "b", open: "", tag: "t" } })).toBe(0);
  });
});
