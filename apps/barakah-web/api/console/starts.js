import { wrapApi } from "../../lib/apiRoute.js";
import { requireAppOwner } from "../../lib/appOwner.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { error, json, readJson } from "../../lib/http.js";
import { listStarts, makeStart, withdrawStart } from "../../lib/starts.js";
import { validateEmail, validateName } from "../../lib/validate.js";

const noStore = { "cache-control": "no-store" };

async function getHandler(request) {
  try {
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    return json({ ok: true, starts: await listStarts() }, 200, noStore);
  } catch {
    return error(500, "Could not load the start links");
  }
}

async function postHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const body = await readJson(request);
    const email = validateEmail(body?.email);
    if (!email.ok) return error(400, email.message);
    const name = validateName(body?.householdName, { required: true });
    if (!name.ok) return error(400, "Name the household");
    const made = await makeStart({ email: email.email, householdName: name.name, request });
    return json({ ok: true, ...made }, 200, noStore);
  } catch {
    return error(500, "Could not make the start link");
  }
}

async function deleteHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const id = new URL(request.url).searchParams.get("id");
    if (!(await withdrawStart(id))) return error(404, "That link is already used or withdrawn");
    return json({ ok: true });
  } catch {
    return error(500, "Could not withdraw the link");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/console/starts" });
export const POST = wrapApi(postHandler, { route: "/api/console/starts" });
export const DELETE = wrapApi(deleteHandler, { route: "/api/console/starts" });
