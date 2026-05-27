"use client";

import { useState, useEffect, useRef, useCallback } from "react";

// ── Voice state ──────────────────────────────────────────────────

export type VoiceState =
  | "voice_off"
  | "wake_listening"
  | "awake_greeting"
  | "command_listening"
  | "thinking"
  | "speaking"
  | "idle_timeout"
  | "unsupported"
  | "permission_denied";

// ── Provider abstraction ─────────────────────────────────────────
//
// Current: "browser"  — uses SpeechRecognition + speechSynthesis, zero cost, no backend.
// Future:  "openai"   — POST /api/atlas/voice { text } → audio blob for playback.
//                       OPENAI_API_KEY stays server-side only; frontend never sees it.
//                       Voice: env var OPENAI_TTS_VOICE (e.g. "nova", "alloy", "echo").
//                       No custom voice cloning. No person imitation.
//
export const VOICE_PROVIDER: "browser" | "openai" = "browser";

// ── Wake phrases ─────────────────────────────────────────────────

export const ATLAS_WAKE_PHRASES    = ["hi atlas", "hey atlas", "hello atlas"];
export const VOICE_SILENCE_MS      = 10_000;

export function getAtlasGreeting(): string {
  const h = new Date().getHours();
  if (h >= 5  && h < 12) return "Good morning. What are we building today?";
  if (h >= 12 && h < 17) return "Good afternoon. What's next?";
  if (h >= 17 && h < 22) return "Good evening. What do you need?";
  return "I'm here. What's on your mind?";
}

// ── UI helpers ───────────────────────────────────────────────────

export function voiceStateLabel(s: VoiceState): string {
  switch (s) {
    case "wake_listening":    return "SAY 'HI ATLAS'";
    case "awake_greeting":    return "GREETING...";
    case "command_listening": return "LISTENING...";
    case "thinking":          return "THINKING...";
    case "speaking":          return "SPEAKING...";
    case "idle_timeout":      return "IDLE";
    case "permission_denied": return "MIC DENIED";
    case "unsupported":       return "UNSUPPORTED";
    default:                  return "";
  }
}

export function voiceStateColor(s: VoiceState): string {
  switch (s) {
    case "wake_listening":    return "rgba(100,140,220,0.65)";
    case "awake_greeting":    return "#22d3ee";
    case "command_listening": return "#4ade80";
    case "thinking":          return "#60a5fa";
    case "speaking":          return "#22d3ee";
    case "idle_timeout":      return "#fbbf24";
    case "permission_denied": return "#f87171";
    case "unsupported":       return "#f87171";
    default:                  return "rgba(100,130,180,0.5)";
  }
}

// ── Hook ─────────────────────────────────────────────────────────

export function useAtlasVoice({
  onCommand,
  onWake,
  onVoiceStateChange,
}: {
  onCommand:          (text: string) => void;
  onWake:             (greeting: string) => void;
  onVoiceStateChange: (s: VoiceState) => void;
}) {
  const [voiceState, setVoiceStateReact] = useState<VoiceState>("voice_off");
  const voiceStateRef   = useRef<VoiceState>("voice_off");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef  = useRef<any>(null);
  const modeRef         = useRef<"wake" | "command">("wake");
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopIntentRef   = useRef(false);
  const enabledRef      = useRef(false);

  // ── Speech queue ─────────────────────────────────────────────────
  // Plays utterances one at a time; no overlapping speech.
  // enqueueSpeech() adds to the queue and starts playing if idle.
  // cancelSpeech() clears everything and silences the synthesizer.
  const speechQueueRef      = useRef<string[]>([]);
  const isSpeakingQueueRef  = useRef(false);
  const queueDrainedCbRef   = useRef<(() => void) | null>(null);

  // TTS speaking state — true only while an utterance is actively playing
  const [isTtsSpeaking, setIsTtsSpeaking] = useState(false);

  // ── Latency diagnostics ──────────────────────────────────────────
  const utteranceCreatedAtRef     = useRef<number>(0);
  const utteranceStartedAtRef     = useRef<number>(0);
  const [queueLength,             setQueueLength]             = useState(0);
  const [lastTtsStartDelayMs,     setLastTtsStartDelayMs]     = useState<number | null>(null);
  const [lastUtteranceDurationMs, setLastUtteranceDurationMs] = useState<number | null>(null);
  const [lastCancelAt,            setLastCancelAt]            = useState<number | null>(null);

  // Diagnostic state — exposed for debug panel
  const [lastTranscript,    setLastTranscript]    = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [lastError,         setLastError]         = useState("");
  const [micPermission,     setMicPermission]     = useState<"unknown" | "granted" | "denied">("unknown");

  // Stable callback refs so recognition closure always calls latest versions
  const onCommandRef     = useRef(onCommand);
  const onWakeRef        = useRef(onWake);
  const onStateChangeRef = useRef(onVoiceStateChange);
  useEffect(() => { onCommandRef.current     = onCommand;          }, [onCommand]);
  useEffect(() => { onWakeRef.current        = onWake;             }, [onWake]);
  useEffect(() => { onStateChangeRef.current = onVoiceStateChange; }, [onVoiceStateChange]);

  const setVoiceState = useCallback((s: VoiceState) => {
    voiceStateRef.current = s;
    setVoiceStateReact(s);
    onStateChangeRef.current(s);
  }, []);

  const clearSilence = () => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  };

  const startSilenceTimer = useCallback(() => {
    clearSilence();
    silenceTimerRef.current = setTimeout(() => {
      if (!enabledRef.current) return;
      setVoiceState("idle_timeout");
      setTimeout(() => {
        if (enabledRef.current) {
          modeRef.current = "wake";
          setVoiceState("wake_listening");
        }
      }, 1500);
    }, VOICE_SILENCE_MS);
  }, [setVoiceState]);

  // ── Voice selection helper (shared by both speakText and queue) ──
  const applyPreferredVoice = (utter: SpeechSynthesisUtterance) => {
    const tryApply = () => {
      const voices = window.speechSynthesis.getVoices();
      const pick   = voices.find(v => v.lang.startsWith("en-US") && !v.localService)
                  ?? voices.find(v => v.lang.startsWith("en"))
                  ?? voices[0];
      if (pick) utter.voice = pick;
    };
    if (window.speechSynthesis.getVoices().length > 0) tryApply();
    else window.speechSynthesis.addEventListener("voiceschanged", tryApply, { once: true });
  };

  // ── Internal: play next item in queue ────────────────────────────
  // Uses useRef-based self-reference to avoid stale closure issues in utter.onend.
  const speakNextRef = useRef<() => void>(() => { /* set below */ });

  speakNextRef.current = () => {
    if (isSpeakingQueueRef.current) return;
    if (speechQueueRef.current.length === 0) {
      // Queue empty — fire drain callback if registered
      const cb = queueDrainedCbRef.current;
      queueDrainedCbRef.current = null;
      cb?.();
      return;
    }

    const text = speechQueueRef.current.shift()!;
    setQueueLength(speechQueueRef.current.length);
    if (!text.trim()) { speakNextRef.current(); return; }

    isSpeakingQueueRef.current = true;

    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      isSpeakingQueueRef.current = false;
      speakNextRef.current();
      return;
    }

    const utter    = new SpeechSynthesisUtterance(text);
    utter.lang     = "en-US";
    utter.rate     = 1.05;
    utter.pitch    = 1.0;
    utter.volume   = 1.0;
    applyPreferredVoice(utter);

    utteranceCreatedAtRef.current = Date.now();

    utter.onstart = () => {
      utteranceStartedAtRef.current = Date.now();
      setLastTtsStartDelayMs(Date.now() - utteranceCreatedAtRef.current);
      setIsTtsSpeaking(true);
    };
    utter.onend = () => {
      setLastUtteranceDurationMs(Date.now() - utteranceStartedAtRef.current);
      isSpeakingQueueRef.current = false;
      setIsTtsSpeaking(false);
      speakNextRef.current();
    };
    utter.onerror = () => {
      isSpeakingQueueRef.current = false;
      setIsTtsSpeaking(false);
      speakNextRef.current();
    };

    window.speechSynthesis.speak(utter);
  };

  // ── Enqueue a text chunk for speech ─────────────────────────────
  const enqueueSpeech = useCallback((text: string) => {
    if (!text.trim()) return;
    speechQueueRef.current.push(text);
    setQueueLength(speechQueueRef.current.length);
    speakNextRef.current();
  }, []);

  // ── Cancel all speech and clear queue ───────────────────────────
  const cancelSpeech = useCallback(() => {
    speechQueueRef.current     = [];
    isSpeakingQueueRef.current = false;
    queueDrainedCbRef.current  = null;
    setIsTtsSpeaking(false);
    setQueueLength(0);
    setLastCancelAt(Date.now());
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  // ── Register callback to fire when speech queue drains ──────────
  // If queue is already empty, fires immediately.
  const setOnQueueDrained = useCallback((cb: (() => void) | null) => {
    if (!cb) { queueDrainedCbRef.current = null; return; }
    if (!isSpeakingQueueRef.current && speechQueueRef.current.length === 0) {
      cb();
    } else {
      queueDrainedCbRef.current = cb;
    }
  }, []);

  // ── One-shot speak (bypasses queue — for greetings / short acks) ─
  // Cancels current speech immediately and speaks text directly.
  // Only safe to call when queue is empty (greetings, wake responses).
  const speakText = useCallback((text: string, onDone?: () => void) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      onDone?.();
      return;
    }
    // Cancel queue before one-shot speak
    speechQueueRef.current     = [];
    isSpeakingQueueRef.current = false;
    queueDrainedCbRef.current  = null;
    setQueueLength(0);
    window.speechSynthesis.cancel();

    const clean     = text.replace(/[*_#`>]/g, "");
    const words     = clean.split(/\s+/);
    const truncated = words.length > 250 ? words.slice(0, 250).join(" ") + "…" : clean;

    const utter    = new SpeechSynthesisUtterance(truncated);
    utter.lang     = "en-US";
    utter.rate     = 1.05;
    utter.pitch    = 1.0;
    utter.volume   = 1.0;
    applyPreferredVoice(utter);

    utter.onstart = () => { setIsTtsSpeaking(true); };
    utter.onend   = () => { setIsTtsSpeaking(false); onDone?.(); };
    utter.onerror = () => { setIsTtsSpeaking(false); onDone?.(); };
    window.speechSynthesis.speak(utter);
  }, []);

  const startRec = useCallback(() => {
    if (!recognitionRef.current || !enabledRef.current) return;
    stopIntentRef.current = false;
    try { recognitionRef.current.start(); } catch { /* already running — ignore */ }
  }, []);

  const stopRec = useCallback((intentional = true) => {
    stopIntentRef.current = intentional;
    try { recognitionRef.current?.stop(); } catch { /* already stopped — ignore */ }
  }, []);

  const resumeCommandListening = useCallback(() => {
    if (!enabledRef.current) return;
    modeRef.current = "command";
    setVoiceState("command_listening");
    startSilenceTimer();
    startRec();
  }, [setVoiceState, startSilenceTimer, startRec]);

  const enable = useCallback(async () => {
    if (typeof window === "undefined") return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const API = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    if (!API) { setVoiceState("unsupported"); return; }

    try {
      await navigator.mediaDevices.getUserMedia({ audio: true });
      setMicPermission("granted");
    } catch {
      setMicPermission("denied");
      setVoiceState("permission_denied");
      return;
    }

    enabledRef.current = true;
    modeRef.current    = "wake";

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rec: any = new API();
    rec.continuous     = true;
    rec.interimResults = true;  // enables live transcript in diagnostic panel
    rec.lang           = "en-US";

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rec.onresult = (e: any) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const text = (e.results[i][0].transcript as string).trim();

        if (!e.results[i].isFinal) {
          setInterimTranscript(text);
          continue;
        }

        // Final result
        setInterimTranscript("");
        setLastTranscript(text);

        const lower    = text.toLowerCase();
        // Strip punctuation for robust wake matching ("hi, atlas" → "hi atlas")
        const cleanLow = lower.replace(/[^a-z\s]/g, "");

        if (modeRef.current === "wake") {
          if (ATLAS_WAKE_PHRASES.some((p) => cleanLow.includes(p))) {
            stopRec(true);
            const greeting = getAtlasGreeting();
            setVoiceState("awake_greeting");
            onWakeRef.current(greeting);
            speakText(greeting, () => {
              if (enabledRef.current) {
                modeRef.current = "command";
                setVoiceState("command_listening");
                startSilenceTimer();
                startRec();
              }
            });
          }
        } else if (modeRef.current === "command") {
          if (text && !ATLAS_WAKE_PHRASES.some((p) => cleanLow.includes(p))) {
            clearSilence();
            setVoiceState("thinking");
            stopRec(true);
            onCommandRef.current(text);
          }
        }
      }
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rec.onerror = (e: any) => {
      const code: string = e.error ?? "unknown";
      setLastError(code);
      if (code === "not-allowed" || code === "service-not-allowed") {
        setMicPermission("denied");
        setVoiceState("permission_denied");
        enabledRef.current = false;
      }
      // no-speech / audio-capture errors are non-fatal — onend will restart
    };

    rec.onend = () => {
      if (!stopIntentRef.current && enabledRef.current) {
        try { rec.start(); } catch { /* ignore double-start race */ }
      }
    };

    recognitionRef.current = rec;
    setVoiceState("wake_listening");
    startRec();
  }, [setVoiceState, speakText, startSilenceTimer, startRec, stopRec]);

  const disable = useCallback(() => {
    enabledRef.current = false;
    clearSilence();
    cancelSpeech();
    stopRec(true);
    recognitionRef.current = null;
    setInterimTranscript("");
    setIsTtsSpeaking(false);
    setQueueLength(0);
    setVoiceState("voice_off");
  }, [cancelSpeech, stopRec, setVoiceState]);

  useEffect(() => {
    return () => {
      enabledRef.current = false;
      clearSilence();
      try { recognitionRef.current?.stop(); } catch { /* ignore */ }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const isSupported =
    typeof window !== "undefined" &&
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    !!((window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition);

  return {
    voiceState,
    voiceStateRef,
    enable,
    disable,
    speakText,
    enqueueSpeech,
    cancelSpeech,
    setOnQueueDrained,
    resumeCommandListening,
    isSupported,
    isTtsSpeaking,
    // Diagnostics
    lastTranscript,
    interimTranscript,
    lastError,
    micPermission,
    // Latency diagnostics
    queueLength,
    lastTtsStartDelayMs,
    lastUtteranceDurationMs,
    lastCancelAt,
  };
}
