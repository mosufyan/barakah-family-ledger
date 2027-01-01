import {
  createInvite, whenFull,
  requireMember,
} from "../lib/auth.js";
import { household, sql } from "../lib/db.js";
import {
  emailConfigured,
  INVITE_EMAIL_FAILED,
  INVITE_EMAIL_OFF,
  inviteEmailTemplate,
  normalizeEmailTheme,
  publicAppOrigin,
  sendEmail,
} from "../lib/email.js";
import { rejectCrossOrigin } from "../lib/csrf.js";
import { error, json, readJson, rateLimited } from "../lib/http.js";
import { alertFailure, logEvent } from "../lib/observability.js";
import { takeToken } from "../lib/rateLimit.js";
import { applyCookies } from "../lib/responseHeaders.js";
import { columns, emailHasAccount, withDetails, withoutEmails } from "../lib/personal.js";
import { validateEmail, validateName } from "../lib/validate.js";
import { wrapApi } from "../lib/apiRoute.js";
import { GIVEN_ROLES, givenRole } from "../src/roles.js";

async function getHandler(request) {
  try {
    const auth = await requireMember(request, { roles: ["owner"] });
    if (auth.error) return error(auth.error.status, auth.error.message);
    const rows = await sql(
      `select role, expires_at, accepted_at, revoked_at, created_at, ${columns("invite")}
       from household_invites
       where household_id = $1
       order by created_at desc
       limit 50`,
      [household()]
    );
    return json({
      ok: true,
      invites: rows.map((row) => withDetails("invite", row)).map((r) => ({
        id: r.id,
        email: r.email,
        role: r.role,
        name: r.name || "",
        expiresAt: r.expires_at,
        acceptedAt: r.accepted_at,
        revokedAt: r.revoked_at,
        createdAt: r.created_at,
        status: r.revoked_at
          ? "revoked"
          : r.accepted_at
            ? "accepted"
            : new Date(r.expires_at) < new Date()
              ? "expired"
              : "pending",
      })),
    });
  } catch {
    return error(500, "Could not list invites");
  }
}

async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request, { roles: ["owner"] });
    if (auth.error) return error(auth.error.status, auth.error.message);
    const limit = await takeToken(request, {
      label: "invites-create",
      max: 20,
      windowMs: 60 * 60 * 1000,
      extra: auth.member.id,
    });
    if (limit.setCookie) rlCookie = limit.setCookie;
    if (!limit.ok) {
      return applyCookies(
        rateLimited(limit.retryAfterSec),
        rlCookie
      );
    }
    const body = await readJson(request);
    if (!body) return applyCookies(error(400, "Something went wrong sending that. Try again."), rlCookie);
    const emailCheck = validateEmail(body.email);
    if (!emailCheck.ok) return applyCookies(error(400, emailCheck.message), rlCookie);
    const email = emailCheck.email;
    const role = body.role === undefined ? GIVEN_ROLES[0] : givenRole(body.role);
    if (!role) return applyCookies(error(400, "Choose Contributor, Editor or Viewer"), rlCookie);
    const nameCheck = validateName(body.name);
    if (!nameCheck.ok) return applyCookies(error(400, nameCheck.message), rlCookie);
    const name = nameCheck.name;

    if (await emailHasAccount(email)) {
      return applyCookies(error(409, "That email already has an account. Ask them to sign in, or use another email."), rlCookie);
    }
    // createInvite replaces any open invite for this email.

    // Always create the invite first — email is best-effort so a transport
    // outage never blocks household access.
    const invite = await createInvite({
      email,
      role,
      name,
      invitedBy: auth.member.id,
    }).catch(whenFull);
    if (invite.full) return applyCookies(error(409, invite.full), rlCookie);

    const origin = publicAppOrigin(request);
    const link = `${origin}/#invite=${encodeURIComponent(invite.token)}`;
    const invitePayload = {
      id: invite.id,
      email: invite.email,
      role: invite.role,
      name: invite.name,
      expiresAt: invite.expiresAt,
      link,
    };

    if (!emailConfigured()) {
      return applyCookies(
        json(
          {
            ok: true,
            emailed: false,
            warning:
              INVITE_EMAIL_OFF,
            invite: invitePayload,
          },
          201
        ),
        rlCookie
      );
    }

    try {
      const template = inviteEmailTemplate({
        toName: name || email.split("@")[0],
        toEmail: email,
        role,
        link,
        invitedByName: auth.member.name || auth.member.email,
        expiresAt: invite.expiresAt,
        theme: normalizeEmailTheme(body.theme),
      });
      const mail = await sendEmail({
        to: email,
        ...template,
        appOrigin: origin,
        formFields: {
          type: "Barakah invite",
          invitee_email: email,
          invitee_name: name || email.split("@")[0],
          role,
          invited_by: auth.member.name || auth.member.email,
          join_link: link,
          message: template.text,
        },
      });
      if (mail?.skipped) {
        throw new Error(
          "Email was skipped: no email service is set up"
        );
      }
    } catch (err) {
      // Email failed — return the join link so the owner can share it manually.
      // Never echo the raw token field separately.
      const detail = String(err?.message || "").trim();
      void alertFailure({
        message: "Invite email failed",
        detail: (detail || String(err)).slice(0, 500),
      });
      return applyCookies(
        json(
          {
            ok: true,
            emailed: false,
            warning: INVITE_EMAIL_FAILED,
            invite: invitePayload,
          },
          201
        ),
        rlCookie
      );
    }

    return applyCookies(
      json(
        {
          ok: true,
          emailed: true,
          invite: {
            id: invite.id,
            email: invite.email,
            role: invite.role,
            name: invite.name,
            expiresAt: invite.expiresAt,
          },
        },
        201
      ),
      rlCookie
    );
  } catch (err) {
    logEvent("error", "invite_create_failed", {
      detail: withoutEmails(String(err?.message || err).slice(0, 500)),
    });
    const detail = String(err?.message || "").trim();
    if (/already|duplicate|unique/i.test(detail)) {
      return applyCookies(error(409, "An invite for that email already exists"), rlCookie);
    }
    return applyCookies(error(500, "Could not create invite"), rlCookie);
  }
}

async function deleteHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request, { roles: ["owner"] });
    if (auth.error) return error(auth.error.status, auth.error.message);
    const limit = await takeToken(request, {
      label: "invites-delete",
      max: 40,
      windowMs: 60 * 60 * 1000,
      extra: auth.member.id,
    });
    if (limit.setCookie) rlCookie = limit.setCookie;
    if (!limit.ok) {
      return applyCookies(
        rateLimited(limit.retryAfterSec),
        rlCookie
      );
    }
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    if (!id) return applyCookies(error(400, "Something went wrong sending that. Try again."), rlCookie);
    const hard = url.searchParams.get("hard") === "1";
    const notFound = () => applyCookies(error(404, "That invite was not found"), rlCookie);
    if (hard) {
      const gone = await sql(`delete from household_invites where household_id = $2 and id = $1 returning id`, [id, household()]);
      return gone.length ? applyCookies(json({ ok: true, deleted: true }), rlCookie) : notFound();
    }
    const [found] = await sql(`select accepted_at from household_invites where household_id = $2 and id = $1`, [id, household()]);
    if (!found) return notFound();
    // One already used stays as it was: revoking it now would change nothing.
    await sql(
      `update household_invites set revoked_at = coalesce(revoked_at, now())
       where household_id = $2 and id = $1 and accepted_at is null`,
      [id, household()]
    );
    return applyCookies(json({ ok: true, revoked: true }), rlCookie);
  } catch {
    return applyCookies(error(500, "Could not withdraw the invite. Try again."), rlCookie);
  }
}

export const GET = wrapApi(getHandler, { route: "/api/invites" });
export const POST = wrapApi(postHandler, { route: "/api/invites" });
export const DELETE = wrapApi(deleteHandler, { route: "/api/invites" });
