import { changeFamily, lookAtFamily } from "../../lib/adminAccess.js";
import { wrapApi } from "../../lib/apiRoute.js";
import { requireAppOwner } from "../../lib/appOwner.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { error, json, readJson } from "../../lib/http.js";

const said = ({ problem, data }) => problem || json({ ok: true, ...data }, 200, { "cache-control": "no-store" });

/** One year of a household's Family or Zakat, while its owner allows it. Checked on every look. */
async function getHandler(request) {
  try {
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const asked = new URL(request.url).searchParams;
    return said(await lookAtFamily(asked.get("household") || "", { page: asked.get("page") === "zakat" ? "zakat" : "family", year: asked.get("year") || "" }));
  } catch {
    return error(500, "Could not load this");
  }
}

/** One line added, changed or removed, while the owner allows changes. */
async function postHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const body = await readJson(request);
    if (!body || typeof body !== "object") return error(400, "Something went wrong sending that. Try again.");
    return said(await changeFamily(String(body.household || ""), body));
  } catch {
    return error(500, "Could not save that");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/console/family" });
export const POST = wrapApi(postHandler, { route: "/api/console/family" });
