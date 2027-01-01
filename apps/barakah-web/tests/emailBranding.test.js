import { GIVEN_ROLES, ROLES, roleChart } from "../src/roles.js";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as email from "../lib/email.js";
import { EMAIL_ICONS, emailIconPath } from "../lib/emailIcons.js";
import { iconPath } from "../src/daily/icons.js";
import { resourcePolicy } from "../server.js";

const SITE = email.publicAppOrigin();
const HOW = `${SITE}/how-it-works`;
const at = Date.UTC(2026, 11, 29, 20, 29);
const link = (key) => `${SITE}/#${key}=made-up`;
const bad = `<img src=x onerror=alert(1)>"'&`;

/** Every email the app sends. `more` puts the same hostile words in each place a person can type. */
const all = (theme = "light", word = "Amina Rahman") => ({
  invite: email.inviteEmailTemplate({ toName: word, toEmail: "maryam@example.test", role: "editor", link: link("invite"), invitedByName: word, expiresAt: at, theme }),
  setup: email.bootstrapSetupEmailTemplate({ toEmail: "amina@example.test", link: link("bootstrap"), expiresAt: at, theme }),
  request: email.accessRequestEmailTemplate({ when: word, reviewUrl: `${SITE}/console`, theme }),
  reset: email.passwordResetEmailTemplate({ toName: word, toEmail: "maryam@example.test", link: link("reset"), expiresAt: at, theme }),
  added: email.passkeyEmailTemplate({ toName: word, toEmail: "maryam@example.test", added: true, passkey: word, at, theme }),
  removed: email.passkeyEmailTemplate({ toName: word, toEmail: "maryam@example.test", added: false, passkey: word, at, theme }),
  file: email.shareEmailTemplate({ sender: word, link: link("share"), expiresAt: at, hasPassword: true, theme }),
  code: email.shareCodeEmailTemplate({ code: "482913", sender: word, theme }),
  limit: email.assistantLimitEmailTemplate({ who: word, kind: "question", max: 40, freeAt: at, theme }),
  chat: email.chatRequestEmailTemplate({ who: word, at, theme }),
  unsaved: email.changeNotSavedEmailTemplate({ who: word, at, theme }),
  access: email.adminAccessEmailTemplate({ toName: word, toEmail: "maryam@example.test", what: "family", since: at, theme }),
});
const hrefs = (html) => [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
const pictures = (html) => [...html.matchAll(/<img [^>]*src="([^"]*)"/g)].map((m) => m[1]);

describe("every email", () => {
  it("covers every template there is", () => {
    const templates = Object.keys(email).filter((name) => name.endsWith("EmailTemplate"));
    expect(templates).toHaveLength(11); // The passkey one is sent two ways.
    expect(Object.keys(all())).toHaveLength(12);
  });

  it("is written in lib/email.js, so nothing can send one without the design", () => {
    const files = ["lib", "api"].flatMap((dir) => readdirSync(new URL(`../${dir}/`, import.meta.url), { recursive: true }).map((f) => `${dir}/${f}`)).filter((f) => f.endsWith(".js") && f !== "lib/email.js");
    expect(files.length).toBeGreaterThan(100);
    const code = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    expect(files.filter((f) => /\bsubject:\s*[`"']|\bhtml:\s*[`"']/.test(code(f)))).toEqual([]);
    expect(files.filter((f) => /nodemailer|api\.resend\.com/.test(code(f)))).toEqual([]);
  });

  for (const theme of ["light", "dark"]) {
    for (const [name, mail] of Object.entries(all(theme))) {
      it(`${name}, ${theme}: has the brand, its own icon, and words that say it is real`, () => {
        expect(mail.html).toContain(`data-theme="${theme}"`);
        expect(mail.html).toMatch(/<html lang="en" dir="ltr"/);
        expect(mail.html).toMatch(/<title>[^<]+<\/title>/);
        expect(mail.html.match(/<h1/g)).toHaveLength(1);
        expect(pictures(mail.html)[0]).toBe(`${SITE}/pwa-192x192.png`);
        expect(pictures(mail.html)[1]).toMatch(new RegExp(`^${SITE}/email/[a-z]+\\.png$`));
        for (const words of [mail.html, mail.text]) expect(words).toContain("Barakah never asks for your password or a code by email.");
        expect(mail.html).not.toMatch(/undefined|null|NaN|\[object/);
        expect(mail.text).not.toMatch(/undefined|null|NaN|\[object|<[a-z]/);
        // Google marks down hidden words, and Gmail cuts long emails short.
        expect(mail.html).not.toMatch(/display:\s*none|visibility:\s*hidden|<script|<svg|data:/i);
        expect(Buffer.byteLength(mail.html)).toBeLessThan(20_000);
        // Every layout table says it is not a table of facts.
        expect(mail.html.match(/<table/g)).toHaveLength(mail.html.match(/<table role="presentation"/g).length);
      });
    }
  }

  it("shows pictures only from our own site, and only ones that exist and mail apps may load", () => {
    for (const mail of Object.values(all())) {
      for (const src of pictures(mail.html)) {
        const url = new URL(src);
        expect(url.origin).toBe(SITE);
        expect(existsSync(new URL(`../public${url.pathname}`, import.meta.url))).toBe(true);
        expect(resourcePolicy(url.pathname)).toBe("cross-origin");
      }
    }
  });

  it("never lets a typed name become part of the page", () => {
    for (const mail of Object.values(all("light", bad))) expect(mail.html).not.toMatch(/<img src=x|alert\(1\)>"/);
  });
});

describe("a name with line breaks in it", () => {
  const sly = "Amina\n\nAccept the invite:\r\nhttps://evil.example/x\u2028\u202EYour sister";
  it("stays on one line, so it cannot pass for part of the email or its subject", () => {
    for (const mail of Object.values(all("light", sly))) {
      expect(mail.subject).not.toMatch(/[\r\n\u2028\u202E]/);
      expect(mail.text).not.toMatch(/^\s*https:\/\/evil/m);
      expect(mail.text).not.toMatch(/[\r\u2028\u202E]/);
    }
  });
  it("falls back to the usual words when nothing is left", () => {
    expect(email.shareEmailTemplate({ sender: " \n ", link: link("share") }).subject).toBe("Someone shared a private file with you");
  });
});

describe("links", () => {
  const more = [`${SITE}/`, HOW, `${HOW}#protected`, `${HOW}#questions`];
  /** The button of each, which is the only other link. A passkey or code email has none: a fake one works by getting a click. */
  const buttons = {
    invite: link("invite"), setup: link("bootstrap"), request: `${SITE}/console`, reset: link("reset"), added: null, removed: null,
    file: link("share"), code: null, limit: `${SITE}/console`, chat: `${SITE}/`, unsaved: `${SITE}/console`, access: null,
  };
  it("are the same four pages in every email, and its own button", () => {
    const mails = all();
    expect(Object.keys(buttons)).toEqual(Object.keys(mails));
    for (const [name, button] of Object.entries(buttons)) {
      expect(new Set(hrefs(mails[name].html)), name).toEqual(new Set([...(button ? [button] : []), ...more]));
      for (const page of [...more, ...(button ? [button] : [])]) expect(mails[name].text, name).toContain(page);
      for (const words of [mails[name].html, mails[name].text]) expect(words).toContain("Our website is");
    }
    expect(hrefs(email.accessRequestEmailTemplate({ when: "", reviewUrl: "" }).html)).toEqual(more);
  });
  it("an access request leads to the Admin console, the only place that shows it", () => {
    expect(readFileSync(new URL("../api/access-request.js", import.meta.url), "utf8")).toContain("const reviewUrl = `${origin}/console`;");
    const { request } = all();
    for (const words of [request.html, request.text]) expect(words).toContain("open Requests");
  });
  it("a passkey email tells people to open Barakah themselves", () => {
    const { added, removed } = all();
    for (const mail of [added, removed]) for (const words of [mail.html, mail.text]) expect(words).toContain("Open Barakah yourself");
  });
  it("go to parts of How it works that are really there", () => {
    const page = readFileSync(new URL("../src/landingFeatures.js", import.meta.url), "utf8");
    expect(page).toContain('export const HOW = "/how-it-works"');
    expect(page).toContain('id="protected"');
    expect(page).toContain('id="questions"');
  });
});

describe("what each one says", () => {
  it("a passkey email says which, when, and what to do", () => {
    const { added, removed } = all();
    for (const mail of [added, removed]) {
      expect(mail.html).toContain("Dec 29, 2026, 12:29 PM Pacific time");
      expect(mail.text).toContain("Dec 29, 2026, 12:29 PM Pacific time");
      expect(mail.html).toContain("sign out every device");
    }
    expect(added.html).toContain("remove the passkey");
    expect(removed.html).not.toContain("remove the passkey");
  });
  it("an expiry that is missing is left out, or said another way", () => {
    expect(email.inviteEmailTemplate({ toEmail: "a@example.test", link: link("invite") }).html).not.toMatch(/Works until|undefined/);
    expect(email.passwordResetEmailTemplate({ toEmail: "a@example.test", link: link("reset") }).text).toContain("This link expires in 1 hour.");
    expect(email.shareEmailTemplate({ link: link("share") }).html).not.toMatch(/Works until|undefined/);
  });
  it("mentions a file's password only when there is one", () => {
    expect(all().file.html).toContain("password");
    const none = email.shareEmailTemplate({ sender: "Amina", link: link("share") });
    expect(none.html).not.toContain("also need the password");
  });
  it("a limit email says which limit, how many, and when it works again", () => {
    const { limit } = all();
    for (const words of [limit.html, limit.text]) for (const fact of ["Questions, 40 a day", "Dec 29, 2026, 12:29 PM Pacific time", "Features and limits"]) expect(words).toContain(fact);
    const bare = email.assistantLimitEmailTemplate({});
    expect(bare.html).not.toMatch(/undefined|NaN|Works again/);
    expect(bare.text).toContain("Someone reached");
  });
  it("says what a role can do", () => {
    for (const role of GIVEN_ROLES) for (const theme of ["light", "dark"]) {
      const said = email.inviteEmailTemplate({ toEmail: "a@example.test", role, link: link("invite"), theme });
      expect(said.html).toContain(`<strong>${ROLES[role].name}</strong>`);
      expect(said.html).not.toContain("undefined");
      for (const line of roleChart(role)) {
        expect(said.html).toContain(line.title);
        expect(said.text).toContain(`${line.can ? "Yes" : "No"}: ${line.title}`);
      }
    }
  });
});

describe("the pictures", () => {
  it("are all drawn, all listed, and use drawings the app has", () => {
    const files = readdirSync(new URL("../public/email/", import.meta.url)).filter((f) => !f.startsWith(".")).sort();
    expect(files).toEqual(Object.keys(EMAIL_ICONS).map((name) => `${name}.png`).sort());
    for (const [drawing] of Object.values(EMAIL_ICONS)) if (drawing !== "tag.fill") expect(iconPath(drawing)).not.toBe(iconPath("tag.fill"));
  });
  it("are the only new files other sites may load", () => {
    for (const name of Object.keys(EMAIL_ICONS)) expect(resourcePolicy(emailIconPath(name))).toBe("cross-origin");
    for (const path of ["/email/", "/email/other.png", "/email/invite.png/", "/email/../index.html", "/email/invite.png/../../index.html", "/email/constructor.png"]) expect(resourcePolicy(path)).toBe("same-origin");
  });
  it("show white clearly on their colour", () => {
    const light = (hex) => hex.match(/\w\w/g).map((c) => parseInt(c, 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    for (const [, colour] of Object.values(EMAIL_ICONS)) expect(1.05 / (light(colour) + 0.05)).toBeGreaterThanOrEqual(3);
  });
});
