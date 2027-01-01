/**
 * Web push: signing keys, device subscriptions and delivery.
 * Alerts show on lock screens, so callers never put amounts or message text in them.
 */
import * as webpush from "web-push";
import { newId } from "./auth.js";
import { currentHousehold, household, sql } from "./db.js";
import { openText, sealText, serverMarks } from "./dataCrypto.js";
import { placeFor } from "./households.js";
import { sealsRest } from "./sealing.js";
import { openedAppText, recoveryKey, sealedAppText } from "./vault.js";
import { publicAppOrigin } from "./email.js";
import { logEvent } from "./observability.js";
import { takeGlobalToken } from "./rateLimit.js";
import { isHostedApp } from "./totpCrypto.js";

export const PUSH_TOPICS = ["ledger", "access", "chat"];
const MAX_DEVICES = 10;
const SEND_TIMEOUT_MS = 4000;

/** Only real browser push services: the server must not call addresses a client makes up. */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)*push\.apple\.com$/,
  /^([a-z0-9-]+\.)*notify\.windows\.com$/,
];

/** @returns {{ endpoint: string, p256dh: string, auth: string } | null} */
export function cleanSubscription(raw) {
  const endpoint = typeof raw?.endpoint === "string" ? raw.endpoint : "";
  const p256dh = String(raw?.keys?.p256dh || "").replace(/=+$/, "");
  const auth = String(raw?.keys?.auth || "").replace(/=+$/, "");
  if (!endpoint || endpoint.length > 1000) return null;
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
  if (!PUSH_HOSTS.some((host) => host.test(url.hostname))) return null;
  // An uncompressed P-256 point and a 16-byte secret.
  if (!/^[\w-]{87}$/.test(p256dh) || Buffer.from(p256dh, "base64url")[0] !== 4) return null;
  if (!/^[\w-]{22}$/.test(auth)) return null;
  return { endpoint: url.href, p256dh, auth };
}

/** Made once, on first use. Two servers starting together agree on one pair. */
export async function pushKeys() {
  const read = () => sql(`select public_key, private_key from push_keys where id = 1`);
  let rows = await read();
  if (!rows[0]) {
    const made = webpush.generateVAPIDKeys();
    await sql(
      `insert into push_keys (id, public_key, private_key) values (1, $1, $2) on conflict (id) do nothing`,
      [made.publicKey, await sealedAppText("push", made.privateKey)]
    );
    rows = await read();
  }
  return { publicKey: rows[0].public_key, privateKey: openedAppText("push", rows[0].private_key) };
}

/**
 * A device's address and keys, once they are sealed: all three are in `p256dh`, `auth` is empty, and
 * `endpoint` holds a mark only this server can make, so the device is still found by its address.
 */
export const devicePlace = (home, memberId) => placeFor(home, `push-device:${memberId}`);
export const deviceMarks = (endpoint) => serverMarks("push-endpoint", endpoint).map((mark) => `idx:${mark}`);
/** Every form this address may be stored in. */
const storedAs = (endpoint) => [endpoint, ...deviceMarks(endpoint)];
const deviceOf = (row, home) => (row.p256dh.startsWith("pq1:") ? openText(devicePlace(home, row.member_id), row.p256dh) : row);

const topicsOf = (row) => Object.fromEntries(PUSH_TOPICS.map((t) => [t, row[`topic_${t}`] !== false]));

/** Turn alerts on for a device, or change which ones it gets. */
export async function saveSubscription({ memberId, sessionId, subscription, topics = {} }) {
  const on = PUSH_TOPICS.map((t) => topics?.[t] !== false);
  let row = subscription;
  if (await sealsRest()) {
    const home = household();
    const { endpoint, p256dh, auth } = subscription;
    row = { endpoint: deviceMarks(endpoint)[0], p256dh: sealText(devicePlace(home, memberId), { endpoint, p256dh, auth }, await recoveryKey(home)), auth: "" };
  }
  // The same device in the other form, or under an earlier key: one device is one row.
  await sql(`delete from push_subscriptions where endpoint = any($1::text[]) and endpoint <> $2`, [storedAs(subscription.endpoint), row.endpoint]);
  await sql(
    `insert into push_subscriptions
       (id, member_id, session_id, endpoint, p256dh, auth, topic_ledger, topic_access, topic_chat)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     on conflict (endpoint) do update set
       member_id = excluded.member_id, session_id = excluded.session_id,
       p256dh = excluded.p256dh, auth = excluded.auth,
       topic_ledger = excluded.topic_ledger, topic_access = excluded.topic_access,
       topic_chat = excluded.topic_chat, updated_at = now()`,
    [newId(), memberId, sessionId, row.endpoint, row.p256dh, row.auth, ...on]
  );
  await sql(
    `delete from push_subscriptions where member_id = $1 and id not in
       (select id from push_subscriptions where member_id = $1 order by updated_at desc, id limit ${MAX_DEVICES})`,
    [memberId]
  );
  return Object.fromEntries(PUSH_TOPICS.map((t, i) => [t, on[i]]));
}

/**
 * The app opened on a device that has a subscription: attach it to the current
 * sign-in. If someone else turned it on, it ends instead of following them.
 */
export async function resumeSubscription({ memberId, sessionId, endpoint }) {
  await sql(`delete from push_subscriptions where endpoint = any($1::text[]) and member_id <> $2`, [storedAs(endpoint), memberId]);
  const rows = await sql(
    `update push_subscriptions set session_id = $3, updated_at = now()
     where endpoint = any($1::text[]) and member_id = $2 returning *`,
    [storedAs(endpoint), memberId, sessionId]
  );
  return rows[0] ? topicsOf(rows[0]) : null;
}

export async function removeSubscription({ memberId, endpoint }) {
  await sql(`delete from push_subscriptions where endpoint = any($1::text[]) and member_id = $2`, [storedAs(endpoint), memberId]);
}

/** Who the push services can contact. They insist on https, which a local run lacks. */
function contact() {
  const origin = publicAppOrigin();
  return origin.startsWith("https://") ? origin : "https://localhost.invalid";
}

/** Local test runs can stand in for the browser push services. */
function deliveryUrl(endpoint) {
  const stand = isHostedApp() ? "" : process.env.PUSH_TEST_GATEWAY || "";
  return stand ? `${stand}/${encodeURIComponent(endpoint)}` : endpoint;
}

async function deliver(row, payload, keys, home) {
  const device = deviceOf(row, home);
  const request = webpush.generateRequestDetails(
    { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
    JSON.stringify(payload),
    {
      vapidDetails: { subject: contact(), ...keys },
      TTL: 24 * 60 * 60,
      urgency: "normal",
    }
  );
  const res = await fetch(deliveryUrl(device.endpoint), {
    method: request.method,
    headers: request.headers,
    body: request.body,
    redirect: "manual",
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  });
  // The browser dropped this subscription: the app was removed or alerts blocked.
  if (res.status === 404 || res.status === 410) {
    await sql(`delete from push_subscriptions where id = $1`, [row.id]);
  }
  if (!res.ok) logEvent("warn", "push_rejected", { status: res.status, host: new URL(device.endpoint).hostname });
  return res.ok;
}

async function deliverAll(rows, payload, home) {
  if (!rows.length) return 0;
  const keys = await pushKeys();
  const results = await Promise.allSettled(rows.map((row) => deliver(row, payload, keys, home)));
  for (const r of results) {
    if (r.status === "rejected") {
      logEvent("warn", "push_failed", { detail: String(r.reason?.message || "error").slice(0, 200) });
    }
  }
  return results.filter((r) => r.status === "fulfilled" && r.value).length;
}

/**
 * Alert everyone who asked for this topic. Never throws: an alert must not
 * undo or block the change it is about.
 *
 * @param {{
 *   topic: "ledger"|"access"|"chat",
 *   payload: { title: string, body: string, open: "activity"|"access"|"chat", tag: string },
 *   to?: { memberId?: string, role?: string },
 *   exceptMemberId?: string,
 *   every?: { key: string, ms: number },
 * }} params `every` sends at most one alert per key in that time.
 * @returns {Promise<number>} devices reached
 */
export async function notify({ topic, payload, to = {}, exceptMemberId = "", every = null, home = currentHousehold() }) {
  try {
    if (!PUSH_TOPICS.includes(topic)) return 0;
    // Only the household this is about hears of it.
    if (!home) return 0;
    const rows = await sql(
      `select s.* from push_subscriptions s
       join household_members m on m.id = s.member_id
       where s.topic_${topic}
         and ($1 = '' or s.member_id = $1)
         and ($2 = '' or m.role = $2)
         and s.member_id <> $3
         and m.household_id = $4`,
      [to.memberId || "", to.role || "", exceptMemberId || "", home]
    );
    if (!rows.length) return 0;
    if (every) {
      const turn = await takeGlobalToken({ label: `push-${topic}`, max: 1, windowMs: every.ms, extra: every.key });
      if (!turn.ok) return 0;
    }
    return await deliverAll(rows, payload, home);
  } catch (err) {
    logEvent("warn", "push_failed", { detail: String(err?.message || err).slice(0, 200) });
    return 0;
  }
}

/** A test alert to one of the member's own devices. */
export async function sendTest({ memberId, endpoint }) {
  const rows = await sql(
    `select * from push_subscriptions where endpoint = any($1::text[]) and member_id = $2`,
    [storedAs(endpoint), memberId]
  );
  return deliverAll(rows, {
    title: "Notifications are working",
    body: "This device will get Barakah alerts.",
    open: "",
    tag: "test",
  }, currentHousehold());
}
