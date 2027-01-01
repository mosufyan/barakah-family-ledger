/**
 * How much each route may be sent. A body is read before anybody's sign-in is looked at, so the server takes little
 * from everyone, and more only on the few routes that need it.
 */
import { createServer, request } from "node:http";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApiMiddleware } from "../lib/apiRouter.js";
import { AVATAR_MAX_CHARS } from "../lib/avatar.js";
import { JSON_BODY_MAX_BYTES } from "../lib/http.js";
import { VOICE_AUDIO_MAX_BYTES } from "../lib/assistant/multipartAudio.js";
import { RECEIPT_MAX_BYTES } from "../lib/receipts.js";
import { SHARE_MAX_BODY } from "../lib/shares.js";
import { LIMITS } from "../src/limits.js";
import { ROUTES } from "./helpers/routeTable.js";

const root = join(import.meta.dirname, "..");
/** The routes that are sent something large, and the most a person can really send there. */
const LARGE = {
  "api/ledger.js": LIMITS.familyBytes, "api/auth/bootstrap.js": LIMITS.familyBytes, "api/daily.js": LIMITS.dailyBytes, "api/receipts.js": Math.ceil(RECEIPT_MAX_BYTES / 3) * 4,
  "api/shares.js": SHARE_MAX_BODY, "api/auth/avatar.js": AVATAR_MAX_CHARS, "api/assistant/voice/turn.js": VOICE_AUDIO_MAX_BYTES,
};
const limitOf = async (file) => (await import(join(root, file))).BODY_MAX_BYTES;

describe("each route's limit", () => {
  it.each(Object.entries(LARGE))("%s has room for the largest thing sent to it, and not much more", async (file, most) => {
    const limit = await limitOf(file);
    expect(limit).toBeGreaterThan(most + 1000);
    expect(limit).toBeLessThanOrEqual(most * 2);
  });
  it("no other route asks for more than the usual", async () => {
    const odd = [];
    for (const file of Object.keys(ROUTES)) if (!(file in LARGE) && (await limitOf(file)) !== undefined) odd.push(file);
    expect(odd).toEqual([]);
  });
});

describe("the server", () => {
  let server, base, folder;
  const send = (path, size) => fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json", origin: base }, body: "x".repeat(size) });
  /** Sent in pieces, with no length given first. */
  const stream = (path, size) => fetch(`${base}${path}`, { method: "POST", duplex: "half", body: new ReadableStream({ start(c) { for (let left = size; left > 0; left -= 50_000) c.enqueue(new Uint8Array(Math.min(left, 50_000))); c.close(); } }) });
  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "barakah-api-"));
    mkdirSync(join(folder, "api"));
    writeFileSync(join(folder, "package.json"), '{"type":"module"}');
    const says = "export const POST = async (r) => Response.json({ size: (await r.arrayBuffer()).byteLength });";
    writeFileSync(join(folder, "api/small.js"), says);
    writeFileSync(join(folder, "api/large.js"), `export const BODY_MAX_BYTES = 200_000;\n${says}`);
    writeFileSync(join(folder, "api/asked.js"), `export const BODY_MAX_BYTES = 200_000;
export const BEFORE_LARGE_BODY = async (r) => r.headers.get("x-known") ? Response.json({ ok: true }) : Response.json({ ok: false }, { status: 401 });\n${says}`);
    const [made, real] = [createApiMiddleware(folder), createApiMiddleware(root)];
    server = createServer((req, res) => (/^\/api\/(?:small|large|asked)$/.test(req.url) ? made : real)(req, res, () => res.end()));
    await new Promise((done) => server.listen(0, "127.0.0.1", done));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  afterAll(async () => { await new Promise((done) => server.close(done)); rmSync(folder, { recursive: true, force: true }); });

  it.each([["with its length", send], ["in pieces", stream]])("takes the usual size and no more, %s", async (_how, go) => {
    const ok = await go("/api/small", JSON_BODY_MAX_BYTES);
    expect([ok.status, (await ok.json()).size]).toEqual([200, JSON_BODY_MAX_BYTES]);
    const refused = await go("/api/small", JSON_BODY_MAX_BYTES + 1);
    expect([refused.status, await refused.json()]).toEqual([413, { ok: false, error: "That is too big to send. Try something smaller." }]);
  });
  it("takes more where the route says so, up to what it says", async () => {
    expect((await send("/api/large", 200_000)).status).toBe(200);
    expect((await send("/api/large", 200_001)).status).toBe(413);
  });
  it.each([["with its length", send], ["in pieces", stream]])("asks who is sending before it takes a large body, %s", async (_how, go) => {
    expect((await go("/api/asked", JSON_BODY_MAX_BYTES)).status).toBe(200);
    expect((await go("/api/asked", 150_000)).status).toBe(401);
    const known = await fetch(`${base}/api/asked`, { method: "POST", headers: { "x-known": "1" }, body: "x".repeat(150_000) });
    expect([known.status, (await known.json()).size]).toEqual([200, 150_000]);
  });
  it.each(["api/ledger", "api/daily"])("%s turns a stranger's large body away before reading it", async (path) => {
    // Only the start is sent: an answer can come only if the server did not wait for the rest.
    const status = await new Promise((done, fail) => {
      const going = request(`${base}/${path}`, { method: "PUT", headers: { origin: base, "content-length": 5_000_000 } }, (r) => { done(r.statusCode); going.destroy(); });
      going.on("error", fail); going.write("{");
    });
    expect(status).toBe(401);
  });
  it("never holds a large body for someone who is only signing in", async () => {
    expect((await send("/api/auth/login", 300_000)).status).toBe(413);
  });
  it.each(Object.entries(LARGE))("%s: the largest real thing reaches the route", { timeout: 60_000 }, async (file, most) => {
    const { status } = await send(`/${file.replace(/\.js$/, "")}`, most + 1000);
    expect(status).not.toBe(413);
  });
});
