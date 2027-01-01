import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * Who may call each route, by method. Every file under api/ must be here: a test fails
 * when a new route is added without saying who may call it.
 *
 *   public  anyone, signed in or not (sign-in, sign-out, links, health)
 *   member  anyone signed in to a household: owner, editor or viewer
 *   write   the household's owner or an editor
 *   owner   the household's owner only
 *   founder the first household's owner, to become the Barakah admin
 *   app     the Barakah admin, signed in to the console (a household sign-in never counts)
 */
export const ROUTES = {
  "api/access-request.js": { GET: "owner", POST: "public" },
  "api/access-request/challenge.js": { POST: "public" },
  "api/access-request/review.js": { POST: "owner" },
  "api/activity.js": { GET: "member" },
  "api/assistant/ask.js": { POST: "member" },
  "api/assistant/draft.js": { POST: "member" },
  "api/assistant/draft/cancel.js": { POST: "member" },
  "api/assistant/draft/confirm.js": { POST: "member" },
  "api/assistant/live/escalate.js": { POST: "member" },
  "api/assistant/live/session.js": { GET: "member", POST: "member" },
  "api/assistant/status.js": { GET: "member" },
  "api/assistant/voice/realtime-log.js": { POST: "member" },
  "api/assistant/voice/realtime-session.js": { POST: "member" },
  "api/assistant/voice/realtime-tool.js": { POST: "member" },
  "api/assistant/voice/turn.js": { POST: "member" },
  "api/auth/apple/callback.js": { GET: "public", POST: "public" },
  "api/auth/apple/start.js": { GET: "public" },
  "api/auth/avatar.js": { POST: "member", DELETE: "member" },
  "api/auth/bootstrap.js": { GET: "public", POST: "public" },
  "api/auth/bootstrap/start.js": { POST: "public" },
  "api/auth/change-password.js": { POST: "member" },
  "api/auth/confirm.js": { POST: "member" },
  "api/auth/forgot-password.js": { POST: "public" },
  "api/auth/google/callback.js": { GET: "public" },
  "api/auth/google/start.js": { GET: "public" },
  "api/auth/login.js": { POST: "public" },
  "api/auth/logout-all.js": { POST: "member" },
  "api/auth/logout.js": { POST: "public" },
  "api/auth/me.js": { GET: "public" },
  "api/auth/mfa/disable.js": { POST: "member" },
  "api/auth/mfa/enable.js": { POST: "member" },
  "api/auth/mfa/recovery-codes.js": { POST: "member" },
  "api/auth/mfa/setup.js": { POST: "member" },
  "api/auth/mfa/verify.js": { POST: "public" },
  "api/auth/passkeys.js": { GET: "member", PUT: "member", DELETE: "member" },
  "api/auth/passkeys/add.js": { POST: "member" },
  "api/auth/passkeys/app-page.js": { POST: "public" },
  "api/auth/passkeys/save.js": { POST: "member" },
  "api/auth/passkeys/sign-in-options.js": { POST: "public" },
  "api/auth/passkeys/sign-in.js": { POST: "public" },
  "api/auth/providers.js": { GET: "public" },
  "api/auth/register.js": { POST: "public" },
  "api/auth/reset-password.js": { POST: "public" },
  "api/console/ask.js": { POST: "app" },
  "api/console/assistant.js": { GET: "app", PUT: "app", POST: "app" },
  "api/console/authenticator.js": { GET: "app", POST: "app" },
  "api/console/become.js": { GET: "owner", POST: "founder" },
  "api/console/health.js": { GET: "app", POST: "app" },
  "api/console/household.js": { GET: "app", POST: "app" },
  "api/console/households.js": { GET: "app" },
  "api/console/log.js": { GET: "app" },
  "api/console/login.js": { POST: "public" },
  "api/console/logout.js": { POST: "public" },
  "api/console/me.js": { GET: "app" },
  "api/console/money.js": { GET: "app" },
  "api/console/access.js": { GET: "app", POST: "app" },
  "api/console/family.js": { GET: "app", POST: "app" },
  "api/console/daily.js": { GET: "app", POST: "app" },
  "api/console/requests.js": { GET: "app", POST: "app" },
  "api/console/starts.js": { GET: "app", POST: "app", DELETE: "app" },
  "api/console/totals.js": { GET: "app" },
  "api/daily.js": { GET: "member", PUT: "member", POST: "member" },
  // Family, unless the request says Daily: then each person's own (tests/grantTimes.test.js).
  "api/grant.js": { GET: "member", POST: "owner", DELETE: "owner" },
  "api/handover.js": { GET: "member", DELETE: "owner" },
  "api/health.js": { GET: "public" },
  "api/invite.js": { POST: "public" },
  "api/invites.js": { GET: "owner", POST: "owner", DELETE: "owner" },
  "api/ledger.js": { GET: "member", PUT: "write" },
  "api/members.js": { GET: "member", POST: "owner", DELETE: "owner" },
  "api/owner/assistant/close.js": { POST: "owner" },
  "api/owner/assistant/delete.js": { POST: "owner" },
  "api/owner/assistant/policy.js": { GET: "owner", PUT: "owner" },
  "api/owner/assistant/reply.js": { POST: "owner" },
  "api/owner/assistant/sessions.js": { GET: "owner" },
  "api/owner/recovery.js": { GET: "owner", POST: "owner" },
  "api/owner/sign-ins.js": { GET: "owner" },
  "api/push.js": { GET: "member", POST: "member" },
  "api/rates.js": { GET: "member" },
  "api/receipts.js": { GET: "member", POST: "member" },
  "api/session.js": { GET: "public" },
  "api/share.js": { POST: "public" },
  "api/shares.js": { GET: "owner", POST: "owner" },
  "api/smart-answers.js": { GET: "member", PUT: "member" },
  "api/start.js": { GET: "public", POST: "public" },
  "api/uptime.js": { GET: "public" },
};

export const METHODS = ["GET", "POST", "PUT", "DELETE", "PATCH"];

const root = join(import.meta.dirname, "..", "..");

/** Every route file under api/, as "api/…/name.js". */
export function routeFiles(dir = join(root, "api")) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? routeFiles(path) : name.endsWith(".js") ? [relative(root, path)] : [];
  }).sort();
}

/** [{ file, path, method, who, handler }] for every exported handler. */
export async function everyHandler() {
  const out = [];
  for (const file of routeFiles()) {
    const mod = await import(join(root, file));
    for (const method of METHODS) {
      if (typeof mod[method] !== "function") continue;
      out.push({ file, path: `/${file.replace(/\.js$/, "")}`, method, who: ROUTES[file]?.[method], handler: mod[method] });
    }
  }
  return out;
}

/** Words that must never reach a person: code, the database, stack traces. */
export const INTERNALS =
  /TypeError|ReferenceError|SyntaxError|RangeError|Cannot read|Cannot destructure|is not a function|is not defined|undefined|\bnull\b|\[object|stack|\bat\s+\S+\s*\(|\.js:\d|node_modules|relation\s|column\s|constraint|pglite|postgres|ECONN|violates|duplicate key|JSON\.parse|Unexpected token/i;
