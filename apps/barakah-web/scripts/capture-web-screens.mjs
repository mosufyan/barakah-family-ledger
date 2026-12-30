// Takes real pictures of the website for the welcome page and the guides.
// Needs a local server with the made-up household (never the live site):
//   npm run build && node scripts/capture-web-screens.mjs http://127.0.0.1:3029
// Each place a guide opens becomes public/screens/web/<place>.jpg.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { OWNER } from "../e2e/household.js";
import { guidesFor } from "../src/guides.js";

const base = process.argv[2];
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base || "")) throw new Error("Give a local address, such as http://127.0.0.1:3029");
const out = new URL("../public/screens/web/", import.meta.url).pathname;
mkdirSync(out, { recursive: true });
// As tall as an iPhone 18 Pro screen (874 points), so the two sit side by side on the welcome page.
const size = { width: 1180, height: 874 };
export const slug = (place) => place.replaceAll("/", "-");

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: size, deviceScaleFactor: 1.5, reducedMotion: "reduce", colorScheme: "light", baseURL: base, extraHTTPHeaders: { origin: base } });
const page = await context.newPage();
page.setDefaultTimeout(8000);
const login = await page.request.post("/api/auth/login", { data: { email: OWNER.email, password: OWNER.password } });
if (!login.ok()) throw new Error(`Sign-in failed: ${login.status()}`);
const { member } = await (await page.request.get("/api/auth/me")).json();
await page.addInitScript(([id]) => {
  localStorage.setItem("family-ledger-theme", "light");
  localStorage.setItem(`barakah-guides-seen:${id}`, JSON.stringify(["dashboard", "transactions", "daily", "zakat", "activity", "assistant", "owner"]));
}, [member.id]);

const guides = guidesFor("web", "owner");
// ONLY=transactions/fixed,daily/overview/list takes just those places again.
const only = (process.env.ONLY || "").split(",").filter(Boolean);
const places = [...new Set(guides.map((g) => g.open))].filter((place) => !only.length || only.includes(place));
const failed = [];
for (const place of places) {
  try {
    await page.goto("/");
    await page.locator(".tabs").waitFor();
    // The Guide's own "Try it" opens the place, exactly as a person would get there.
    const settings = page.locator('.tabs [data-tab="settings"]');
    if (!(await settings.isVisible())) await page.locator(".b-more").click();
    await settings.click();
    await page.locator('.s-menu [data-page="guides"]').click();
    await page.locator(`[data-guide="${guides.find((g) => g.open === place).id}"]`).first().click();
    await page.locator('[data-g="try"]').click();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${out}${slug(place)}.jpg`, type: "jpeg", quality: 82 });
    console.log("ok", place);
  } catch (reason) {
    failed.push(place);
    console.log("FAILED", place, String(reason.message).split("\n")[0]);
  }
}
await browser.close();
if (failed.length) process.exit(1);
