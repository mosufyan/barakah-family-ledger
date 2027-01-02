import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GrokRealtimeVoiceSession,
  S2S_LOCAL_BARGE_FRAMES,
  S2S_LOCAL_BARGE_RMS,
} from "../src/assistant/voiceS2s.js";

function pcmDeltaBase64(sampleCount = 240) {
  const samples = new Int16Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) samples[i] = i % 2 === 0 ? 1200 : -1200;
  const bytes = new Uint8Array(samples.buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

class FakeBufferSource {
  constructor() {
    this.buffer = null;
    this.onended = null;
    this.started = false;
    this.stopped = false;
  }
  connect() {}
  start() {
    this.started = true;
  }
  stop() {
    this.stopped = true;
    this.onended?.();
  }
}

class FakeAudioContext {
  constructor() {
    this.currentTime = 1;
    this.sampleRate = 24000;
    this.sources = [];
  }
  createBuffer(_channels, length, _rate) {
    return {
      duration: length / 24000,
      copyToChannel() {},
    };
  }
  createBufferSource() {
    const source = new FakeBufferSource();
    this.sources.push(source);
    return source;
  }
  createGain() {
    return { gain: { value: 0 }, connect() {} };
  }
  createMediaStreamSource() {
    return { connect() {} };
  }
  createScriptProcessor() {
    return { onaudioprocess: null, connect() {}, disconnect() {} };
  }
  close() {
    return Promise.resolve();
  }
}

class FakeWebSocket {
  static OPEN = 1;
  constructor() {
    this.readyState = FakeWebSocket.OPEN;
    this.sent = [];
  }
  send(raw) {
    this.sent.push(JSON.parse(String(raw)));
  }
  close() {
    this.readyState = 3;
  }
  addEventListener() {}
}

function sessionWithFakes() {
  const AudioContextSpy = vi.fn(function () { return new FakeAudioContext(); });
  vi.stubGlobal("AudioContext", AudioContextSpy);
  vi.stubGlobal("WebSocket", FakeWebSocket);
  const session = new GrokRealtimeVoiceSession(
    { token: "t", wsUrl: "wss://example.test/realtime", instructions: "test" },
    {}
  );
  session.ws = new FakeWebSocket();
  session.closed = false;
  return session;
}

describe("GrokRealtimeVoiceSession barge-in", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("stops playback and cancels the response when the user starts speaking", async () => {
    const session = sessionWithFakes();
    await session.handleMessage(
      JSON.stringify({ type: "response.created", response_id: "resp_1" })
    );
    await session.handleMessage(
      JSON.stringify({
        type: "response.output_item.added",
        response_id: "resp_1",
        item: { id: "item_1" },
      })
    );
    await session.handleMessage(
      JSON.stringify({
        type: "response.output_audio.delta",
        response_id: "resp_1",
        delta: pcmDeltaBase64(),
      })
    );
    expect(session.playingSources.size).toBe(1);
    expect(session.assistantSpeaking).toBe(true);

    await session.handleMessage(JSON.stringify({ type: "input_audio_buffer.speech_started" }));

    expect(session.suppressPlayback).toBe(true);
    expect(session.assistantSpeaking).toBe(false);
    expect(session.playingSources.size).toBe(0);
    expect(session.cancelledResponseIds.has("resp_1")).toBe(true);
    expect(session.ws.sent.some((m) => m.type === "response.cancel")).toBe(true);
    expect(session.ws.sent.some((m) => m.type === "conversation.item.truncate")).toBe(true);
  });

  it("drops late audio deltas after interrupt even when response_id is missing", async () => {
    const session = sessionWithFakes();
    await session.handleMessage(
      JSON.stringify({ type: "response.created", response_id: "resp_2" })
    );
    await session.handleMessage(
      JSON.stringify({
        type: "response.output_audio.delta",
        response_id: "resp_2",
        delta: pcmDeltaBase64(),
      })
    );
    session.interruptAssistant();
    const before = session.playingSources.size;
    await session.handleMessage(
      JSON.stringify({
        type: "response.output_audio.delta",
        delta: pcmDeltaBase64(480),
      })
    );
    await session.handleMessage(
      JSON.stringify({
        type: "response.output_audio.delta",
        response_id: "resp_2",
        delta: pcmDeltaBase64(480),
      })
    );
    expect(session.playingSources.size).toBe(before);
    expect(session.suppressPlayback).toBe(true);
  });

  it("allows audio again only after a new response.created", async () => {
    const session = sessionWithFakes();
    await session.handleMessage(
      JSON.stringify({ type: "response.created", response_id: "old" })
    );
    session.interruptAssistant();
    await session.handleMessage(
      JSON.stringify({
        type: "response.output_audio.delta",
        response_id: "old",
        delta: pcmDeltaBase64(),
      })
    );
    expect(session.playingSources.size).toBe(0);

    await session.handleMessage(
      JSON.stringify({ type: "response.created", response_id: "new" })
    );
    expect(session.suppressPlayback).toBe(false);
    await session.handleMessage(
      JSON.stringify({
        type: "response.output_audio.delta",
        response_id: "new",
        delta: pcmDeltaBase64(),
      })
    );
    expect(session.playingSources.size).toBe(1);
  });

  it("does not re-suppress a new reply when a stale response.cancelled arrives", async () => {
    const session = sessionWithFakes();
    await session.handleMessage(
      JSON.stringify({ type: "response.created", response_id: "old" })
    );
    session.interruptAssistant();
    await session.handleMessage(
      JSON.stringify({ type: "response.created", response_id: "new" })
    );
    expect(session.suppressPlayback).toBe(false);
    await session.handleMessage(
      JSON.stringify({ type: "response.cancelled", response_id: "old" })
    );
    expect(session.suppressPlayback).toBe(false);
    expect(session.activeResponseId).toBe("new");
    await session.handleMessage(
      JSON.stringify({
        type: "response.output_audio.delta",
        response_id: "new",
        delta: pcmDeltaBase64(),
      })
    );
    expect(session.playingSources.size).toBe(1);
  });

  it("does not resume a tool response.create after the user interrupted mid-tool", async () => {
    let resolveTool;
    const toolPromise = new Promise((resolve) => {
      resolveTool = resolve;
    });
    const session = sessionWithFakes();
    session.handlers.onLedgerReadTool = async () => {
      await toolPromise;
      return "ledger answer";
    };

    const toolHandling = session.handleMessage(
      JSON.stringify({
        type: "response.function_call_arguments.done",
        response_id: "resp_tool",
        name: "ledger_read",
        call_id: "call_1",
        arguments: JSON.stringify({ question: "balance?" }),
      })
    );
    session.activeResponseId = "resp_tool";
    session.assistantSpeaking = true;
    session.interruptAssistant();
    resolveTool("ledger answer");
    await toolHandling;

    expect(session.ws.sent.some((m) => m.type === "response.create")).toBe(false);
    // The call is closed, so the voice is not left waiting for it, and the answer itself is never sent.
    expect(JSON.stringify(session.ws.sent)).not.toContain("ledger answer");
    const closed = session.ws.sent.filter((m) => m.type === "conversation.item.create");
    expect(closed).toHaveLength(1);
    expect(closed[0].item).toMatchObject({ type: "function_call_output", call_id: "call_1" });
  });

  it("local mic barge-in interrupts after sustained loud frames", () => {
    const session = sessionWithFakes();
    session.assistantSpeaking = true;
    session.suppressPlayback = false;
    session.activeResponseId = "resp_local";

    for (let i = 0; i < S2S_LOCAL_BARGE_FRAMES - 1; i++) {
      session.noteMicLevelForBargeIn(S2S_LOCAL_BARGE_RMS);
    }
    expect(session.suppressPlayback).toBe(false);

    session.noteMicLevelForBargeIn(S2S_LOCAL_BARGE_RMS);
    expect(session.suppressPlayback).toBe(true);
    expect(session.ws.sent.some((m) => m.type === "response.cancel")).toBe(true);
  });

  it("ignores quiet mic noise while the assistant is speaking", () => {
    const session = sessionWithFakes();
    session.assistantSpeaking = true;
    session.activeResponseId = "resp_quiet";
    for (let i = 0; i < 10; i++) {
      session.noteMicLevelForBargeIn(S2S_LOCAL_BARGE_RMS * 0.2);
    }
    expect(session.suppressPlayback).toBe(false);
    expect(session.ws.sent.length).toBe(0);
  });

  const say = (session, event) => session.handleMessage(JSON.stringify(event));

  it("can still be cut off while the last of the sound plays, after the server has sent all of it", async () => {
    const session = sessionWithFakes();
    const states = [];
    session.handlers.onState = (state) => states.push(state);
    await say(session, { type: "response.created", response: { id: "r" } });
    await say(session, { type: "response.output_audio.delta", response_id: "r", delta: pcmDeltaBase64() });
    await say(session, { type: "response.done", response: { id: "r", status: "completed" } });
    expect(states.at(-1)).toBe("speaking");
    for (let i = 0; i < S2S_LOCAL_BARGE_FRAMES; i++) session.noteMicLevelForBargeIn(S2S_LOCAL_BARGE_RMS);
    expect(session.playingSources.size).toBe(0);
    expect(states.at(-1)).toBe("listening");
  });

  it("goes back to listening when the sound has ended by itself", async () => {
    const session = sessionWithFakes();
    const states = [];
    session.handlers.onState = (state) => states.push(state);
    await say(session, { type: "response.created", response: { id: "r" } });
    await say(session, { type: "response.output_audio.delta", response_id: "r", delta: pcmDeltaBase64() });
    await say(session, { type: "response.done", response: { id: "r" } });
    [...session.playingSources][0].onended();
    expect(states.at(-1)).toBe("listening");
    expect(session.assistantSpeaking).toBe(false);
  });

  it("never says an answer whose reply was asked for just before the interruption", async () => {
    const session = sessionWithFakes();
    session.handlers.onLedgerReadTool = async () => ({ output: "October, $249.77.", spoken: true });
    await say(session, { type: "response.function_call_arguments.done", response_id: "q", name: "ledger_read", call_id: "c", arguments: "{}" });
    expect(session.ws.sent.at(-1).type).toBe("response.create");
    session.interruptAssistant();
    // The server had already begun it when the tap came.
    await say(session, { type: "response.created", response: { id: "late" } });
    await say(session, { type: "response.output_audio.delta", response_id: "late", delta: pcmDeltaBase64() });
    expect(session.playingSources.size).toBe(0);
    expect(session.ws.sent.at(-1).type).toBe("response.cancel");
    // What the person says next is answered, and its words are shown.
    const heard = [];
    session.handlers.onTranscript = (role, text) => heard.push(text);
    await say(session, { type: "input_audio_buffer.speech_started" });
    await say(session, { type: "input_audio_buffer.speech_stopped" });
    await say(session, { type: "response.created", response: { id: "next" } });
    await say(session, { type: "response.output_audio.delta", response_id: "next", delta: pcmDeltaBase64() });
    await say(session, { type: "response.output_audio_transcript.done", response_id: "next", transcript: "Sure." });
    expect(session.playingSources.size).toBe(1);
    expect(heard).toEqual(["Sure."]);
  });

  it("answers the next words even when the cancelled reply never began", async () => {
    const session = sessionWithFakes();
    session.handlers.onLedgerReadTool = async () => "an answer";
    await say(session, { type: "response.function_call_arguments.done", response_id: "q", name: "ledger_read", call_id: "c", arguments: "{}" });
    await say(session, { type: "input_audio_buffer.speech_started" });
    await say(session, { type: "input_audio_buffer.speech_stopped" });
    await say(session, { type: "response.created", response: { id: "next" } });
    await say(session, { type: "response.output_audio.delta", response_id: "next", delta: pcmDeltaBase64() });
    expect(session.playingSources.size).toBe(1);
  });

  it("tells the voice how much was really heard, not how much was sent", async () => {
    const session = sessionWithFakes();
    await say(session, { type: "response.created", response: { id: "r" } });
    await say(session, { type: "response.output_item.added", response_id: "r", item: { id: "i" } });
    await say(session, { type: "response.output_audio.delta", response_id: "r", delta: pcmDeltaBase64(48000) });
    session.playbackContext.currentTime += 0.5;
    session.interruptAssistant();
    expect(session.ws.sent.find((m) => m.type === "conversation.item.truncate").audio_end_ms).toBe(500);
  });

  it("always sends the microphone as it is, also while the assistant speaks", async () => {
    const session = sessionWithFakes();
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [] }) } });
    session.handlers.onLedgerReadTool = async () => ({ output: "x", spoken: true });
    await session.startMic();
    await say(session, { type: "response.created", response: { id: "r" } });
    await say(session, { type: "response.output_audio.delta", response_id: "r", delta: pcmDeltaBase64() });
    session.processor.onaudioprocess({ inputBuffer: { length: 4, getChannelData: () => new Float32Array([0.01, -0.01, 0.01, -0.01]) } });
    const sent = session.ws.sent.find((m) => m.type === "input_audio_buffer.append");
    expect(atob(sent.audio)).not.toMatch(/^\0+$/);
  });
});
