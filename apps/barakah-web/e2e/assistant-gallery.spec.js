/**
 * Visual gallery of real assistant replies (GALLERY=1 only): text chat, push-to-talk
 * and live-call captions, each answered by the real server and drawn with the real CSS.
 * GALLERY_DIR sets where screenshots go (default test-results/assistant-gallery).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, openApp, signedIn, openAssistant as tapAssistant } from "./fixtures.js";

const OUT = process.env.GALLERY_DIR || "test-results/assistant-gallery";

export const TEXT_QUESTIONS = [
  "Give me the summary of zakat from 2024 to 2026",
  "Zakat over the years",
  "Compare the last two years",
  "Compare 2024 and 2025",
  "Compare income and expenses for 2024, 2025 and 2026",
  "Spending 2024 vs 2026",
  "FX rate from 2024 to 2026",
  "Year over year snapshot",
  "Show all years",
  "Compare zakat 2025 and 2026",
  "Zakat for 2023 and 2025",
  "Past 3 years summary",
  "How much zakat is due?",
  "How much zakat is due for 2025?",
  "Zakat for 2024",
  "Summarize this year",
  "Give me the 2025 snapshot",
  "Show 2024 summary as a chart",
  "Top spending categories",
  "Top categories for 2025",
  "Breakdown of 2024 expenses as a pie chart",
  "What is the USD to INR rate?",
  "Is the exchange rate frozen for 2026?",
  "FX rate for 2024",
  "Who has access to the ledger?",
  "What roles do members have?",
  "How much did we save in 2026?",
  "What is our net for 2025?",
  "Show me a diagram of this year",
  "Visualize 2025",
  "Income vs expenses this year",
  "Do you have data for 2019?",
  "Hi there",
  "How are you?",
  "Thanks!",
  "What can you help with?",
  "Expenses in 2026",
  "Spending breakdown",
  "Zakat 2024-2026",
  "Between 2024 and 2025 what changed?",
  "Every year so far",
  "Last two years zakat",
  "twenty twenty four to twenty twenty six",
  "Investments this year",
  "Giving this year",
  "Add 500 rupees for Groceries Gallery",
  "Change School fees to 190000 rupees",
  "Delete School fees",
  "Set the 2024 exchange rate to 84.5",
  "Invite Zoya Gallery at zoya.gallery@example.test",
  "Download a backup",
  "Export 2025 as Excel",
  "Add a category called Hobby Gallery",
  "Remove the Hobby Gallery category",
  "Add 120 dollars for Coffee Gallery",
  "Annual summary 2026 with chart",
  "Which year had the highest expenses?",
  "Compare FX 2025 and 2026",
  "All time summary",
  "Zakat trend across the years",
];

export const VOICE_QUESTIONS = [
  "Give me the summary of zakat from 2024 to 2026",
  "Compare the last two years",
  "Compare 2024 and 2025",
  "Spending 2024 vs 2026",
  "FX rate from 2024 to 2026",
  "Top categories for 2026",
  "Show me a diagram of this year",
  "How much zakat is due?",
  "Who has access to the ledger?",
  "Year over year snapshot",
  "Zakat over the years",
  "Show 2024 summary as a chart",
  "Breakdown of 2025 expenses as a pie chart",
  "What is our net for 2025?",
  "All time summary",
];

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);

async function settle(root) {
  await expect
    .poll(() => root.locator("[data-assistant-mermaid='1']:not([data-mermaid-ready])").count(), { timeout: 15000 })
    .toBe(0);
}

async function snap(page, dir, n, question) {
  const file = join(dir, `${String(n).padStart(2, "0")}-${slug(question)}.png`);
  await page.locator("[data-assistant-panel]").screenshot({ path: file });
  return file;
}

function writeIndex(dir, title, rows) {
  writeFileSync(join(dir, "manifest.json"), JSON.stringify(rows, null, 2));
  writeFileSync(
    join(dir, "index.html"),
    `<!doctype html><meta charset="utf-8"/><title>${title}</title>
<style>body{font-family:system-ui;margin:24px;background:#0b1220;color:#e2e8f0}.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px}figure{margin:0;background:#111827;border-radius:12px;overflow:hidden}img{width:100%;display:block}figcaption{padding:8px 10px;font-size:13px}</style>
<h1>${title}</h1><div class="g">${rows
      .map((r) => `<figure><a href="${r.file}"><img src="${r.file}" alt=""/></a><figcaption>${r.n}. ${r.question}</figcaption></figure>`)
      .join("")}</div>`
  );
}

async function openAssistant(page, theme) {
  await openApp(page, theme);
  await tapAssistant(page);
  await expect(page.locator("[data-assistant-panel]")).toBeVisible();
}

signedIn.describe("assistant gallery", () => {
  signedIn.skip(!process.env.GALLERY, "set GALLERY=1 to capture the gallery");
  signedIn.setTimeout(10 * 60_000);

  for (const theme of ["dark", "light"]) {
    signedIn(`text chat (${theme})`, async ({ page }, info) => {
      const dir = join(OUT, info.project.name, `text-${theme}`);
      mkdirSync(dir, { recursive: true });
      await openAssistant(page, theme);
      if (process.env.GALLERY_CSP_DEBUG) {
        await page.evaluate(() => {
          window.__csp = [];
          document.addEventListener("securitypolicyviolation", (e) => {
            const t = e.target;
            window.__csp.push(`${e.effectiveDirective} ${t?.nodeName} ${String(t?.outerHTML || "").slice(0, 160)} | ${e.sourceFile}:${e.lineNumber} | ${new Error().stack?.split("\n").slice(0, 2).join(" ")}`);
          }, true);
        });
        page.on("console", () => {});
      }
      const chat = page.locator("[data-assistant-messages]");
      const field = page.locator("[data-assistant-composer] textarea");
      const rows = [];
      const pick = process.env.GALLERY_PICK?.split(",").map(Number);
      const all = theme === "dark" ? TEXT_QUESTIONS : TEXT_QUESTIONS.slice(0, 20);
      const questions = pick ? all.filter((_, i) => pick.includes(i + 1)) : all;
      for (const [i, question] of questions.entries()) {
        const before = await chat.locator(".assistant-msg--assistant").count();
        await field.fill(question);
        await page.locator("[data-assistant-send]").click();
        await expect.poll(() => chat.locator(".assistant-msg--assistant").count()).toBeGreaterThan(before);
        await settle(chat);
        await chat.evaluate((el) => {
          const rows = el.querySelectorAll(".assistant-msg-row--user");
          rows[rows.length - 1]?.scrollIntoView({ block: "start" });
        });
        const file = await snap(page, dir, i + 1, question);
        rows.push({ n: i + 1, question, file: file.split("/").pop() });
        const cancel = chat.locator("[data-assistant-confirm-card] [data-assistant-cancel]").last();
        if (await cancel.isVisible().catch(() => false)) await cancel.click();
      }
      if (process.env.GALLERY_CSP_DEBUG) console.log("CSP", JSON.stringify(await page.evaluate(() => window.__csp), null, 1));
      writeIndex(dir, `Text chat · ${theme} · ${info.project.name}`, rows);
    });
  }

  signedIn("push-to-talk captions", async ({ page }, info) => {
    const dir = join(OUT, info.project.name, "ptt");
    mkdirSync(dir, { recursive: true });
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
      window.MediaRecorder = class {
        static isTypeSupported = () => true;
        state = "inactive";
        mimeType = "audio/webm";
        listeners = {};
        addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
        emit(type, event) {
          this[`on${type}`]?.(event);
          this.listeners[type]?.forEach((fn) => fn(event));
        }
        start() { this.state = "recording"; }
        stop() {
          this.state = "inactive";
          const payload = new TextEncoder().encode(`«${window.__say}»`.padEnd(2000));
          const bytes = new Uint8Array(4 + payload.length);
          bytes.set([0x1a, 0x45, 0xdf, 0xa3]);
          bytes.set(payload, 4);
          this.emit("dataavailable", { data: new Blob([bytes], { type: "audio/webm" }) });
          this.emit("stop", {});
        }
      };
      window.speechSynthesis.speak = () => {};
      HTMLMediaElement.prototype.play = async () => {};
    });
    await openAssistant(page, "dark");
    await page.locator("[data-assistant-talk]").click();
    const stage = page.locator("[data-assistant-voice-stage]");
    const mic = stage.locator("[data-assistant-ptt-mic]");
    const rows = [];
    for (const [i, question] of VOICE_QUESTIONS.entries()) {
      await page.evaluate((t) => (window.__say = t), question);
      await expect(mic).toBeEnabled();
      const answered = page.waitForResponse("**/api/assistant/voice/turn");
      await mic.dispatchEvent("pointerdown", { button: 0, pointerId: 1 });
      await page.waitForTimeout(650);
      await mic.dispatchEvent("pointerup", { button: 0, pointerId: 1 });
      expect((await answered).ok()).toBe(true);
      await expect(stage.locator(".assistant-voice-caption--assistant").last()).toBeVisible();
      await settle(stage);
      await page.waitForTimeout(250);
      const file = await snap(page, dir, i + 1, question);
      rows.push({ n: i + 1, question, file: file.split("/").pop() });
    }
    writeIndex(dir, `Push-to-talk · ${info.project.name}`, rows);
  });

  signedIn("live call captions", async ({ page }, info) => {
    const dir = join(OUT, info.project.name, "live");
    mkdirSync(dir, { recursive: true });
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
    });
    let call;
    const toolResults = [];
    await page.routeWebSocket(/api\.x\.ai/, (ws) => {
      call = ws;
      ws.onMessage((raw) => {
        const event = JSON.parse(raw);
        if (event.type === "session.update") ws.send(JSON.stringify({ type: "session.updated" }));
        if (event.type === "conversation.item.create") toolResults.push(event.item.output);
      });
    });
    await openAssistant(page, "dark");
    await page.locator("[data-assistant-talk]").click();
    await page.locator('[data-assistant-voice-path="live"]').click();
    const stage = page.locator("[data-assistant-voice-stage]");
    await stage.locator("[data-assistant-s2s-toggle]").click();
    await expect(stage.locator('[data-live-active="1"]')).toBeVisible();
    const send = (event) => call.send(JSON.stringify(event));
    const rows = [];
    for (const [i, question] of VOICE_QUESTIONS.entries()) {
      const id = `r${i + 1}`;
      const before = toolResults.length;
      send({ type: "conversation.item.input_audio_transcription.completed", transcript: question });
      send({ type: "response.created", response: { id } });
      send({
        type: "response.function_call_arguments.done", response_id: id, call_id: `c${i + 1}`,
        name: "ledger_read", arguments: JSON.stringify({ question }),
      });
      await expect.poll(() => toolResults.length).toBe(before + 1);
      const spoken = /diagram/i.test(toolResults.at(-1)) ? "Here is the diagram for you to analyze." : toolResults.at(-1);
      send({ type: "response.output_audio_transcript.done", response_id: id, transcript: spoken.slice(0, 300) });
      send({ type: "response.done", response_id: id });
      await settle(stage);
      await page.waitForTimeout(250);
      const file = await snap(page, dir, i + 1, question);
      rows.push({ n: i + 1, question, file: file.split("/").pop(), spoken });
    }
    writeIndex(dir, `Live call · ${info.project.name}`, rows);
  });
});
