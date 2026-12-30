import { wrapApi } from "../../../lib/apiRoute.js";
import { error } from "../../../lib/http.js";

/** Apple sign-in is disabled for now (email/password only). */
async function disabled() {
  return error(503, "Apple sign-in is not enabled. Use email and password with an invite.");
}

export const GET = wrapApi(disabled, { route: "/api/auth/apple/callback" });
export const POST = wrapApi(disabled, { route: "/api/auth/apple/callback" });
