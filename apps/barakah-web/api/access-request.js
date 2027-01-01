import { newId, normalizeEmail, requireMember } from "../lib/auth.js";
import { validateEmail } from "../lib/validate.js";
import { household, sql, withTransaction } from "../lib/db.js";
import { emailHasAccount, emailMatch, hasOpenInvite, seal, withDetails } from "../lib/personal.js";
import {
  accessRequestEmailTemplate,
  normalizeEmailTheme,
  publicAppOrigin,
  sendOwnerEmail,
} from "../lib/email.js";
import {
  assertSameOrigin,
  clearAccessCsrfCookie,
  consumeAccessChallenge,
} from "../lib/formChallenge.js";
import { error, json, readJson, rateLimited } from "../lib/http.js";
import { alertFailure, logEvent } from "../lib/observability.js";
import { padMinDuration, takeGlobalToken, takeToken } from "../lib/rateLimit.js";
import { applyCookies } from "../lib/responseHeaders.js";
import {
  turnstileConfigured,
  turnstileRequired,
  verifyTurnstileToken,
  visitorIp,
} from "../lib/turnstile.js";
import { alertAccessRequest } from "../lib/pushEvents.js";
import { wrapApi } from "../lib/apiRoute.js";

/**
 * Paid owner-notification caps. Per-visitor limits stay in place; these stop
 * rotating IPs from each sending another transactional email. When a cap is
 * hit the request is still saved for in-app review and the visitor is not
 * rejected, so the cap is not an app-wide denial of service.
 */
export const ACCESS_REQUEST_LIMITS = {
  perVisitorPerHour: 3,
  perEmailPerDay: 6,
  mailPerHour: 6,
  mailPerDay: 20,
};

/** Notify only the first time a request is stored, and only under the mail caps. */
export function shouldSendAccessRequestMail({ isNew, hourlyOk, dailyOk }) {
  return Boolean(isNew && hourlyOk && dailyOk);
}

/** Owner: list pending access requests (approve/deny in the signed-in app). */
async function getHandler(request) {
  try {
    const auth = await requireMember(request, { roles: ["owner"] });
    if (auth.error) return error(auth.error.status, auth.error.message);
    const rows = (await sql(
      `select * from access_requests
       where household_id = $1 and status = 'pending'
       order by created_at desc
       limit 50`,
      [household()]
    )).map((row) => withDetails("request", row));
    return json({
      ok: true,
      requests: rows.map((r) => ({
        id: r.id,
        firstName: r.first_name,
        lastName: r.last_name,
        email: normalizeEmail(r.email),
        reason: r.reason,
        status: r.status,
        createdAt: r.created_at,
      })),
    });
  } catch {
    return error(500, "Could not list access requests");
  }
}

/** Public: visitor submits an access request. Owner is notified to sign in and review. */
async function postHandler(request) {
  const started = Date.now();
  let rlCookie = "";
  try {
    const originCheck = assertSameOrigin(request);
    if (!originCheck.ok) return error(403, originCheck.message);

    const body = await readJson(request);
    if (!body) return error(400, "Something went wrong sending that. Try again.");

    const finishOk = async () => {
      // Equalize success latency; mail is sent after response (no SMTP timing leak).
      await padMinDuration(started, 350);
      return applyCookies(
        json({
          ok: true,
          saved: true,
          // Never expose mail/member/invite outcome — identical for all paths.
          message: "Request sent. The owner will review it shortly.",
        }),
        rlCookie,
        clearAccessCsrfCookie()
      );
    };

    // Honeypot — bots fill hidden fields; humans leave them empty.
    if (String(body.website || body.company || "").trim()) {
      return finishOk();
    }

    const firstName = String(body.firstName || "").trim();
    const lastName = String(body.lastName || "").trim();
    const emailCheck = validateEmail(body.email);
    const email = emailCheck.ok ? emailCheck.email : normalizeEmail(body.email);
    const reason = String(body.reason || "").trim();
    if (!firstName || firstName.length > 80) return error(400, "Enter your first name");
    if (!lastName || lastName.length > 80) return error(400, "Enter your last name");
    if (!emailCheck.ok) return error(400, "Enter a valid email");
    if (!reason || reason.length < 10) {
      return error(400, "Please share why you need access (at least 10 characters)");
    }
    if (reason.length > 1000) return error(400, "Reason is too long");

    // Per visitor (IP or anonymous id cookie) + per email.
    // No app-wide row-count burst — that DoS'd every visitor after ~8/hour.
    const ipLimit = await takeToken(request, {
      label: "access-request-ip",
      max: ACCESS_REQUEST_LIMITS.perVisitorPerHour,
      windowMs: 60 * 60 * 1000,
    });
    if (ipLimit.setCookie) rlCookie = ipLimit.setCookie;
    if (!ipLimit.ok) {
      await padMinDuration(started, 200);
      return applyCookies(
        rateLimited(ipLimit.retryAfterSec),
        rlCookie
      );
    }
    const emailLimit = await takeToken(request, {
      label: "access-request-email",
      max: ACCESS_REQUEST_LIMITS.perEmailPerDay,
      windowMs: 24 * 60 * 60 * 1000,
      extra: email,
    });
    if (emailLimit.setCookie) rlCookie = emailLimit.setCookie || rlCookie;
    if (!emailLimit.ok) {
      await padMinDuration(started, 200);
      return applyCookies(
        rateLimited(emailLimit.retryAfterSec),
        rlCookie
      );
    }

    if (turnstileRequired() && !turnstileConfigured()) {
      await padMinDuration(started, 200);
      return applyCookies(
        error(503, "This isn't available yet. Ask the Barakah admin."),
        rlCookie
      );
    }

    if (turnstileConfigured()) {
      const bot = await verifyTurnstileToken(body.turnstileToken, {
        remoteIp: visitorIp(request),
      });
      if (!bot.ok) {
        await padMinDuration(started, 200);
        return applyCookies(error(403, bot.message), rlCookie);
      }
      // Still consume CSRF challenge (issued without a math answer when Turnstile is on).
      const challenge = await consumeAccessChallenge(request, {
        challengeId: body.challengeId,
        csrfHeader: request.headers.get("x-fl-csrf"),
        answer: body.challengeAnswer || "turnstile",
        allowTurnstilePass: true,
      });
      if (!challenge.ok) {
        await padMinDuration(started, 200);
        return applyCookies(error(403, challenge.message), rlCookie);
      }
    } else {
      const challenge = await consumeAccessChallenge(request, {
        challengeId: body.challengeId,
        csrfHeader: request.headers.get("x-fl-csrf"),
        answer: body.challengeAnswer,
      });
      if (!challenge.ok) {
        await padMinDuration(started, 200);
        return applyCookies(error(403, challenge.message), rlCookie);
      }
    }

    // Same membership/invite lookups on every successful challenge path.
    // An account or an open invite in any household: the answer looks the same either way.
    const [existingMember, openInvite] = await Promise.all([emailHasAccount(email), hasOpenInvite(email)]);

    if (existingMember || openInvite) {
      return finishOk();
    }

    const same = await emailMatch("request", "access_requests", email, 1);
    const pending = await sql(
      `select id from access_requests
       where household_id is null and ${same.where} and status = 'pending'
       order by created_at desc
       limit 1`,
      same.params
    );
    // Asking again takes the place of the request still waiting, under the same id, so no older
    // readable copy of it is left behind.
    const id = pending[0]?.id || newId();
    const sealed = await seal("request", { id }, { first_name: firstName, last_name: lastName, email, reason });
    await withTransaction(async (query) => {
      const gone = await query(`delete from access_requests where id = $1 and household_id is null and status = 'pending' returning id`, [id]);
      // Answered this very moment: the answer stands, and nothing new is stored.
      if (pending.length && !gone.length) return;
      await query(
        `insert into access_requests
          (id, personal, email_index, status, approve_token_hash, approve_expires_at, household_id)
         values ($1, $2, $3, 'pending', null, null, null)`,
        [id, sealed.personal, sealed.index]
      );
    });

    const isNew = pending.length === 0;
    const hourlyMail = isNew
      ? await takeGlobalToken({
          label: "access-request-mail-hour",
          max: ACCESS_REQUEST_LIMITS.mailPerHour,
          windowMs: 60 * 60 * 1000,
        })
      : { ok: false };
    const dailyMail =
      isNew && hourlyMail.ok
        ? await takeGlobalToken({
            label: "access-request-mail-day",
            max: ACCESS_REQUEST_LIMITS.mailPerDay,
            windowMs: 24 * 60 * 60 * 1000,
          })
        : { ok: false };

    // Same volume caps as the email; not awaited, so timing reveals nothing.
    if (isNew && hourlyMail.ok && dailyMail.ok) void alertAccessRequest();

    if (shouldSendAccessRequestMail({ isNew, hourlyOk: hourlyMail.ok, dailyOk: dailyMail.ok })) {
      const origin = publicAppOrigin(request);
      // Requests from the public page belong to no household: only the Admin console shows them.
      const reviewUrl = `${origin}/console`;
      const when = new Date().toLocaleString("en-US", {
        dateStyle: "full",
        timeStyle: "short",
        timeZone: "America/Los_Angeles",
      });
      // Do not put free-text reasons in email — prompt-injection risk for AI mail readers.
      const template = accessRequestEmailTemplate({
        when,
        reviewUrl,
        theme: normalizeEmailTheme(body.theme),
      });

      // Fire-and-forget notify so SMTP latency cannot distinguish new vs known emails.
      void sendOwnerEmail({
        ...template,
        appOrigin: origin,
        formFields: {
          type: "Barakah access request",
          submitted: when,
          review_url: reviewUrl,
          message: template.text,
        },
      })
        .then((mail) => {
          if (!mail?.ok || mail?.skipped) {
            logEvent("warn", "access_request_notify_skipped", {
              detail: String(mail?.reason || "unknown"),
            });
          }
        })
        .catch((err) => {
          void alertFailure({
            message: "Access-request notify failed",
            detail: String(err?.message || err).slice(0, 500),
          });
        });
    } else if (isNew) {
      logEvent("warn", "access_request_notify_skipped", { detail: "mail_volume_cap" });
    }

    return finishOk();
  } catch {
    await padMinDuration(started, 200);
    return applyCookies(error(500, "Could not submit request"), rlCookie);
  }
}

export const GET = wrapApi(getHandler, { route: "/api/access-request" });
export const POST = wrapApi(postHandler, { route: "/api/access-request" });
