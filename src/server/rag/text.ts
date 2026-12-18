import "server-only";

/* Pure text helpers of the RAG pipeline: cleaning, chunking, similarity, citations, dose filter. */

const CHUNK_CHARS = 1200;
const OVERLAP_CHARS = 150;

export function cleanText(raw: string): string {
  return raw
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufeff]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Split text longer than `max` at sentence ends (also the Bangla danda), then at spaces, then anywhere. */
function splitLong(s: string, max: number): string[] {
  const out: string[] = [];
  let rest = s;
  while (rest.length > max) {
    const head = rest.slice(0, max);
    const sentence = Math.max(head.lastIndexOf("। "), head.lastIndexOf(". "), head.lastIndexOf("\n"));
    const space = head.lastIndexOf(" ");
    const cut = sentence > max / 2 ? sentence + 1 : space > max / 2 ? space : max;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

/** Paragraphs packed into chunks of about CHUNK_CHARS, each starting with the tail of the one before. */
export function chunkText(text: string): string[] {
  const parts = cleanText(text)
    .split(/\n{2,}/)
    .flatMap((p) => splitLong(p.trim(), CHUNK_CHARS))
    .filter(Boolean);
  const chunks: string[] = [];
  let cur = "";
  for (const p of parts) {
    if (cur && cur.length + p.length + 2 > CHUNK_CHARS) {
      chunks.push(cur);
      const tail = cur.slice(-OVERLAP_CHARS);
      const from = tail.search(/\s/);
      cur = from >= 0 ? tail.slice(from).trim() : "";
    }
    cur = cur ? `${cur}\n\n${p}` : p;
  }
  if (cur) chunks.push(cur);
  return chunks;
}

export function normalize(v: ArrayLike<number>): Float32Array {
  const out = Float32Array.from(v);
  let sum = 0;
  for (const x of out) sum += x * x;
  const len = Math.sqrt(sum) || 1;
  for (let i = 0; i < out.length; i++) out[i] /= len;
  return out;
}

/** Cosine similarity of two normalized vectors. */
export function dot(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) return 0;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

const toAscii = (s: string) => s.replace(/[০-৯]/g, (c) => String(c.charCodeAt(0) - 0x09e6));
const CITE = /[ \t]*\[\s*((?:K\s*[\d০-৯]+)(?:\s*[,;]\s*K\s*[\d০-৯]+)*)\s*\]/g;

/** Take the [K1] / [K1, K3] markers out of an answer. `cited` holds the 1-based numbers, in order. */
export function extractCitations(answer: string): { text: string; cited: number[] } {
  const cited: number[] = [];
  const text = answer.replace(CITE, (_m, list: string) => {
    for (const part of list.split(/[,;]/)) {
      const n = Number(toAscii(part).replace(/\D/g, ""));
      if (n && !cited.includes(n)) cited.push(n);
    }
    return "";
  });
  return { text: text.trim(), cited };
}

/*
  Pesticide doses are the paid prescription and must never come from the
  model. The prompt forbids them; this removes any sentence that still holds one, i.e. an amount
  of product in grams or millilitres per litre, hectare, acre, bigha or decimal.
*/
const AMOUNT = String.raw`[\d০-৯][\d০-৯.,\-–]*\s*(?:mg|ml|millilit\w*|g|gm|gms|grams?|cc|মি\.?\s*লি\.?|মিলি(?:লিটার)?|এমএল|গ্রাম|গ্রা\.?|সিসি)(?![a-z])`;
const PER = String.raw`(?:lit(?:re|er)s?|l\b|ha\b|hectares?|acres?|bighas?|decimals?|লিটার|লি\.|হেক্টর|একর|বিঘা|শতক|শতাংশ)`;
const DOSE = new RegExp(`${AMOUNT}[^।\\n]{0,60}?${PER}|${PER}[^।.\\n]{0,40}?${AMOUNT}`, "i");

export function stripDoses(answer: string): { text: string; removed: boolean } {
  let removed = false;
  const text = answer
    .split("\n")
    .map((line) => {
      if (!DOSE.test(line)) return line;
      const kept = line.split(/(?<=[।!?]|(?<![\d০-৯])\.)\s+/).filter((s) => !DOSE.test(s));
      removed = true;
      return kept.join(" ");
    })
    .filter((line, i, all) => line.trim() || (i > 0 && all[i - 1].trim()))
    .join("\n")
    .trim();
  return { text, removed };
}
