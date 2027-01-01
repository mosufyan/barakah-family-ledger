import {
  createInvite, whenFull,
  destroyAllSessionsForMember,
  normalizeEmail,
} from "../auth.js";
import { dropWorthOnLeaving } from "../dailySync.js";
import { household, sql } from "../db.js";
import { emailHasAccount, withDetails } from "../personal.js";
import {
  emailConfigured,
  INVITE_EMAIL_FAILED,
  INVITE_EMAIL_OFF,
  inviteEmailTemplate,
  normalizeEmailTheme,
  publicAppOrigin,
  sendEmail,
} from "../email.js";
import {
  LEDGER_MAX_BYTES,
  ledgerPayloadBytes,
  sanitizeLedgerForCloud,
} from "../ledgerCloud.js";
import { alertFailure } from "../observability.js";
import { validateEmail, validateName } from "../validate.js";
import { normalizeState } from "../../src/model.js";
import { SEED } from "../../src/seed.js";
import { buildCsvExport } from "../../src/exportFormats.js";
import { buildPdfHtml, normalizePdfExportOpts } from "../../src/pdfReport.js";
import { buildShareText } from "../../src/report.js";
import { resolveLedgerYearId } from "./ledgerTools.js";
import { GIVEN_ROLES, givenRole, roleChangeNote, ROLES } from "../../src/roles.js";
import { changeMemberRole } from "../memberRole.js";

export const ADMIN_INTENT_ACTIONS = new Set([
  "backup_download",
  "restore_backup",
  "reset_ledger",
  "invite_create",
  "access_approve",
  "access_deny",
  "member_set_role",
  "member_remove",
  "member_revoke_sessions",
  "export_trigger",
]);

const EXPORT_FORMATS = new Set(["pdf", "csv", "excel", "share"]);

function normalizePayload(intent) {
  return intent?.payload && typeof intent.payload === "object" && !Array.isArray(intent.payload)
    ? intent.payload
    : {};
}

export function isAdminIntentAction(action) {
  return ADMIN_INTENT_ACTIONS.has(String(action || "").trim());
}

/**
 * @param {{ ownerAdmin?: boolean }} caps
 * @param {string} action
 */
export function canConfirmAdminIntent(caps, action) {
  const act = String(action || "").trim();
  if (!ADMIN_INTENT_ACTIONS.has(act)) return false;
  return Boolean(caps?.ownerAdmin);
}

function emptyCloudLedgerSeed() {
  const base = structuredClone(SEED);
  delete base.ownerPassHash;
  delete base.role;
  return sanitizeLedgerForCloud(normalizeState(base));
}

function validateLedgerBackup(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "That file is not a Barakah backup" };
  }
  const clean = sanitizeLedgerForCloud(normalizeState(raw));
  const bytes = ledgerPayloadBytes(clean);
  if (bytes > LEDGER_MAX_BYTES) {
    return { ok: false, error: "Backup is too large to restore" };
  }
  return { ok: true, ledger: clean };
}

/**
 * @param {object} intent
 * @param {{ member?: { id?: string, email?: string, name?: string }, ledger?: Record<string, unknown> }} [ctx]
 */
export function validateAdminIntent(intent, { member, ledger = {} } = {}) {
  if (!intent || typeof intent !== "object") {
    return { ok: false, error: "Invalid intent" };
  }
  const action = String(intent.action || "").trim();
  if (!ADMIN_INTENT_ACTIONS.has(action)) {
    return { ok: false, error: "Unknown admin action" };
  }
  const payload = normalizePayload(intent);
  const state = normalizeState(ledger);

  if (action === "backup_download") {
    return { ok: true, preview: "Download a backup of your family's money" };
  }

  if (action === "reset_ledger") {
    return { ok: true, preview: "Start over with empty books" };
  }

  if (action === "restore_backup") {
    const checked = validateLedgerBackup(payload.ledger);
    if (!checked.ok) return checked;
    const yearId = resolveLedgerYearId(checked.ledger);
    return { ok: true, preview: `Restore the backup (opens at ${yearId})` };
  }

  if (action === "invite_create") {
    const emailCheck = validateEmail(payload.email);
    if (!emailCheck.ok) return { ok: false, error: emailCheck.message };
    const nameCheck = validateName(payload.name);
    if (!nameCheck.ok) return { ok: false, error: nameCheck.message };
    const role = givenRole(payload.role) || GIVEN_ROLES[0];
    return {
      ok: true,
      preview: `Invite ${emailCheck.email} as ${role}`,
    };
  }

  if (action === "access_approve" || action === "access_deny") {
    const id = String(payload.id || "").trim();
    if (!id) return { ok: false, error: "Something went wrong sending that. Try again." };
    return {
      ok: true,
      preview: action === "access_approve" ? `Approve access request ${id}` : `Deny access request ${id}`,
    };
  }

  if (action === "member_set_role") {
    const id = String(payload.id || "").trim();
    const role = String(payload.role || "").trim();
    if (!id) return { ok: false, error: "Something went wrong sending that. Try again." };
    if (!givenRole(role)) return { ok: false, error: "Choose Contributor, Editor or Viewer" };
    if (member?.id && id === member.id) {
      return { ok: false, error: "Cannot change your own role" };
    }
    return { ok: true, preview: `Set member ${id} role to ${role}` };
  }

  if (action === "member_remove" || action === "member_revoke_sessions") {
    const id = String(payload.id || "").trim();
    if (!id) return { ok: false, error: "Something went wrong sending that. Try again." };
    if (member?.id && id === member.id && action === "member_remove") {
      return { ok: false, error: "You cannot take yourself out of the household" };
    }
    const verb = action === "member_remove" ? "Take someone out of the household" : "Sign someone out everywhere";
    return { ok: true, preview: `${verb} ${id}` };
  }

  if (action === "export_trigger") {
    const format = String(payload.format || "pdf").trim().toLowerCase();
    if (!EXPORT_FORMATS.has(format)) {
      return { ok: false, error: "format must be pdf, csv, excel, or share" };
    }
    const yearId = resolveLedgerYearId(state, payload.yearId);
    if (!state.years?.[yearId]) {
      return { ok: false, error: "Year not found" };
    }
    return { ok: true, preview: `Export ${format.toUpperCase()} for year ${yearId}` };
  }

  return { ok: false, error: "Invalid intent" };
}

async function findMemberById(id) {
  const rows = await sql(`select * from household_members where household_id = $2 and id = $1 limit 1`, [
    id, household(),
  ]);
  const found = withDetails("member", rows[0] || null);
  return found && { id: found.id, email: found.email, role: found.role, name: found.name };
}

const ROLE_OPTIONS = GIVEN_ROLES.map((id) => ({ id, label: `${ROLES[id].name} (${ROLES[id].short[0].toLowerCase()}${ROLES[id].short.slice(1)})` }));
const ROLE_LABEL = Object.fromEntries(ROLE_OPTIONS.map((r) => [r.id, r.label]));
const FORMAT_LABEL = { pdf: "PDF", excel: "Excel", csv: "CSV", share: "Text summary" };

/** The confirm card for an owner action: names and emails, never internal ids. */
export async function describeAdminIntent(intent, { ledger = {}, member = null } = {}) {
  const payload = normalizePayload(intent);
  const roleField = (value) => ({ name: "role", label: "Role", type: "select", value, options: ROLE_OPTIONS });

  switch (String(intent?.action || "").trim()) {
    case "backup_download":
      return {
        ok: true,
        preview: "Download a backup of your family's money",
        details: {
          title: "Download backup",
          rows: [
            { label: "Includes", value: "Every year and transaction" },
            { label: "File", value: "A backup file, saved to this device. Keep it private." },
          ],
        },
      };
    case "export_trigger": {
      const state = normalizeState(ledger);
      const format = String(payload.format || "pdf").trim().toLowerCase();
      const yearId = resolveLedgerYearId(state, payload.yearId);
      const option = (id) => ({ id, label: FORMAT_LABEL[id] || id });
      return {
        ok: true,
        preview: `Save ${yearId} as ${FORMAT_LABEL[format]}`,
        details: {
          title: "Save a report",
          rows: [
            { label: "Year", value: yearId },
            { label: "Format", value: FORMAT_LABEL[format] },
          ],
          form: [
            { name: "format", label: "Format", type: "select", value: format, options: ["pdf", "excel", "csv"].map(option) },
            {
              name: "yearId", label: "Year", type: "select", value: yearId,
              options: Object.keys(state.years || {}).sort().reverse().map((id) => ({ id, label: id })),
            },
          ],
        },
      };
    }
    case "invite_create": {
      const role = givenRole(payload.role) || GIVEN_ROLES[0];
      const email = String(payload.email || "").trim().toLowerCase();
      const name = String(payload.name || "").trim();
      return {
        ok: true,
        preview: `Invite ${name ? `${name}, ${email},` : email} as ${ROLES[role].a}`,
        details: {
          title: "Invite to the household",
          rows: [
            { label: "Name", value: name || "Not given" },
            { label: "Email", value: email },
            { label: "Role", value: ROLE_LABEL[role] },
          ],
          form: [
            { name: "name", label: "Name", type: "text", value: name, optional: true },
            { name: "email", label: "Email", type: "email", value: email },
            roleField(role),
          ],
        },
      };
    }
    case "access_approve":
    case "access_deny": {
      const rows = (await sql(
        `select * from access_requests where household_id = $2 and id = $1 and status = 'pending' limit 1`,
        [String(payload.id || "").trim(), household()]
      )).map((row) => withDetails("request", row));
      if (!rows[0]) return { ok: false, error: "Access request not found or already reviewed" };
      const approve = intent.action === "access_approve";
      const role = givenRole(payload.role) || GIVEN_ROLES[0];
      const name = `${rows[0].first_name || ""} ${rows[0].last_name || ""}`.trim() || rows[0].email;
      return {
        ok: true,
        preview: approve
          ? `Approve ${name}'s access request as ${ROLES[role].a}`
          : `Deny ${name}'s access request`,
        details: {
          title: approve ? "Approve access request" : "Deny access request",
          rows: [
            { label: "Name", value: name },
            { label: "Email", value: rows[0].email },
            { label: "Reason", value: String(rows[0].reason || "").slice(0, 200) || "Not given" },
            ...(approve ? [{ label: "Role", value: ROLE_LABEL[role] }] : []),
          ],
          ...(approve ? { form: [roleField(role)] } : {}),
        },
      };
    }
    case "member_set_role":
    case "member_remove":
    case "member_revoke_sessions": {
      const target = await findMemberById(String(payload.id || "").trim());
      if (!target) return { ok: false, error: "Member not found" };
      const name = target.name || target.email;
      const who = [
        { label: "Name", value: name },
        { label: "Email", value: target.email },
      ];
      if (intent.action === "member_set_role") {
        if (target.role === "owner") return { ok: false, error: "The Owner's role cannot be changed" };
        const was = ROLE_LABEL[target.role];
        const value = ROLE_LABEL[payload.role];
        return {
          ok: true,
          preview: `Make ${name} ${ROLES[payload.role]?.a}`,
          details: {
            title: "Change role",
            rows: [
              ...who,
              { label: "Role", value, ...(was && was !== value ? { was } : {}) },
              { label: "Effect", value: `${roleChangeNote(target.role, payload.role, name)} They will need to sign in again.`.trim() },
            ],
            form: [roleField(payload.role)],
          },
        };
      }
      if (intent.action === "member_remove") {
        if (target.role === "owner") return { ok: false, error: "The Owner cannot be taken out of the household" };
        return {
          ok: true,
          preview: `Take ${name} out of the household`,
          details: {
            title: "Take out of household",
            rows: [...who, { label: "Effect", value: "They lose access now. Their own Daily and its receipts are deleted for good. The totals it sent to Family stay." }],
          },
        };
      }
      if (target.id === member?.id) {
        return { ok: true, preview: "Sign out your other devices", details: { title: "Sign out other devices", rows: [...who, { label: "Effect", value: "Every other device is signed out. This one stays signed in." }] } };
      }
      return {
        ok: true,
        preview: `Sign ${name} out on every device`,
        details: { title: "Sign member out", rows: [...who, { label: "Effect", value: "They will need to sign in again" }] },
      };
    }
    default:
      return { ok: true };
  }
}

async function applyInviteCreate(payload, member) {
  const emailCheck = validateEmail(payload.email);
  if (!emailCheck.ok) return { ok: false, error: emailCheck.message };
  const email = emailCheck.email;
  const nameCheck = validateName(payload.name);
  if (!nameCheck.ok) return { ok: false, error: nameCheck.message };
  const name = nameCheck.name;
  const role = givenRole(payload.role) || GIVEN_ROLES[0];

  if (await emailHasAccount(email)) {
    return { ok: false, error: "That email already has an account. Ask them to sign in, or use another email.", status: 409 };
  }
  // createInvite replaces any open invite for this email.

  const invite = await createInvite({
    email,
    role,
    name,
    invitedBy: member.id,
  }).catch(whenFull);
  if (invite.full) return { ok: false, error: invite.full, status: 409 };

  const origin = publicAppOrigin();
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
      invitedByName: member.name || member.email,
      expiresAt: invite.expiresAt,
      theme: normalizeEmailTheme(payload.theme),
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
          invited_by: member.name || member.email,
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
        message: "Assistant invite email failed",
        detail: (detail || String(err)).slice(0, 500),
      });
      warning = INVITE_EMAIL_FAILED;
    }
  }

  return {
    ok: true,
    summary: emailed ? `Invite email sent to ${email}` : `Invite created for ${email}`,
    invite: {
      id: invite.id,
      email: invite.email,
      role: invite.role,
      name: invite.name,
      expiresAt: invite.expiresAt,
      link: emailed ? undefined : link,
    },
    emailed,
    warning: warning || undefined,
  };
}

async function applyAccessReview(action, payload, member) {
  const id = String(payload.id || "").trim();
  const role = givenRole(payload.role) || GIVEN_ROLES[0];
  const rows = await sql(
    `select * from access_requests where household_id = $2 and id = $1 and status = 'pending' limit 1`,
    [id, household()]
  );
  const row = withDetails("request", rows[0] || null);
  if (!row) {
    return { ok: false, error: "Access request not found or already reviewed", status: 404 };
  }

  if (action === "access_deny") {
    await sql(
      `update access_requests
       set status = 'dismissed', reviewed_at = now(), approve_token_hash = null, approve_expires_at = null
       where household_id = $2 and id = $1`,
      [row.id, household()]
    );
    return { ok: true, summary: "Access request denied." };
  }

  const email = normalizeEmail(row.email);
  if (await emailHasAccount(email)) {
    await sql(
      `update access_requests
       set status = 'invited', reviewed_at = now(), approve_token_hash = null, approve_expires_at = null
       where household_id = $2 and id = $1`,
      [row.id, household()]
    );
    return { ok: false, error: "That email already has access. Ask them to sign in.", status: 409 };
  }

  const invited = await applyInviteCreate(
    {
      email,
      role,
      name: `${row.first_name || ""} ${row.last_name || ""}`.trim(),
      theme: payload.theme,
    },
    member
  );
  if (!invited.ok) return invited;

  await sql(
    `update access_requests
     set status = 'invited', reviewed_at = now(), approve_token_hash = null, approve_expires_at = null
     where household_id = $2 and id = $1`,
    [row.id, household()]
  );

  return {
    ok: true,
    summary: invited.emailed
      ? `Approved. Invite email sent to ${email}.`
      : `Approved. Invite created for ${email}.`,
    invite: invited.invite,
    emailed: invited.emailed,
    warning: invited.warning,
  };
}

function buildExportDownload(state, payload) {
  const format = String(payload.format || "pdf").trim().toLowerCase();
  const yearId = resolveLedgerYearId(state, payload.yearId);
  if (format === "csv") {
    const content = buildCsvExport(state, yearId);
    return {
      filename: `barakah-${yearId}.csv`,
      mimeType: "text/csv;charset=utf-8",
      content,
      clientAction: "download",
    };
  }
  if (format === "excel") {
    // Each app makes the workbook itself from the year it already holds.
    return {
      format: "excel",
      yearId,
      filename: `barakah-${yearId}.xlsx`,
      mimeType: "application/vnd.ms-excel",
      content: "",
      clientAction: "download",
    };
  }
  if (format === "share") {
    const currency = payload.currency === "INR" ? "INR" : "USD";
    const content = buildShareText(state, yearId, currency);
    return {
      filename: `barakah-${yearId}-share.txt`,
      mimeType: "text/plain;charset=utf-8",
      content,
      clientAction: "share",
    };
  }
  const pdfOpts = normalizePdfExportOpts({
    ...payload,
    yearId,
    scope: payload.scope || "latest",
  });
  const content = buildPdfHtml(state, pdfOpts);
  return {
    filename: `barakah-${yearId}.html`,
    mimeType: "text/html;charset=utf-8",
    content,
    clientAction: "download",
    hint: "Open in browser and print to PDF if needed.",
  };
}

/**
 * @param {object} intent
 * @param {{
 *   member: { id?: string, email?: string, name?: string, role?: string },
 *   ledger: Record<string, unknown>,
 * }} ctx
 */
export async function applyAdminIntent(intent, { member, ledger, keepSession = null } = {}) {
  const checked = validateAdminIntent(intent, { member, ledger });
  if (!checked.ok) return { ok: false, error: checked.error };

  const action = String(intent.action || "").trim();
  const payload = normalizePayload(intent);
  const state = normalizeState(ledger);

  if (action === "backup_download") {
    const clean = sanitizeLedgerForCloud(state);
    const yearId = resolveLedgerYearId(clean);
    return {
      ok: true,
      summary: "Backup ready",
      download: {
        filename: `barakah-backup-${yearId}.json`,
        mimeType: "application/json;charset=utf-8",
        content: JSON.stringify(clean, null, 2),
        clientAction: "download",
      },
    };
  }

  if (action === "reset_ledger") {
    return {
      ok: true,
      summary: "Family data cleared",
      ledger: emptyCloudLedgerSeed(),
    };
  }

  if (action === "restore_backup") {
    const backup = validateLedgerBackup(payload.ledger);
    if (!backup.ok) return backup;
    return {
      ok: true,
      summary: "Restored from backup",
      ledger: backup.ledger,
    };
  }

  if (action === "invite_create") {
    return applyInviteCreate(payload, member);
  }

  if (action === "access_approve" || action === "access_deny") {
    return applyAccessReview(action, payload, member);
  }

  if (action === "member_set_role") {
    const id = String(payload.id || "").trim();
    const role = givenRole(payload.role);
    if (!role) return { ok: false, error: "Choose Contributor, Editor or Viewer", status: 400 };
    const target = await findMemberById(id);
    if (!target) return { ok: false, error: "Member not found", status: 404 };
    if (target.role === "owner") {
      return { ok: false, error: "The Owner's role cannot be changed", status: 400 };
    }
    if (role === target.role) {
      return {
        ok: true,
        summary: `${target.email} is already ${ROLES[role].a}`,
        member: { id: target.id, email: target.email, role },
      };
    }
    const done = await changeMemberRole(target, role);
    if (!done.ok) return { ok: false, error: done.message, status: 409 };
    return {
      ok: true,
      summary: done.message,
      member: { id: target.id, email: target.email, role },
    };
  }

  if (action === "member_revoke_sessions") {
    const id = String(payload.id || "").trim();
    const target = await findMemberById(id);
    if (!target) return { ok: false, error: "Member not found", status: 404 };
    const self = id === member.id;
    // The device that confirmed the card stays signed in, and only when it is the person's own.
    await destroyAllSessionsForMember(id, { keepSession: self ? keepSession : null });
    return {
      ok: true,
      keptSession: self && Boolean(keepSession),
      summary: self
        ? "Your other devices were signed out."
        : `Signed out all sessions for ${target.email}.`,
    };
  }

  if (action === "member_remove") {
    const id = String(payload.id || "").trim();
    const target = await findMemberById(id);
    if (!target) return { ok: false, error: "Member not found", status: 404 };
    if (target.role === "owner") {
      return { ok: false, error: "The Owner cannot be taken out of the household", status: 400 };
    }
    await destroyAllSessionsForMember(id);
    await dropWorthOnLeaving(id, null);
    await sql(`delete from household_members where household_id = $2 and id = $1`, [id, household()]);
    return {
      ok: true,
      summary: `Took ${target.email} out of the household.`,
    };
  }

  if (action === "export_trigger") {
    return {
      ok: true,
      summary: "Export ready",
      download: {
        ...buildExportDownload(state, payload),
        format: String(payload.format || "pdf").trim().toLowerCase(),
        yearId: resolveLedgerYearId(state, payload.yearId),
      },
    };
  }

  return { ok: false, error: "Invalid intent" };
}