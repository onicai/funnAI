export type ChirpKind = "chirp" | "cheer" | "squawk";

export interface VoiceListenHandlers {
  onInterim?: (text: string) => void;
  onFinal: (text: string) => void;
  onError?: (reason: string) => void;
  onEnd?: () => void;
}

let audioCtx: AudioContext | null = null;

export function isSpeechInputSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    ("SpeechRecognition" in window || "webkitSpeechRecognition" in window)
  );
}

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined"
  );
}

/**
 * Play a lightweight Web Audio parrot chirp/squawk with zero external audio assets.
 */
export function playParrotChirp(kind: ChirpKind = "chirp"): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => undefined);
    }
    const now = audioCtx.currentTime;
    const notes =
      kind === "cheer"
        ? [880, 1180, 1480]
        : kind === "squawk"
          ? [720, 960, 620]
          : [920, 1260];

    notes.forEach((freq, i) => {
      if (!audioCtx) return;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      const t0 = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t0);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.18, t0 + 0.045);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.exponentialRampToValueAtTime(0.055, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.06);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.065);
    });
  } catch {
    // ignore Web Audio blocks on browsers without user gesture
  }
}

function pickAiraVoice(): SpeechSynthesisVoice | null {
  if (!isSpeechSynthesisSupported()) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const preferred = ["Samantha", "Google US English", "Karen", "Moira", "Tessa", "Serena", "Daniel"];
  for (const name of preferred) {
    const hit = voices.find((v) => v.name?.includes(name) && /^en/i.test(v.lang || ""));
    if (hit) return hit;
  }
  return voices.find((v) => /^en/i.test(v.lang || "")) || voices[0] || null;
}

export function stopVoiceSpeech(): void {
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function speakWithAira(
  text: string,
  options: {
    chirp?: ChirpKind | false;
    onStart?: () => void;
    onEnd?: () => void;
  } = {}
): void {
  const cleaned = text.replace(/\n+/g, ". ").replace(/\*/g, "").trim().slice(0, 320);
  if (!cleaned) return;
  stopVoiceSpeech();
  if (options.chirp !== false) {
    playParrotChirp(options.chirp || "chirp");
  }
  if (!isSpeechSynthesisSupported()) {
    options.onStart?.();
    setTimeout(() => options.onEnd?.(), Math.min(2400, Math.max(900, cleaned.length * 32)));
    return;
  }
  try {
    const utter = new SpeechSynthesisUtterance(cleaned);
    const voice = pickAiraVoice();
    if (voice) utter.voice = voice;
    utter.rate = 1.05;
    utter.pitch = 1.14;
    utter.onstart = () => options.onStart?.();
    utter.onend = () => options.onEnd?.();
    utter.onerror = () => options.onEnd?.();
    window.speechSynthesis.speak(utter);
  } catch {
    options.onEnd?.();
  }
}

export function startVoiceListening(handlers: VoiceListenHandlers): { stop: () => void } | null {
  if (!isSpeechInputSupported()) return null;
  const SpeechRec =
    (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any }).SpeechRecognition ||
    (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;
  if (!SpeechRec) return null;

  stopVoiceSpeech();
  const rec = new SpeechRec();
  rec.lang = "en-US";
  rec.interimResults = true;
  rec.maxAlternatives = 1;

  let finalTranscript = "";
  let delivered = false;

  rec.onresult = (ev: any) => {
    let interim = "";
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const t = ev.results[i][0]?.transcript || "";
      if (ev.results[i].isFinal) finalTranscript += t + " ";
      else interim += t;
    }
    const cur = (finalTranscript || interim).trim();
    if (cur) handlers.onInterim?.(cur);
  };

  rec.onerror = (ev: any) => {
    handlers.onError?.(ev?.error || "speech_error");
  };

  rec.onend = () => {
    const spoken = finalTranscript.trim();
    if (spoken && !delivered) {
      delivered = true;
      handlers.onFinal(spoken);
    }
    handlers.onEnd?.();
  };

  rec.start();
  return {
    stop: () => {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    },
  };
}
