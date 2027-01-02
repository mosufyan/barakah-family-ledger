// Records the website for its own guides: one short clip for each guide, light and dark, with a pointer that
// does the guide's steps. A made-up family only, on a server of its own on this Mac (never the live site).
// From apps/barakah-web, with the website built (npm run build) and ffmpeg installed:
//   node scripts/web-films.mjs                     every guide, light and dark
//   node scripts/web-films.mjs zakat gold          chosen guides
//   LOOK=dark node scripts/web-films.mjs zakat     in one look
//   node scripts/web-films.mjs --serve light       only starts that server, and keeps it (--serve light zakat: the one for Zakat)
//   FILM_BASE=… FILM_WORK=… LOOK=light …           uses that server, with what it printed
// What each clip does is in scripts/web-film-scripts.mjs. Clips go to public/clips/web, step times to src/guide/web-clips.json.
import { chromium } from "@playwright/test";
import { spawn, spawnSync } from "node:child_process";
import { createECDH, randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { guidesFor } from "../src/guides.js";
import { codeFor } from "../tests/helpers/totp.js";
import { clockTo, DAY, ZAKAT_DAY } from "./film-day.mjs";
import { films, FIRST, LAST, zakatFamily } from "./web-film-scripts.mjs";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const OUT = here("../public/clips/web/"), TIMES = here("../src/guide/web-clips.json");
/** The same shape as the still pictures (scripts/capture-web-screens.mjs). */
const SIZE = { width: 1180, height: 874 }, SHARP = 1.5, WIDE = 1440, TALL = 1066, FPS = 30;
/** A clip heavier than this is made smaller, in bytes. */
const SMALL = 400_000;
/** And one still heavier than this is pressed harder than others. */
const HEAVY = 800_000;
/** In seconds. Nobody should watch a page that waits longer than this. */
const LONGEST_WAIT = 2.2;
const PEOPLE = {
  owner: { email: "amina@example.test", password: "made-up-family-only-1" },
  editor: { email: "yusuf@example.test", password: "made-up-family-only-2" },
  viewer: { email: "maryam@example.test", password: "made-up-family-only-3" },
};
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/* ---------- The family's server ---------- */
/** @param {boolean} [zakat] on the day the Zakat guides are filmed, with accounts, loans and cards for them */
async function serve(look, zakat = false) {
  const port = Number(process.env.FILM_PORT || 3210) + (look === "dark" ? 4 : 0) + (zakat ? 8 : 0);
  const work = mkdtempSync(`${tmpdir()}/barakah-web-films-`), base = `http://127.0.0.1:${port}`;
  const shift = (zakat ? ZAKAT_DAY : DAY) - Date.now();
  writeFileSync(`${work}/shift`, String(shift));
  const env = { ...process.env, FILM_PORT: String(port), FILM_MAIL: `${work}/mail.log`, FILM_START_FILE: `${work}/start.link`, FILM_SHIFT: String(shift), NODE_OPTIONS: `--import ${new URL("./film-day.mjs", import.meta.url)}` };
  const log = openSync(`${work}/server.log`, "a"), films = here("../../barakah-ios/Films/server/");
  const server = spawn("bash", [`${films}server.sh`], { env, stdio: ["ignore", log, log], detached: true });
  const stop = () => { try { process.kill(-server.pid); } catch { /* already gone */ } };
  process.on("exit", stop);
  for (const sign of ["SIGINT", "SIGTERM"]) process.on(sign, () => process.exit(1));
  for (let i = 0; i < 120 && !(await fetch(`${base}/api/health`).then((r) => r.ok, () => false)); i++) await sleep(500);
  for (const seed of ["seed.mjs", ...(zakat ? ["seed-zakat.mjs"] : [])]) {
    const failed = await new Promise((done) => spawn("node", [`${films}${seed}`], { env, stdio: ["ignore", log, log] }).on("exit", done));
    if (failed) throw new Error(`The made-up family was not made: see ${work}/server.log`);
  }
  if (zakat) {
    const browser = await chromium.launch(), { request } = await browser.newContext({ baseURL: base, extraHTTPHeaders: { origin: base } });
    const api = async (method, path, data) => { const r = await request.fetch(path, { method, data }); if (!r.ok()) throw new Error(`${path}: ${r.status()} ${await r.text()}`); return r.json(); };
    await api("POST", "/api/auth/login", PEOPLE.owner);
    await zakatFamily(api);
    await browser.close();
  }
  return { base, work, shift, stop };
}

/* ---------- One film ---------- */
const ease = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);

/** What a script can do. Every move is made by a real mouse and keyboard, and noted for the pointer drawn later. */
class Film {
  constructor(page, more) { Object.assign(this, { page, marks: [], path: [], taps: [], held: [], at: { x: 850, y: 112 } }, more); }
  now() { return Date.now() / 1000; }
  /** The next step of the guide begins here. */
  async step() { const last = this.marks.at(-1) ?? this.began; await this.pause(Math.max(0, 1.5 - (this.now() - last))); this.marks.push(this.now()); }
  async pause(seconds) { const from = this.now(); await this.page.waitForTimeout(seconds * 1000); this.held.push([from, this.now()]); }
  one(what) { return (typeof what === "string" ? this.page.locator(what) : what).filter({ visible: true }).first(); }
  async move(x, y) {
    const from = { ...this.at }, far = Math.hypot(x - from.x, y - from.y);
    if (far < 2) return;
    const long = Math.min(0.85, 0.3 + far / 1500), start = this.now();
    for (let part = 0; part < 1;) {
      part = Math.min(1, (this.now() - start) / long);
      this.at = { x: from.x + (x - from.x) * ease(part), y: from.y + (y - from.y) * ease(part) };
      this.path.push([this.now(), this.at.x, this.at.y]);
      await this.page.mouse.move(this.at.x, this.at.y);
      await sleep(8);
    }
  }
  /** Turns the wheel until the thing is well inside the picture. */
  async show(what, { top = 130, bottom = 190 } = {}) {
    const one = this.one(what);
    await one.waitFor({ timeout: 8000 });
    for (let i = 0; i < 6; i++) {
      const box = await one.boundingBox();
      // The part of the page that holds it: a window or a menu that scrolls by itself, or else the whole page.
      const room = await one.evaluate((x) => {
        for (let up = x.parentElement; up && up !== document.body && up !== document.documentElement; up = up.parentElement) {
          if (up.scrollHeight > up.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(up).overflowY)) { const r = up.getBoundingClientRect(); return { top: Math.max(0, r.top), bottom: Math.min(innerHeight, r.bottom), left: r.left, right: r.right, own: true }; }
        }
        return { top: 0, bottom: innerHeight, left: 0, right: innerWidth, own: false, still: Boolean(x.closest("dialog[open], [role=dialog]")) };
      });
      const low = room.own ? Math.min(SIZE.height - Math.min(bottom, 60), room.bottom - 12) : SIZE.height - bottom, high = room.own ? Math.max(Math.min(top, 60), room.top + 60) : top;
      const tall = Math.min(box.height, 420);
      const over = box.y < high ? box.y - high - 60 : box.y + tall > low ? box.y + tall - low + (room.own ? 30 : 60) : 0;
      if (Math.abs(over) < 2 || room.still) break;
      const inside = this.at.x > room.left && this.at.x < room.right && this.at.y > room.top && this.at.y < room.bottom;
      const stuck = !room.own && (await this.page.evaluate(([x, y]) => { for (let up = document.elementFromPoint(x, y); up && up !== document.body; up = up.parentElement) if (up.scrollHeight > up.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(up).overflowY)) return true; return false; }, [this.at.x, this.at.y]));
      if (!inside || stuck) await this.move(Math.min(room.right - 30, Math.max(room.left + 30, box.x + box.width / 2)), (room.top + room.bottom) / 2);
      if (!(await this.scroll(over))) break;
    }
    return one;
  }
  /** @returns whether anything moved */
  async scroll(by) {
    // The wheel would change the number in a field that is still being typed in.
    await this.page.evaluate(() => { if (document.activeElement?.type === "number") document.activeElement.blur(); });
    const where = () => this.page.evaluate(() => [scrollY, ...[...document.querySelectorAll("*")].map((x) => x.scrollTop)].reduce((a, b) => a + b, 0));
    const before = await where(), long = Math.min(1.1, 0.35 + Math.abs(by) / 1400), start = this.now();
    let gone = 0;
    for (let part = 0; part < 1;) {
      part = Math.min(1, (this.now() - start) / long);
      const to = by * ease(part);
      await this.page.mouse.wheel(0, to - gone);
      gone = to;
      await sleep(12);
    }
    await this.page.waitForTimeout(120);
    return Math.abs((await where()) - before) > 1;
  }
  async over(what, { x = 0.5, y = 0.5, ...room } = {}) {
    const one = await this.show(what, room);
    await this.page.waitForTimeout(60);
    const box = await one.boundingBox();
    await this.move(box.x + box.width * x, box.y + box.height * y);
    return one;
  }
  async tap(what, o = {}) {
    const one = await this.over(what, o);
    await this.pause(0.12);
    // A page that moved meanwhile must not be missed.
    const box = await one.boundingBox(), x = box.x + box.width * (o.x ?? 0.5), y = box.y + box.height * (o.y ?? 0.5);
    if (Math.hypot(x - this.at.x, y - this.at.y) > 2) await this.move(x, y);
    this.taps.push([this.now(), this.at.x, this.at.y]);
    await this.page.mouse.down(); await sleep(60); await this.page.mouse.up();
    await this.pause(o.then ?? 0.7);
  }
  async type(what, words, o = {}) {
    if (what) await this.tap(what, { then: 0.15, ...o });
    if (o.clear) { await this.page.keyboard.press("ControlOrMeta+a"); }
    await this.page.keyboard.type(words, { delay: o.delay ?? 55 });
    await this.pause(0.4);
  }
  /** A list the browser draws by itself cannot be filmed: the pointer goes to it and the choice changes. */
  async choose(what, value) { const one = await this.over(what); this.taps.push([this.now(), this.at.x, this.at.y]); await one.selectOption(value); await this.pause(0.7); }
  async file(what, files) {
    const asked = this.page.waitForEvent("filechooser");
    await this.tap(what, { then: 0.1 });
    await (await asked).setFiles(files); await this.pause(0.8);
  }
  /* ---------- Off camera ---------- */
  async api(method, path, data) { const r = await this.page.request.fetch(path, { method, data, headers: { origin: this.base, "x-real-ip": `film-${Math.random()}` } }); return r.json().catch(() => ({})); }
  /** The Daily and the family's years as they are now, to put back after the film. */
  async keep() {
    const daily = await this.api("GET", "/api/daily"), family = await this.api("GET", "/api/ledger");
    return async () => {
      const now = await this.api("GET", "/api/daily");
      if (daily.book && now.updatedAt !== daily.updatedAt) await this.api("PUT", "/api/daily", { book: daily.book, expectedUpdatedAt: now.updatedAt, today: new Date(Date.now() + this.shift).toLocaleDateString("en-CA") });
      const years = await this.api("GET", "/api/ledger");
      if (family.ledger && years.updatedAt !== family.updatedAt) await this.api("PUT", "/api/ledger", { ledger: family.ledger, expectedUpdatedAt: years.updatedAt });
    };
  }
  /** Closes the window in front, with its own button. */
  async closeTop() {
    const close = this.page.locator("dialog[open], [role=dialog]:visible").last().locator("button", { hasText: /^(Close|Done|Cancel|Got it|Skip)$/ }).first();
    if (await close.isVisible().catch(() => false)) await this.tap(close, { then: 0.5, top: 10 });
  }
  /** Presses a button of the window in front. With `maybe`, only when there is such a window. */
  async confirmTop(name, maybe = false) {
    const one = this.page.locator("dialog[open], [role=dialog]:visible").last().locator("button", { hasText: name }).last();
    if (maybe && !(await one.isVisible().catch(() => false))) return;
    await this.tap(one, { then: 1, top: 10, bottom: 20 });
  }
  /** Another person's own session, for what they do while this one is filmed. */
  async as(role) {
    const { storage } = await this.person(role), other = await this.context.browser().newContext({ storageState: storage });
    return { api: async (method, path, data) => { const r = await other.request.fetch(this.home + path, { method, data, headers: { origin: this.home, "x-real-ip": `film-${Math.random()}` } }); const said = await r.json().catch(() => ({})); if (!r.ok()) throw new Error(`${path}: ${r.status()} ${said.error || ""}`); return said; }, close: () => other.close() };
  }
  async withdraw(email) { const { invites = [] } = await this.api("GET", "/api/invites"); for (const one of invites.filter((x) => x.email === email)) await this.api("DELETE", "/api/invites", { id: one.id }); }
  async role(email, role) { const { members = [] } = await this.api("GET", "/api/members"); await this.api("POST", "/api/members", { id: members.find((x) => x.email === email).id, role }); }
  /** The household owner answers the newest chat. */
  async answer(message) {
    const owner = await this.as("owner"), { sessions } = await owner.api("GET", "/api/owner/assistant/sessions");
    await owner.api("POST", "/api/owner/assistant/reply", { sessionId: sessions.find((x) => x.status === "open").id, message }); await owner.close();
  }
  /** Leaves one question waiting for the owner, as it was before. */
  async askAgain() { const yusuf = await this.as("editor"); await yusuf.api("POST", "/api/assistant/live/escalate", { message: "Can you add the school fees for January?", locale: "en-US" }); await yusuf.close(); }
  /** What was last sent by email to this person, on this Mac. */
  async mail(to, find) {
    for (let i = 0; i < 40; i++) {
      const all = readFileSync(`${this.work}/mail.log`, "utf8").split("=====").filter((m) => m.includes(to)).pop() || "";
      const found = all.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).match(find);
      if (found) return found[1];
      await sleep(250);
    }
    throw new Error(`No email to ${to}`);
  }
  step30() { return Math.floor((Date.now() + this.shift) / 30_000); }
  /** A code the server has not seen yet: each works once. */
  async nextCode() {
    while (this.step30() <= (this.used ?? 0)) await sleep(400);
    this.used = this.step30();
    return codeFor(this.key, { now: this.used * 30_000 });
  }
  async mfaOn() {
    const { secret } = await this.api("POST", "/api/auth/mfa/setup", { password: this.people.owner.password });
    this.key = secret; this.used = this.step30() - 2;
    const now = this.step30() - 1;
    const on = await this.api("POST", "/api/auth/mfa/enable", { code: codeFor(secret, { now: now * 30_000 }), secret });
    if (!on.recoveryCodes) throw new Error(`The authenticator was not turned on: ${on.error}`);
    this.used = now;
  }
  async mfaOff() { if (this.key) { const off = await this.api("POST", "/api/auth/mfa/disable", { password: this.people.owner.password, code: await this.nextCode() }); if (off.ok === false) throw new Error(off.error); } this.forget(); }
  /** A made-up picture of nobody: a hill, a sun and a sky. */
  async portrait() {
    const page = await this.context.newPage(); await page.setViewportSize({ width: 600, height: 600 });
    await page.setContent('<body style="margin:0"><svg width="600" height="600"><defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="#f6b26b"/><stop offset="1" stop-color="#e0664c"/></linearGradient></defs><rect width="600" height="600" fill="url(#a)"/><circle cx="300" cy="270" r="95" fill="#fff3d6"/><path d="M0 430q150-130 300-30t300-50v250H0z" fill="#2f6b3f"/><path d="M0 500q170-90 330-10t270-20v130H0z" fill="#145c5f"/></svg>');
    const buffer = await page.screenshot(); await page.close();
    return { name: "evening.png", mimeType: "image/png", buffer };
  }
  /** A pretend device that keeps passkeys, as a laptop does. Its own window belongs to the computer, not to the page. */
  async device() {
    await this.cdp.send("WebAuthn.enable", { enableUI: false });
    await this.cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
    await this.page.evaluate(() => { PublicKeyCredential.isConditionalMediationAvailable = async () => false; });
  }
  /** A browser that can be told things. What is sent goes to the stand-in service on this Mac. */
  async pushes() {
    const ecdh = createECDH("prime256v1"), keys = { p256dh: ecdh.generateKeys().toString("base64url"), auth: randomBytes(16).toString("base64url") };
    await this.context.addInitScript((keys) => {
      let on = null, allowed = "default";
      const device = { endpoint: "https://fcm.googleapis.com/fcm/send/made-up", toJSON: () => ({ endpoint: device.endpoint, keys }), unsubscribe: async () => { on = null; return true; } };
      PushManager.prototype.getSubscription = async () => on;
      PushManager.prototype.subscribe = async () => (on = device);
      Object.defineProperty(Notification, "permission", { get: () => allowed });
      Notification.requestPermission = async () => (allowed = "granted");
    }, keys);
    await this.page.reload(); await this.see(".tabs");
  }
  /** Waits for something to be there, so nothing half-loaded is filmed for long. */
  async see(what, timeout = 15_000) { await this.one(what).waitFor({ timeout }); }
}

/** A white-edged arrow, as big as it has to be to be seen in a small picture. */
async function arrow(browser) {
  const page = await browser.newPage({ viewport: { width: 60, height: 60 }, deviceScaleFactor: WIDE / SIZE.width });
  await page.setContent(`<body style="margin:0;background:transparent"><svg width="60" height="60" viewBox="0 0 60 60" style="filter:drop-shadow(0 2px 3px rgba(0,0,0,.4))"><path d="M10 8v29l7.200-6.600 5 11.300 5.400-2.400-5-11h10z" fill="#12252a" stroke="#fff" stroke-width="2.400" stroke-linejoin="round"/></svg>`);
  const png = await page.screenshot({ omitBackground: true });
  await page.close();
  const k = WIDE / SIZE.width, side = Math.ceil(60 * k);
  const raw = spawnSync("ffmpeg", ["-v", "error", "-i", "-", "-vf", `scale=${side}:${side}`, "-f", "rawvideo", "-pix_fmt", "rgba", "-"], { input: png, maxBuffer: 1e8 }).stdout;
  return { raw, side, tipX: 10 * k, tipY: 8 * k };
}

const blend = (frame, at, r, g, b, a) => { frame[at] += (r - frame[at]) * a; frame[at + 1] += (g - frame[at + 1]) * a; frame[at + 2] += (b - frame[at + 2]) * a; };
function drawPointer(frame, sprite, x, y, press) {
  const left = Math.round(x - sprite.tipX), top = Math.round(y - sprite.tipY);
  if (press !== null) {
    // A soft ring that opens and fades where the mouse was pressed.
    const big = 14 + 24 * (1 - (1 - press) ** 3), fade = (1 - press) * 0.55;
    for (let py = Math.max(0, Math.floor(y - big - 2)); py < Math.min(TALL, y + big + 2); py++) for (let px = Math.max(0, Math.floor(x - big - 2)); px < Math.min(WIDE, x + big + 2); px++) {
      const d = Math.hypot(px - x, py - y), edge = Math.min(1, Math.max(0, big + 0.5 - d));
      if (edge > 0) blend(frame, (py * WIDE + px) * 3, 224, 102, 76, edge * fade * (d > big - 4 ? 1.6 : 0.8));
    }
  }
  for (let j = 0; j < sprite.side; j++) for (let i = 0; i < sprite.side; i++) {
    const px = left + i, py = top + j, s = (j * sprite.side + i) * 4, a = sprite.raw[s + 3] / 255;
    if (a && px >= 0 && py >= 0 && px < WIDE && py < TALL) blend(frame, (py * WIDE + px) * 3, sprite.raw[s], sprite.raw[s + 1], sprite.raw[s + 2], a);
  }
}

/** Whether the corner with Barakah's sign is empty. The page draws the sign again when it changes, which would flicker. */
function signless(frame) {
  let low = 255, high = 0;
  for (let y = 18; y < 40; y += 3) for (let x = 22; x < 42; x += 3) { const v = frame[(y * WIDE + x) * 3 + 1]; low = Math.min(low, v); high = Math.max(high, v); }
  return high - low < 12;
}
/** Puts the pictures on an even clock, leaves out long waits, draws the pointer, and makes the clip. */
async function cut(name, film, shots, ended, sprite) {
  const moves = [...shots.map((s) => s.at), ...film.path.map((p) => p[0]), ...film.taps.flatMap((t) => [t[0], t[0] + 0.5]), ...film.marks, ended].filter((t) => t >= film.began && t <= ended).sort((a, b) => a - b);
  const gaps = [];
  let last = film.began;
  for (const t of moves) { if (t - last > LONGEST_WAIT) gaps.push([last + LONGEST_WAIT, t]); last = Math.max(last, t); }
  const soon = (t) => t - gaps.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(t, b) - a), 0) - film.began;
  // A long one is played a little faster, so that nobody waits for it.
  const whole = soon(ended), pace = Math.min(1.35, Math.max(1, whole / 20)), length = whole / pace, count = Math.round(length * FPS);
  const ins = spawn("ffmpeg", ["-v", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-", "-vf", `scale=${WIDE}:${TALL}:flags=lanczos:in_range=full:out_range=full,format=rgb24`, "-f", "rawvideo", "-"], { stdio: ["pipe", "pipe", "inherit"] });
  const file = `${OUT}${name}.mp4`;
  const rough = `${film.work || tmpdir()}/${name}.mkv`;
  const out = spawn("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${WIDE}x${TALL}`, "-r", String(FPS), "-i", "-", "-an", "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "6", rough], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((ok, no) => out.on("exit", (code) => (code ? no(new Error(`${name}: ffmpeg ${code}`)) : ok())));
  const real = (i) => { let t = film.began + (i / FPS) * pace; for (const [a, b] of gaps) if (t >= a) t += b - a; return t; };
  void (async () => {
    for (let i = 0, s = 0; i < count; i++) {
      while (shots[s + 1] && shots[s + 1].at <= real(i)) s++;
      if (!ins.stdin.write(shots[s].jpg)) await new Promise((go) => ins.stdin.once("drain", go));
    }
    ins.stdin.end();
  })();
  const big = WIDE * TALL * 3, k = WIDE / SIZE.width;
  let rest = [], have = 0, n = 0, p = 0, kept = null, seenAt = 0;
  for await (const piece of ins.stdout) {
    rest.push(piece); have += piece.length;
    while (have >= big) {
      const all = Buffer.concat(rest);
      let frame = Buffer.from(all.subarray(0, big));
      rest = [all.subarray(big)]; have -= big;
      const t = real(n++);
      if (!signless(frame)) { kept = Buffer.from(frame); seenAt = t; } else if (kept && t - seenAt < 0.6) frame = Buffer.from(kept);
      while (film.path[p + 1] && film.path[p + 1][0] <= t) p++;
      const [a, b] = [film.path[p], film.path[p + 1] ?? film.path[p]];
      const part = b[0] > a[0] ? Math.min(1, Math.max(0, (t - a[0]) / Math.min(0.1, b[0] - a[0]))) : 0;
      const tap = film.taps.find((x) => t >= x[0] && t < x[0] + 0.5);
      drawPointer(frame, sprite, (a[1] + (b[1] - a[1]) * (b[0] - a[0] > 0.1 ? 0 : part)) * k, (a[2] + (b[2] - a[2]) * (b[0] - a[0] > 0.1 ? 0 : part)) * k, tap ? (t - tap[0]) / 0.5 : null);
      if (!out.stdin.write(frame)) await new Promise((go) => out.stdin.once("drain", go));
    }
  }
  out.stdin.end();
  await done;
  // As sharp as it can be and still small: a page that scrolls a lot is pressed a little harder.
  for (const crf of process.env.CRF ? [process.env.CRF] : ["30", "32", "34", "36", "38"]) {
    const made = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", rough, "-an", "-c:v", "libx264", "-preset", process.env.PRESET || "veryslow", "-crf", crf, "-tune", "animation", "-g", "300", "-pix_fmt", "yuv420p", "-color_range", "tv",
      "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-movflags", "+faststart", file], { stdio: "inherit" });
    if (made.status) throw new Error(`${name}: ffmpeg ${made.status}`);
    if (statSync(file).size < (Number(crf) < 34 ? SMALL : HEAVY)) break;
  }
  rmSync(rough);
  let times = {};
  try { times = JSON.parse(readFileSync(TIMES, "utf8")); } catch (error) { if (error.code !== "ENOENT") throw error; }
  times[name] = film.marks.map((t) => Math.round((soon(t) / whole) * 1000) / 1000);
  writeFileSync(TIMES, `${JSON.stringify(Object.fromEntries(Object.entries(times).sort(([a], [b]) => (a < b ? -1 : 1)))).replaceAll('],"', '],\n"')}\n`);
  return `${length.toFixed(1)}s, ${Math.round(statSync(file).size / 1024)} KB, ${shots.length} pictures, steps at ${times[name].map((x) => (x * length).toFixed(1)).join(" ")}`;
}

/* ---------- Every film ---------- */
async function record(look, ids, zakat) {
  const own = process.env.FILM_BASE ? { base: process.env.FILM_BASE, shift: Number(readFileSync(`${process.env.FILM_WORK}/shift`, "utf8")), work: process.env.FILM_WORK, stop() {} } : await serve(look, zakat);
  const browser = await chromium.launch(), sprite = await arrow(browser), missed = [];
  const states = {};
  async function personState(role) {
    if (states[role]) return states[role];
    const context = await browser.newContext({ baseURL: own.base, extraHTTPHeaders: { origin: own.base } });
    const login = await context.request.post("/api/auth/login", { data: PEOPLE[role] });
    if (!login.ok()) throw new Error(`${role} could not sign in: ${login.status()}`);
    const { member } = await (await context.request.get("/api/auth/me")).json();
    states[role] = { storage: await context.storageState(), member };
    await context.close();
    return states[role];
  }
  for (const id of ids) {
    const { role = "owner", from = "daily", before, play, after, start, out = false, host } = films[id];
    const name = look === "dark" ? `${id}-dark` : id, base = host ? own.base.replace("127.0.0.1", host) : own.base;
    const steps = guidesFor("web", role).find((g) => g.id === id)?.steps.length;
    for (let go = 1; ; go++) {
      const person = out ? null : await personState(role);
      const context = await browser.newContext({ viewport: SIZE, deviceScaleFactor: SHARP, colorScheme: look, reducedMotion: "reduce", baseURL: base, acceptDownloads: true, storageState: host && person ? { ...person.storage, cookies: person.storage.cookies.map((c) => ({ ...c, domain: host })) } : person?.storage, permissions: ["clipboard-write"] });
      // Nothing but this Mac is reached.
      await context.route((url) => /^https?:$/.test(url.protocol) && !["127.0.0.1", "localhost"].includes(url.hostname), (route) => route.abort());
      // The day's price of gold, made up.
      await context.route("https://xaus.com/**", (route) => route.fulfill({ json: { xau: { price: 139.6 }, silver_usd_oz: 48.2, fx_rate: 88.4 }, headers: { "access-control-allow-origin": "*" } }));
      await context.addInitScript(clockTo, own.shift);
      await context.addInitScript(([theme, member]) => {
        localStorage.setItem("family-ledger-theme", theme);
        if (member) localStorage.setItem(`barakah-guides-seen:${member}`, JSON.stringify(["dashboard", "transactions", "daily", "zakat", "activity", "assistant", "owner"]));
      }, [look, person?.member.id]);
      const page = await context.newPage();
      page.setDefaultTimeout(9000);
      const cdp = await context.newCDPSession(page);
      const film = new Film(page, { forget: (who = role) => { delete states[who]; }, person: personState, home: own.base, look, dark: look === "dark", context, cdp, base, work: own.work, shift: own.shift, people: PEOPLE });
      const shots = [];
      let back = null;
      cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => { shots.push({ at: metadata.timestamp, jpg: Buffer.from(data, "base64") }); cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {}); });
      try {
        await page.goto(start ? start(film) : "/");
        if (!out) await page.locator(".tabs").waitFor();
        if (!out) back = await film.keep();
        if (from) await open(page, from);
        if (before) await before(film);
        await page.mouse.move(film.at.x, film.at.y);
        await page.waitForLoadState("networkidle");
        await page.waitForTimeout(1200);
        await cdp.send("Page.startScreencast", { format: "jpeg", quality: 95, everyNthFrame: 1 });
        while (!shots.length) await sleep(20);
        film.began = Math.max(shots[0].at, film.now());
        film.path.push([film.began, film.at.x, film.at.y]);
        await film.pause(0.6);
        await play(film);
        await film.pause(1.4);
        const ended = film.now();
        await cdp.send("Page.stopScreencast");
        if (film.marks.length !== steps - 1) throw new Error(`the guide has ${steps} steps, its script marks ${film.marks.length + 1}`);
        if (process.env.DRY) { console.log("dry ", name); } else console.log(`ok   ${name}: ${await cut(name, film, shots, ended, sprite)}`);
        if (after) await after(film);
        await back?.();
        await context.close();
        break;
      } catch (reason) {
        if (own.work) await page.screenshot({ path: `${own.work}/${name}-stuck.png` }).catch(() => {});
        console.log(`${go < 2 ? "again" : "FAILED"} ${name}: ${String(reason.message).split("\n").slice(0, 3).join(" | ")}`);
        if (after) await after(film).catch(() => {});
        await back?.().catch(() => {});
        await context.close();
        if (go >= Number(process.env.TRIES || 2)) { missed.push(name); break; }
      }
    }
  }
  await browser.close();
  own.stop();
  return missed;
}

/** Opens a page before the camera runs, as its button does. */
export async function open(page, place) {
  const [to, id, part] = place.split("/");
  const more = page.locator(".b-more");
  const press = async (button) => { if (!(await button.isVisible())) await more.click(); await button.click(); };
  if (to === "daily") {
    await press(page.locator(`.tabs [data-tab="daily"][data-place="${id || "overview"}"]`));
    if (part) await page.locator(`[aria-pressed][data-d="part"][data-v="${part}"]`).click();
  }
  else if (to === "dashboard" || to === "transactions") { await press(page.locator(".tabs .pill", { hasText: /^Family$/ })); await page.locator(`.b-switch [data-tab="${to}"]`).click(); }
  else {
    await press(page.locator(`.tabs [data-tab="${to}"]`));
    if (id) await page.locator(`.s-menu [data-page="${id}"]`).click();
    if (part) await page.locator(`.s-tabs [data-part="${part}"]`).click();
  }
}

const asked = process.argv.slice(2);
if (asked[0] === "--serve") {
  const { base, work } = await serve(asked[1] || "light", asked[2] === "zakat");
  console.log(`FILM_BASE=${base} FILM_WORK=${work}`);
  await new Promise(() => {});
}
for (const id of asked) if (!films[id]) throw new Error(`No script for ${id}`);
mkdirSync(OUT, { recursive: true });
const ids = [...new Set([...FIRST, ...Object.keys(films).filter((id) => !LAST.includes(id)), ...LAST])].filter((id) => !asked.length || asked.includes(id));
const looks = process.env.LOOK ? [process.env.LOOK] : ["light", "dark"];
const missed = [];
for (const look of looks) for (const zakat of [false, true]) {
  const those = ids.filter((id) => Boolean(films[id].zakatDay) === zakat);
  if (those.length) missed.push(...(await record(look, those, zakat)));
}
if (missed.length) { console.log(`NOT RECORDED: ${missed.join(", ")}`); process.exit(1); }
process.exit(0);
