import {
  countMembers,
  createSession,
  hashPassword,
  newId,
  normalizeEmail,
  publicMember,
} from "../../lib/auth.js";
import {
  bootstrapOwnerEmail,
  bootstrapRequiresEmailProof,
  consumeBootstrapToken,
  findOpenBootstrapToken,
} from "../../lib/bootstrapGate.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { adoptHousehold, household, sql, withTransaction } from "../../lib/db.js";
import { FOUNDING } from "../../lib/households.js";
import { error, json, readJson, JSON_BODY_MAX_LEDGER_BYTES, rateLimited } from "../../lib/http.js";
import { seal } from "../../lib/personal.js";
import {
  LEDGER_MAX_BYTES,
  ledgerPayloadBytes,
  tooManyCountries,
  tooManyLines,
  prepareLedgerForCloud,
} from "../../lib/ledgerCloud.js";
import { LIMITS } from "../../src/limits.js";
import { logEvent } from "../../lib/observability.js";
import { takeToken } from "../../lib/rateLimit.js";
import { applyCookies } from "../../lib/responseHeaders.js";
import { validateName, validatePassword } from "../../lib/validate.js";
import { sealed } from "../../lib/vault.js";
import { wrapApi } from "../../lib/apiRoute.js";

/** The most this route is sent. The router takes little from everyone else, as it reads before the sign-in is checked. */
export const BODY_MAX_BYTES = JSON_BODY_MAX_LEDGER_BYTES;
/** Once somebody lives here this route is closed, so nothing large is read for it. */
export const BEFORE_LARGE_BODY = wrapApi(async () => (await countMembers()) > 0
  ? error(409, "Household already has an owner. Use an invite link to join.")
  : json({ ok: true }), { route: "/api/auth/bootstrap" });

/**
 * Require proof of ownership before creating the sole household owner.
 * Hosted / mail-configured apps: one-time token emailed to OWNER_NOTIFY_EMAIL only.
 * Local/dev without email proof still allows direct setup for empty households.
 * (Cursor identity alone is not accepted — inbox proof is required when hosted.)
 */
async function assertBootstrapAuthorized(_request, { token, signupEmail }) {
  const allowed = bootstrapOwnerEmail();
  if (!allowed) {
    return {
      error: error(
        503,
        "This isn't available yet. Ask the Barakah admin."
      ),
    };
  }

  const requireProof = bootstrapRequiresEmailProof();
  const rawToken = String(token || "").trim();

  if (requireProof || rawToken) {
    if (!rawToken) {
      return {
        error: error(
          403,
          "Request a setup link emailed to the owner address, then open that link to create the household."
        ),
      };
    }
    const row = await findOpenBootstrapToken(rawToken);
    if (!row) {
      return { error: error(400, "This setup link has expired or was already used. Ask for a new one.") };
    }
    if (normalizeEmail(row.email) !== allowed) {
      return { error: error(403, "Only the household owner can create this account.") };
    }
    if (signupEmail && signupEmail !== allowed) {
      return { error: error(403, "Only the household owner can create this account.") };
    }
    return { allowed, tokenRow: row, email: allowed };
  }

  // Local development only — no public internet exposure.
  if (signupEmail && signupEmail !== allowed) {
    return { error: error(403, "Only the household owner can create this account.") };
  }
  return { allowed, tokenRow: null, email: allowed };
}

/** First-time owner signup when the household has no members yet. */
async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;

    const limit = await takeToken(request, {
      label: "auth-bootstrap",
      max: 5,
      windowMs: 60 * 60 * 1000,
    });
    if (limit.setCookie) rlCookie = limit.setCookie;
    if (!limit.ok) {
      return applyCookies(
        rateLimited(limit.retryAfterSec),
        rlCookie
      );
    }

    const body = await readJson(request, { maxBytes: BODY_MAX_BYTES });
    if (!body) return applyCookies(error(400, "Something went wrong sending that. Try again."), rlCookie);

    // Validate a setup token without creating the owner (token stays out of query strings).
    if (body.validateOnly) {
      const rawToken = String(body.token || "").trim();
      if (!rawToken) return applyCookies(error(400, "This setup link has expired or was already used. Ask for a new one."), rlCookie);
      const row = await findOpenBootstrapToken(rawToken);
      const allowed = bootstrapOwnerEmail();
      if (!row || !allowed || normalizeEmail(row.email) !== allowed) {
        return applyCookies(
          error(400, "This setup link has expired or was already used. Ask for a new one."),
          rlCookie
        );
      }
      return applyCookies(
        json({
          ok: true,
          valid: true,
          email: allowed,
          expiresAt: row.expires_at,
        }),
        rlCookie
      );
    }

    const password = String(body.password || "");
    const nameCheck = validateName(body.name, { required: false, max: 80 });
    if (!nameCheck.ok) {
      return applyCookies(error(400, nameCheck.message), rlCookie);
    }
    const name = nameCheck.name || "Owner";
    const passwordCheck = validatePassword(password);
    if (!passwordCheck.ok) {
      return applyCookies(error(400, passwordCheck.message), rlCookie);
    }

    const signupEmail = normalizeEmail(body.email || "");
    const authz = await assertBootstrapAuthorized(request, {
      token: body.token,
      signupEmail,
    });
    if (authz.error) return applyCookies(authz.error, rlCookie);

    if ((await countMembers()) > 0) {
      return applyCookies(
        error(409, "Household already has an owner. Use an invite link to join."),
        rlCookie
      );
    }

    // Validate optional ledger BEFORE creating the owner so a 413 cannot
    // leave a half-initialized household with no session.
    // Do not embed real household finances in the app — import via Settings backup.
    let seedLedger = null;
    if (body.ledger && typeof body.ledger === "object") {
      // Refused, never cut short: a backup must arrive whole or not at all.
      if (tooManyLines(body.ledger)) {
        return applyCookies(error(413, "One list in that backup has more lines than a year can hold. Remove old lines first, or start with an empty household."), rlCookie);
      }
      if (tooManyCountries({}, body.ledger)) {
        return applyCookies(error(413, `That backup has more countries than a household can have, which is ${LIMITS.countries}.`), rlCookie);
      }
      seedLedger = prepareLedgerForCloud(body.ledger);
      const bytes = ledgerPayloadBytes(seedLedger);
      if (bytes > LEDGER_MAX_BYTES) {
        return applyCookies(
          error(
            413,
            "That backup is too big to bring in during setup. Use a smaller backup, or start with an empty household."
          ),
          rlCookie
        );
      }
    }

    const id = newId();
    const email = authz.email;
    // The very first owner starts the founding household. Later households start from the Barakah admin's links.
    adoptHousehold(FOUNDING);
    try {
      const seedPayload = seedLedger ? await sealed("ledger", seedLedger) : null;
      const person = await seal("member", { id, home: FOUNDING }, { email, name });
      await withTransaction(async (query) => {
        if (authz.tokenRow) {
          const claimed = await consumeBootstrapToken(authz.tokenRow, query);
          if (!claimed) {
            const err = new Error("bootstrap-token-used");
            err.code = "BOOTSTRAP_TOKEN_USED";
            throw err;
          }
        }
        await query(
          `insert into household_members (id, personal, email_index, password_hash, role, auth_provider, household_id)
           values ($1, $2, $3, $4, 'owner', 'password', $5)`,
          [id, person.personal, person.index, hashPassword(password), FOUNDING]
        );
        if (seedLedger) {
          await query(
            `update household_ledger
             set payload = $1::jsonb, updated_at = now(), updated_by = $2
             where household_id = $3`,
            [JSON.stringify(seedPayload), id, household()]
          );
        }
      });
    } catch (err) {
      if (err?.code === "BOOTSTRAP_TOKEN_USED") {
        return applyCookies(error(400, "This setup link has expired or was already used. Ask for a new one."), rlCookie);
      }
      const msg = String(err?.message || err || "");
      if (/unique|duplicate|household_members_one_owner/i.test(msg)) {
        return applyCookies(
          error(409, "Household already has an owner. Use an invite link to join."),
          rlCookie
        );
      }
      throw err;
    }

    const session = await createSession(id);
    const member = await sql("select * from household_members where household_id = $2 and id = $1", [id, household()]);
    return applyCookies(
      json(
        { ok: true, member: publicMember(member[0]), bootstrap: true },
        201,
        { "set-cookie": session.cookie }
      ),
      rlCookie
    );
  } catch (err) {
    logEvent("error", "bootstrap_failed", {
      detail: String(err?.message || err).slice(0, 500),
    });
    return applyCookies(error(500, "Could not create owner"), rlCookie);
  }
}

async function getHandler() {
  try {
    // Never advertise empty-household state to anonymous callers.
    return json({
      ok: true,
      bootstrapRequiresEmailProof: bootstrapRequiresEmailProof(),
    });
  } catch {
    return error(500, "Could not check household");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/auth/bootstrap" });
export const POST = wrapApi(postHandler, { route: "/api/auth/bootstrap" });
