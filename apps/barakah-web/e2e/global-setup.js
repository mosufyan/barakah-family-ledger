import { createServer } from "node:http";
import { mkdir, writeFile } from "node:fs/promises";
import { request } from "@playwright/test";
import { AUTH_STATE, LEDGER, OWNER } from "./household.js";
import { APP_PASSWORD, freshCode, makeAppOwner } from "./appOwner.js";
import { FAKE_GROK_PORT, FAKE_PUSH_PORT } from "../playwright.config.js";

/**
 * Speech service stand-in: the "recording" a test sends is its transcript
 * between «», and live calls get a throwaway token.
 */
function startFakeGrok() {
  const server = createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const reply = (status, body) => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(body));
      };
      if (req.url === "/stt") {
        return reply(200, { text: Buffer.concat(chunks).toString("utf8").match(/«([^»]*)»/)?.[1] || "" });
      }
      if (req.url === "/realtime/client_secrets") return reply(200, { value: "e2e-token" });
      return reply(404, { error: "not in tests" });
    });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(FAKE_GROK_PORT, "127.0.0.1", () => resolve(server));
  });
}

/**
 * Browser push service stand-in. It keeps what the app sent to each address:
 * GET the same path to read it back.
 */
function startFakePush() {
  const sent = new Map();
  const server = createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const got = sent.get(req.url) || [];
      if (req.method === "GET") return res.end(JSON.stringify(got));
      sent.set(req.url, [...got, { headers: req.headers, body: Buffer.concat(chunks).toString("base64") }]);
      res.writeHead(201).end();
    });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(FAKE_PUSH_PORT, "127.0.0.1", () => resolve(server));
  });
}

/** Create the test owner + ledger once, and save a signed-in session for the specs. */
export default async function globalSetup(config) {
  const grok = await startFakeGrok();
  const push = await startFakePush();
  const baseURL = config.projects[0].use.baseURL;
  await mkdir("e2e/.auth", { recursive: true });
  const api = await request.newContext({ baseURL, extraHTTPHeaders: { origin: baseURL } });
  const res = await api.post("/api/auth/bootstrap", { data: { ...OWNER, ledger: LEDGER } });
  if (!res.ok()) throw new Error(`Test household setup failed: ${res.status()} ${await res.text()}`);
  // The test owner is also the Barakah admin, with its own console password.
  await makeAppOwner(api, OWNER);
  // Voice and high limits for the tests. These are the Barakah admin's to set, from the console.
  const consoleApi = await request.newContext({ baseURL, extraHTTPHeaders: { origin: baseURL } });
  const { email, code } = await freshCode();
  const login = await consoleApi.post("/api/console/login", { data: { email, password: APP_PASSWORD, code } });
  if (!login.ok()) throw new Error(`Console sign-in failed: ${login.status()} ${await login.text()}`);
  const policy = await consoleApi.put("/api/console/assistant", {
    data: { defaults: { assistant: true, smart: true, aloud: true, live: true, limits: { questions: 200, smart: 100, chats: 50, aloud: 50, liveTalks: 20, liveMinutes: 100 } } },
  });
  if (!policy.ok()) throw new Error(`Assistant setup failed: ${policy.status()} ${await policy.text()}`);
  await consoleApi.post("/api/console/logout", { data: {} });
  await consoleApi.dispose();
  const signedIn = await api.storageState();
  // The owner has already seen the offers to watch a demo; guides.spec.js brings them back.
  const { member } = await (await api.get("/api/auth/me")).json();
  const seen = ["dashboard", "transactions", "daily", "zakat", "activity", "assistant", "owner"];
  signedIn.origins = [{ origin: new URL(baseURL).origin, localStorage: [{ name: `barakah-guides-seen:${member.id}`, value: JSON.stringify(seen) }] }];
  await writeFile(AUTH_STATE, JSON.stringify(signedIn));
  await api.dispose();
  return () => Promise.all([grok, push].map((s) => new Promise((resolve) => s.close(resolve))));
}
