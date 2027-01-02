/**
 * Push-to-talk: hold mic → MediaRecorder → POST /api/assistant/voice/turn.
 * Wired against the portfolio-style voice stage orb + waveform.
 */

import { assistantIcons } from "./icons.js";
import { plural } from "../words.js";
import { paintVoiceWaveform, setVoiceState } from "./voiceStage.js";

/**
 * @param {{ remainingVoice?: number | null }} [params]
 * @deprecated Footer bar — prefer voice stage. Kept for tests / fallback.
 */
export function renderVoicePttBar({ remainingVoice = null } = {}) {
  const quota =
    remainingVoice == null
      ? ""
      : `<span class="assistant-ptt-quota muted" data-assistant-ptt-quota="voice">${plural(remainingVoice, "turn")} left</span>`;
  return `<div class="assistant-ptt" data-assistant-ptt="1">
  <button type="button" class="assistant-ptt-mic" data-assistant-ptt-mic="1" aria-label="Hold to talk">
    ${assistantIcons.mic({ size: 18, className: "assistant-icon" })}
    <span class="assistant-ptt-mic-label">Hold to talk</span>
  </button>
  ${quota}
  <p class="assistant-ptt-status muted" data-assistant-ptt-status="1" hidden></p>
</div>`;
}

function pickRecorderMime() {
  if (typeof MediaRecorder === "undefined") return "";
  if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) return "audio/webm;codecs=opus";
  if (MediaRecorder.isTypeSupported("audio/webm")) return "audio/webm";
  if (MediaRecorder.isTypeSupported("audio/mp4")) return "audio/mp4";
  if (MediaRecorder.isTypeSupported("audio/aac")) return "audio/aac";
  return "";
}

/**
 * @param {string} base64
 * @param {string} [mimeType]
 * @param {{ onReady?: (audio: HTMLAudioElement, finish: () => void) => void }} [hooks]
 */
function playBase64Audio(base64, mimeType, hooks = {}) {
  if (!base64 || typeof Audio === "undefined") return Promise.resolve();
  const src = `data:${mimeType || "audio/mpeg"};base64,${base64}`;
  const audio = new Audio(src);
  return new Promise((resolve) => {
    const finish = () => {
      audio.removeEventListener("ended", finish);
      audio.removeEventListener("error", finish);
      audio.removeEventListener("pause", onPause);
      resolve(undefined);
    };
    const onPause = () => {
      // Interrupted via pause()/src clear — treat as done so the turn can exit.
      if (audio.paused) finish();
    };
    // Cut off, the player may never say that it stopped.
    hooks.onReady?.(audio, finish);
    audio.addEventListener("ended", finish);
    audio.addEventListener("error", finish);
    audio.addEventListener("pause", onPause);
    void audio.play().catch(() => finish());
  });
}

const READY = "Hold the button and ask, or tap it to start and again to send";
/** A press shorter than this is a tap. */
const TAP_MS = 400;

/**
 * @param {{
 *   panelRoot: HTMLElement,
 *   submitTurn: (opts: { audio: Blob, locale: string, signal?: AbortSignal }) => Promise<unknown>,
 *   getLocale: () => string,
 *   onUserTranscript?: (text: string) => void,
 *   onAssistantAnswer?: (text: string, res: Record<string, any>) => void,
 *   onRemaining?: (remaining: { question?: number, voice?: number, llm?: number }) => void,
 *   onStatus?: (text: string) => void,
 *   muted?: () => boolean,
 *   onMutedChange?: (muted: boolean) => void,
 * }} opts
 */
export function wireVoicePtt(opts) {
  const root = opts.panelRoot.querySelector('[data-assistant-ptt="1"]');
  if (!(root instanceof HTMLElement)) return () => {};

  const micBtn = root.querySelector('[data-assistant-ptt-mic="1"]');
  const statusEl = root.querySelector('[data-assistant-ptt-status="1"]');
  const interruptBtn = root.querySelector('[data-assistant-ptt-interrupt="1"]');
  const hintEl = root.querySelector('[data-assistant-ptt-hint="1"]');
  const muteBtn = root.querySelector('[data-assistant-ptt-mute="1"]');
  const stageRoot = opts.panelRoot.querySelector("[data-assistant-voice-stage]") || opts.panelRoot;
  /** @type {MediaRecorder | null} */
  let recorder = null;
  /** @type {MediaStream | null} */
  let stream = null;
  /** @type {Blob[]} */
  let chunks = [];
  let recording = false;
  let busy = false;
  let speaking = false;
  let turnGen = 0;
  let muted = Boolean(opts.muted?.());
  /** @type {AudioContext | null} */
  let meterCtx = null;
  let meterRaf = 0;
  /** @type {ReturnType<typeof setInterval> | null} */
  let speakPulse = null;
  /** @type {HTMLAudioElement | null} */
  let playbackAudio = null;
  /** @type {(() => void) | null} */
  let playbackDone = null;
  /** @type {AbortController | null} */
  let turnAbort = null;
  /** When the button went down. A short press leaves it listening until the next one. */
  let pressedAt = 0;
  let starting = false;
  let gone = false;
  const stopBtn = stageRoot.querySelector("[data-assistant-stop]");
  const isMine = () => stageRoot.getAttribute("data-voice-path") !== "live";

  /** What it is doing now, on the orb and in a word. */
  function showState() {
    if (!isMine()) return;
    const state = recording ? "listening" : speaking ? "speaking" : busy ? "thinking" : muted ? "muted" : "idle";
    // Someone on a keyboard goes on to the microphone, not to the top of the page.
    if (!speaking && stopBtn && document.activeElement === stopBtn) micBtn?.focus();
    setVoiceState(stageRoot, state);
  }

  function setWave(level, active) {
    paintVoiceWaveform(stageRoot, level, active);
  }

  function setStatus(msg, show = false) {
    if (statusEl instanceof HTMLElement) {
      statusEl.textContent = msg || "";
      if (show && msg) statusEl.removeAttribute("hidden");
      else statusEl.setAttribute("hidden", "hidden");
    }
    if (isMine()) opts.onStatus?.(msg || "");
  }

  function setInterruptVisible(on) {
    if (interruptBtn instanceof HTMLElement) {
      if (on) interruptBtn.removeAttribute("hidden");
      else interruptBtn.setAttribute("hidden", "hidden");
    }
    if (hintEl instanceof HTMLElement) {
      if (on) hintEl.removeAttribute("hidden");
      else hintEl.setAttribute("hidden", "hidden");
    }
  }

  function setMicState() {
    showState();
    if (!(micBtn instanceof HTMLElement)) return;
    micBtn.classList.toggle("is-recording", recording);
    micBtn.classList.toggle("is-speaking", speaking && !recording);
    micBtn.classList.toggle("is-thinking", busy && !recording && !speaking);
    if (busy && !recording && !speaking) {
      micBtn.innerHTML = assistantIcons.loader({ size: 26, className: "assistant-icon" });
    } else {
      micBtn.innerHTML = assistantIcons.mic({ size: 26, className: "assistant-icon" });
    }
    micBtn.setAttribute(
      "aria-label",
      recording
        ? "Send what I said"
        : speaking || busy
          ? "Stop, and ask something else"
          : "Ask aloud"
    );
  }

  function stopMeter() {
    if (meterRaf) cancelAnimationFrame(meterRaf);
    meterRaf = 0;
    if (meterCtx) {
      void meterCtx.close().catch(() => undefined);
      meterCtx = null;
    }
    if (!speaking) setWave(0, false);
  }

  function startMeter(mediaStream) {
    stopMeter();
    if (typeof AudioContext === "undefined") return;
    const ctx = new AudioContext();
    meterCtx = ctx;
    const source = ctx.createMediaStreamSource(mediaStream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);
    const tick = () => {
      analyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i += 1) sum += data[i];
      const avg = sum / (data.length * 255);
      setWave(avg, true);
      meterRaf = requestAnimationFrame(tick);
    };
    meterRaf = requestAnimationFrame(tick);
  }

  function startSpeakPulse() {
    stopSpeakPulse();
    let t = 0;
    speakPulse = setInterval(() => {
      t += 0.18;
      setWave(0.35 + Math.sin(t) * 0.25, true);
    }, 80);
  }

  function stopSpeakPulse() {
    if (speakPulse) clearInterval(speakPulse);
    speakPulse = null;
  }

  function stopPlaybackAudio() {
    if (playbackAudio) {
      try {
        playbackAudio.pause();
        playbackAudio.removeAttribute("src");
        playbackAudio.load();
      } catch {
        /* ignore */
      }
      playbackAudio = null;
      playbackDone?.();
      playbackDone = null;
    }
  }

  /**
   * Abandon the in-flight answer so a counter-question can start immediately.
   * Stops TTS / HTML audio and aborts the pending /voice/turn fetch.
   */
  function interruptReply() {
    turnGen += 1;
    speaking = false;
    busy = false;
    stopSpeakPulse();
    stopPlaybackAudio();
    if (turnAbort) {
      try {
        turnAbort.abort();
      } catch {
        /* ignore */
      }
      turnAbort = null;
    }
    setWave(0, false);
    setInterruptVisible(false);
    setMicState();
    setStatus(READY, true);
  }

  async function stopRecordingAndSend() {
    if (!recorder || recorder.state === "inactive") return;
    const myGen = turnGen;
    const done = new Promise((resolve) => {
      recorder.addEventListener("stop", () => resolve(null), { once: true });
    });
    recorder.stop();
    await done;
    stopMeter();
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    const mime = recorder.mimeType || pickRecorderMime() || "audio/webm";
    recorder = null;
    recording = false;
    const blob = new Blob(chunks, { type: mime });
    chunks = [];
    setMicState();
    if (!blob.size) {
      setStatus("Nothing was heard. Try again.", true);
      return;
    }
    busy = true;
    setInterruptVisible(true);
    setMicState();
    setStatus("Looking it up", true);
    const abort = new AbortController();
    turnAbort = abort;
    try {
      const res = await opts.submitTurn({
        audio: blob,
        locale: opts.getLocale(),
        aloud: true,
        signal: abort.signal,
      });
      if (myGen !== turnGen || abort.signal.aborted) return;
      if (res?.transcript && opts.onUserTranscript) opts.onUserTranscript(String(res.transcript));
      if (res?.answer && opts.onAssistantAnswer) opts.onAssistantAnswer(String(res.answer), res);
      if (res?.remaining && opts.onRemaining) opts.onRemaining(res.remaining);
      const isMuted = muted || opts.muted?.();
      if (!isMuted && res?.audioBase64) {
        speaking = true;
        setMicState();
        setStatus("Tap to stop, or ask something else", true);
        startSpeakPulse();
        await playBase64Audio(res.audioBase64, res.audioMimeType, {
          onReady: (audio, finish) => {
            playbackAudio = audio;
            playbackDone = finish;
          },
        });
      }
      if (myGen !== turnGen) return;
      speaking = false;
      stopSpeakPulse();
      playbackAudio = null;
      playbackDone = null;
      setWave(0, false);
      setStatus(READY, true);
    } catch (err) {
      if (myGen !== turnGen || abort.signal.aborted) return;
      const aborted =
        err &&
        typeof err === "object" &&
        ("name" in err ? err.name === "AbortError" : false);
      if (aborted) return;
      setStatus(err?.message || "Voice turn failed.", true);
    } finally {
      if (turnAbort === abort) turnAbort = null;
      if (myGen === turnGen) {
        busy = false;
        speaking = false;
        setInterruptVisible(false);
        setMicState();
      }
    }
  }

  async function startRecording() {
    if (recording || starting || typeof navigator === "undefined" || !navigator.mediaDevices) return;
    // Counter-question: cut off thinking/speaking immediately, then record the new ask.
    if (busy || speaking) interruptReply();
    if (typeof MediaRecorder === "undefined") {
      setStatus("Voice recording is not supported in this browser.", true);
      return;
    }
    starting = true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (gone) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      chunks = [];
      const mime = pickRecorderMime();
      recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      recorder.addEventListener("dataavailable", (ev) => {
        if (ev.data?.size) chunks.push(ev.data);
      });
      recorder.start();
      recording = true;
      setMicState();
      startMeter(stream);
      setStatus("Let go, or tap again, to send", true);
    } catch {
      setStatus("The microphone is not allowed. Allow it in your browser, then try again.", true);
    } finally {
      starting = false;
    }
  }

  function onMicDown(ev) {
    ev.preventDefault();
    if (recording) {
      pressedAt = 0;
      return;
    }
    pressedAt = Date.now();
    // Sliding off the button while holding it still ends there.
    try { micBtn.setPointerCapture(ev.pointerId); } catch { /* a press with no pointer of its own */ }
    void startRecording();
  }

  function onMicUp(ev) {
    ev.preventDefault();
    // A tap, or a press while the browser was still asking for the microphone: it listens until the next tap.
    if (recording && Date.now() - pressedAt > TAP_MS) void stopRecordingAndSend();
  }

  /** A key, or anything else that is not a finger or a mouse: those are handled above. */
  function onMicClick(ev) {
    if (ev.detail) return;
    if (recording) void stopRecordingAndSend();
    else void startRecording();
  }

  function onStop() {
    if (speaking) interruptReply();
  }

  function onInterruptClick(ev) {
    ev.preventDefault();
    interruptReply();
  }

  function paintMuteButton() {
    const btn =
      muteBtn instanceof HTMLElement
        ? muteBtn
        : root.querySelector('[data-assistant-ptt-mute="1"]');
    if (!(btn instanceof HTMLElement)) return;
    btn.innerHTML = muted
      ? assistantIcons.volumeOff({ size: 16, className: "assistant-icon" })
      : assistantIcons.volume({ size: 16, className: "assistant-icon" });
    btn.setAttribute("aria-label", muted ? "Unmute voice replies" : "Mute voice replies");
    btn.setAttribute("title", muted ? "Unmute replies" : "Mute replies");
    btn.setAttribute("aria-pressed", muted ? "true" : "false");
    btn.classList.toggle("is-muted", muted);
  }

  function setMuted(next) {
    muted = Boolean(next);
    opts.onMutedChange?.(muted);
    if (muted) {
      stopPlaybackAudio();
      speaking = false;
      stopSpeakPulse();
      setWave(0, false);
      setInterruptVisible(false);
      setMicState();
      setStatus("Answers are shown, not spoken", true);
    } else {
      setMicState();
      setStatus(READY, true);
    }
    paintMuteButton();
  }

  function onMuteClick(ev) {
    ev.preventDefault();
    ev.stopPropagation();
    setMuted(!muted);
  }

  function onRootClick(ev) {
    const t = ev.target;
    if (!(t instanceof Element)) return;
    if (!t.closest('[data-assistant-ptt-mute="1"]')) return;
    onMuteClick(ev);
  }

  if (micBtn instanceof HTMLElement) {
    micBtn.addEventListener("pointerdown", onMicDown);
    micBtn.addEventListener("pointerup", onMicUp);
    micBtn.addEventListener("pointercancel", onMicUp);
  }
  micBtn?.addEventListener("click", onMicClick);
  stopBtn?.addEventListener("click", onStop);
  interruptBtn?.addEventListener("click", onInterruptClick);
  // Delegate from the PTT root so taps on the SVG icon still toggle mute.
  root.addEventListener("click", onRootClick);
  paintMuteButton();
  setWave(0, false);
  setMicState();
  setStatus(
    muted ? "Answers are shown, not spoken" : READY,
    true
  );

  return () => {
    gone = true;
    if (micBtn instanceof HTMLElement) {
      micBtn.removeEventListener("pointerdown", onMicDown);
      micBtn.removeEventListener("pointerup", onMicUp);
      micBtn.removeEventListener("pointercancel", onMicUp);
    }
    micBtn?.removeEventListener("click", onMicClick);
    stopBtn?.removeEventListener("click", onStop);
    interruptBtn?.removeEventListener("click", onInterruptClick);
    root.removeEventListener("click", onRootClick);
    interruptReply();
    stopMeter();
    if (recorder && recorder.state !== "inactive") recorder.stop();
    if (stream) stream.getTracks().forEach((t) => t.stop());
  };
}
