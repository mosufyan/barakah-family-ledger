import {
  createPasswordReset,
  findMemberByEmail,
} from "../../lib/auth.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import {
  emailConfigured,
  normalizeEmailTheme,
  passwordResetEmailTemplate,
  publicAppOrigin,
  sendEmail,
} from "../../lib/email.js";
import { error, json, readJson, rateLimited } from "../../lib/http.js";
import { alertFailure } from "../../lib/observability.js";
import { padMinDuration, takeGlobalToken, takeToken } from "../../lib/rateLimit.js";
import { applyCookies } from "../../lib/responseHeaders.js";
import {
  turnstileConfigured,
  turnstileRequired,
  verifyTurnstileToken,
  visitorIp,
} from "../../lib/turnstile.js";
import { validateEmail } from "../../lib/validate.js";
import { wrapApi } from "../../lib/apiRoute.js";

const GENERIC =
  "If that email is registered, we sent a password reset link. Check your inbox.";

/**
 * Request a password reset email.
 * Always returns a generic success message to avoid account enumeration.
 */
async function postHandler(request) {
  const started = Date.now();
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;

    const body = await readJson(request);
    if (!body) return error(400, "Something went wrong sending that. Try again.");
    const emailCheck = validateEmail(body.email);
    if (!emailCheck.ok) return error(400, emailCheck.message);
    const email = emailCheck.email;

    // Require Turnstile before rate-limit / email work so bots cannot burn
    // Resend quota or reset tokens without a human check.
    if (turnstileRequired() && !turnstileConfigured()) {
      return error(503, "This isn't available yet. Ask the Barakah admin.");
    }
    if (turnstileConfigured()) {
      const bot = await verifyTurnstileToken(body.turnstileToken, {
        remoteIp: visitorIp(request),
      });
      if (!bot.ok) {
        return error(403, bot.message);
      }
    }

    const globalLimit = await takeGlobalToken({
      label: "forgot-email",
      max: 8,
      windowMs: 15 * 60 * 1000,
      extra: email,
    });
    if (!globalLimit.ok) {
      return rateLimited(globalLimit.retryAfterSec);
    }
    const limit = await takeToken(request, {
      label: "forgot",
      max: 5,
      windowMs: 15 * 60 * 1000,
      extra: email,
    });
    if (limit.setCookie) rlCookie = limit.setCookie;
    if (!limit.ok) {
      return applyCookies(
        rateLimited(limit.retryAfterSec),
        rlCookie
      );
    }

    if (!emailConfigured()) {
      return applyCookies(
        error(503, "This isn't available yet. Ask the Barakah admin."),
        rlCookie
      );
    }

    const member = await findMemberByEmail(email);
    if (member) {
      const reset = await createPasswordReset(member.id);
      const link = `${publicAppOrigin(request)}/#reset=${encodeURIComponent(reset.token)}`;
      const template = passwordResetEmailTemplate({
        toName: member.name || email.split("@")[0],
        toEmail: email,
        link,
        expiresAt: reset.expiresAt,
        theme: normalizeEmailTheme(body.theme),
      });
      // Do not await SMTP — missing accounts must not be faster than real sends.
      void sendEmail({ to: email, ...template }).catch((err) => {
        void alertFailure({
          message: "Password reset email failed",
          detail: String(err?.message || err).slice(0, 500),
        });
      });
    }

    await padMinDuration(started, 350);
    return applyCookies(json({ ok: true, message: GENERIC }), rlCookie);
  } catch {
    return applyCookies(error(500, "Could not start password reset"), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/auth/forgot-password" });
