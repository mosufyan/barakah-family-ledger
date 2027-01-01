import { describe, expect, it } from "vitest";
import { ICONS, iconPath } from "../src/daily/icons.js";
import { FIRST_ON, firstGuide } from "../src/guide/first.js";
import { sceneHtml, stepTime } from "../src/guide/ui.js";
import { findGuides, guidesFor } from "../src/guides.js";
import { SPACES } from "../src/settings/pages.js";
import { readFileSync } from "node:fs";

const APPS = ["web", "ios"], ROLES = ["owner", "editor", "viewer"];
const every = APPS.flatMap((app) => ROLES.map((role) => [app, role, guidesFor(app, role)]));
const ids = (app, role) => guidesFor(app, role).map((g) => g.id);
const random = (list) => list[Math.floor(Math.random() * list.length)];

describe("how to use Barakah", () => {
  it.each(every)("gives every guide words, benefits, steps and pictures (%s, %s)", (_app, _role, guides) => {
    expect(new Set(guides.map((g) => g.id)).size).toBe(guides.length);
    for (const g of guides) {
      expect(g.about.length, g.id).toBeGreaterThan(20);
      expect(g.about.length, g.id).toBeLessThan(140);
      expect(g.good.length, g.id).toBe(2);
      expect(g.steps.length, g.id).toBeGreaterThan(1);
      for (const s of g.steps) {
        expect(s.words, g.id).toMatch(/[.?!”]$/);
        expect(s.scene.length, `${g.id}: ${s.words}`).toBeLessThan(6);
        expect(s.scene.filter((b) => b.tap).length, `${g.id}: ${s.words}`).toBeLessThan(2);
        expect(s.scene.some((b) => "ios" in b)).toBe(false);
        for (const b of [g, ...s.scene]) if (b.icon) expect(b.icon === "tag.fill" || iconPath(b.icon) !== iconPath("tag.fill"), `${g.id}: ${b.icon}`).toBe(true);
      }
      const seconds = (stepTime(g.steps.length) * g.steps.length) / 1000;
      expect(seconds, g.id).toBeGreaterThanOrEqual(8);
      expect(seconds, g.id).toBeLessThanOrEqual(20);
    }
  });

  it("covers every page of the website for the people who can open it", () => {
    for (const role of ROLES) {
      const open = guidesFor("web", role).map((g) => g.open);
      for (const tab of ["dashboard", "transactions", "daily", "zakat", "activity", "assistant"]) expect(open, `${role} ${tab}`).toContain(tab);
      for (const space of role === "owner" ? ["settings", "owner"] : ["settings"]) {
        for (const page of SPACES[space].groups.flatMap(([, pages]) => pages)) {
          if (page.id === "guides" || page.notFor === role) continue;
          // Viewers cannot save a backup, only the owner sets rates, and reading who shares the ledger needs no steps.
          if ((page.id === "backup" && role === "viewer") || (page.id === "rates" && role !== "owner") || (space === "settings" && page.id === "people")) continue;
          expect(open.some((place) => place.startsWith(`${space}/${page.id}`)), `${role}: ${space}/${page.id}`).toBe(true);
        }
      }
    }
  });

  it("covers every page of the iPhone app", () => {
    const more = readFileSync(new URL("../../barakah-ios/Barakah/MoreView.swift", import.meta.url), "utf8");
    const pages = more.match(/enum Page: String, Hashable \{\s*case ([^\n]+)/)[1].split(", ");
    const open = guidesFor("ios", "owner").map((g) => g.open);
    for (const page of pages) if (page !== "guides") expect(open.includes(page) || open.includes(`page/${page}`), page).toBe(true);
    for (const place of open) if (place.startsWith("page/")) expect(pages, place).toContain(place.slice(5));
  });

  it("shows people only what their role can do", () => {
    const owner = ["invite", "manage-people", "secure-share", "messages", "assistant-controls", "recovery-key", "start-household", "exchange-rate"];
    const change = ["categories", "zakat-assets", "zakat-rules", "assistant-ledger", "backup"];
    for (const app of APPS) {
      expect(ids(app, "owner")).toEqual(expect.arrayContaining([...owner, ...change]));
      // On the website only the Owner has the button to add a category; on the iPhone Editors have it too.
      expect(ids(app, "editor")).toEqual(expect.arrayContaining(change.filter((id) => app === "ios" || id !== "categories")));
      for (const id of owner) for (const role of ["editor", "viewer"]) expect(ids(app, role)).not.toContain(id);
      for (const id of change) expect(ids(app, "viewer")).not.toContain(id);
      // Everyone has their own Daily, so everyone may change what is in it.
      for (const role of ["owner", "editor", "viewer"]) expect(ids(app, role)).toContain("change-entry");
      // And everyone may let the Barakah admin help with their own Daily.
      for (const role of ["owner", "editor", "contributor", "viewer"]) expect(ids(app, role)).toContain("app-owner-help");
      expect(ids(app, "owner")).not.toContain("ask-person");
      expect(ids(app, "editor").includes("categories")).toBe(app === "ios");
      for (const role of ["", "admin", undefined]) expect(guidesFor(app, role)).toEqual([]);
      for (const role of ["editor", "viewer"]) for (const g of guidesFor(app, role)) expect(g.open).not.toMatch(/^owner|page\/(shares|chats|assistant|health)/);
    }
  });

  it("offers a guide on a page only if that person has it", () => {
    for (const page of Object.keys(FIRST_ON)) {
      for (const role of page === "owner" ? ["owner"] : ROLES) {
        const id = firstGuide(page, role !== "viewer");
        expect(ids("web", role), `${page} ${role}`).toContain(id);
        if (page !== "owner") expect(ids("ios", role), `${page} ${role}`).toContain(id);
      }
    }
    expect(firstGuide("settings", true)).toBe("");
  });

  it("finds guides by any words, 1,000 random times", () => {
    for (let round = 0; round < 1000; round++) {
      const all = guidesFor(random(APPS), random(ROLES)), g = random(all);
      const words = `${g.title} ${g.about} ${g.steps.map((s) => s.words).join(" ")}`.split(" ");
      const typed = [random(words), random(words)].join(random([" ", "   "]));
      const found = findGuides(all, Math.random() < 0.5 ? typed.toUpperCase() : typed);
      expect(found, typed).toContain(g);
      expect(all).toEqual(expect.arrayContaining(found));
    }
    const all = guidesFor("web", "owner");
    expect(findGuides(all, " ")).toBe(all);
    expect(findGuides(all, "zzzz")).toEqual([]);
  });

  it("writes made-up words safely into the picture", () => {
    const html = sceneHtml([{ kind: "me", title: "<img src=x>" }, { kind: "pick", items: ["<b>"], on: 0 }]);
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<b>");
    expect(ICONS).not.toContain("mic");
  });
});
