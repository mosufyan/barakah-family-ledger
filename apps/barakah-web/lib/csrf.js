/**
 * CSRF helpers for cookie-authenticated browser POSTs.
 * Access-request forms use double-submit CSRF; other mutations use Origin/Referer.
 */

import { assertSameOrigin } from "./formChallenge.js";
import { error } from "./http.js";

/** @returns {Response|null} error response when origin check fails */
export function rejectCrossOrigin(request) {
  const check = assertSameOrigin(request);
  if (!check.ok) return error(403, check.message);
  return null;
}
