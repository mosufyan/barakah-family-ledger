/**
 * Grok Voice 3.0 live speech-to-speech over WebSocket.
 * Ephemeral secrets from POST /api/assistant/voice/realtime-session.
 */

import { assistantIcons } from "./icons.js";
import { plural } from "../words.js";
import { paintVoiceWaveform } from "./voiceStage.js";

/**
 * @param {{ remainingS2sMinutes?: number | null, remainingS2sSessions?: number | null }} [params]
 * @deprecated Footer bar — prefer voice stage. Kept for tests / fallback.
 */
export function renderVoiceS2sBar({ remainingS2sMinutes = null, remainingS2sSessions = null } = {}) {
  const parts = [];
  if (typeof remainingS2sSessions === "number") {
    parts.push(
      `<span class="assistant-s2s-quota muted" data-assistant-s2s-quota="sessions">${plural(remainingS2sSessions, "live call")} left</span>`
    );
  }
  if (typeof remainingS2sMinutes === "number") {
    parts.push(
      `<span class="assistant-s2s-quota muted" data-assistant-s2s-quota="minutes">${remainingS2sMinutes} min</span>`
    );
  }
  return `<div class="assistant-s2s" data-assistant-s2s="1">
  <button type="button" class="assistant-s2s-toggle" data-assistant-s2s-toggle="1" aria-label="Start live call" data-live-active="0">
    ${assistantIcons.headphones({ size: 16, className: "assistant-icon" })}
    <span data-assistant-s2s-label="1">Start live call</span>
  </button>
  <div class="assistant-s2s-meta">${parts.join("")}</div>
  <p class="assistant-s2s-status muted" data-assistant-s2s-status="1" hidden></p>
</div>`;
}

/** A voice that works on this device alone. Others send the words away to be spoken. */
export function ownVoice(locale) {
  const voices = globalThis.speechSynthesis?.getVoices?.().filter((v) => v.localService) || [];
  const language = String(locale || "en-US").toLowerCase().replace("_", "-");
  const of = (v) => v.lang.toLowerCase().replace("_", "-");
  return voices.find((v) => of(v) === language) || voices.find((v) => of(v).split("-")[0] === language.split("-")[0]) || null;
}
/** Fixed answers are in English in every language's call, so both voices are needed. */
export const canReadAloud = (locale) => Boolean(ownVoice(locale) && ownVoice("en-US"));

function floatTo16BitPCM(input) {
  const buffer = new ArrayBuffer(input.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buffer;
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToArrayBuffer(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

function rmsLevel(samples) {
  let sum = 0;
  const n = samples.length;
  if (!n) return 0;
  for (let i = 0; i < n; i++) {
    const v = Number(samples[i]) || 0;
    sum += v * v;
  }
  return Math.min(1, Math.sqrt(sum / n));
}

/** Mic RMS above this while the assistant is speaking counts as barge-in. */
export const S2S_LOCAL_BARGE_RMS = 0.045;
/** Consecutive ScriptProcessor frames needed before local barge-in fires. */
export const S2S_LOCAL_BARGE_FRAMES = 2;

export class GrokRealtimeVoiceSession {
  /**
   * @param {Record<string, unknown>} bootstrap
   * @param {{
   *   onStatus?: (status: string) => void,
   *   onTranscript?: (role: 'member' | 'assistant', text: string) => void,
   *   onError?: (message: string) => void,
   *   onAudioLevel?: (level: number, source: 'mic' | 'playback') => void,
   *   onLedgerReadTool?: (question: string) => Promise<string>,
   *   onLedgerWriteTool?: (args: Record<string, unknown>) => Promise<string>,
   * }} handlers
   */
  constructor(bootstrap, handlers = {}) {
    this.bootstrap = bootstrap;
    this.handlers = handlers;
    this.ws = null;
    this.mediaStream = null;
    this.audioContext = null;
    this.processor = null;
    this.playbackContext = null;
    this.nextPlayTime = 0;
    this.closed = false;
    this.activeResponseId = null;
    this.activeOutputItemId = null;
    this.cancelledResponseIds = new Set();
    this.playingSources = new Set();
    this.lastLevelEmitMs = 0;
    /** When true, drop all assistant audio until the next response.created. */
    this.suppressPlayback = false;
    /** Bumps on every interrupt so in-flight tool awaits cannot resume speaking. */
    this.turnGeneration = 0;
    this.assistantSpeaking = false;
    this.localBargeFrames = 0;
    this.responseAudioStartedAt = 0;
    this.responseAudioPlayedMs = 0;
    /** Reading amounts aloud on this device: until it ends, the microphone sends only silence. */
    this.reading = false;
  }

  /** Reads an answer aloud here, once what the assistant is saying has ended. */
  async readAloud(text, locale) {
    const voice = ownVoice(locale);
    if (!voice || this.closed) return;
    const generation = this.turnGeneration;
    this.reading = true;
    const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
    try {
      while (this.playingSources.size && !this.closed) await wait(100);
      if (this.closed || this.turnGeneration !== generation) return;
      this.handlers.onStatus?.("Assistant speaking…");
      await new Promise((done) => {
        const words = new SpeechSynthesisUtterance(text);
        words.voice = voice;
        words.lang = voice.lang;
        words.onend = done;
        words.onerror = done;
        // Some browsers never say that they finished.
        setTimeout(done, 4000 + text.length * 120);
        this.stopReading = () => { speechSynthesis.cancel(); done(undefined); };
        speechSynthesis.cancel();
        speechSynthesis.speak(words);
      });
      // Its echo in the room dies away before the microphone counts again.
      await wait(350);
    } finally {
      this.stopReading = null;
      this.reading = false;
      if (!this.closed) this.handlers.onStatus?.("Listening — speak naturally");
    }
  }

  /**
   * @param {number} level
   * @param {'mic' | 'playback'} [source]
   */
  emitLevel(level, source = "mic") {
    if (!this.handlers.onAudioLevel) return;
    const now = Date.now();
    // Cap UI updates ~20fps while still responsive (portfolio parity).
    if (now - this.lastLevelEmitMs < 50 && level < 0.02) return;
    if (now - this.lastLevelEmitMs < 40) return;
    this.lastLevelEmitMs = now;
    this.handlers.onAudioLevel(level, source);
  }

  async start() {
    if (this.ws) return;
    this.closed = false;
    this.handlers.onStatus?.("Connecting…");

    const token = String(this.bootstrap.token || "");
    const wsUrl = String(this.bootstrap.wsUrl || "");
    const protocols = [`xai-client-secret.${token}`];
    this.ws = new WebSocket(wsUrl, protocols);
    this.ws.addEventListener("open", () => {
      this.handlers.onStatus?.("Connected — configuring…");
      this.applySessionConfig();
    });
    this.ws.addEventListener("message", (event) => {
      void this.handleMessage(String(event.data || ""));
    });
    this.ws.addEventListener("error", () => {
      this.handlers.onError?.("Live voice connection failed.");
    });
    this.ws.addEventListener("close", () => {
      this.handlers.onStatus?.("Disconnected");
      void this.stop();
    });

    await this.startMic();
  }

  /**
   * @param {{ instructions?: string, languageHint?: string, tools?: unknown[], voice?: string }} [patch]
   */
  applySessionConfig(patch = {}) {
    if (patch.instructions) this.bootstrap.instructions = patch.instructions;
    if (patch.languageHint) this.bootstrap.languageHint = patch.languageHint;
    if (patch.tools) this.bootstrap.tools = patch.tools;
    if (patch.voice) this.bootstrap.voice = patch.voice;
    const languageHint = String(this.bootstrap.languageHint || "").trim();
    this.ws?.send(
      JSON.stringify({
        type: "session.update",
        session: {
          voice: this.bootstrap.voice || "eve",
          instructions: this.bootstrap.instructions,
          tools: this.bootstrap.tools || [],
          turn_detection: { type: "server_vad" },
          audio: {
            input: {
              format: { type: "audio/pcm", rate: 24000 },
              ...(languageHint ? { transcription: { language_hint: languageHint } } : {}),
            },
            output: { format: { type: "audio/pcm", rate: 24000 } },
          },
        },
      })
    );
  }

  async stop() {
    this.closed = true;
    this.stopReading?.();
    this.clearPlayback();
    try {
      this.processor?.disconnect();
    } catch {
      /* ignore */
    }
    this.processor = null;
    try {
      await this.audioContext?.close();
    } catch {
      /* ignore */
    }
    this.audioContext = null;
    this.mediaStream?.getTracks().forEach((t) => t.stop());
    this.mediaStream = null;
    try {
      await this.playbackContext?.close();
    } catch {
      /* ignore */
    }
    this.playbackContext = null;
    this.nextPlayTime = 0;
    this.activeResponseId = null;
    this.activeOutputItemId = null;
    this.cancelledResponseIds.clear();
    this.suppressPlayback = false;
    this.assistantSpeaking = false;
    this.localBargeFrames = 0;
    this.responseAudioStartedAt = 0;
    this.responseAudioPlayedMs = 0;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.close();
    this.ws = null;
  }

  /**
   * Stop assistant audio immediately and cancel the in-flight server response.
   * Safe to call repeatedly (server VAD + local mic barge-in).
   */
  interruptAssistant() {
    const hadActive = Boolean(this.activeResponseId) || this.assistantSpeaking || this.playingSources.size > 0;
    if (this.activeResponseId) this.cancelledResponseIds.add(this.activeResponseId);
    this.turnGeneration += 1;
    this.suppressPlayback = true;
    this.assistantSpeaking = false;
    this.localBargeFrames = 0;
    this.clearPlayback();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "response.cancel" }));
      this.sendTruncateForInterruptedItem();
    }
    this.activeResponseId = null;
    if (hadActive) this.handlers.onStatus?.("Listening — speak naturally");
  }

  sendTruncateForInterruptedItem() {
    const itemId = this.activeOutputItemId;
    if (!itemId || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const endMs = Math.max(0, Math.floor(this.responseAudioPlayedMs || 0));
    try {
      this.ws.send(
        JSON.stringify({
          type: "conversation.item.truncate",
          item_id: itemId,
          content_index: 0,
          audio_end_ms: endMs,
        })
      );
    } catch {
      /* best-effort history alignment */
    }
    this.activeOutputItemId = null;
    this.responseAudioStartedAt = 0;
    this.responseAudioPlayedMs = 0;
  }

  clearPlayback() {
    if (this.playbackContext && this.responseAudioStartedAt > 0) {
      const heardSec = Math.max(0, this.playbackContext.currentTime - this.responseAudioStartedAt);
      this.responseAudioPlayedMs = Math.max(this.responseAudioPlayedMs, heardSec * 1000);
    }
    for (const source of this.playingSources) {
      try {
        source.stop(0);
      } catch {
        /* already stopped */
      }
    }
    this.playingSources.clear();
    if (this.playbackContext) {
      this.nextPlayTime = this.playbackContext.currentTime;
    } else {
      this.nextPlayTime = 0;
    }
  }

  /**
   * Local barge-in when server VAD is slow (or echo-cancelled weakly).
   * @param {number} rms
   */
  noteMicLevelForBargeIn(rms) {
    if (this.closed || this.suppressPlayback || !this.assistantSpeaking) {
      this.localBargeFrames = 0;
      return;
    }
    if (rms >= S2S_LOCAL_BARGE_RMS) {
      this.localBargeFrames += 1;
      if (this.localBargeFrames >= S2S_LOCAL_BARGE_FRAMES) {
        this.interruptAssistant();
      }
    } else {
      this.localBargeFrames = 0;
    }
  }

  async startMic() {
    this.mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    });
    this.audioContext = new AudioContext({ sampleRate: 24000 });
    const source = this.audioContext.createMediaStreamSource(this.mediaStream);
    this.processor = this.audioContext.createScriptProcessor(4096, 1, 1);
    this.processor.onaudioprocess = (ev) => {
      if (this.closed || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      const input = this.reading ? new Float32Array(ev.inputBuffer.length) : ev.inputBuffer.getChannelData(0);
      const micRms = rmsLevel(input);
      this.emitLevel(micRms * 2.2, "mic");
      this.noteMicLevelForBargeIn(micRms);
      const pcm = floatTo16BitPCM(input);
      this.ws.send(
        JSON.stringify({
          type: "input_audio_buffer.append",
          audio: arrayBufferToBase64(pcm),
        })
      );
    };
    source.connect(this.processor);
    const silent = this.audioContext.createGain();
    silent.gain.value = 0;
    this.processor.connect(silent);
    silent.connect(this.audioContext.destination);
    this.handlers.onStatus?.("Listening — speak naturally");
  }

  async handleMessage(raw) {
    let event;
    try {
      event = JSON.parse(raw);
    } catch {
      return;
    }
    const type = String(event.type || "");
    const responseId =
      typeof event.response_id === "string"
        ? event.response_id
        : typeof event.responseId === "string"
          ? event.responseId
          : null;

    if (type === "session.updated" || type === "session.created") {
      this.handlers.onStatus?.("Live conversation ready");
    }

    if (type === "input_audio_buffer.speech_started") {
      this.interruptAssistant();
      return;
    }

    if (type === "response.output_item.added") {
      const item =
        typeof event.item === "object" && event.item && "id" in event.item ? event.item : null;
      const itemId = item && typeof item.id === "string" ? item.id : "";
      if (itemId && !this.suppressPlayback) {
        this.activeOutputItemId = itemId;
        this.responseAudioPlayedMs = 0;
        this.responseAudioStartedAt = 0;
      }
    }

    if (type === "response.created") {
      const id =
        responseId ||
        (typeof event.response === "object" && event.response && "id" in event.response
          ? String(event.response.id || "")
          : "");
      if (id) {
        this.activeResponseId = id;
        this.cancelledResponseIds.delete(id);
      }
      // A fresh response may speak again after the user finishes their interrupt turn.
      this.suppressPlayback = false;
      this.assistantSpeaking = true;
      this.localBargeFrames = 0;
      this.responseAudioPlayedMs = 0;
      this.responseAudioStartedAt = 0;
      this.handlers.onStatus?.("Assistant speaking…");
    }

    if (type === "response.done" || type === "response.cancelled") {
      if (type === "response.cancelled" && responseId) this.cancelledResponseIds.add(responseId);
      const touchesCurrent =
        !responseId ||
        responseId === this.activeResponseId ||
        (!this.activeResponseId && type === "response.cancelled");
      // Ignore stale cancel/done for an older turn after a newer response.created.
      if (this.activeResponseId && responseId && responseId !== this.activeResponseId) {
        return;
      }
      if (touchesCurrent) {
        if (responseId && responseId === this.activeResponseId) this.activeResponseId = null;
        else if (!responseId) this.activeResponseId = null;
        this.assistantSpeaking = false;
        this.localBargeFrames = 0;
        if (type === "response.cancelled") this.suppressPlayback = true;
        this.handlers.onStatus?.("Listening — speak naturally");
      }
    }

    if (
      (type === "response.output_audio.delta" || type === "response.audio.delta") &&
      typeof event.delta === "string"
    ) {
      if (this.suppressPlayback) return;
      if (responseId && this.cancelledResponseIds.has(responseId)) return;
      if (this.activeResponseId && responseId && responseId !== this.activeResponseId) return;
      // Deltas without a response id are only accepted while a live uncancelled turn is speaking.
      if (!responseId && (!this.activeResponseId || this.cancelledResponseIds.has(this.activeResponseId))) {
        return;
      }
      this.enqueuePlayback(base64ToArrayBuffer(event.delta));
    }

    if (
      type === "response.output_audio_transcript.done" &&
      typeof event.transcript === "string" &&
      event.transcript.trim()
    ) {
      if (this.suppressPlayback) return;
      if (responseId && this.cancelledResponseIds.has(responseId)) return;
      this.handlers.onTranscript?.("assistant", event.transcript.trim());
    }

    if (
      type === "conversation.item.input_audio_transcription.completed" &&
      typeof event.transcript === "string" &&
      event.transcript.trim()
    ) {
      this.handlers.onTranscript?.("member", event.transcript.trim());
    }

    if (type === "response.function_call_arguments.done") {
      if (this.suppressPlayback) return;
      if (responseId && this.cancelledResponseIds.has(responseId)) return;
      const generation = this.turnGeneration;
      const name = String(event.name || "");
      const callId = String(event.call_id || event.callId || "");
      const argsRaw = String(event.arguments || "{}");
      let parsed = {};
      try {
        parsed = JSON.parse(argsRaw);
      } catch {
        parsed = {};
      }
      let result = "";
      let aloud = null;
      try {
        if (name === "ledger_read" && this.handlers.onLedgerReadTool) {
          result = await this.handlers.onLedgerReadTool(String(parsed.question || "").trim());
        } else if (["ledger_propose_write", "daily_change"].includes(name) && this.handlers.onLedgerWriteTool) {
          result = await this.handlers.onLedgerWriteTool(parsed, name);
        }
        if (result && typeof result === "object") {
          aloud = result.say ? result : null;
          result = result.output;
        }
      } catch (err) {
        // Answer anyway, or the call goes silent waiting for this result.
        result = `That did not work: ${err instanceof Error ? err.message : "the app could not be reached."}`;
      }
      const interrupted =
        this.closed ||
        this.suppressPlayback ||
        this.turnGeneration !== generation ||
        (responseId && this.cancelledResponseIds.has(responseId));
      if (result && !interrupted) {
        this.ws?.send(
          JSON.stringify({
            type: "conversation.item.create",
            item: {
              type: "function_call_output",
              call_id: callId,
              output: String(result).slice(0, 4000),
            },
          })
        );
        if (aloud) await this.readAloud(aloud.say, aloud.sayLocale);
        else this.ws?.send(JSON.stringify({ type: "response.create" }));
      }
    }

    if (type === "error") {
      const msg =
        typeof event.error === "object" && event.error && "message" in event.error
          ? String(event.error.message || "Live voice error")
          : "Live voice error";
      if (/cancel/i.test(msg)) return;
      this.handlers.onError?.(msg);
    }
  }

  enqueuePlayback(pcm) {
    if (!pcm.byteLength || this.closed || this.suppressPlayback) return;
    if (!this.playbackContext) {
      this.playbackContext = new AudioContext({ sampleRate: 24000 });
      this.nextPlayTime = this.playbackContext.currentTime;
    }
    const ctx = this.playbackContext;
    const samples = new Int16Array(pcm);
    const floats = new Float32Array(samples.length);
    for (let i = 0; i < samples.length; i++) floats[i] = samples[i] / 0x8000;
    this.emitLevel(rmsLevel(floats) * 1.8, "playback");
    const buffer = ctx.createBuffer(1, floats.length, 24000);
    buffer.copyToChannel(floats, 0);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.onended = () => this.playingSources.delete(source);
    this.playingSources.add(source);
    const startAt = Math.max(ctx.currentTime, this.nextPlayTime);
    try {
      source.start(startAt);
      if (!this.responseAudioStartedAt) this.responseAudioStartedAt = startAt;
      this.nextPlayTime = startAt + buffer.duration;
      this.responseAudioPlayedMs = Math.max(
        this.responseAudioPlayedMs,
        (this.nextPlayTime - this.responseAudioStartedAt) * 1000
      );
    } catch {
      this.playingSources.delete(source);
    }
  }
}

/**
 * @param {{
 *   panelRoot: HTMLElement,
 *   startSession: (opts: { locale: string }) => Promise<unknown>,
 *   updateLocale?: (opts: { locale: string }) => Promise<unknown>,
 *   endSession?: (opts: { sessionId: string }) => Promise<unknown>,
 *   callTool: (opts: { toolName: string, args: Record<string, unknown>, locale: string }) => Promise<unknown>,
 *   logCaption: (opts: { role: string, text: string }) => Promise<unknown>,
 *   getLocale: () => string,
 *   onUserTranscript?: (text: string) => void,
 *   onAssistantTranscript?: (text: string) => void,
 *   onDiagramCaption?: (text: string, how?: { say?: string, guide?: boolean }) => void,
 *   onDraft?: (draft: Record<string, unknown>) => void,
 *   onRemaining?: (remaining: { s2sSessions?: number, s2sMinutes?: number }) => void,
 *   onStatus?: (text: string) => void,
 *   onActiveChange?: (active: boolean) => void,
 * }} opts
 */
export function wireVoiceS2s(opts) {
  const root = opts.panelRoot.querySelector('[data-assistant-s2s="1"]');
  if (!(root instanceof HTMLElement)) return () => {};

  const toggleBtn = root.querySelector('[data-assistant-s2s-toggle="1"]');
  const statusEl = root.querySelector('[data-assistant-s2s-status="1"]');
  const labelEl = root.querySelector('[data-assistant-s2s-label="1"]');
  const stageRoot = opts.panelRoot.querySelector("[data-assistant-voice-stage]") || opts.panelRoot;
  /** @type {GrokRealtimeVoiceSession | null} */
  let session = null;
  let sessionMinutesGranted = 0;
  let liveSessionId = "";
  let active = false;
  let connecting = false;

  function setStatus(text) {
    const t = String(text || "").trim();
    if (statusEl instanceof HTMLElement) {
      if (!t) {
        statusEl.setAttribute("hidden", "hidden");
        statusEl.textContent = "";
      } else {
        statusEl.removeAttribute("hidden");
        statusEl.textContent = t;
      }
    }
    opts.onStatus?.(t);
  }

  function paintToggle() {
    if (!(toggleBtn instanceof HTMLElement)) return;
    toggleBtn.setAttribute("data-live-active", active ? "1" : "0");
    toggleBtn.classList.toggle("is-live", active);
    toggleBtn.classList.toggle("is-connecting", connecting);
    toggleBtn.setAttribute(
      "aria-label",
      active ? "End live speech-to-speech call" : "Start live call"
    );
    if (connecting) {
      toggleBtn.innerHTML = assistantIcons.loader({ size: 26, className: "assistant-icon" });
    } else if (active) {
      toggleBtn.innerHTML = assistantIcons.x({ size: 26, className: "assistant-icon" });
    } else if (labelEl) {
      toggleBtn.innerHTML = `${assistantIcons.headphones({ size: 16, className: "assistant-icon" })}<span data-assistant-s2s-label="1">Start live call</span>`;
    } else {
      toggleBtn.innerHTML = assistantIcons.headphones({ size: 26, className: "assistant-icon" });
    }
    if (toggleBtn instanceof HTMLButtonElement) toggleBtn.disabled = connecting;
  }

  async function stopSession() {
    active = false;
    connecting = false;
    const granted = sessionMinutesGranted;
    const sessionId = liveSessionId;
    if (session) {
      await session.stop();
      session = null;
    }
    sessionMinutesGranted = 0;
    liveSessionId = "";
    if ((sessionId || granted > 0) && typeof opts.endSession === "function") {
      try {
        const rem = await opts.endSession({ sessionId });
        if (rem?.remaining) opts.onRemaining?.(rem.remaining);
        else if (rem && (rem.s2sMinutes != null || rem.s2sSessions != null)) {
          opts.onRemaining?.(rem);
        }
      } catch {
        /* best-effort refund */
      }
    }
    paintVoiceWaveform(stageRoot, 0, false);
    paintToggle();
    setStatus("Start a live speech-to-speech call");
    opts.onActiveChange?.(false);
  }

  async function startSessionFlow() {
    if (active || connecting || !(toggleBtn instanceof HTMLElement)) return;
    connecting = true;
    paintToggle();
    setStatus("Starting…");
    try {
      const locale = opts.getLocale();
      const boot = await opts.startSession({ locale, aloud: canReadAloud(locale) });
      if (!boot?.token || !boot?.wsUrl) throw new Error("Unable to start live call.");
      if (boot.remaining) opts.onRemaining?.(boot.remaining);
      sessionMinutesGranted = Math.max(0, Math.floor(Number(boot.sessionMinutes) || 0));
      liveSessionId = String(boot.sessionId || "");
      session = new GrokRealtimeVoiceSession(boot, {
        onStatus: (msg) => setStatus(msg || "Live call — speak naturally; interrupt anytime"),
        onError: (msg) => setStatus(msg),
        onAudioLevel: (level) => paintVoiceWaveform(stageRoot, level, true),
        onTranscript: (role, text) => {
          if (role === "member") opts.onUserTranscript?.(text);
          else opts.onAssistantTranscript?.(text);
          void opts.logCaption({
            role: role === "member" ? "member" : "assistant",
            text,
          });
        },
        onLedgerReadTool: async (question) => {
          const liveLocale = opts.getLocale();
          const res = await opts.callTool({
            toolName: "ledger_read",
            args: { question },
            locale: liveLocale,
            aloud: canReadAloud(liveLocale),
          });
          const caption = String(res?.caption || res?.output || "").trim();
          if (caption) opts.onDiagramCaption?.(caption, { say: res?.say, guide: res?.guide });
          if (res?.draft) opts.onDraft?.(res.draft);
          return { output: String(res?.output || ""), say: res?.say, sayLocale: res?.sayLocale };
        },
        onLedgerWriteTool: async (args, toolName) => {
          const liveLocale = opts.getLocale();
          const res = await opts.callTool({
            toolName,
            args,
            locale: liveLocale,
            aloud: canReadAloud(liveLocale),
          });
          // What the voice may not say, such as a question about their own Daily, is shown.
          if (res?.caption && !res.draft) opts.onDiagramCaption?.(String(res.caption), { say: res?.say });
          if (res?.draft) opts.onDraft?.(res.draft);
          return { output: String(res?.output || ""), say: res?.say, sayLocale: res?.sayLocale };
        },
      });
      await session.start();
      active = true;
      connecting = false;
      paintToggle();
      paintVoiceWaveform(stageRoot, 0.15, true);
      setStatus("Live call — speak naturally; interrupt anytime");
      opts.onActiveChange?.(true);
    } catch (err) {
      active = false;
      connecting = false;
      paintToggle();
      setStatus(err instanceof Error ? err.message : "Could not start live call.");
      if (session) await session.stop();
      session = null;
      opts.onActiveChange?.(false);
    }
  }

  function onToggleClick(e) {
    const t = e.target;
    if (!(t instanceof Element)) return;
    if (!t.closest('[data-assistant-s2s-toggle="1"]')) return;
    if (session || active) void stopSession();
    else void startSessionFlow();
  }

  root.addEventListener("click", onToggleClick);
  paintToggle();
  setStatus("Start a live speech-to-speech call");
  const teardown = () => {
    root.removeEventListener("click", onToggleClick);
    void stopSession();
  };
  teardown.updateLocale = async (nextLocale) => {
    if (!session || typeof opts.updateLocale !== "function") return;
    try {
      const patch = await opts.updateLocale({ locale: nextLocale, aloud: canReadAloud(nextLocale) });
      if (patch?.instructions) {
        session.applySessionConfig({
          instructions: patch.instructions,
          languageHint: patch.languageHint,
        });
      }
    } catch {
      /* keep the current call language if the refresh fails */
    }
  };
  return teardown;
}