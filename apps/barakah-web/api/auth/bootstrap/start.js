import { countMembers } from "../../../lib/auth.js";
import {
  BOOTSTRAP_START_GLOBAL,
  BOOTSTRAP_START_VISITOR,
  bootstrapOwnerEmail,
  createBootstrapToken,
  hasRecentOpenBootstrapToken,
} from "../../../lib/bootstrapGate.js";
import {
  bootstrapSetupEmailTemplate,
  emailConfigured,
  normalizeEmailTheme,
  publicAppOrigin,
  sendEmail,
} from "../../../lib/email.js";
import { rejectCrossOrigin } from "../../../lib/csrf.js";
import { error, json, readJson, rateLimited } from "../../../lib/http.js";
import { alertFailure, logEvent } from "../../../lib/observability.js";
import {
  padMinDuration,
  takeGlobalToken,
  takeToken,
} from "../../../lib/rateLimit.js";
import { applyCookies } from "../../../lib/responseHeaders.js";
import {
  turnstileConfigured,
  turnstileRequired,
  verifyTurnstileToken,
  visitorIp,
} from "../../../lib/turnstile.js";
import { wrapApi } from "../../../lib/apiRoute.js";

/**
 * Public: request a one-time bootstrap link emailed to the configured owner address.
 * Always returns a generic success message (no enumeration).
 * Hardened with Turnstile (when configured), per-visitor + global rate limits,
 * rate-limit cookies, and a cooldown that skips re-sending while a recent
 * unused token is still open.
 */
async function postHandler(request) {
  const started = Date.now();
  let rlCookie = "";
  const generic = {
    ok: true,
    message:
      "If household setup is available, we emailed a one-time link to the owner address on file.",
  };

  const finish = async (response) => {
    await padMinDuration(started, 350);
    return applyCookies(response, rlCookie);
  };

  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;

    const body = (await readJson(request)) || {};

    // Bot check before rate-limit buckets so failed checks do not burn the
    // household-setup email budget.
    if (turnstileRequired() && !turnstileConfigured()) {
      return finish(error(503, "This isn't available yet. Ask the Barakah admin."));
    }
    if (turnstileConfigured()) {
      const bot = await verifyTurnstileToken(body.turnstileToken, {
        remoteIp: visitorIp(request),
      });
      if (!bot.ok) {
        return finish(error(403, bot.message));
      }
    }

    // Per-IP / anon cookie cap, plus a global cap so rotating IPs cannot
    // multiply email send volume.
    const globalLimit = await takeGlobalToken({
      label: "auth-bootstrap-start",
      max: BOOTSTRAP_START_GLOBAL.max,
      windowMs: BOOTSTRAP_START_GLOBAL.windowMs,
    });
    if (!globalLimit.ok) {
      return finish(
        rateLimited(globalLimit.retryAfterSec)
      );
    }
    const limit = await takeToken(request, {
      label: "auth-bootstrap-start",
      max: BOOTSTRAP_START_VISITOR.max,
      windowMs: BOOTSTRAP_START_VISITOR.windowMs,
    });
    if (limit.setCookie) rlCookie = limit.setCookie;
    if (!limit.ok) {
      return finish(
        rateLimited(limit.retryAfterSec)
      );
    }

    const theme = normalizeEmailTheme(body.theme);

    const allowed = bootstrapOwnerEmail();
    if (!allowed || (await countMembers()) > 0 || !emailConfigured()) {
      return finish(json(generic));
    }

    // Cooldown: do not mint / send again while a recent unused token exists.
    if (await hasRecentOpenBootstrapToken(allowed)) {
      logEvent("info", "bootstrap_email_cooldown", { detail: "skipped_resend" });
      return finish(json(generic));
    }

    const issued = await createBootstrapToken(allowed);
    const origin = publicAppOrigin(request);
    // Hash fragment keeps the one-time token out of query strings / referrer logs.
    const link = `${origin}/#bootstrap=${encodeURIComponent(issued.token)}`;
    const template = bootstrapSetupEmailTemplate({
      toEmail: allowed,
      link,
      expiresAt: issued.expiresAt,
      theme,
    });

    try {
      const mail = await sendEmail({
        to: allowed,
        ...template,
        appOrigin: origin,
      });
      if (mail?.skipped) {
        logEvent("warn", "bootstrap_email_skipped", {
          detail: String(mail?.reason || "unknown"),
        });
      }
    } catch (err) {
      void alertFailure({
        message: "Bootstrap setup email failed",
        detail: String(err?.message || err).slice(0, 500),
      });
    }

    return finish(json(generic));
  } catch (err) {
    logEvent("error", "bootstrap_start_failed", {
      detail: String(err?.message || err).slice(0, 500),
    });
    return finish(json(generic));
  }
}

export const POST = wrapApi(postHandler, { route: "/api/auth/bootstrap/start" });
