/**
 * Takes the pictures in docs/EMAILS.md: every email Barakah sends, from the real templates with made-up people.
 * Nothing is sent and nothing is loaded from the internet: node scripts/capture-emails.mjs [folder]
 */
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import * as email from "../lib/email.js";

const publicFiles = new URL("../public", import.meta.url).pathname;
const folder = process.argv[2] || new URL("../../../docs/assets/emails", import.meta.url).pathname;
mkdirSync(folder, { recursive: true });

process.env.APP_ORIGIN = "https://barakah.mohammedsufyan.com";
const site = email.publicAppOrigin();
// Always the same day, so taking the pictures again changes only what really changed.
const now = Date.UTC(2026, 11, 29, 20, 29);
const inHours = (hours) => now + hours * 3_600_000;
const them = { toName: "Maryam Rahman", toEmail: "maryam@example.test" };
const EMAILS = {
  "1-invite": (theme) => email.inviteEmailTemplate({ ...them, role: "editor", link: `${site}/#invite=SAMPLE-LINK`, invitedByName: "Amina Rahman", expiresAt: inHours(336), theme }),
  "2-household-setup": (theme) => email.bootstrapSetupEmailTemplate({ toEmail: "amina@example.test", link: `${site}/#bootstrap=SAMPLE-LINK`, expiresAt: inHours(2), theme }),
  "3-access-request": (theme) => email.accessRequestEmailTemplate({ when: "Tuesday, December 29, 2026 at 12:29 PM", reviewUrl: `${site}/console`, theme }),
  "4-password-reset": (theme) => email.passwordResetEmailTemplate({ ...them, link: `${site}/#reset=SAMPLE-LINK`, expiresAt: inHours(1), theme }),
  "5-passkey-added": (theme) => email.passkeyEmailTemplate({ ...them, added: true, passkey: "iPhone", at: now, theme }),
  "6-passkey-removed": (theme) => email.passkeyEmailTemplate({ ...them, added: false, passkey: "Old phone", at: now, theme }),
  "7-shared-file": (theme) => email.shareEmailTemplate({ sender: "Amina Rahman", link: `${site}/#share=SAMPLE-LINK`, expiresAt: inHours(24), hasPassword: true, theme }),
  "8-file-code": (theme) => email.shareCodeEmailTemplate({ code: "482913", sender: "Amina Rahman", theme }),
  "9-daily-limit": (theme) => email.assistantLimitEmailTemplate({ who: "Maryam Rahman", kind: "question", max: 40, freeAt: inHours(5), theme }),
  "10-wants-to-talk": (theme) => email.chatRequestEmailTemplate({ who: "Maryam Rahman", at: now, theme }),
  "11-change-not-saved": (theme) => email.changeNotSavedEmailTemplate({ who: "Maryam Rahman", at: now, theme }),
  "12-admin-access": (theme) => email.adminAccessEmailTemplate({ ...them, what: "family", since: now, theme }),
};

const browser = await chromium.launch();
for (const [look, theme, width] of [["light", "light", 620], ["dark", "dark", 620], ["phone", "light", 390]]) {
  const page = await browser.newPage({ viewport: { width, height: 300 }, deviceScaleFactor: 2 });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== site || !url.pathname.endsWith(".png")) return route.abort();
    return route.fulfill({ contentType: "image/png", body: readFileSync(publicFiles + url.pathname) });
  });
  for (const [name, make] of Object.entries(EMAILS)) {
    await page.setContent(make(theme).html, { waitUntil: "load" });
    const { wide, broken } = await page.evaluate(() => ({
      wide: document.documentElement.scrollWidth > innerWidth,
      broken: [...document.images].filter((picture) => !picture.naturalWidth).map((picture) => picture.src),
    }));
    if (wide || broken.length) throw new Error(`${name}, ${look}: ${wide ? "wider than the screen" : `no picture at ${broken}`}`);
    await page.screenshot({ path: `${folder}/${name}-${look}.png`, fullPage: true });
  }
}
await browser.close();
