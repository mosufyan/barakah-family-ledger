import { expect, openApp, signedIn, openAssistant } from "./fixtures.js";

async function liveCall(page) {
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
  await openApp(page, "dark");
  await openAssistant(page);
  await page.locator("[data-assistant-talk]").click();
  await page.locator('[data-assistant-voice-path="live"]').click();
  const stage = page.locator("[data-assistant-voice-stage]");
  await stage.locator("[data-assistant-s2s-toggle]").click();
  await expect(stage.locator('[data-live-active="1"]')).toBeVisible();
  let n = 0;
  const ask = async (question) => {
    n += 1;
    const id = `r${n}`;
    const before = toolResults.length;
    const send = (event) => call.send(JSON.stringify(event));
    send({ type: "conversation.item.input_audio_transcription.completed", transcript: question });
    send({ type: "response.created", response: { id } });
    send({
      type: "response.function_call_arguments.done", response_id: id, call_id: `c${n}`,
      name: "ledger_read", arguments: JSON.stringify({ question }),
    });
    await expect.poll(() => toolResults.length).toBe(before + 1);
    send({ type: "response.done", response_id: id });
    // As the service does: what it says about the answer is a new reply.
    send({ type: "response.created", response: { id: `${id}-said` } });
    send({ type: "response.output_audio_transcript.done", response_id: `${id}-said`, transcript: "Here is the diagram for you to analyze." });
    send({ type: "response.done", response_id: `${id}-said` });
  };
  return { stage, ask };
}

signedIn("live call docks the newest chart beside the captions on wide screens", async ({ page }, info) => {
  const { stage, ask } = await liveCall(page);
  const pane = stage.locator("[data-assistant-voice-chart-pane]");
  const wide = (page.viewportSize()?.width || 0) >= 1100;

  await ask("Compare our family income and expenses in 2024 and 2025");
  await expect(stage.locator(".assistant-voice-caption--assistant")).toHaveCount(1);
  if (!wide) {
    await expect(stage.locator(".assistant-voice-captions .assistant-mermaid[data-mermaid-ready]")).toHaveCount(1);
    await expect(pane).toBeHidden();
    return;
  }
  await expect(pane.locator(".assistant-mermaid[data-mermaid-ready] svg")).toBeVisible();
  await expect(stage.locator(".assistant-voice-chart-ref")).toHaveText(/Chart shown on the right/);
  await expect(page.locator(".assistant-widget--split")).toHaveCount(1);

  await ask("Breakdown of 2025 expenses as a pie chart");
  await expect(stage.locator(".assistant-voice-caption--assistant")).toHaveCount(2);
  await expect(pane).toContainText("2025 expenses");
  await expect(pane.locator(".assistant-mermaid")).toHaveCount(1);

  const box = await pane.boundingBox();
  const svg = await pane.locator("svg").first().boundingBox();
  expect(svg.y + svg.height).toBeLessThanOrEqual(box.y + box.height + 1);
  info.annotations.push({ type: "pane", description: `${Math.round(box.width)}x${Math.round(box.height)}` });
});
