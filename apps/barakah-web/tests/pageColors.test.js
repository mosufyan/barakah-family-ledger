import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { GET, POST, PUT } from "../api/daily.js";
import { createSession } from "../lib/auth.js";
import { checkDailyBook } from "../lib/dailyBook.js";
import { sql } from "../lib/db.js";
import { freshBook, upgradeDaily } from "../src/daily/book.js";
import { PAGE_COLORS } from "../src/daily/icons.js";
import { allColors, COLOR_KEYS, COLOR_PAGES, contrast, fillColor, isDarkened, keepColors, originalColors, pageColors, shadesCss, shadesOf } from "../src/pageColors.js";

/* The iPhone app's tests use the same colours and answers. */
const DARKENED = { "#FFFFFF": "#727272", "#FFD400": "#897200", "#FF0000": "#E20000", "#6B3F7A": "#6B3F7A", "#145C5F": "#145C5F", "#000000": "#000000" };
const BAD = ["red;}", "url(https://example.test/x)", "red", "#12345", "#1234567", "#12345G", "#145C5F;background:url(x)", "}body{display:none", "#145C5F\n", 7, {}, []];
/** Six steps of red, green and blue: 216 colours from all around the picker. */
const STEPS = ["00", "33", "66", "99", "CC", "FF"];
const MANY = STEPS.flatMap((r) => STEPS.flatMap((g) => STEPS.map((b) => `#${r}${g}${b}`)));

describe("the shades", () => {
  it("darken a colour until white reads on it, and say so", () => {
    for (const [color, answer] of Object.entries(DARKENED)) {
      expect(fillColor(color)).toBe(answer);
      expect(isDarkened(color)).toBe(color !== answer);
    }
    expect(isDarkened("#145c5f")).toBe(false);
  });
  it("are 9% and 20% of the colour on white", () => {
    expect(shadesOf("#6B3F7A")).toMatchObject({ paper: "#F2EEF3", "paper-deep": "#E1D9E4", card: "#FFFFFF", brand: "#6B3F7A" });
  });
  it("can be read for any colour, in light and dark", () => {
    for (const color of MANY) for (const dark of [false, true]) {
      const s = shadesOf(color, dark);
      const ink = dark ? "#EEF6F4" : "#12252A";
      const [came, went] = dark ? ["#7DCEA0", "#FF8F80"] : ["#176B4F", "#B3261E"];
      const at = (a, b) => contrast(a, b);
      const low = Object.entries({
        button: at("#FFFFFF", s.brand), link: at(s.accent, s.card), onPage: at(s.accent, s.paper), onChip: at(s.accent, s.day),
        muted: at(s.muted, s.paper), mutedCard: at(s.muted, s.card), ink: at(ink, s["paper-deep"]), came: at(came, s.day), went: at(went, s.day), paper: at(went, s.paper), warning: at(dark ? "#E07A4A" : "#B23A0A", s.card),
      }).filter(([, x]) => x < 4.5);
      expect(low, `${color} ${dark ? "dark" : "light"}`).toEqual([]);
      expect(at(s["field-line"], s.card)).toBeGreaterThanOrEqual(3);
    }
  });
  it("only ever put plain colours into CSS", () => {
    for (const bad of BAD) for (const key of COLOR_KEYS) {
      const { top, rest } = pageColors({ [key]: bad }, Object.keys(COLOR_PAGES).find((id) => [COLOR_PAGES[id].top, COLOR_PAGES[id].rest].includes(key)));
      expect(`--page:${fillColor(top)};${shadesCss(rest, false)};${shadesCss(rest, true)}`).toMatch(/^(--[a-z0-9-]+:#[0-9A-F]{6};?)+$/);
    }
  });
});

describe("the colours that are saved", () => {
  it("start as the pages look today, with the rest matching the top", () => {
    expect(allColors()).toEqual({
      overviewColor: "#145C5F", overviewBody: "", budgetColor: "#8A5A12", budgetBody: "", walletsColor: "#2C5C78", walletsBody: "", familyColor: "#145C5F", familyBody: "", zakatColor: "#232B58", zakatBody: "",
    });
    expect(freshBook().settings).toMatchObject(allColors());
    expect(pageColors({ zakatColor: "#FF0000" }, "zakat")).toEqual({ top: "#FF0000", rest: "#FF0000" });
    expect(pageColors({ zakatColor: "#FF0000", zakatBody: "#000000" }, "zakat")).toEqual({ top: "#FF0000", rest: "#000000" });
  });
  it("go back to the first tops with green below", () => {
    for (const id of Object.keys(COLOR_PAGES)) expect(pageColors(originalColors(), id)).toEqual({ top: COLOR_PAGES[id].usual, rest: "#145C5F" });
  });
  it("have twelve ready-made ones, all dark enough", () => {
    expect(Object.keys(PAGE_COLORS)).toHaveLength(12);
    for (const color of Object.keys(PAGE_COLORS)) expect(isDarkened(color)).toBe(false);
  });
  it("are kept when an older app leaves them out, and only then", () => {
    expect(keepColors({ overviewColor: "#000000" }, { overviewColor: "#111111", zakatBody: "#222222", wallet: "w" })).toEqual({ overviewColor: "#000000", zakatBody: "#222222" });
    expect(keepColors({ zakatBody: "" }, { zakatBody: "#222222" })).toEqual({ zakatBody: "" });
  });
});

describe("the server", () => {
  const withColors = (colors) => { const book = freshBook(); Object.assign(book.settings, colors); return book; };
  it("takes a colour, or an empty rest", () => {
    expect(checkDailyBook(withColors({ familyBody: "#FFD400", zakatColor: "#abcdef" })).book.settings).toMatchObject({ familyBody: "#FFD400", zakatColor: "#abcdef", overviewBody: "" });
  });
  it("refuses anything else", () => {
    for (const key of COLOR_KEYS) for (const bad of BAD) expect(checkDailyBook(withColors({ [key]: bad })).problem, `${key} ${bad}`).toContain(key);
    for (const { top } of Object.values(COLOR_PAGES)) expect(checkDailyBook(withColors({ [top]: "" })).problem).toContain(top);
  });
  it("opens a book from before these colours", () => {
    const old = freshBook();
    for (const key of COLOR_KEYS) if (!["overviewColor", "budgetColor", "walletsColor"].includes(key)) delete old.settings[key];
    const { book } = checkDailyBook(old);
    expect(book.settings).toEqual(old.settings);
    expect(pageColors(upgradeDaily(book).settings, "family")).toEqual({ top: "#145C5F", rest: "#145C5F" });
  });
});

describe("whose colours they are", () => {
  const ORIGIN = "http://localhost";
  const ROLES = { sara: "owner", omar: "editor", zain: "contributor", noor: "viewer" };
  const cookies = {};
  const call = async (handler, method, who, body, query = "") => {
    const headers = { origin: ORIGIN, host: "localhost", "content-type": "application/json", cookie: cookies[who], "x-real-ip": randomBytes(4).toString("hex") };
    const res = await handler(new Request(`${ORIGIN}/api/daily${query}`, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) }));
    return { status: res.status, ...(await res.json()) };
  };
  const load = (who, of) => call(GET, "GET", who, null, of ? `?of=c-${of}` : "");
  const save = (who, book, expectedUpdatedAt, of) => call(PUT, "PUT", who, { book, expectedUpdatedAt, ...(of ? { of: `c-${of}` } : {}) });
  const wallet = { id: "bank", name: "Made-up bank", kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency: "USD", opening: 100, inNetWorth: true, archived: false };
  const mine = (colors) => { const book = freshBook(); book.wallets = [wallet]; Object.assign(book.settings, colors); return book; };
  const PICKED = { overviewBody: "#9A3F22", familyColor: "#3B4A8A", familyBody: "#FFD400", zakatColor: "#8A5A12", zakatBody: "#2F6B3F" };

  beforeEach(async () => {
    await sql(`delete from household_members`);
    await sql(`delete from rate_limit_buckets`);
    for (const [name, role] of Object.entries(ROLES)) {
      await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, $3, 'x', $4, now())`, [`c-${name}`, `${name}@example.test`, name, role]);
      cookies[name] = (await createSession(`c-${name}`)).cookie.split(";")[0];
    }
    expect((await save("sara", mine(PICKED), null)).status).toBe(200);
  });

  it("stay after an older app saves without them", async () => {
    const { book, updatedAt } = await load("sara");
    for (const key of ["overviewBody", "budgetBody", "walletsBody", "familyColor", "familyBody", "zakatColor", "zakatBody"]) delete book.settings[key];
    book.settings.roundTotals = !book.settings.roundTotals;
    const rounded = book.settings.roundTotals;
    expect((await save("sara", book, updatedAt)).status).toBe(200);
    expect((await load("sara")).book.settings).toMatchObject({ ...PICKED, roundTotals: rounded });
  });
  it("can be chosen by every role, for themselves alone", async () => {
    for (const who of ["omar", "zain", "noor"]) {
      expect((await save(who, mine({ familyColor: "#5A4FA3" }), null)).status).toBe(200);
      expect((await load(who)).book.settings).toMatchObject({ familyColor: "#5A4FA3", familyBody: "" });
    }
    expect((await load("sara")).book.settings).toMatchObject(PICKED);
  });
  it("cannot be changed by someone who sees or edits a shared Daily, and only Daily's own are shown to them", async () => {
    expect((await call(POST, "POST", "sara", { on: true, private: [], everyone: { edit: true }, people: [] })).status).toBe(200);
    for (const who of ["omar", "zain", "noor"]) {
      const { book, updatedAt } = await load(who, "sara");
      expect(book.settings.overviewBody).toBe("#9A3F22");
      for (const key of ["familyColor", "familyBody", "zakatColor", "zakatBody"]) expect(book.settings).not.toHaveProperty(key);
      for (const key of ["overviewBody", "overviewColor", "zakatBody"]) {
        const changed = structuredClone(book);
        changed.settings[key] = "#000000";
        expect((await save(who, changed, updatedAt, "sara")).status).toBe(403);
      }
    }
    expect((await load("sara")).book.settings).toMatchObject(PICKED);
  });
  it("do not stop an editor whose app leaves them out or fills in the usual ones", async () => {
    // Usual colours in the shared Daily, so an older app and a newer one both send what means the same.
    const first = await load("sara");
    await save("sara", mine({ familyColor: "#3B4A8A" }), first.updatedAt);
    await call(POST, "POST", "sara", { on: true, private: [], everyone: { edit: true }, people: [] });
    for (const [id, fix] of [["old", (s) => { for (const key of COLOR_KEYS) if (key.endsWith("Body")) delete s[key]; }], ["new", (s) => Object.assign(s, allColors(s))]]) {
      const { book, updatedAt } = await load("omar", "sara");
      fix(book.settings);
      book.entries.push({ id, type: "expense", amount: 5, wallet: "bank", category: "groceries", note: "Made-up milk", date: "2026-12-01" });
      expect((await save("omar", book, updatedAt, "sara")).status).toBe(200);
    }
    const after = (await load("sara")).book;
    expect(after.entries.map((x) => x.id)).toEqual(["old", "new"]);
    expect(after.settings.familyColor).toBe("#3B4A8A");
  });
});
