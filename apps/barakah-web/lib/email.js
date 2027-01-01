/**
 * Transactional email — Resend API, then Gmail SMTP, then custom SMTP.
 * No third-party form relay (avoids shipping household PII off-platform).
 */

import { EMAIL_COLOURS, EMAIL_ICONS, emailIconPath } from "./emailIcons.js";
import { alertFailure, logEvent } from "./observability.js";
import { defaultOrigin, isKnownHost } from "./hosting.js";
import { withoutEmails } from "./validate.js";
import { LIMIT_LINES, RULE_LINES } from "../src/limits.js";
import { roleChart, ROLES } from "../src/roles.js";

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

/** Lazy-load nodemailer so invite APIs still boot if SMTP deps fail to resolve. */
async function loadNodemailer() {
  const mod = await import("nodemailer");
  return mod.default || mod;
}
const RESEND_TEST_FROM = "Barakah Family Ledger <onboarding@resend.dev>";

/** Escape text for safe inclusion in HTML email bodies. */
export function escHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Strip secret-store wrapping quotes / whitespace / odd unicode from an env value. */
export function cleanSecret(value) {
  let s = String(value || "")
    .replace(/^\uFEFF/, "")
    .replace(/[\u200B-\u200D\uFEFF\u2060]/g, "")
    .replace(/\u00A0/g, " ")
    .replace(/\uFF20/g, "@")
    .replace(/[＜‹«]/g, "<")
    .replace(/[＞›»]/g, ">")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#60;/g, "<")
    .replace(/&#62;/g, ">")
    .trim();
  if (
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith("'") && s.endsWith("'")) ||
    (s.startsWith("\u201C") && s.endsWith("\u201D")) ||
    (s.startsWith("\u2018") && s.endsWith("\u2019"))
  ) {
    s = s.slice(1, -1).trim();
  }
  s = s.replace(/^(NOTIFY_FROM_EMAIL|RESEND_FROM_EMAIL|FROM)\s*[:=]\s*/i, "").trim();
  if (/^(MY_|YOUR_|REPLACE_|PLACEHOLDER)/i.test(s)) return "";
  return s.replace(/\s+/g, " ").trim();
}

function normalizeEmailCandidate(email) {
  return String(email || "")
    .trim()
    .replace(/^mailto:/i, "")
    .replace(/[>,;]+$/g, "")
    .toLowerCase();
}

function looksLikeEmail(email) {
  return Boolean(email && EMAIL_RE.test(email) && !/\s/.test(email));
}

function notifyTo() {
  return (
    cleanSecret(process.env.OWNER_NOTIFY_EMAIL || "") ||
    cleanSecret(process.env.CONTACT_TO_EMAIL || "") ||
    ""
  );
}

/**
 * Parse a From value into `Name <email@domain>`.
 * Returns null when the secret has no usable address (e.g. angle brackets stripped).
 */
export function parseFromAddress(rawInput) {
  const raw = cleanSecret(rawInput || "");
  if (!raw) return null;

  const angled = raw.match(/^(.+?)\s*<\s*([^<>]+)\s*>\s*$/);
  if (angled) {
    const email = normalizeEmailCandidate(angled[2]);
    if (looksLikeEmail(email)) {
      const name =
        angled[1].replace(/^["'\u201C\u2018]|["'\u201D\u2019]$/g, "").trim() || "Barakah";
      return `${name} <${email}>`;
    }
  }

  const paren = raw.match(/^(.+?)\s*\(\s*([^)]+)\s*\)\s*$/);
  if (paren) {
    const email = normalizeEmailCandidate(paren[2]);
    if (looksLikeEmail(email)) {
      const name =
        paren[1].replace(/^["'\u201C\u2018]|["'\u201D\u2019]$/g, "").trim() || "Barakah";
      return `${name} <${email}>`;
    }
  }

  const bare = normalizeEmailCandidate(raw);
  if (looksLikeEmail(bare) && !/\s/.test(raw.replace(/^mailto:/i, "").trim())) {
    return `Barakah <${bare}>`;
  }

  const embedded = raw.match(EMAIL_RE);
  if (embedded) {
    const email = normalizeEmailCandidate(embedded[0]);
    if (looksLikeEmail(email)) {
      const name =
        raw
          .replace(embedded[0], "")
          .replace(/[<>()"']/g, "")
          .replace(/^mailto:/i, "")
          .trim() || "Barakah";
      return `${name} <${email}>`;
    }
  }

  return null;
}

/** Preferred Resend From — never throws; falls back to Resend test sender. */
export function fromAddress() {
  return (
    parseFromAddress(process.env.NOTIFY_FROM_EMAIL) ||
    parseFromAddress(process.env.RESEND_FROM_EMAIL) ||
    RESEND_TEST_FROM
  );
}

function fromEmailOnly(from) {
  const m = String(from || "").match(/<([^>]+)>/) || String(from || "").match(EMAIL_RE);
  return (m?.[1] || m?.[0] || "").toLowerCase();
}

function isResendTestFrom(from) {
  return fromEmailOnly(from).endsWith("@resend.dev");
}

/** What the owner is told when an invite is saved but its email does not go. What went wrong goes to the operator's alert. */
export const INVITE_EMAIL_FAILED = "Invite saved, but email failed to send";
export const INVITE_EMAIL_OFF = "Invite created — copy the join link. Email is not set up on this server.";

export function emailConfigured() {
  return Boolean(
    cleanSecret(process.env.RESEND_API_KEY || "") ||
      cleanSecret(process.env.GMAIL_APP_PASSWORD || "") ||
      cleanSecret(process.env.SMTP_PASS || "")
  );
}

export function ownerNotifyConfigured() {
  return emailConfigured() && Boolean(notifyTo());
}

/** True for public Live App / local hosts that are safe to put in emailed links. */
function isPublicEmailOrigin(hostname) {
  const host = String(hostname || "").toLowerCase();
  if (!host) return false;
  if (host === "localhost" || host === "127.0.0.1") return true;
  if (isKnownHost(host)) return true;
  // Never use ephemeral Vercel / preview hostnames in emails — those require SSO.
  if (host.endsWith(".vercel.app") || host.includes("vercel.app")) return false;
  return false;
}

function originFromCandidate(value) {
  if (!value) return "";
  try {
    const u = new URL(value.includes("://") ? value : `https://${value}`);
    if (u.protocol !== "http:" && u.protocol !== "https:") return "";
    if (!isPublicEmailOrigin(u.hostname)) return "";
    return u.origin;
  } catch {
    return "";
  }
}

/**
 * Public site origin for links inside emails (invite / reset / bootstrap).
 * Prefer APP_ORIGIN, else the known Live App host.
 * Never trust Host / X-Forwarded-* / request.url — those are client-controlled
 * on many platforms and would turn one-time links into open redirects.
 */
export function publicAppOrigin(_request) {
  const fromEnv = originFromCandidate(cleanSecret(process.env.APP_ORIGIN || ""));
  if (fromEnv) return fromEnv;
  return defaultOrigin();
}

function friendlyResendError(status, bodyText, from) {
  let message = "";
  try {
    const parsed = JSON.parse(bodyText);
    message = String(parsed?.message || parsed?.error || "");
  } catch {
    message = String(bodyText || "").slice(0, 180);
  }
  const lower = message.toLowerCase();
  const fromHint = from ? ` (sending as ${from})` : "";
  if (isResendTestFrom(from) || /only send testing emails|own email/i.test(lower)) {
    return (
      `Resend rejected the send${fromHint}. ` +
      `Set NOTIFY_FROM_EMAIL to a bare address on your verified domain (e.g. noreply@contact.mohammedsufyan.com), ` +
      `or add GMAIL_APP_PASSWORD so invites can go through Gmail SMTP.`
    );
  }
  if (status === 403) {
    return `Resend forbidden${fromHint}${message ? `: ${message}` : ""}.`;
  }
  if (/domain|not verified|from/i.test(lower)) {
    return `Email From address rejected by Resend${fromHint}. ${message}`.trim();
  }
  if (/api key|unauthorized|invalid.*key/i.test(lower) || status === 401) {
    return "Resend API key was rejected. Update RESEND_API_KEY in Apps → Secrets.";
  }
  return `Email send failed (${status})${fromHint}${message ? `: ${message}` : ""}`;
}

async function sendViaResend({ apiKey, from, to, replyTo, subject, html, text }) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(12000),
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from,
      to,
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject,
      html,
      text,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(friendlyResendError(res.status, body, from));
  }
}

async function sendViaGmail({ user, pass, fromName, to, replyTo, subject, html, text }) {
  const nodemailer = await loadNodemailer();
  const transporter = nodemailer.createTransport({
    service: "gmail",
    connectionTimeout: 10000,
    socketTimeout: 15000,
    auth: { user, pass },
  });
  await transporter.sendMail({
    from: `"${fromName}" <${user}>`,
    to: to.join(", "),
    ...(replyTo ? { replyTo } : {}),
    subject,
    text,
    html,
  });
}

async function sendViaSmtp({ host, port, user, pass, fromName, to, replyTo, subject, html, text }) {
  const nodemailer = await loadNodemailer();
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    connectionTimeout: 10000,
    socketTimeout: 15000,
    auth: { user, pass },
  });
  await transporter.sendMail({
    from: `"${fromName}" <${user}>`,
    to: to.join(", "),
    ...(replyTo ? { replyTo } : {}),
    subject,
    text,
    html,
  });
}

/**
 * Multi-transport send: Resend → Gmail SMTP → custom SMTP.
 * formFields / appOrigin are accepted for call-site compatibility but are not
 * forwarded to any third-party relay.
 */
export async function sendEmail({
  to,
  subject,
  html,
  text,
  replyTo,
  formFields: _formFields,
  appOrigin: _appOrigin,
}) {
  const recipients = (Array.isArray(to) ? to : [to])
    .map((e) => cleanSecret(e))
    .filter(Boolean);
  if (!recipients.length) {
    return { ok: false, skipped: true, reason: "no_recipients" };
  }

  const errors = [];
  const preferredFrom =
    parseFromAddress(process.env.NOTIFY_FROM_EMAIL) ||
    parseFromAddress(process.env.RESEND_FROM_EMAIL);
  const resendFrom = preferredFrom || RESEND_TEST_FROM;

  // 1) Resend
  const apiKey = cleanSecret(process.env.RESEND_API_KEY || "");
  if (apiKey) {
    try {
      await sendViaResend({
        apiKey,
        from: resendFrom,
        to: recipients,
        replyTo,
        subject,
        html,
        text,
      });
      return { ok: true, skipped: false, provider: "resend", from: resendFrom };
    } catch (err) {
      errors.push(err?.message || "Resend failed");
      // Retry once with Resend test From when preferred From was set but rejected.
      if (preferredFrom && preferredFrom !== RESEND_TEST_FROM) {
        try {
          await sendViaResend({
            apiKey,
            from: RESEND_TEST_FROM,
            to: recipients,
            replyTo,
            subject,
            html,
            text,
          });
          return {
            ok: true,
            skipped: false,
            provider: "resend-test-from",
            from: RESEND_TEST_FROM,
          };
        } catch (err2) {
          errors.push(err2?.message || "Resend test-from failed");
        }
      }
    }
  }

  // 2) Gmail SMTP — requires an explicit GMAIL_USER (or OWNER_NOTIFY_EMAIL) + app password
  const gmailPass = cleanSecret(process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
  const gmailUser =
    cleanSecret(process.env.GMAIL_USER || "") ||
    cleanSecret(process.env.OWNER_NOTIFY_EMAIL || "");
  if (gmailPass && gmailUser) {
    try {
      await sendViaGmail({
        user: gmailUser,
        pass: gmailPass,
        fromName: "Barakah Family Ledger",
        to: recipients,
        replyTo,
        subject,
        html,
        text,
      });
      return { ok: true, skipped: false, provider: "gmail-smtp", from: gmailUser };
    } catch (err) {
      errors.push(`Gmail SMTP: ${err?.message || "failed"}`);
    }
  } else if (gmailPass && !gmailUser) {
    errors.push("Gmail SMTP: set GMAIL_USER (or OWNER_NOTIFY_EMAIL) alongside GMAIL_APP_PASSWORD");
  }

  // 3) Custom SMTP
  const smtpHost = cleanSecret(process.env.SMTP_HOST || "");
  const smtpUser = cleanSecret(process.env.SMTP_USER || "");
  const smtpPass = cleanSecret(process.env.SMTP_PASS || "");
  if (smtpHost && smtpUser && smtpPass) {
    try {
      const port = Number(cleanSecret(process.env.SMTP_PORT || "") || 587);
      await sendViaSmtp({
        host: smtpHost,
        port,
        user: smtpUser,
        pass: smtpPass,
        fromName: "Barakah Family Ledger",
        to: recipients,
        replyTo,
        subject,
        html,
        text,
      });
      return { ok: true, skipped: false, provider: "smtp", from: smtpUser };
    } catch (err) {
      errors.push(`SMTP: ${err?.message || "failed"}`);
    }
  }

  if (!apiKey && !(gmailPass && gmailUser) && !(smtpHost && smtpUser && smtpPass)) {
    return { ok: false, skipped: true, reason: "email_not_configured" };
  }

  // A mail service's refusal can quote the address it was for; that goes in no log or alert.
  const failMsg = withoutEmails(
    errors[0] ||
    "Email could not be sent. Add RESEND_API_KEY + bare NOTIFY_FROM_EMAIL, or GMAIL_USER + GMAIL_APP_PASSWORD."
  );
  logEvent("error", "email_send_failed", { detail: failMsg.slice(0, 500) });
  void alertFailure({
    message: "Email send failed",
    detail: failMsg.slice(0, 500),
  });
  throw new Error(failMsg);
}

export async function sendOwnerEmail({ subject, html, text, formFields, appOrigin }) {
  const to = notifyTo();
  if (!to) {
    return { ok: false, skipped: true, reason: "email_not_configured" };
  }
  return sendEmail({
    to,
    subject,
    html,
    text,
    formFields: formFields || {
      type: "Barakah access request",
      subject,
      details: text || subject,
    },
    appOrigin,
  });
}

/** @returns {"light"|"dark"} */
export function normalizeEmailTheme(theme) {
  return theme === "dark" ? "dark" : "light";
}

/** Shared palette so every transactional email matches the app light/dark theme. */
export function emailThemePalette(theme) {
  const dark = normalizeEmailTheme(theme) === "dark";
  // The app's own colours (src/style.css), so an email looks like the page it leads to.
  const shared = {
    font: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
    display: "Georgia,'Times New Roman',serif",
    accent: "#145c5f",
    accentInk: "#ffffff",
    brand: "#0c3d42",
    headerBg: "#0c3d42",
    headerInk: "#ffffff",
    headerMuted: "#cfe3e0",
    btnShadow: "none",
  };
  return dark
    ? {
        ...shared,
        theme: "dark",
        pageBg: "#0a2226",
        cardBg: "#102e32",
        cardBorder: "#2f5559",
        ink: "#eef6f4",
        muted: "#a9bec3",
        soft: "#a6babf",
        accentSoft: "#6bd3c5",
        footerBg: "#0d282c",
        footerBorder: "#2f5559",
        rowBorder: "#2f5559",
        yes: "#6fe0a8",
        no: "#ffab91",
        strong: "#6bd3c5",
        link: "#6bd3c5",
      }
    : {
        ...shared,
        theme: "light",
        pageBg: "#eef4f3",
        cardBg: "#ffffff",
        cardBorder: "#d0dcda",
        ink: "#12252a",
        muted: "#50666c",
        soft: "#50656b",
        accentSoft: "#145c5f",
        footerBg: "#f7faf9",
        footerBorder: "#e3ebe9",
        rowBorder: "#e3ebe9",
        yes: "#1b7a4b",
        no: "#b4412a",
        strong: "#0c3d42",
        link: "#145c5f",
      };
}

function formatPacific(expiresAt, fallback = "") {
  if (!expiresAt) return fallback ? `in ${fallback}` : "";
  const when = new Date(expiresAt).toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Los_Angeles",
  });
  return `on ${when} Pacific time`;
}

/** "Dec 29, 2026, 1:29 PM Pacific time", or "" when there is no such time. */
const plainTime = (time) => formatPacific(time).replace(/^on /, "");

/** A name someone typed, on one line: line breaks could make it pass for part of the email, or of its subject. */
const oneLine = (words) => String(words ?? "").replace(/[\u202a-\u202e\u2066-\u2069]/g, "").replace(/[\s\p{Cc}]+/gu, " ").trim();

/** Facts that tell a real email from a fake one. */
const REAL = "Barakah never asks for your password or a code by email.";
const ourSite = () => new URL(publicAppOrigin()).host;

/** The public pages every email leads to. They hold nothing private, and none of them asks for a password. */
const morePages = () => {
  const site = publicAppOrigin();
  return [
    ["Website", `${site}/`],
    ["How it works", `${site}/how-it-works`],
    ["How it is protected", `${site}/how-it-works#protected`],
    ["Questions", `${site}/how-it-works#questions`],
  ];
};

/** A picture from public/email. Its colour is behind it, so with pictures off there is still a coloured tile. */
function iconImage(name, side) {
  const [, colour] = EMAIL_ICONS[name];
  const corner = Math.round(side * 0.3);
  return `<img src="${escHtml(publicAppOrigin() + emailIconPath(name))}" width="${side}" height="${side}" alt="" style="display:block;width:${side}px;height:${side}px;border:0;border-radius:${corner}px;background:${colour}" />`;
}

/**
 * The one design every email uses: the logo, Barakah's six colours, an icon, the words that show it is real,
 * and the same links to our website. Light or dark matches the app. `title`, `subtitle` and `why` are plain words;
 * only `bodyHtml` is HTML.
 * @param {{ theme?: string, icon: string, title: string, subtitle?: string, bodyHtml: string, why: string }} opts
 */
export function emailShellHtml({ theme = "light", icon, title, subtitle = "", bodyHtml, why }) {
  const p = emailThemePalette(theme);
  // The app's own icon, served by the site: mail apps do not draw inline pictures. The name is beside it, so it needs no words.
  const logo = `${publicAppOrigin()}/pwa-192x192.png`;
  const pages = `<p style="margin:0 0 14px;line-height:2.1">${morePages()
        .map(([name, href]) => `<a href="${escHtml(href)}" style="color:${p.link};font-size:14px;font-weight:600;text-decoration:underline;white-space:nowrap;margin-right:8px">${name}</a>`)
        .join("&nbsp; ")}</p>`;
  return `<!doctype html>
<html lang="en" dir="ltr" data-theme="${p.theme}">
<head><meta charset="utf-8"><title>${escHtml(title)}</title><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"></head>
<body style="margin:0;padding:0;background:${p.pageBg};font-family:${p.font};color:${p.ink}">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${p.pageBg};padding:28px 14px">
    <tr><td align="center">
      <table role="presentation" width="560" cellspacing="0" cellpadding="0" style="width:100%;max-width:560px;background:${p.cardBg};border:1px solid ${p.cardBorder};border-radius:24px;overflow:hidden;text-align:left">
        <tr>
          <td style="padding:22px 28px;background:${p.headerBg};color:${p.headerInk}">
            <table role="presentation" cellspacing="0" cellpadding="0"><tr>
              <td style="vertical-align:middle"><img src="${escHtml(logo)}" width="52" height="52" alt="" style="display:block;width:52px;height:52px;border:0;border-radius:14px" /></td>
              <td style="vertical-align:middle;padding-left:14px;font-family:${p.display};font-size:24px;font-weight:700;color:${p.headerInk}">Barakah<div style="font-family:${p.font};font-size:13px;font-weight:400;color:${p.headerMuted};margin-top:2px">Family Ledger</div></td>
            </tr></table>
          </td>
        </tr>
        <tr>
          <td style="padding:0">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>${EMAIL_COLOURS.map((colour) => `<td height="5" style="height:5px;background:${colour};font-size:0;line-height:0">&nbsp;</td>`).join("")}</tr></table>
          </td>
        </tr>
        <tr>
          <td style="padding:28px 28px 26px">
            ${iconImage(icon, 48)}
            <h1 style="margin:16px 0 0;font-family:${p.display};font-size:28px;font-weight:700;line-height:1.2;color:${p.ink}">${escHtml(title)}</h1>
            ${subtitle ? `<p style="margin:8px 0 0;font-size:16px;line-height:1.5;color:${p.muted}">${escHtml(subtitle)}</p>` : ""}
            ${bodyHtml}
          </td>
        </tr>
        <tr>
          <td style="padding:20px 28px 24px;font-size:13px;line-height:1.55;color:${p.soft};border-top:1px solid ${p.footerBorder};background:${p.footerBg}">
            ${pages}
            <p style="margin:0 0 8px">${escHtml(why)}</p>
            <p style="margin:0">${REAL} Our website is <strong style="color:${p.strong}">${escHtml(ourSite())}</strong>.</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

/** The same email in plain words, for mail apps that show no HTML. Empty parts are left out. */
function emailText(parts, { why }) {
  return [
    ...parts,
    morePages().map(([name, href]) => `${name}: ${href}`).join("\n"),
    `${why}\n${REAL} Our website is ${ourSite()}.`,
  ].filter(Boolean).join("\n\n");
}

const paragraph = (p, html) => `<p style="margin:18px 0 0;font-size:16px;line-height:1.55;color:${p.ink}">${html}</p>`;
const smallPrint = (p, html) => `<p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:${p.soft}">${html}</p>`;

/** Outlook ignores padding on a link, so it takes the button's height from the cell instead. */
function ctaButton(p, href, label) {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:24px 0 0"><tr>
              <td align="center" style="background:${p.accent};border-radius:999px;mso-padding-alt:15px 20px"><a href="${escHtml(href)}" style="display:block;padding:15px 20px;color:${p.accentInk};text-decoration:none;font-family:${p.font};font-size:17px;font-weight:600;line-height:1.25">${escHtml(label)}</a></td>
            </tr></table>`;
}

const pasteLink = (p, href) =>
  smallPrint(p, `Or paste this link into your browser:<br/><a href="${escHtml(href)}" style="color:${p.link};word-break:break-all">${escHtml(href)}</a>`);

/** Short facts, one to a line: a name on the left, plain words on the right. */
function factRows(p, rows) {
  const cell = `padding:11px 0;border-top:1px solid ${p.rowBorder};font-size:15px;line-height:1.4;vertical-align:top`;
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:22px 0 0;border-bottom:1px solid ${p.rowBorder}">${rows
    .map(([name, value]) => `<tr><td width="96" style="${cell};width:96px;color:${p.soft}">${escHtml(name)}</td><td style="${cell};font-weight:600;color:${p.ink};word-break:break-word">${escHtml(value)}</td></tr>`)
    .join("")}</table>`;
}

/** What someone new will find inside, in three words each. */
const INSIDE = [["track", "Track", "Every day’s money"], ["family", "Family", "Every home, added up"], ["give", "Give", "Zakat and giving"]];
const insideRow = (p) => `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:26px 0 0"><tr>${INSIDE
  .map(([icon, name, line]) => `<td width="33%" style="width:33%;vertical-align:top;padding-right:8px">${iconImage(icon, 36)}<div style="margin-top:8px;font-size:15px;font-weight:700;color:${p.ink}">${name}</div><div style="font-size:13px;line-height:1.4;color:${p.muted}">${line}</div></td>`)
  .join("")}</tr></table>`;

/** What a role can and cannot do, one line each, with a coloured mark and the word itself. */
function rolePicture(p, role) {
  const its = ROLES[role] || ROLES.viewer;
  const cell = `padding:10px 0;border-top:1px solid ${p.rowBorder};font-size:15px;line-height:1.4;vertical-align:middle`;
  const rows = roleChart(role).map((x) => `<tr><td width="34" style="${cell};width:34px;font-size:18px">${x.icon}</td><td style="${cell};color:${p.ink}">${escHtml(x.title)}</td><td width="58" align="right" style="${cell};width:58px;white-space:nowrap;font-weight:700;color:${x.can ? p.yes : p.no}">${x.can ? "✓ Yes" : "✕ No"}</td></tr>`).join("");
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:22px 0 0;border-bottom:1px solid ${p.rowBorder}"><tr><td colspan="3" style="padding:0 0 12px;font-size:17px;font-weight:700;color:${p.ink}"><span style="display:inline-block;padding:6px 12px;border-radius:999px;background:${its.color};color:#fff">${its.icon}&nbsp; ${escHtml(its.name)}</span></td></tr>${rows}</table>`;
}

/** The household's rules and limits, from the same list the app and the website show. */
function rulesPicture(p) {
  const cell = `padding:8px 0;border-top:1px solid ${p.rowBorder};font-size:14px;line-height:1.4;vertical-align:middle`;
  const rows = [...RULE_LINES, ...LIMIT_LINES].map((x) => `<tr><td width="34" style="${cell};width:34px;font-size:18px">${x.icon}</td><td style="${cell};color:${p.ink}"><strong>${escHtml(x.title)}</strong><br /><span style="color:${p.muted}">${escHtml(x.detail)}</span></td></tr>`).join("");
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:26px 0 0;border-bottom:1px solid ${p.rowBorder}"><tr><td colspan="2" style="padding:0 0 12px;font-size:15px;font-weight:700;color:${p.ink}">Good to know</td></tr>${rows}</table>`;
}

export function inviteEmailTemplate({ toName, toEmail, role, link, invitedByName, expiresAt, theme = "light" }) {
  const p = emailThemePalette(theme);
  const who = oneLine(invitedByName) || "Your family";
  const name = oneLine(toName) || "there";
  const its = ROLES[role] || ROLES.viewer;
  const expiry = plainTime(expiresAt);
  const until = expiry ? `Works until ${expiry}.` : "";
  const why = `Sent to ${toEmail} because ${who} invited you. Not expecting it? Ignore this email: nothing happens until you accept.`;
  return {
    // The inviter's name stays in the message: a name they chose must not lead the subject of mail the app sends.
    subject: "You are invited to Barakah Family Ledger",
    text: emailText([
      `${who} invited you to the family’s Barakah.`,
      `Hi ${name}, you’ll join as ${its.a}. ${its.about}`,
      roleChart(role).map((x) => `${x.can ? "Yes" : "No"}: ${x.title}`).join("\n"),
      `Accept the invite:\n${link}`,
      until,
      `Good to know:\n${[...RULE_LINES, ...LIMIT_LINES].map((x) => `- ${x.title}: ${x.detail}`).join("\n")}`,
    ], { why }),
    html: emailShellHtml({
      theme: p.theme,
      icon: "invite",
      title: "You’re invited",
      subtitle: `${who} invited you to the family’s Barakah.`,
      why,
      bodyHtml: `${paragraph(p, `Hi ${escHtml(name)}, you’ll join as ${escHtml(its.a.split(" ")[0])} <strong>${escHtml(its.name)}</strong>. ${escHtml(its.about)}`)}
            ${rolePicture(p, role)}
            ${ctaButton(p, link, "Accept invite")}
            ${pasteLink(p, link)}
            ${until ? smallPrint(p, escHtml(until)) : ""}
            ${rulesPicture(p)}
            ${insideRow(p)}`,
    }),
  };
}

/** Password reset. Its button is the reset itself. */
export function passwordResetEmailTemplate({ toName, toEmail, link, expiresAt, theme = "light" }) {
  const p = emailThemePalette(theme);
  const name = oneLine(toName) || "there";
  const expiry = formatPacific(expiresAt, "1 hour");
  const ignore = "Didn’t ask for this? Ignore this email. Your password stays the same.";
  const why = `Sent to ${toEmail} because someone asked to reset its password.`;
  return {
    subject: "Reset your Barakah password",
    text: emailText([
      `Hi ${name}, use this link to choose a new password. It works once.`,
      link,
      `This link expires ${expiry}.`,
      ignore,
    ], { why }),
    html: emailShellHtml({
      theme: p.theme,
      icon: "reset",
      title: "Reset your password",
      why,
      bodyHtml: `${paragraph(p, `Hi ${escHtml(name)}, use this button to choose a new password. It works once.`)}
            ${ctaButton(p, link, "Set new password")}
            ${pasteLink(p, link)}
            ${factRows(p, [["Expires", expiry.replace(/^on /, "").replace(/^in /, "In ")]])}
            ${smallPrint(p, ignore)}`,
    }),
  };
}

/** A passkey was added to someone's account, or taken away: they hear of it even if it was not them. No button: a fake
 * security email works by getting a click, so this one tells them to open Barakah themselves. */
export function passkeyEmailTemplate({ toName, toEmail, added, passkey, at = Date.now(), theme = "light" }) {
  const p = emailThemePalette(theme);
  const name = oneLine(toName) || "there";
  const which = oneLine(passkey);
  const what = added ? "A new passkey can now sign in to your account." : "This passkey can no longer sign in to your account.";
  const when = plainTime(at);
  const steps = `Open Barakah yourself, go to Sign-in and security, ${added ? "remove the passkey, " : ""}change your password and sign out every device.`;
  const why = `Sent${toEmail ? ` to ${toEmail}` : ""} because your sign-in changed.`;
  return {
    subject: added ? "A passkey was added to your Barakah account" : "A passkey was removed from your Barakah account",
    text: emailText([
      `Hi ${name},`,
      what,
      `Passkey: ${which}\n${added ? "Added" : "Removed"}: ${when}`,
      "Was this you? There’s nothing to do.",
      `Not you? ${steps}`,
    ], { why }),
    html: emailShellHtml({
      theme: p.theme,
      icon: "passkey",
      title: added ? "Passkey added" : "Passkey removed",
      subtitle: `Hi ${name}. ${what}`,
      why,
      bodyHtml: `${factRows(p, [["Passkey", which], [added ? "Added" : "Removed", when]])}
            ${paragraph(p, "<strong>Was this you?</strong> There’s nothing to do.")}
            ${paragraph(p, `<strong>Not you?</strong> ${steps}`)}`,
    }),
  };
}

/** One-time household setup link — proves control of the owner inbox. */
export function bootstrapSetupEmailTemplate({ toEmail, link, expiresAt, theme = "light" }) {
  const p = emailThemePalette(theme);
  const expiry = formatPacific(expiresAt, "2 hours");
  const what = "Choose your owner password, and your household is ready. The link works once.";
  const why = `Sent to ${toEmail} to set up a new household. Not you? Ignore this email.`;
  return {
    subject: "Create your Barakah household",
    text: emailText([what, `Finish setup:\n${link}`, `This link expires ${expiry}.`], { why }),
    html: emailShellHtml({
      theme: p.theme,
      icon: "setup",
      title: "Create your household",
      subtitle: "One last step to set it up.",
      why,
      bodyHtml: `${paragraph(p, what)}
            ${ctaButton(p, link, "Finish setup")}
            ${pasteLink(p, link)}
            ${smallPrint(p, `Expires ${escHtml(expiry)}.`)}
            ${insideRow(p)}`,
    }),
  };
}

/**
 * Tells whoever runs Barakah that someone asked for access on the public page. Those requests are answered in the
 * Admin console. Intentionally omits what the visitor typed (name, email, reason) so AI mail readers cannot be
 * prompt-injected; that is only shown in the console.
 */
export function accessRequestEmailTemplate({ when, reviewUrl, theme = "light" }) {
  const p = emailThemePalette(theme);
  const asked = oneLine(when) || "Just now";
  const what = "Someone asked for access on your Barakah website. To keep it private, who they are and why is only shown in the Admin console.";
  const where = "Sign in to the Admin console and open Requests. There you can send them a start link or dismiss the request.";
  const why = "Sent to you because you run Barakah.";
  return {
    subject: "Barakah Family Ledger: new access request",
    text: emailText([what, `Asked: ${asked}`, reviewUrl ? `Sign in to review:\n${reviewUrl}` : "", where], { why }),
    html: emailShellHtml({
      theme: p.theme,
      icon: "request",
      title: "Access request",
      subtitle: "Someone would like to use Barakah.",
      why,
      bodyHtml: `${paragraph(p, what)}
            ${factRows(p, [["Asked", asked]])}
            ${reviewUrl ? ctaButton(p, reviewUrl, "Sign in to review") : ""}
            ${smallPrint(p, where)}`,
    }),
  };
}

/** The link to a file shared with someone. It names the sender and never the file. */
export function shareEmailTemplate({ sender, link, expiresAt, hasPassword = false, theme = "light" }) {
  const p = emailThemePalette(theme);
  const who = oneLine(sender) || "Someone";
  const expiry = plainTime(expiresAt);
  const steps = `Open the link and enter this email address. We will send you a 6-digit code to show it is you.${hasPassword ? ` You also need the password ${who} gives you.` : ""}`;
  // Each person may open it only so many times, so this is the latest it can work, not a promise that it still does.
  const until = expiry ? `Open it before ${expiry}.` : "";
  const why = `Sent because ${who} shared a file with this address. If you do not know ${who}, do not open it.`;
  return {
    subject: `${who} shared a private file with you`,
    text: emailText([`${who} shared a private file with you through Barakah.`, steps, link, until], { why }),
    html: emailShellHtml({
      theme: p.theme,
      icon: "file",
      title: "A private file for you",
      subtitle: `Shared by ${who}`,
      why,
      bodyHtml: `${paragraph(p, escHtml(steps))}
            ${ctaButton(p, link, "Open the file")}
            ${pasteLink(p, link)}
            ${until ? smallPrint(p, escHtml(until)) : ""}`,
    }),
  };
}

export function shareCodeEmailTemplate({ code, sender, theme = "light" }) {
  const p = emailThemePalette(theme);
  const who = oneLine(sender) || "someone";
  const note = "It works once, for 10 minutes. Never share it with anyone.";
  const why = "Didn’t ask for this code? Ignore this email.";
  return {
    subject: `${code} is your Barakah code`,
    text: emailText([`${code} is your code to open the file ${who} shared with you.`, note], { why }),
    html: emailShellHtml({
      theme: p.theme,
      icon: "code",
      title: "Your code",
      subtitle: `To open the file ${who} shared with you.`,
      why,
      bodyHtml: `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:22px 0 0"><tr><td align="center" style="padding:18px;border:1px solid ${p.cardBorder};border-radius:16px;background:${p.footerBg};font-size:36px;font-weight:700;letter-spacing:.16em;color:${p.strong}">${escHtml(code)}</td></tr></table>
            ${paragraph(p, note)}`,
    }),
  };
}

const LIMITS = { question: "Questions", voice: "Voice questions" };

/** Tells whoever runs Barakah that someone used up one of the assistant's daily limits. */
export function assistantLimitEmailTemplate({ who, kind, max, freeAt, theme = "light" }) {
  const p = emailThemePalette(theme);
  const name = oneLine(who) || "Someone";
  const what = `${name} reached a daily limit of the assistant.`;
  const again = plainTime(freeAt);
  const facts = [["Person", name], ["Limit", `${LIMITS[kind] || "Assistant"}${Number(max) > 0 ? `, ${Number(max)} a day` : ""}`], ...(again ? [["Works again", again]] : [])];
  const how = "Nothing is broken, and the rest of Barakah works as usual. To allow more, open the household in the Admin console, then Features and limits.";
  const why = "Sent to you because you run Barakah. It comes once for each limit, not for every question after it.";
  const link = `${publicAppOrigin()}/console`;
  return {
    subject: "Barakah assistant: a daily limit was reached",
    text: emailText([what, facts.map(([key, value]) => `${key}: ${value}`).join("\n"), how, `Open the Admin console:\n${link}`], { why }),
    html: emailShellHtml({
      theme: p.theme,
      icon: "limit",
      title: "Daily limit reached",
      subtitle: what,
      why,
      bodyHtml: `${factRows(p, facts)}
            ${paragraph(p, how)}
            ${ctaButton(p, link, "Open the Admin console")}`,
    }),
  };
}

/** Someone asked the assistant for a person. What they wrote is private and sealed, so it is never in the email. */
export function chatRequestEmailTemplate({ who, at = Date.now(), theme = "light" }) {
  const p = emailThemePalette(theme);
  const name = oneLine(who) || "Someone";
  const what = `${name} asked the assistant for a person.`;
  const asked = plainTime(at);
  const how = "In the iPhone app, tap your profile button at the top, then Chats with you. On the website, open Manage household, then Chats with you. To keep it private, what they wrote is only shown there, to the owner of their household.";
  const why = "Sent to you because you run Barakah.";
  const link = `${publicAppOrigin()}/`;
  return {
    subject: "Barakah: someone would like to talk to you",
    text: emailText([what, `Asked: ${asked}`, how, `Open Barakah:\n${link}`], { why }),
    html: emailShellHtml({
      theme: p.theme,
      icon: "chat",
      title: "Someone wants to talk",
      subtitle: what,
      why,
      bodyHtml: `${factRows(p, [["Person", name], ["Asked", asked]])}
            ${paragraph(p, how)}
            ${ctaButton(p, link, "Open Barakah")}`,
    }),
  };
}

/** A change someone confirmed in the assistant was not saved. The reason can name their entries, so it stays in the app. */
export function changeNotSavedEmailTemplate({ who, at = Date.now(), theme = "light" }) {
  const p = emailThemePalette(theme);
  const name = oneLine(who) || "Someone";
  const what = `A change ${name} confirmed in the assistant could not be saved.`;
  const when = plainTime(at);
  const how = "Nothing in the ledger changed. The reason was shown to them, and they can try again. To keep it private, the change itself is not in this email.";
  const why = "Sent to you because you run Barakah.";
  const link = `${publicAppOrigin()}/console`;
  return {
    subject: "Barakah assistant: a change could not be saved",
    text: emailText([what, `When: ${when}`, how, `Open the Admin console:\n${link}`], { why }),
    html: emailShellHtml({
      theme: p.theme,
      icon: "unsaved",
      title: "Change not saved",
      subtitle: what,
      why,
      bodyHtml: `${factRows(p, [["Person", name], ["When", when]])}
            ${paragraph(p, how)}
            ${ctaButton(p, link, "Open the Admin console")}`,
    }),
  };
}

/**
 * The monthly reminder that the Barakah admin can still look, for access without an end. It says which part, never
 * what is in it. No button: like the passkey email, it tells people to open Barakah themselves.
 */
export function adminAccessEmailTemplate({ toName, toEmail, what, since, theme = "light" }) {
  const p = emailThemePalette(theme);
  const name = oneLine(toName) || "there";
  const part = what === "daily" ? "your Daily, without your private wallets" : "your household’s Family and Zakat";
  const said = "The Barakah admin can still look at what you shared, because you chose “Until I turn it off”.";
  const from = plainTime(since);
  const how = "Open Barakah yourself and press Stop on the banner at the top. It works at once.";
  const why = `Sent${toEmail ? ` to ${toEmail}` : ""} once a month while this is on.`;
  return {
    subject: "The Barakah admin can still see what you shared",
    text: emailText([
      `Hi ${name},`,
      said,
      `They can see: ${part}\nThey can change: Nothing\nOn since: ${from}`,
      "Still want this? There’s nothing to do.",
      `Want to stop it? ${how}`,
    ], { why }),
    html: emailShellHtml({
      theme: p.theme,
      icon: "family",
      title: "The Barakah admin can still look",
      subtitle: `Hi ${name}. ${said}`,
      why,
      bodyHtml: `${factRows(p, [["They can see", part], ["They can change", "Nothing"], ["On since", from]])}
            ${paragraph(p, "<strong>Still want this?</strong> There’s nothing to do.")}
            ${paragraph(p, `<strong>Want to stop it?</strong> ${how}`)}`,
    }),
  };
}
