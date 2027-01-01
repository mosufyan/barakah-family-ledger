import { memberHasMfa, passwordMatches } from "./auth.js";
import { sql } from "./db.js";
import { error, rateLimited } from "./http.js";
import { clearGlobalToken, takeGlobalToken } from "./rateLimit.js";
import { noteMfaFailure, notePasswordFailure } from "./securityEvents.js";
import { consumeRecoveryHash, matchTotpStep } from "./totp.js";
import { memberPlace, readSecret } from "./authenticatorSecret.js";

/**
 * Uses up an authenticator code or one of the saved recovery codes.
 * A lost server key makes the authenticator unreadable, and recovery codes still work.
 */
export async function useSecondFactor(member, code) {
  let step = null;
  try {
    step = matchTotpStep(readSecret(memberPlace(member), member.totp_secret), code, {
      afterStep: member.totp_last_step == null ? null : Number(member.totp_last_step),
    });
  } catch {
    // The recovery codes below do not need the secret.
  }
  if (step !== null) {
    const rows = await sql(
      `update household_members set totp_last_step = $1, updated_at = now()
       where id = $2 and household_id = $3 and (totp_last_step is null or totp_last_step < $1) returning id`,
      [step, member.id, member.household_id]
    );
    return rows.length > 0;
  }
  const remaining = consumeRecoveryHash(member.totp_recovery_hashes, code);
  if (!remaining) return false;
  const rows = await sql(
    `update household_members set totp_recovery_hashes = $1::jsonb, updated_at = now()
     where id = $2 and household_id = $4 and totp_recovery_hashes = $3::jsonb returning id`,
    [JSON.stringify(remaining), member.id, JSON.stringify(member.totp_recovery_hashes || []), member.household_id]
  );
  return rows.length > 0;
}

const TOO_MANY = "Too many tries. Try again in 15 minutes.";
/** The answer for a failed check: 429 once there were too many, or 401. */
export const refusal = (problem) => (problem === TOO_MANY ? rateLimited(15 * 60) : error(401, problem));

/** Only wrong tries count, so a person changing many settings is not shut out. Called once every step is right. */
async function passed(member) {
  await clearGlobalToken({ label: "confirm-password", extra: member.id });
  await clearGlobalToken({ label: "confirm-code", extra: member.id });
}

/**
 * Checks a signed-in member's password. Tries are counted for the person, whatever address they come
 * from, so a stolen session cannot be used to guess it, and each wrong one is recorded.
 * @returns {Promise<string>} what is wrong, or ""
 */
export async function passwordProblem(member, password, wrong = "Incorrect password") {
  const turn = await takeGlobalToken({ label: "confirm-password", max: 20, windowMs: 15 * 60 * 1000, extra: member.id });
  if (!turn.ok) return TOO_MANY;
  if (passwordMatches(String(password || ""), member.password_hash)) {
    if (!memberHasMfa(member)) await passed(member);
    return "";
  }
  await notePasswordFailure(member.id);
  return wrong;
}

/**
 * The second step of the same check; a wrong code is recorded. Codes have limits of their own, for the
 * person over every address: 10 wrong ones in 15 minutes, and the same 100 a day that signing in has.
 */
export async function secondFactorProblem(member, code, wrong = "Incorrect authenticator code") {
  const turn = await takeGlobalToken({ label: "confirm-code", max: 10, windowMs: 15 * 60 * 1000, extra: member.id });
  if (!turn.ok) return TOO_MANY;
  const day = await takeGlobalToken({ label: "mfa-verify-member-day", max: 100, windowMs: 24 * 60 * 60 * 1000, extra: member.id });
  if (!day.ok) return TOO_MANY;
  if (await useSecondFactor(member, String(code || "").trim())) {
    await passed(member);
    return "";
  }
  await noteMfaFailure(member.id);
  return wrong;
}

/** Asks a signed-in member to prove it is them. @returns {Promise<string>} what is wrong, or "" */
export async function confirmMember(member, { password, code } = {}) {
  const problem = await passwordProblem(member, password);
  if (problem) return problem;
  if (!memberHasMfa(member)) return "";
  if (!String(code || "").trim()) return "Authenticator code required";
  return secondFactorProblem(member, code);
}
