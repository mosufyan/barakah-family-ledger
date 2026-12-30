/**
 * Who reaches a receipt, and what the server keeps of it. Two made-up households, each with an owner,
 * an editor and a viewer. The files are a few made-up bytes with the right first bytes.
 */
import { randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { GET, POST } from "../api/receipts.js";
import { sql, withHousehold } from "../lib/db.js";
import { RECEIPT_MAX_BYTES } from "../lib/receipts.js";
import { INTERNALS } from "./helpers/routeTable.js";
import { makeTwoHouseholds } from "./helpers/households.js";

globalThis.ownHouseholds = true;

const ORIGIN = "http://localhost";
let a;
let b;

async function call(method, { cookie, query = "", body, origin = ORIGIN }) {
  const headers = { "content-type": "application/json", origin, "x-real-ip": randomBytes(4).join("."), ...(cookie ? { cookie } : {}) };
  const res = await (method === "GET" ? GET : POST)(new Request(`${ORIGIN}/api/receipts${query}`, { method, headers, ...(method === "GET" ? {} : { body: JSON.stringify(body) }) }));
  const text = await res.text();
  return { ...JSON.parse(text), status: res.status, type: res.headers.get("content-type") };
}
const refused = (r, status) => {
  expect(r.status).toBe(status);
  expect(r.ok).toBe(false);
  expect(r.error).not.toMatch(INTERNALS);
  expect(r.data).toBeUndefined();
};

const PNG_START = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const png = (more = randomBytes(48)) => Buffer.concat([PNG_START, more]);
/** A tiny JPEG start with an EXIF part that names a made-up place. */
const PLACE = "GPSLatitude 12.3456 N made-up place";
const jpegWithPlace = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x40]), Buffer.from("Exif\0\0MM\0*"), Buffer.from(PLACE), Buffer.from([0xff, 0xd9])]);
const add = async (home, role, bytes, name = "Made-up receipt.png", entry = `e-${home.mark}${role}`) =>
  call("POST", { cookie: await home.cookie(role), body: { entry, name, data: bytes.toString("base64") } });

beforeAll(async () => {
  ({ a, b } = await makeTwoHouseholds());
}, 120_000);

describe("who can open a receipt", () => {
  it("each role keeps receipts on its own Daily, viewer included, and opens them again", async () => {
    for (const role of ["owner", "editor", "viewer"]) {
      const bytes = png();
      const made = await add(a, role, bytes);
      expect(made.status, role).toBe(201);
      const opened = await call("GET", { cookie: await a.cookie(role), query: `?id=${made.receipt.id}` });
      expect(Buffer.from(opened.data, "base64").equals(bytes)).toBe(true);
    }
  });

  it("nobody else does: not the owner of the same household, not another household, not a signed-out request", async () => {
    const made = await add(a, "editor", png());
    const id = made.receipt.id;
    const entry = `e-${a.mark}editor`;
    const others = [[a, "owner"], [a, "viewer"], [b, "owner"], [b, "editor"], [b, "viewer"]];
    for (const [home, role] of others) {
      const cookie = await home.cookie(role);
      refused(await call("GET", { cookie, query: `?id=${id}` }), 404);
      expect((await call("GET", { cookie, query: `?entry=${entry}` })).receipts, `${home.mark} ${role}`).toEqual([]);
      expect((await call("GET", { cookie })).counts[entry]).toBeUndefined();
      refused(await call("POST", { cookie, body: { action: "remove", id } }), 404);
      // Nor can they add one to that transaction.
      refused(await add(home, role, png(), "x.png", entry), 404);
    }
    for (const query of [`?id=${id}`, `?entry=${entry}`, ""]) refused(await call("GET", { query }), 401);
    refused(await call("POST", { body: { action: "remove", id } }), 401);
    // A page of another site, with the member's own cookie, cannot add or delete.
    refused(await call("POST", { cookie: await a.cookie("editor"), origin: "https://evil.test", body: { action: "remove", id } }), 403);
    // Still there for its own member.
    expect((await call("GET", { cookie: await a.cookie("editor"), query: `?id=${id}` })).status).toBe(200);
  });

  it("comes back as data inside JSON, never as a page or picture this site serves", async () => {
    const made = await add(a, "owner", png(Buffer.from("<script>alert(1)</script><svg onload=alert(1)>")));
    const opened = await call("GET", { cookie: await a.cookie("owner"), query: `?id=${made.receipt.id}` });
    expect(opened.type).toMatch(/^application\/json/);
    expect(opened.kind).toBe("image/png");
  });
});

describe("what a receipt may be, checked by the server", () => {
  it("refuses a file that only has a photo's name: text, HTML, an SVG with a script, a GIF, a program", async () => {
    const svg = '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>';
    for (const [name, bytes] of [["photo.png", Buffer.from("just some words")], ["photo.jpg", Buffer.from("<!doctype html><script>alert(1)</script>")], ["drawing.svg", Buffer.from(svg)], ["photo.png", Buffer.from(svg)], ["moving.gif", Buffer.from("GIF89a made up")], ["photo.jpeg", Buffer.from("MZ\x90\x00 made up")], ["photo.heic", Buffer.concat([Buffer.alloc(4), Buffer.from("ftypheic")])]]) {
      const r = await add(a, "owner", bytes, name);
      refused(r, 400);
      expect(r.error).toMatch(/photo|PDF/);
    }
  });

  it("refuses one over 1.4 MB, even when the browser's own check is skipped", async () => {
    refused(await add(a, "owner", png(Buffer.alloc(RECEIPT_MAX_BYTES))), 413);
    expect((await add(a, "owner", png(Buffer.alloc(RECEIPT_MAX_BYTES - PNG_START.length)), "largest.png", `e-${a.mark}owner`)).status).toBe(201);
  });

  it("cleans the name it is shown under", async () => {
    const made = await add(a, "editor", png(), '../../<img src=x onerror=alert(1)>\n"evil".png');
    expect(made.receipt.name).toBe('....<img src=x onerror=alert(1)>"evil".png');
    expect(made.receipt.name).not.toMatch(/[/\\\n]/);
  });
});

describe("what the server keeps", () => {
  it("stores every byte sealed, and deleting takes the stored bytes away", async () => {
    const bytes = png(randomBytes(300));
    const made = await add(a, "viewer", bytes, "Sealed made-up.png");
    const stored = async () => withHousehold(a.id, () => sql(`select body::text as body, size, kind from daily_receipts where id = $1`, [made.receipt.id]));
    const [row] = await stored();
    expect(row).toMatchObject({ size: bytes.length, kind: "image/png" });
    expect(JSON.parse(row.body)).toMatchObject({ pq: 1 });
    for (const plain of [bytes.toString("base64").slice(0, 60), bytes.toString("base64").slice(-60), "Sealed made-up"]) expect(row.body).not.toContain(plain);
    expect((await call("POST", { cookie: await a.cookie("viewer"), body: { action: "remove", id: made.receipt.id } })).status).toBe(200);
    expect(await stored()).toEqual([]);
    refused(await call("GET", { cookie: await a.cookie("viewer"), query: `?id=${made.receipt.id}` }), 404);
  });

  it("keeps a photo's place data as it came, sealed, and gives it to no one but its own member", async () => {
    // A known gap, written down: the server does not take EXIF out. Nobody else can open the file,
    // and the list other calls get (name, kind, size) holds none of it.
    const made = await add(a, "owner", jpegWithPlace, "Trip.jpg");
    expect(made.status).toBe(201);
    expect(JSON.stringify(made)).not.toContain("GPSLatitude");
    const mine = await call("GET", { cookie: await a.cookie("owner"), query: `?id=${made.receipt.id}` });
    expect(Buffer.from(mine.data, "base64").toString("latin1")).toContain(PLACE);
    const [row] = await withHousehold(a.id, () => sql(`select body::text as body from daily_receipts where id = $1`, [made.receipt.id]));
    expect(row.body).not.toContain(jpegWithPlace.toString("base64").slice(12, 52));
    for (const [home, role] of [[a, "editor"], [b, "owner"]]) refused(await call("GET", { cookie: await home.cookie(role), query: `?id=${made.receipt.id}` }), 404);
  });
});
