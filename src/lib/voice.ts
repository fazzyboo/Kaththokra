/*
  Browser speech for the voice agent: the Web Speech API, which TypeScript's DOM types only
  half cover. Chrome, Edge and Safari can listen; Firefox can't.
*/

export type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
};

type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | undefined {
  const w = window as unknown as Record<string, RecognitionCtor | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export const canListen = () => !!recognitionCtor();

export function newRecognition(lang: string): Recognition | null {
  const Ctor = recognitionCtor();
  if (!Ctor) return null;
  const r = new Ctor();
  r.lang = lang;
  r.interimResults = true;
  r.continuous = false;
  r.maxAlternatives = 1;
  return r;
}

/** Plain sentences of at most 180 characters: Chrome stops long utterances midway. */
export function speechParts(text: string): string[] {
  const plain = text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^\s*[-*•]\s+/gm, "");
  const out: string[] = [];
  for (const sentence of plain.split(/(?<=[।?!])\s*|(?<=\.)\s+|\n+/)) {
    let rest = sentence.trim();
    while (rest.length > 180) {
      const space = rest.lastIndexOf(" ", 180);
      const cut = space > 60 ? space : 180;
      out.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) out.push(rest);
  }
  return out;
}

/** The voices arrive a moment after the first call. Empty when the browser never lists any. */
export function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  const synth = window.speechSynthesis;
  const now = synth.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => {
      window.clearTimeout(timer);
      synth.removeEventListener("voiceschanged", done);
      resolve(synth.getVoices());
    };
    const timer = window.setTimeout(done, 1000);
    synth.addEventListener("voiceschanged", done);
  });
}

/** A voice for "bn-BD" or "en-US"; any variant of the language is better than none. */
export function pickVoice<V extends { lang: string }>(voices: V[], lang: string): V | undefined {
  const norm = (s: string) => s.replace("_", "-").toLowerCase();
  const want = norm(lang);
  return voices.find((v) => norm(v.lang) === want) ?? voices.find((v) => norm(v.lang).split("-")[0] === want.split("-")[0]);
}
