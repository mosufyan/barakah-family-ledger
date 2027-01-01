import { existsSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { guidesFor } from "../src/guides.js";
import { browserShot, phoneShot, screenOf } from "../src/guide/ui.js";

const file = (src) => new URL(`../public${src}`, import.meta.url).pathname;
const app = (place) => new URL(`../../barakah-ios/Barakah/Resources/Screens/screen-${place.replaceAll("/", "-")}.jpg`, import.meta.url).pathname;

describe("real pictures of the app", () => {
  for (const [name, roles] of [["web", ["owner", "editor", "viewer"]], ["ios", ["owner", "editor", "viewer"]]]) {
    it(`there is one for every place a ${name} guide opens`, () => {
      const places = new Set(roles.flatMap((role) => guidesFor(name, role).map((g) => g.open)));
      expect(places.size).toBeGreaterThan(15);
      expect([...places].filter((place) => !existsSync(file(screenOf(name, place))))).toEqual([]);
    });
  }

  it("the website's are there in dark too, for its guides", () => {
    const places = new Set(["owner", "editor", "viewer"].flatMap((role) => guidesFor("web", role).map((g) => `${g.open}-dark`)));
    expect([...places].filter((place) => !existsSync(file(screenOf("web", place))))).toEqual([]);
    for (const place of places) expect(statSync(file(screenOf("web", place))).size).toBeLessThan(400_000);
    expect(browserShot("daily", "Daily", "dark")).toContain('src="/screens/web/daily-dark.jpg"');
  });

  it("the iPhone app carries the same pictures for its own Guide", () => {
    const places = new Set(guidesFor("ios", "owner").map((g) => g.open));
    expect([...places].filter((place) => !existsSync(app(place)))).toEqual([]);
  });

  it("none is heavy enough to slow the welcome page", () => {
    const places = (name) => [...new Set(guidesFor(name, "owner").map((g) => g.open))].map((place) => file(screenOf(name, place)));
    for (const path of [...places("web"), ...places("ios")]) expect(statSync(path).size).toBeLessThan(400_000);
  });

  it("the frames say what they show, and keep each device's shape", () => {
    expect(phoneShot("daily/budget", "Budget")).toContain('src="/screens/ios/daily-budget.jpg" alt="Budget in the iPhone app" width="402" height="874"');
    expect(browserShot("daily", "Daily")).toContain('src="/screens/web/daily.jpg" alt="Daily on the website" width="1180" height="874"');
    // A name with markup in it stays text.
    expect(phoneShot("daily", '<b>"x"')).not.toContain("<b>");
  });
});

describe("Try it on the iPhone", () => {
  const swift = (name) => readFileSync(new URL(`../../barakah-ios/Barakah/${name}.swift`, import.meta.url), "utf8");

  it("every place a guide opens is one the app knows how to open", () => {
    // Pages under More, by the names the app gives them.
    const pages = swift("MoreView").match(/enum Page[^{]*\{([\s\S]*?)\n\s*var /)[1].match(/case ([^\n]+)/g).flatMap((line) => line.replace("case ", "").split(",").map((x) => x.trim()));
    // Links the app handles by their first word, and the two places it handles by name.
    const hosts = [...swift("Links").matchAll(/case ((?:"[a-z]+",? ?)+):/g)].flatMap((m) => [...m[1].matchAll(/"([a-z]+)"/g)].map((x) => x[1]));
    const known = (place) => place === "more" || place === "add" || (place.startsWith("page/") ? pages.includes(place.slice(5)) : hosts.includes(place.split("/")[0]));
    const places = new Set(["owner", "editor", "viewer"].flatMap((role) => guidesFor("ios", role).map((g) => g.open)));
    expect([...places].filter((place) => !known(place))).toEqual([]);
    expect(pages).toContain("security");
    expect(hosts).toContain("daily");
  });

  it("goes to the top of More from a page inside it, and waits for the Guide to close", () => {
    expect(swift("LedgerStore")).toMatch(/place == "more" \{[\s\S]{0,200}moreHome \+= 1/);
    expect(swift("MoreView")).toMatch(/\.onChange\(of: store\.moreHome\) \{ path = NavigationPath\(\) \}/);
    expect(swift("GuidesView")).toContain(".onDisappear { if let after { store.tryOut(after) } }");
  });
});
