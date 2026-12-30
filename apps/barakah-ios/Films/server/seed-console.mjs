// After seed.mjs: a second made-up household, a request to join and a little help with money, for scripts/test-console.sh.
import { readFileSync } from "node:fs";
import { codeFor } from "../../../barakah-web/tests/helpers/totp.js";

const BASE = `http://127.0.0.1:${Number(process.env.FILM_PORT)}`;
const secret = readFileSync(process.env.FILM_CONSOLE, "utf8");
const mail = () => readFileSync(process.env.FILM_MAIL, "utf8").replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));

function client() {
  const jar = new Map();
  return async (method, path, data, headers = {}) => {
    const res = await fetch(BASE + path, {
      method, headers: { origin: BASE, "content-type": "application/json", "x-real-ip": `seed-${Math.random()}`, cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "), ...headers },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
    for (const line of res.headers.getSetCookie()) { const [pair] = line.split(";"); const at = pair.indexOf("="); jar.set(pair.slice(0, at), pair.slice(at + 1)); }
    const text = await res.text(); let body; try { body = JSON.parse(text); } catch { body = text; }
    if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text.slice(0, 300)}`);
    return Object.assign(body, { cookies: jar });
  };
}

// The console takes each code once, so this waits for one that is newer than the last.
await new Promise((r) => setTimeout(r, 30000 - (Date.now() % 30000) + 500));
const con = client();
await con("POST", "/api/console/login", { email: "amina@example.test", password: "made-up-console-only-1", code: codeFor(secret) });
const { link } = await con("POST", "/api/console/starts", { email: "karim@example.test", householdName: "Karim's home" });
await con("POST", "/api/console/starts", { email: "waiting@example.test", householdName: "Waiting home" });
await con("POST", "/api/console/logout", {});

const karim = client();
await karim("POST", "/api/start", { token: decodeURIComponent(link.split("#start=")[1]), email: "karim@example.test", name: "Karim Aziz", password: "made-up-family-only-4" });
const made = await karim("POST", "/api/invites", { email: "salma@example.test", role: "editor", name: "Salma Aziz" });
let token = made.invite?.link ? decodeURIComponent(made.invite.link.split("#invite=")[1]) : "";
for (let i = 0; i < 40 && !token; i++) {
  await new Promise((r) => setTimeout(r, 500));
  const part = mail().split("=====").filter((m) => m.includes("salma@example.test")).pop() || "";
  token = decodeURIComponent([...part.matchAll(/#invite=([A-Za-z0-9._%~-]+)/g)].pop()?.[1] || "");
}
await client()("POST", "/api/auth/register", { inviteToken: token, password: "made-up-family-only-5", name: "Salma Aziz", email: "salma@example.test" });

const amina = client();
await amina("POST", "/api/auth/login", { email: "amina@example.test", password: "made-up-family-only-1" });
await amina("POST", "/api/grant", { hours: 1 });

for (const [firstName, lastName] of [["Hana", "Siddiq"], ["Omar", "Noor"], ["Bilal", "Khan"]]) {
  const visitor = client();
  const c = await visitor("POST", "/api/access-request/challenge", {});
  const [a, b] = c.prompt.match(/\d+/g).map(Number);
  // The token comes in a cookie the page can read, and goes back in a header.
  const csrf = [...c.cookies].find(([name]) => name.includes("csrf"))[1];
  await visitor("POST", "/api/access-request", { firstName, lastName, email: `${firstName.toLowerCase()}@example.test`, reason: "We would like to keep our family's accounts here. See https://example.test", challengeId: c.challengeId, challengeAnswer: String(a + b) }, { "x-fl-csrf": decodeURIComponent(csrf) });
}
console.log("console seeded");
