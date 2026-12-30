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
    expect(session.ws.sent.some((m) => m.type === "conversation.item.create")).toBe(false);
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
});
