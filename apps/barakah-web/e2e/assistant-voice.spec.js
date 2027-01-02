/** The assistant's first page and its talks: the orb, one voice, and stopping it by a tap or a key. SHOTS=folder keeps pictures. */
import AxeBuilder from "@axe-core/playwright";
import { expect, expectNoSidewaysScroll, openApp, openAssistant, signedIn, tooSmallToTap } from "./fixtures.js";

const stage = (page) => page.locator("[data-assistant-voice-stage]");
const word = (page) => page.locator("[data-assistant-voice-word]");
const stop = (page) => page.getByRole("button", { name: "Tap to stop" });
const shot = (page, info, name) => process.env.SHOTS && page.locator("[data-assistant-panel]").screenshot({ path: `${process.env.SHOTS}/${info.project.name}-${name}.png` });
const readable = async (page) => {
  const { violations } = await new AxeBuilder({ page }).include("[data-assistant-panel]").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} ${n.any[0]?.message || ""}`))).toEqual([]);
};

/** A second of quiet sound, as the voice service sends it. */
const SOUND = Buffer.alloc(48000, 8).toString("base64");
/** Half a minute of silence a browser can open. */
const WAV = (() => {
  const head = Buffer.alloc(44);
  head.write("RIFF"); head.writeUInt32LE(240036, 4); head.write("WAVEfmt ", 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(8000, 24); head.writeUInt32LE(8000, 28); head.writeUInt16LE(1, 32); head.writeUInt16LE(8, 34); head.write("data", 36); head.writeUInt32LE(240000, 40);
  return Buffer.concat([head, Buffer.alloc(240000, 128)]).toString("base64");
})();

async function fakes(page) {
  await page.addInitScript(() => {
    window.__spoken = 0;
    window.speechSynthesis.speak = () => { window.__spoken += 1; };
    navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
    window.MediaRecorder = class extends EventTarget {
      static isTypeSupported = () => true;
      state = "inactive";
      mimeType = "audio/webm";
      start() { this.state = "recording"; }
      stop() {
        this.state = "inactive";
        const words = new TextEncoder().encode("«How much zakat is due?»".padEnd(2000));
        this.dispatchEvent(Object.assign(new Event("dataavailable"), { data: new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]), words], { type: "audio/webm" }) }));
        this.dispatchEvent(new Event("stop"));
      }
    };
    // A player that goes on until it is paused.
    HTMLMediaElement.prototype.play = async function () { window.__player = this; };
    HTMLMediaElement.prototype.pause = function () { window.__paused = true; };
  });
}

for (const theme of ["light", "dark"]) {
  signedIn(`the first page greets by name and is a colour for every question (${theme})`, async ({ page }, info) => {
    await openApp(page, theme);
    await openAssistant(page);
    await expect(page.locator(".assistant-hero-hello")).toHaveText(/^Good (morning|afternoon|evening), Test$/);
    const tiles = page.locator(".assistant-ideas button");
    const looks = await tiles.evaluateAll((all) => all.map((x) => getComputedStyle(x).backgroundImage));
    expect(looks.length).toBeGreaterThan(1);
    expect(new Set(looks).size).toBe(looks.length);
    expect(await tooSmallToTap(page, "[data-assistant-panel] .assistant-widget-body button, [data-assistant-composer] button")).toEqual([]);
    await expectNoSidewaysScroll(page);
    await readable(page);
    await page.locator("[data-assistant-messages]").evaluate((x) => { x.scrollTop = 0; });
    await shot(page, info, `welcome-${theme}`);
  });
}

signedIn("the orb starts a call; a tap stops it speaking, and what comes late is not said", async ({ page }, info) => {
  await fakes(page);
  let call;
  const sent = [];
  await page.routeWebSocket(/api\.x\.ai/, (ws) => {
    call = ws;
    ws.onMessage((raw) => {
      const event = JSON.parse(raw);
      if (event.type !== "input_audio_buffer.append") sent.push(event);
      if (event.type === "session.update") ws.send(JSON.stringify({ type: "session.updated" }));
    });
  });
  const send = (event) => call.send(JSON.stringify(event));
  let hold = null;
  await page.route("**/api/assistant/voice/realtime-tool", async (route) => {
    expect(route.request().postDataJSON().aloud).toBe(true);
    await hold;
    await route.fulfill({ json: { ok: true, output: "Say: your zakat is $1,687.76.", caption: "Zakat due for **2026**:\n- **Zakat due:** $1,687.76\n- **Paid so far:** $600.00\n- **Left to pay:** $1,087.76", spoken: true } });
  });
  await openApp(page, "light");
  await openAssistant(page);
  await page.getByRole("button", { name: "Talk live with the assistant" }).click();
  await expect(word(page)).toHaveText("Listening");
  await expect(page.locator('[data-live-active="1"]')).toBeVisible();
  await expect(stop(page)).toBeHidden();
  await readable(page);
  await shot(page, info, "call-listening");

  // Something short is said first, with nothing on the screen yet.
  send({ type: "response.created", response: { id: "hello" } });
  for (let i = 0; i < 20; i += 1) send({ type: "response.output_audio.delta", response_id: "hello", delta: SOUND });
  send({ type: "response.done", response: { id: "hello", status: "completed" } });
  await expect(word(page)).toHaveText("Speaking");
  await expect(stop(page)).toBeVisible();
  expect(await tooSmallToTap(page, "[data-assistant-stop], [data-assistant-s2s-toggle]")).toEqual([]);
  await readable(page);
  await shot(page, info, "call-speaking");
  await stop(page).click();
  await expect(word(page)).toHaveText("Listening");
  await expect(stop(page)).toBeHidden();

  // A question: its full answer is shown once, and the voice's short form is not shown again.
  send({ type: "input_audio_buffer.speech_stopped" });
  send({ type: "conversation.item.input_audio_transcription.completed", transcript: "How much zakat is due?" });
  send({ type: "response.created", response: { id: "ask" } });
  send({ type: "response.function_call_arguments.done", response_id: "ask", call_id: "c1", name: "ledger_read", arguments: "{\"question\":\"How much zakat is due?\"}" });
  send({ type: "response.done", response: { id: "ask" } });
  await expect.poll(() => sent.at(-1)?.type).toBe("response.create");
  send({ type: "response.created", response: { id: "say" } });
  for (let i = 0; i < 20; i += 1) send({ type: "response.output_audio.delta", response_id: "say", delta: SOUND });
  send({ type: "response.output_audio_transcript.done", response_id: "say", transcript: "Your zakat is $1,687.76." });
  send({ type: "response.done", response: { id: "say" } });
  await expect(word(page)).toHaveText("Speaking");
  await expect(page.locator(".assistant-voice-caption--assistant")).toHaveCount(1);
  await expect(page.locator(".assistant-voice-caption--assistant")).toContainText("$1,687.76");
  await expect(page.locator(".assistant-voice-caption--assistant")).toBeInViewport();
  await expectNoSidewaysScroll(page);
  await readable(page);
  await shot(page, info, "call-answer");
  // By key: Escape stops the voice, and the panel and the call stay.
  await page.keyboard.press("Escape");
  await expect(word(page)).toHaveText("Listening");
  await expect(page.locator('[data-live-active="1"]')).toBeVisible();

  // Cut off while it is being looked up: the question is closed, and no reply is asked for.
  let answer;
  hold = new Promise((resolve) => { answer = resolve; });
  send({ type: "input_audio_buffer.speech_stopped" });
  send({ type: "response.created", response: { id: "ask2" } });
  send({ type: "response.function_call_arguments.done", response_id: "ask2", call_id: "c2", name: "ledger_read", arguments: "{\"question\":\"x\"}" });
  send({ type: "response.done", response: { id: "ask2" } });
  await expect(word(page)).toHaveText("One moment");
  const before = sent.length;
  send({ type: "input_audio_buffer.speech_started" });
  await expect(word(page)).toHaveText("Listening");
  const late = page.waitForResponse("**/api/assistant/voice/realtime-tool");
  answer();
  await late;
  await page.waitForTimeout(200);
  const after = sent.slice(before);
  expect(after.some((m) => m.type === "response.create")).toBe(false);
  expect(after.filter((m) => m.type === "conversation.item.create").map((m) => m.item.call_id)).toEqual(["c2"]);
  expect(JSON.stringify(after)).not.toContain("1,687");
  expect(await page.evaluate(() => window.__spoken)).toBe(0);

  await page.getByRole("button", { name: "End the call" }).click();
  await expect(word(page)).toHaveText("Ready to talk");
  // Coming back later, the button that starts a call is not under anything.
  await page.getByRole("button", { name: "Back to text chat" }).click();
  await page.locator("[data-assistant-talk]").click();
  await page.locator('[data-assistant-voice-path="live"]').click();
  await shot(page, info, "call-ready");
  await page.getByRole("button", { name: "Start a live call" }).click();
  await expect(word(page)).toHaveText("Listening");
});

signedIn("Ask aloud works by key, has one voice, and stops at a tap", async ({ page }, info) => {
  await fakes(page);
  await page.route("**/api/assistant/voice/turn", (route) => {
    expect(route.request().postData() || "").toContain('name="aloud"');
    return route.fulfill({ json: { ok: true, transcript: "How much zakat is due?", answer: "Your zakat for **2026** is **$1,687.76**. You have paid $600.00, so $1,087.76 is left.", audioBase64: WAV, audioMimeType: "audio/wav" } });
  });
  await openApp(page, "dark");
  await openAssistant(page);
  await page.locator(".assistant-pill", { hasText: "Ask aloud" }).focus();
  await page.keyboard.press("Enter");
  await expect(word(page)).toHaveText("Listening");
  await shot(page, info, "aloud-listening");
  await expect(page.getByRole("button", { name: "Send what I said" })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(word(page)).toHaveText("Speaking");
  await readable(page);
  await shot(page, info, "aloud-answer");
  await stop(page).focus();
  await page.keyboard.press("Enter");
  await expect(word(page)).toHaveText("Ready to talk");
  await expect(stop(page)).toBeHidden();
  expect(await page.evaluate(() => [window.__paused, window.__spoken])).toEqual([true, 0]);
  await expect(page.locator("[data-assistant-ptt-mic]")).toBeFocused();
  await expect(stage(page).locator(".assistant-voice-caption--assistant")).toHaveCount(1);
});
