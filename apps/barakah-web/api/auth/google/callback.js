import { error } from "../../../lib/http.js";
import { wrapApi } from "../../../lib/apiRoute.js";

/** Google sign-in is disabled for now (email/password only). */
async function getHandler() {
  return error(503, "Google sign-in is not enabled. Use email and password with an invite.");
}

export const GET = wrapApi(getHandler, { route: "/api/auth/google/callback" });
