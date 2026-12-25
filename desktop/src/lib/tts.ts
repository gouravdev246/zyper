export type VoiceReplyMode = "voice-only" | "always" | "muted";
export type ConversationMode = "smart" | "continuous" | "single";

export interface SpeakResult {
  engine: "edge" | "browser" | "none";
  interrupted: boolean;
}

const MAX_BROWSER_SPEECH_CHARS = 900;

let activeAudio: HTMLAudioElement | null = null;
let activeCancelResolver: (() => void) | null = null;

export function cleanTextForSpeech(rawText: string): string {
  const cleaned = rawText
    .replace(/```[\s\S]*?```/g, " code snippet omitted ")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[`*_~#>]/g, " ")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length <= MAX_BROWSER_SPEECH_CHARS) {
    return cleaned;
  }
  const sliced = cleaned.slice(0, MAX_BROWSER_SPEECH_CHARS);
  const lastSentenceEnd = Math.max(
    sliced.lastIndexOf("."),
    sliced.lastIndexOf("!"),
    sliced.lastIndexOf("?"),
  );
  return lastSentenceEnd > 120
    ? sliced.slice(0, lastSentenceEnd + 1)
    : `${sliced}...`;
}

export function stopSpeaking(): void {
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.src = "";
    } catch {
      // Ignore audio teardown errors.
    }
    activeAudio = null;
  }

  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speechSynthesis cancel errors.
    }
  }

  if (activeCancelResolver) {
    const resolve = activeCancelResolver;
    activeCancelResolver = null;
    resolve();
  }
}

function playAudioBase64(
  audioBase64: string,
  mimeType = "audio/mpeg",
): Promise<{ played: boolean; interrupted: boolean }> {
  return new Promise((resolve) => {
    const audio = new Audio(`data:${mimeType};base64,${audioBase64}`);
    activeAudio = audio;
    let settled = false;

    const finish = (played: boolean, interrupted: boolean) => {
      if (settled) return;
      settled = true;
      if (activeAudio === audio) {
        activeAudio = null;
      }
      activeCancelResolver = null;
      resolve({ played, interrupted });
    };

    activeCancelResolver = () => finish(false, true);

    audio.onended = () => finish(true, false);
    audio.onerror = () => finish(false, false);

    void audio.play().catch(() => finish(false, false));
  });
}

function pickPreferredVoice(
  voices: SpeechSynthesisVoice[],
): SpeechSynthesisVoice | null {
  const preferredNames = [
    "aria",
    "jenny",
    "natural",
    "zira",
    "david",
    "mark",
  ];
  for (const needle of preferredNames) {
    const match = voices.find(
      (v) =>
        v.lang.toLowerCase().startsWith("en") &&
        v.name.toLowerCase().includes(needle),
    );
    if (match) return match;
  }
  return (
    voices.find((v) => v.lang.toLowerCase().startsWith("en-us")) ??
    voices.find((v) => v.lang.toLowerCase().startsWith("en")) ??
    null
  );
}

function speakWithBrowserFallback(text: string): Promise<SpeakResult> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return Promise.resolve({ engine: "none", interrupted: false });
  }

  const spokenText = cleanTextForSpeech(text);
  if (!spokenText) {
    return Promise.resolve({ engine: "none", interrupted: false });
  }

  return new Promise((resolve) => {
    let settled = false;

    const finish = (interrupted: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(safetyTimer);
      activeCancelResolver = null;
      resolve({ engine: "browser", interrupted });
    };

    activeCancelResolver = () => finish(true);

    const utterance = new SpeechSynthesisUtterance(spokenText);
    const voices = window.speechSynthesis.getVoices();
    const preferred = pickPreferredVoice(voices);
    if (preferred) {
      utterance.voice = preferred;
    }
    utterance.rate = 1.02;

    utterance.onend = () => finish(false);
    utterance.onerror = () => finish(true);

    const estimatedMs = Math.min(45000, Math.max(5000, spokenText.length * 85));
    const safetyTimer = setTimeout(() => finish(false), estimatedMs);

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      finish(true);
    }
  });
}

export async function speakText(
  text: string,
  options?: {
    audioBase64?: string | null;
    mimeType?: string;
  },
): Promise<SpeakResult> {
  stopSpeaking();

  if (options?.audioBase64) {
    const { played, interrupted } = await playAudioBase64(
      options.audioBase64,
      options.mimeType ?? "audio/mpeg",
    );
    if (played || interrupted) {
      return { engine: "edge", interrupted };
    }
  }

  return speakWithBrowserFallback(text);
}

export function playFollowUpCue(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return Promise.resolve();

  return new Promise((resolve) => {
    try {
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.15);
      osc.onended = () => {
        void ctx.close().catch(() => {});
        resolve();
      };
    } catch {
      resolve();
    }
  });
}
