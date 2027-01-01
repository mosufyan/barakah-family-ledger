import { requireMember } from "../../../lib/auth.js";
import {
  DEFAULT_ASSISTANT_POLICY,
  mergeAssistantPolicyPartial,
  sanitizeAssistantPolicy,
} from "../../../lib/assistant/policy.js";
import { APP_ONLY_KEYS, FEATURES, appOwnerSettings, householdPart, limitCaps, withinAppOwner } from "../../../lib/householdControls.js";
import { rejectCrossOrigin } from "../../../lib/csrf.js";
import { household, lockFor, sql, withTransaction } from "../../../lib/db.js";
import { error, json, readJson, rateLimited } from "../../../lib/http.js";
import { takeToken } from "../../../lib/rateLimit.js";
import { applyCookies } from "../../../lib/responseHeaders.js";
import { wrapApi } from "../../../lib/apiRoute.js";

const POLICY_KEY = "assistant_policy";

async function loadStoredPolicy(query = sql) {
  const rows = await query(
    `select value from household_settings where household_id = $2 and key = $1 limit 1`,
    [POLICY_KEY, household()]
  );
  const raw = rows[0]?.value;
  return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
}

async function savePolicy(policy, memberId, query = sql) {
  await query(
    `insert into household_settings (key, value, updated_by, updated_at, household_id)
     values ($1, $2::jsonb, $3, now(), $4)
     on conflict (household_id, key) do update set
       value = excluded.value,
       updated_by = excluded.updated_by,
       updated_at = now()`,
    [POLICY_KEY, JSON.stringify(policy), memberId, household()]
  );
}

function loadEffectivePolicy(stored) {
  return sanitizeAssistantPolicy(
    mergeAssistantPolicyPartial(DEFAULT_ASSISTANT_POLICY, stored)
  );
}

/** The household's settings as its owner may see them: inside what the Barakah admin allows, without the Barakah admin's own. */
function forOwner(policy, settings) {
  const shown = sanitizeAssistantPolicy(withinAppOwner(policy, settings, DEFAULT_ASSISTANT_POLICY));
  for (const key of APP_ONLY_KEYS) delete shown[key];
  return shown;
}

/** What the Barakah admin allows this household, in the words the settings screen needs. */
function allowedFor(settings) {
  return {
    features: Object.fromEntries(Object.entries(FEATURES).map(([name, key]) => [key, settings[name] !== false])),
    caps: limitCaps(settings),
    languages: Array.isArray(settings.languages) ? settings.languages : null,
    resetHours: settings.perDay !== null && settings.perDay !== undefined ? 24 : null,
  };
}

async function getHandler(request) {
  let rlCookie = "";
  try {
    const auth = await requireMember(request, { roles: ["owner"] });
    if (auth.error) return error(auth.error.status, auth.error.message);

    const limit = await takeToken(request, {
      label: "owner-assistant-policy-get",
      max: 60,
      windowMs: 60 * 1000,
      extra: auth.member.id,
    });
    if (limit.setCookie) rlCookie = limit.setCookie;
    if (!limit.ok) {
      return applyCookies(
        rateLimited(limit.retryAfterSec),
        rlCookie
      );
    }

    const [stored, settings] = await Promise.all([loadStoredPolicy(), appOwnerSettings()]);
    const policy = forOwner(loadEffectivePolicy(stored), settings);
    return applyCookies(json({ ok: true, policy, allowed: allowedFor(settings) }), rlCookie);
  } catch {
    return applyCookies(error(500, "Could not load assistant policy"), rlCookie);
  }
}

async function putHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request, { roles: ["owner"] });
    if (auth.error) return error(auth.error.status, auth.error.message);

    const limit = await takeToken(request, {
      label: "owner-assistant-policy-put",
      max: 30,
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

    const settings = await appOwnerSettings();
    const home = household();
    // Read, changed and saved as one step, so two changes saved at once both stay.
    const kept = await withTransaction(async (query) => {
      await lockFor(query, `${POLICY_KEY}:${home}`);
      const current = loadEffectivePolicy(await loadStoredPolicy(query));
      // The Barakah admin's settings are not the household's to change, and nothing goes past what they allow.
      const asked = sanitizeAssistantPolicy(mergeAssistantPolicyPartial(current, householdPart(body)));
      const next = sanitizeAssistantPolicy(withinAppOwner(asked, settings, DEFAULT_ASSISTANT_POLICY));
      for (const key of APP_ONLY_KEYS) next[key] = current[key];
      await savePolicy(next, auth.member.id, query);
      return next;
    });

    return applyCookies(json({ ok: true, policy: forOwner(kept, settings), allowed: allowedFor(settings) }), rlCookie);
  } catch {
    return applyCookies(error(500, "Could not save assistant policy"), rlCookie);
  }
}

export const GET = wrapApi(getHandler, { route: "/api/owner/assistant/policy" });
export const PUT = wrapApi(putHandler, { route: "/api/owner/assistant/policy" });