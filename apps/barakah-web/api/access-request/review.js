import { createInvite, whenFull, normalizeEmail, requireMember } from "../../lib/auth.js";
import { household, sql } from "../../lib/db.js";
import {
  emailConfigured,
  INVITE_EMAIL_FAILED,
  INVITE_EMAIL_OFF,
  inviteEmailTemplate,
  normalizeEmailTheme,
  publicAppOrigin,
  sendEmail,
} from "../../lib/email.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { error, json, readJson, rateLimited } from "../../lib/http.js";
import { alertFailure } from "../../lib/observability.js";
import { emailHasAccount, withDetails } from "../../lib/personal.js";
import { takeToken } from "../../lib/rateLimit.js";
import { applyCookies } from "../../lib/responseHeaders.js";
import { wrapApi } from "../../lib/apiRoute.js";
import { GIVEN_ROLES, givenRole } from "../../src/roles.js";

/**
 * Approve or deny an access request. Owner session required — no email magic tokens.
 * Body: { id, action: "approve"|"deny", role?: "contributor"|"editor"|"viewer" }
 */
async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request, { roles: ["owner"] });
    if (auth.error) return applyCookies(error(auth.error.status, auth.error.message), rlCookie);
    const limit = await takeToken(request, {
      label: "access-review",
      max: 30,
      windowMs: 60 * 60 * 1000,
      extra: auth.member.id,
    });
    if (limit.setCookie) rlCookie = limit.setCookie;
    if (!limit.ok) {
      return applyCookies(rateLimited(limit.retryAfterSec), rlCookie);
    }

    const body = await readJson(request);
    if (!body) return applyCookies(error(400, "Something went wrong sending that. Try again."), rlCookie);
    const id = String(body.id || "").trim();
    const action = String(body.action || "").trim();
    const role = body.role === undefined ? GIVEN_ROLES[0] : givenRole(body.role);
    if (!role) return applyCookies(error(400, "Choose Contributor, Editor or Viewer"), rlCookie);
    if (!id) return applyCookies(error(400, "Something went wrong sending that. Try again."), rlCookie);
    if (action !== "approve" && action !== "deny") {
      return applyCookies(error(400, "Choose approve or deny"), rlCookie);
    }

    // Claim the pending row first so two owner tabs cannot both approve it.
    const claimed = await sql(
      action === "deny"
        ? `update access_requests
           set status = 'dismissed',
               reviewed_at = now(),
               approve_token_hash = null,
               approve_expires_at = null
           where household_id = $2 and id = $1 and status = 'pending'
           returning *`
        : `update access_requests
           set status = 'invited',
               reviewed_at = now(),
               approve_token_hash = null,
               approve_expires_at = null
           where household_id = $2 and id = $1 and status = 'pending'
           returning *`,
      [id, household()]
    );
    const row = withDetails("request", claimed[0] || null);
    if (!row) return applyCookies(error(404, "Access request not found or already reviewed"), rlCookie);

    if (action === "deny") {
      return applyCookies(json({ ok: true, action: "deny", message: "Request denied." }), rlCookie);
    }

    const email = normalizeEmail(row.email);
    if (await emailHasAccount(email)) {
      return error(409, "That email already has access. Ask them to sign in.");
    }
    // createInvite replaces any open invite for this email.

    const name = `${row.first_name || ""} ${row.last_name || ""}`.trim();
    const invite = await createInvite({
      email,
      role,
      name,
      invitedBy: auth.member.id,
    }).catch(whenFull);
    if (invite.full) return error(409, invite.full);

    const origin = publicAppOrigin(request);
    const link = `${origin}/#invite=${encodeURIComponent(invite.token)}`;

    let emailed = false;
    let warning = "";
    if (!emailConfigured()) {
      warning =
        INVITE_EMAIL_OFF;
    } else {
      const template = inviteEmailTemplate({
        toName: name || email.split("@")[0],
        toEmail: email,
        role,
        link,
        invitedByName: auth.member.name || auth.member.email,
        expiresAt: invite.expiresAt,
        theme: normalizeEmailTheme(body.theme),
      });
      try {
        const mail = await sendEmail({
          to: email,
          ...template,
          appOrigin: origin,
          formFields: {
            type: "Barakah invite",
            invitee_email: email,
            invitee_name: name || email.split("@")[0],
            role,
            join_link: link,
            message: template.text,
          },
        });
        if (mail?.skipped) {
          throw new Error(
            "Email was skipped: no email service is set up"
          );
        }
        emailed = true;
      } catch (err) {
        const detail = String(err?.message || "").trim();
        void alertFailure({
          message: "Approve invite email failed",
          detail: (detail || String(err)).slice(0, 500),
        });
        warning = INVITE_EMAIL_FAILED;
      }
    }

    return applyCookies(json({
      ok: true,
      action: "approve",
      emailed,
      warning: warning || undefined,
      invite: {
        email,
        role,
        link: emailed ? undefined : link,
        expiresAt: invite.expiresAt,
      },
      message: emailed
        ? `Approved. Invite email sent to ${email}.`
        : `Approved. Invite created — copy the link if email did not send.`,
    }), rlCookie);
  } catch {
    return applyCookies(error(500, "Could not review access request"), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/access-request/review" });
