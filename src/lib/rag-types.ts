import type { CropId } from "./types";

/* Shapes shared by the knowledge sources admin page, the chat page and their APIs. */

export type KbSourceKind = "text" | "pdf" | "docx" | "image";
export type KbSourceStatus = "processing" | "ready" | "failed";

export type KbSourceRow = {
  id: string;
  title: string;
  kind: KbSourceKind;
  /** null = not tied to one crop */
  crop: CropId | null;
  status: KbSourceStatus;
  /** Set when status is "failed". */
  error?: string;
  /** Off = kept, but the AI doesn't read it. */
  enabled: boolean;
  /** Indexed with another embedding model (e.g. in mock mode): the AI can't read it until reprocessed. */
  stale: boolean;
  chunks: number;
  chars: number;
  fileName?: string;
  fileBytes?: number;
  by: string;
  updatedAt: string;
};

export type KbSourceDetail = KbSourceRow & { text: string };

/** Vercel rejects request bodies over 4.5 MB, so files stop a little below that. */
export const KB_FILE_MAX_BYTES = 4 * 1024 * 1024;
export const KB_TEXT_MAX_CHARS = 300_000;
export const KB_PDF_MAX_PAGES = 60;
export const KB_FILE_ACCEPT = ".pdf,.docx,.txt,.md,.csv,.jpg,.jpeg,.png,.webp";

export const CHAT_MAX_CHARS = 1000;
/** Messages of the conversation sent with each question (the question included). */
export const CHAT_MAX_TURNS = 9;

export type ChatTurn = { role: "user" | "assistant"; text: string };

export type ChatSource = { kind: "kb"; title: string } | { kind: "web"; title: string; url: string };

export type ChatReply = {
  answer: string;
  sources: ChatSource[];
  /** used = web results support the answer; none = the AI didn't search; unavailable = search is off or over quota */
  web: "used" | "none" | "unavailable";
  /** Google's "search suggestions" HTML, which must be shown next to grounded answers. */
  searchHtml?: string;
};
