/**
 * Browser-based Speech Recognition using Web Speech API.
 * Provides real-time, continuous speech-to-text.
 */

// Type declarations for Web Speech API
interface SpeechRecognitionEvent extends Event {
  results: SpeechRecognitionResultList;
  resultIndex: number;
}

interface SpeechRecognitionResultList {
  length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
  isFinal: boolean;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: Event & { error: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}

// Web Speech API language codes (BCP-47)
const SPEECH_LANG_CODES: Record<string, string> = {
  en: "en-US",
  es: "es-ES",
  fr: "fr-FR",
  de: "de-DE",
  it: "it-IT",
  pt: "pt-BR",
  "zh-CN": "zh-CN",
  ja: "ja-JP",
  ko: "ko-KR",
  ru: "ru-RU",
  ar: "ar-SA",
  hi: "hi-IN",
};

export class SpeechRecognizer {
  private recognition: SpeechRecognitionInstance | null = null;
  private isRunning = false;
  private onResult: (text: string, isFinal: boolean) => void;
  private lang: string;
  private shouldRestart = true;

  constructor(
    lang: string,
    onResult: (text: string, isFinal: boolean) => void
  ) {
    this.lang = lang;
    this.onResult = onResult;
  }

  start() {
    if (this.isRunning) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SpeechRecognitionCtor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      console.error("[STT] Speech Recognition not supported in this browser. Use Chrome.");
      return;
    }

    // Stop any existing instance first
    if (this.recognition) {
      try { this.recognition.stop(); } catch { /* ignore */ }
      this.recognition = null;
    }

    this.shouldRestart = true;

    const recognition = new SpeechRecognitionCtor() as SpeechRecognitionInstance;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = SPEECH_LANG_CODES[this.lang] || this.lang;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0].transcript.trim();
        if (transcript) {
          this.onResult(transcript, result.isFinal);
        }
      }
    };

    recognition.onerror = (event) => {
      if (event.error !== "no-speech" && event.error !== "aborted") {
        console.warn("[STT] Error:", event.error);
      }
    };

    recognition.onend = () => {
      this.isRunning = false;
      // Auto-restart for continuous recognition (Chrome stops after ~60s of silence)
      if (this.shouldRestart) {
        setTimeout(() => {
          if (this.shouldRestart) {
            try {
              recognition.start();
            } catch {
              // If we can't restart, create a new instance
              this.start();
            }
          }
        }, 200);
      }
    };

    recognition.onstart = () => {
      this.isRunning = true;
      console.log("[STT] Listening in:", recognition.lang);
    };

    this.recognition = recognition;

    try {
      recognition.start();
    } catch (e) {
      console.error("[STT] Failed to start:", e);
    }
  }

  stop() {
    this.shouldRestart = false;
    this.isRunning = false;
    if (this.recognition) {
      try {
        this.recognition.abort();
      } catch {
        // ignore
      }
      this.recognition = null;
    }
  }

  setLang(lang: string) {
    this.lang = lang;
    // Restart with new language
    if (this.isRunning || this.shouldRestart) {
      this.stop();
      setTimeout(() => this.start(), 300);
    }
  }

  get running() {
    return this.isRunning;
  }
}

// Pre-load voices (they load asynchronously in some browsers)
let voicesLoaded = false;
let cachedVoices: SpeechSynthesisVoice[] = [];

function loadVoices(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !window.speechSynthesis) return [];
  
  if (!voicesLoaded) {
    cachedVoices = window.speechSynthesis.getVoices();
    if (cachedVoices.length > 0) {
      voicesLoaded = true;
    }
    // Also listen for the voiceschanged event (Chrome fires this asynchronously)
    window.speechSynthesis.onvoiceschanged = () => {
      cachedVoices = window.speechSynthesis.getVoices();
      voicesLoaded = true;
    };
  }
  return cachedVoices;
}

export type VoiceSettings = {
  voiceName: string; // "" = auto-select
  pitch: number;     // 0.5 – 2.0, default 1.0
  rate: number;      // 0.5 – 2.0, default 1.05
};

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  voiceName: "",
  pitch: 1.0,
  rate: 1.05,
};

/**
 * Returns available voices for a given language code.
 */
export function getVoicesForLang(lang: string): { name: string; label: string }[] {
  const voices = loadVoices();
  const bcp47 = SPEECH_LANG_CODES[lang] || lang;
  const prefix = bcp47.split("-")[0];
  return voices
    .filter(v => v.lang === bcp47 || v.lang.startsWith(prefix))
    .map(v => ({
      name: v.name,
      label: `${v.name} (${v.lang})${v.localService ? "" : " ☁️"}`,
    }));
}

/**
 * Speaks text using the browser's SpeechSynthesis API.
 */
export function speakText(
  text: string,
  lang: string,
  settings?: VoiceSettings
): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      console.warn("[TTS] SpeechSynthesis not supported");
      resolve();
      return;
    }

    // Cancel any ongoing speech to avoid queue buildup
    window.speechSynthesis.cancel();

    const opts = settings || DEFAULT_VOICE_SETTINGS;
    const utterance = new SpeechSynthesisUtterance(text);
    const bcp47lang = SPEECH_LANG_CODES[lang] || lang;
    utterance.lang = bcp47lang;
    utterance.rate = opts.rate;
    utterance.pitch = opts.pitch;
    utterance.volume = 1.0;

    // Voice selection: prefer user-chosen voice, then auto-select by language
    const voices = loadVoices();
    if (opts.voiceName) {
      const chosen = voices.find(v => v.name === opts.voiceName);
      if (chosen) utterance.voice = chosen;
    } else {
      const langPrefix = bcp47lang.split("-")[0];
      const exactVoice = voices.find(v => v.lang === bcp47lang);
      const prefixVoice = voices.find(v => v.lang.startsWith(langPrefix));
      if (exactVoice) utterance.voice = exactVoice;
      else if (prefixVoice) utterance.voice = prefixVoice;
    }

    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();

    window.speechSynthesis.speak(utterance);

    // Chrome bug workaround for long utterances
    const resumeInterval = setInterval(() => {
      if (!window.speechSynthesis.speaking) {
        clearInterval(resumeInterval);
      } else {
        window.speechSynthesis.pause();
        window.speechSynthesis.resume();
      }
    }, 10000);

    utterance.onend = () => {
      clearInterval(resumeInterval);
      resolve();
    };
  });
}
