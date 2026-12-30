import { beforeAll, describe, expect, it } from "vitest";

const { PUT, GET } = await import("../api/console/assistant.js");
const { POST: household, GET: seeHousehold } = await import("../api/console/household.js");
const { createAppSession } = await import("../lib/appOwner.js");
const { sql } = await import("../lib/db.js");
const { onlyChanged } = await import("../lib/householdControls.js");
const { makeTwoHouseholds } = await import("./helpers/households.js");

globalThis.ownHouseholds = true;
const ORIGIN = "http://localhost";
let app, home;
const call = async (handler, path, method, body) => {
  const res = await handler(new Request(`${ORIGIN}${path}`, { method, headers: { "content-type": "application/json", origin: ORIGIN, cookie: app, "x-forwarded-for": "10.9.9.7" }, ...(body ? { body: JSON.stringify(body) } : {}) }));
  expect(res.status).toBe(200);
  return res.json();
};
const assistant = (body) => call(PUT, "/api/console/assistant", "PUT", body);
const see = () => call(GET, "/api/console/assistant", "GET");
const seeHome = () => call(seeHousehold, `/api/console/household?id=${home}`, "GET");
const allow = (was, allowance) => call(household, "/api/console/household", "POST", { id: home, action: "allowance", replace: true, ...(was ? { was } : {}), allowance });

beforeAll(async () => {
  home = (await makeTwoHouseholds()).a.id;
  await sql(`insert into app_owners (id, email, password_hash, totp_secret) values (1, 'app@example.test', 'x', 'x') on conflict do nothing`);
  app = (await createAppSession()).cookie.split(";")[0];
}, 120_000);

describe("a console page opened earlier", () => {
  it("does not switch off a pause made since", async () => {
    const old = (await see()).assistant;
    await assistant({ was: old, assistant: { ...old, incidentMode: true, incidentMessage: "Back soon" } });
    const { assistant: now } = await assistant({ was: old, assistant: { ...old, voiceTtsVoiceId: "made-up" } });
    expect(now).toMatchObject({ incidentMode: true, incidentMessage: "Back soon", voiceTtsVoiceId: "made-up" });
    // Looking at it as it is, the pause can be switched off.
    expect((await assistant({ was: now, assistant: { ...now, incidentMode: false } })).assistant.incidentMode).toBe(false);
  });

  it("does not put back a default or a limit changed since", async () => {
    const old = (await see()).defaults;
    await assistant({ was: old, defaults: { ...old, live: false, limits: { questions: 10, smart: 5 } } });
    const mid = (await see()).defaults;
    await assistant({ was: mid, defaults: { ...mid, limits: { smart: 5 } } });
    const { defaults } = await assistant({ was: mid, defaults: { ...mid, limits: { ...mid.limits, smart: 7 }, languages: ["en-US"] } });
    expect(defaults).toMatchObject({ live: false, limits: { smart: 7 }, languages: ["en-US"] });
    expect(defaults.limits.questions).toBeUndefined();
  });

  it("does not give a household back what was taken away since", async () => {
    const { allowance: old } = await seeHome();
    await allow(old, { ...old, shares: false });
    await allow(old, { ...old, aloud: !old.aloud });
    expect((await seeHome()).own).toMatchObject({ shares: false, aloud: !old.aloud });
  });

  it("still takes the whole form from an older app that does not say what it showed", async () => {
    const { allowance: old } = await seeHome();
    await allow(null, { ...old, shares: true });
    expect((await seeHome()).allowance.shares).toBe(true);
  });
});

it("treats an empty box, a missing one and none as the same, and languages in any order", () => {
  expect(onlyChanged({ m: "new", languages: ["ur-IN"] }, { m: null, languages: ["a", "b"] }, { m: "", languages: ["b", "a"] })).toEqual({ m: "new", languages: ["ur-IN"] });
});
