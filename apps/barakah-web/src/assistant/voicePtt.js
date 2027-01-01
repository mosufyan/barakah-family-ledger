/**
 * Push-to-talk: hold mic → MediaRecorder → POST /api/assistant/voice/turn.
 * Wired against the portfolio-style voice stage orb + waveform.
 */

import { assistantIcons } from "./icons.js";
import { plural } from "../words.js";
import { canReadAloud, ownVoice } from "./voiceS2s.js";
import { paintVoiceWaveform } from "./voiceStage.js";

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

/** Reads on this device alone, until it ends or is cut off. Without a voice of its own it stays silent. */
function speakOnDevice(text, locale) {
  const voice = ownVoice(locale);
  if (!voice || typeof window === "undefined") return Promise.resolve();
  const words = String(text || "").slice(0, 600);
  return new Promise((done) => {
    const utter = new SpeechSynthesisUtterance(words);
    utter.voice = voice;
    utter.lang = voice.lang;
    utter.onend = done;
    utter.onerror = done;
    // Some browsers never say that they finished.
    setTimeout(done, 4000 + words.length * 120);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
  });
}

/**
 * @param {string} base64
 * @param {string} [mimeType]
 * @param {{ onReady?: (audio: HTMLAudioElement) => void }} [hooks]
 */
function playBase64Audio(base64, mimeType, hooks = {}) {
  if (!base64 || typeof Audio === "undefined") return Promise.resolve();
  const src = `data:${mimeType || "audio/mpeg"};base64,${base64}`;
  const audio = new Audio(src);
  hooks.onReady?.(audio);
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
    audio.addEventListener("ended", finish);
    audio.addEventListener("error", finish);
    audio.addEventListener("pause", onPause);
    void audio.play().catch(() => finish());
  });
}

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
  /** @type {AbortController | null} */
  let turnAbort = null;

  function setWave(level, active) {
    paintVoiceWaveform(stageRoot, level, active);
  }

  function setStatus(msg, show = false) {
    if (statusEl instanceof HTMLElement) {
      statusEl.textContent = msg || "";
      if (show && msg) statusEl.removeAttribute("hidden");
      else statusEl.setAttribute("hidden", "hidden");
    }
    opts.onStatus?.(msg || "");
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
        ? "Release to send voice question"
        : speaking || busy
          ? "Hold to interrupt and ask another question"
          : "Hold to talk"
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
    if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
    setWave(0, false);
    setInterruptVisible(false);
    setMicState();
    setStatus("Hold the mic, ask a question, then release", true);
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
      setStatus("No audio captured.", true);
      return;
    }
    busy = true;
    setInterruptVisible(true);
    setMicState();
    setStatus("Thinking… hold mic to cancel", true);
    const abort = new AbortController();
    turnAbort = abort;
    try {
      const res = await opts.submitTurn({
        audio: blob,
        locale: opts.getLocale(),
        aloud: canReadAloud(opts.getLocale()),
        signal: abort.signal,
      });
      if (myGen !== turnGen || abort.signal.aborted) return;
      if (res?.transcript && opts.onUserTranscript) opts.onUserTranscript(String(res.transcript));
      if (res?.answer && opts.onAssistantAnswer) opts.onAssistantAnswer(String(res.answer), res);
      if (res?.remaining && opts.onRemaining) opts.onRemaining(res.remaining);
      const isMuted = muted || opts.muted?.();
      if (!isMuted) {
        speaking = true;
        setMicState();
        setStatus("Speaking… hold mic to interrupt", true);
        startSpeakPulse();
        if (res?.audioBase64) {
          await playBase64Audio(res.audioBase64, res.audioMimeType, {
            onReady: (audio) => {
              playbackAudio = audio;
            },
          });
        } else if (res?.say) {
          await speakOnDevice(res.say, res.sayLocale);
        }
      }
      if (myGen !== turnGen) return;
      speaking = false;
      stopSpeakPulse();
      playbackAudio = null;
      setWave(0, false);
      setStatus("Hold the mic, ask a question, then release", true);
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
    if (recording || typeof navigator === "undefined" || !navigator.mediaDevices) return;
    // Counter-question: cut off thinking/speaking immediately, then record the new ask.
    if (busy || speaking) interruptReply();
    if (typeof MediaRecorder === "undefined") {
      setStatus("Voice recording is not supported in this browser.", true);
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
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
      setStatus("Listening… release to send", true);
    } catch {
      setStatus("Microphone permission denied.", true);
    }
  }

  function onMicDown(ev) {
    ev.preventDefault();
    void startRecording();
  }

  function onMicUp(ev) {
    ev.preventDefault();
    if (recording) void stopRecordingAndSend();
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
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      speaking = false;
      stopSpeakPulse();
      setWave(0, false);
      setInterruptVisible(false);
      setMicState();
      setStatus("Replies muted — tap speaker to unmute", true);
    } else {
      setStatus("Hold the mic, ask a question, then release", true);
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
  interruptBtn?.addEventListener("click", onInterruptClick);
  // Delegate from the PTT root so taps on the SVG icon still toggle mute.
  root.addEventListener("click", onRootClick);
  paintMuteButton();
  setWave(0, false);
  setMicState();
  setStatus(
    muted ? "Replies muted — tap speaker to unmute" : "Hold the mic, ask a question, then release",
    true
  );

  return () => {
    if (micBtn instanceof HTMLElement) {
      micBtn.removeEventListener("pointerdown", onMicDown);
      micBtn.removeEventListener("pointerup", onMicUp);
      micBtn.removeEventListener("pointercancel", onMicUp);
    }
    interruptBtn?.removeEventListener("click", onInterruptClick);
    root.removeEventListener("click", onRootClick);
    interruptReply();
    stopMeter();
    if (recorder && recorder.state !== "inactive") recorder.stop();
    if (stream) stream.getTracks().forEach((t) => t.stop());
  };
}
