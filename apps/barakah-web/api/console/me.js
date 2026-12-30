import { wrapApi } from "../../lib/apiRoute.js";
import { appOwnerRow, hasOwnAuthenticator, requireAppOwner } from "../../lib/appOwner.js";
import { error, json } from "../../lib/http.js";

async function getHandler(request) {
  try {
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    // Whether the console has its own authenticator yet: until then the page asks for one to be set up.
    const ownAuthenticator = hasOwnAuthenticator(await appOwnerRow());
    return json({ ok: true, email: auth.owner.email, expiresAt: auth.expiresAt, ownAuthenticator }, 200, { "cache-control": "no-store" });
  } catch {
    return error(500, "Could not check the console sign-in");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/console/me" });
