import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { chatRequestEmailTemplate } from "../lib/email.js";
import { sectionOf } from "../src/guide/ui.js";
import { guidesFor } from "../src/guides.js";
import { pageTop } from "../src/pages.js";

const main = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
const words = (app) => guidesFor(app, "owner").flatMap((g) => g.steps.map((s) => s.words));

describe("Zakat's own place beside Family", () => {
  it("comes right after Family in the website's menu, once, and stays in the bar", () => {
    const tabs = main.match(/const tabs = \[([\s\S]*?)\n {2}\];/)[1];
    expect(tabs.match(/\["zakat"/g)).toHaveLength(1);
    expect(tabs).toMatch(/\[yearPage, "Family", "calendar"\],\n\s*\["zakat", "Zakat"/);
    expect(main).toContain("const mainTabs = householdMember ? 5 : 2;");
    expect(sectionOf("zakat")).toBe("Zakat");
  });

  it("is no page of Family", () => {
    const html = pageTop({ look: "dashboard", title: "Made-up", years: ["2026"], year: "2026" });
    expect([...html.matchAll(/data-tab="(\w+)"/g)].map((m) => m[1])).toEqual(["dashboard", "transactions"]);
  });

  it("every Zakat guide opens it in both apps, and none starts anywhere else", () => {
    for (const app of ["web", "ios"]) {
      const zakat = guidesFor(app, "owner").filter((g) => g.group === "Zakat");
      expect(zakat.length).toBeGreaterThan(5);
      expect(zakat.every((g) => g.open === "zakat")).toBe(true);
      expect(zakat.find((g) => g.id === "zakat").steps[0].words).toBe("Open Zakat.");
    }
  });
});

describe("The iPhone's profile button", () => {
  it("is what the words say, and never the More tab", () => {
    for (const text of [...words("ios"), ...words("web")]) expect(text).not.toMatch(/\b(?:open|under|in) More\b/i);
    expect(words("ios").filter((text) => /your profile button at the top/.test(text)).length).toBeGreaterThan(25);
    expect(words("web").some((text) => /profile button/.test(text))).toBe(false);
    const help = ["guideAnswers", "formMore", "changeSaid", "dataAnswers"].map((name) => readFileSync(new URL(`../lib/assistant/${name}.js`, import.meta.url), "utf8")).join("\n");
    expect(help).not.toMatch(/\*\*More\b|\bunder More\b|\bopen More\b/i);
    expect(chatRequestEmailTemplate({ who: "Made-up" }).text).toContain("tap your profile button at the top, then Chats with you");
  });
});
