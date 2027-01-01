import { wrapApi } from "../../lib/apiRoute.js";
import { logConsole, requireAppOwner } from "../../lib/appOwner.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { insideHousehold, isHouseholdId, sql } from "../../lib/db.js";
import { askForAccess, liveGrants, openAsks } from "../../lib/grants.js";
import { error, json, readJson } from "../../lib/http.js";
import { notify } from "../../lib/push.js";

async function isHere(home) {
  return isHouseholdId(home) && (await sql(`select 1 from households where id = $1`, [home])).length > 0;
}
const state = async (home) => {
  const [grants, asks] = await Promise.all([liveGrants(home), openAsks(home)]);
  return { grants: grants.map(({ what, can, person, since, until }) => ({ what, can, person, since, until })), asks };
};

/** What this household lets the Barakah admin do now, and what is still waiting for an answer. */
async function getHandler(request) {
  try {
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const home = new URL(request.url).searchParams.get("household") || "";
    if (!(await isHere(home))) return error(404, "That household was not found");
    return json({ ok: true, ...(await state(home)) }, 200, { "cache-control": "no-store" });
  } catch {
    return error(500, "Could not load the access");
  }
}

/** Asks the owner for Family and Zakat, or one person for their own Daily. Asking opens nothing: they choose. */
async function postHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const body = await readJson(request);
    if (!body || typeof body !== "object") return error(400, "Something went wrong sending that. Try again.");
    const home = String(body.household || "");
    if (!(await isHere(home))) return error(404, "That household was not found");
    const { what, can } = body;
    if ((what !== "family" && what !== "daily") || (can !== "view" && can !== "edit")) return error(400, "Choose what to ask for");
    const [to] = await sql(
      what === "family" ? `select id from household_members where household_id = $1 and role = 'owner'` : `select id from household_members where household_id = $1 and id = $2`,
      what === "family" ? [home] : [home, String(body.person || "")]
    );
    if (!to) return error(404, "That person is not in this household");
    const said = await askForAccess(home, { what, can, person: what === "daily" ? to.id : null });
    if (said === "waiting") return error(409, "You already asked. They have not answered yet.");
    if (said === "later") return error(409, "They said not now. You can ask again a day after that.");
    await logConsole({ action: `${what}_asked`, householdId: home, memberId: what === "daily" ? to.id : null, detail: { can } });
    await insideHousehold(home, () => notify({
      topic: "access", home, to: { memberId: to.id },
      payload: { title: "The Barakah admin asks for access", body: "Open Barakah to choose. Nothing is shared until you do.", open: "", tag: "admin-access" },
    }));
    return json({ ok: true, ...(await state(home)) });
  } catch {
    return error(500, "Could not ask");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/console/access" });
export const POST = wrapApi(postHandler, { route: "/api/console/access" });
