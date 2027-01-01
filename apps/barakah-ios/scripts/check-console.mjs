// The iPhone's Admin console says and allows the same as the website's: words, features, limits, languages and calls.
//   node scripts/check-console.mjs
import { readFileSync, readdirSync } from "node:fs";
import { FEATURE_WORDS, LIMIT_WORDS, SERVICES, useWords } from "../../barakah-web/src/console/assistantPage.js";
import { CHAT_VOICE_LOCALES, ASSISTANT_POLICY_CONSTRAINTS as C } from "../../barakah-web/lib/assistant/policy.js";
import { getVoiceLocale } from "../../barakah-web/lib/assistant/voiceLocales.js";

const here = new URL("../Barakah/", import.meta.url), web = new URL("../../barakah-web/", import.meta.url);
const rules = readFileSync(new URL("ConsoleRules.swift", here), "utf8");
const page = readFileSync(new URL("src/console/main.js", web), "utf8");
const wrong = [];
const same = (what, phone, site) => { if (JSON.stringify(phone) !== JSON.stringify(site)) wrong.push(`${what}\n  iPhone:  ${JSON.stringify(phone)}\n  website: ${JSON.stringify(site)}`); };
const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));

const swiftWords = (name) => sorted(Object.fromEntries([...rules.split(`static let ${name}: [String: String] = [`)[1].split("\n    ]")[0].matchAll(/"([^"]+)": "([^"]+)"/g)].map((m) => [m[1], m[2]])));
const siteWords = (name) => sorted(new Function(`return ${page.split(`const ${name} = `)[1].split("};")[0]}}`)());
same("What each log line says", swiftWords("actionWords"), siteWords("ACTION_WORDS"));
same("What each security event says", swiftWords("eventWords"), siteWords("EVENT_WORDS"));
const uses = swiftWords("useWords");
same("What each use says", uses, Object.fromEntries(Object.keys(uses).map((k) => [k, useWords(k)])));
same("Features", [...rules.matchAll(/Feature\(id: "([^"]+)", title: "([^"]+)", about: "([^"]+)"/g)].map((m) => m.slice(1, 4)), FEATURE_WORDS);
same("Daily limits", [...rules.matchAll(/Limit\(id: "([^"]+)", title: "([^"]+)", max: (\d+)\)/g)].map((m) => [m[1], m[2], Number(m[3])]), LIMIT_WORDS);
same("Languages", [...rules.matchAll(/Language\(id: "([^"]+)", title: "([^"]+)"\)/g)].map((m) => [m[1], m[2]]), CHAT_VOICE_LOCALES.map((id) => [id, getVoiceLocale(id).label]));
same("Services", [...rules.split("static let services = ")[1].split("\n")[0].matchAll(/\("([^"]+)", "([^"]+)", "([^"]+)"\)/g)].map((m) => m.slice(1, 4)), SERVICES);
same("Longest model name and message", [...rules.match(/modelLength = (\d+), messageLength = (\d+)/)].slice(1).map(Number), [C.modelIdMaxLength, C.incidentMessageMaxLength]);

// Every part of the console the server offers is used by the iPhone, and nothing it does not offer.
const swift = readdirSync(here).filter((f) => f.startsWith("Console") && f.endsWith(".swift")).map((f) => readFileSync(new URL(f, here), "utf8")).join("\n");
const used = new Set([...swift.matchAll(/session\.(?:get|send)\("([a-z]+)"/g), ...swift.matchAll(/"api\/console\/([a-z]+)"/g)].map((m) => m[1]));
// Becoming the Barakah admin is done once, on the website.
const offered = readdirSync(new URL("api/console/", web)).map((f) => f.replace(/\.js$/, "")).filter((f) => f !== "become");
same("Parts of the console", [...used].sort(), offered.sort());
// "features" and "assistant-limits" are the older, narrower forms of "allowance".
const actions = page && [...readFileSync(new URL("api/console/household.js", web), "utf8").match(/ACTIONS = new Set\(\[([^\]]+)\]/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]).filter((a) => !["features", "assistant-limits"].includes(a));
for (const action of actions) if (!swift.includes(`"${action}"`)) wrong.push(`The iPhone cannot do "${action}" to a household`);

console.log(wrong.length ? wrong.join("\n") : "The Admin console is the same on the iPhone and the website");
process.exitCode = wrong.length ? 1 : 0;
