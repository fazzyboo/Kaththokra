import { z } from "zod";
import { CHAT_MAX_CHARS, CHAT_MAX_TURNS } from "@/lib/rag-types";
import { requireFarmer } from "@/server/auth/session";
import { readJson, wrap } from "@/server/http/handler";
import { enforceRateLimit } from "@/server/lib/ratelimit";
import { chat } from "@/server/services/chat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Body = z.object({
  messages: z
    .array(
      z.discriminatedUnion("role", [
        z.object({ role: z.literal("user"), text: z.string().trim().min(1).max(CHAT_MAX_CHARS) }),
        z.object({ role: z.literal("assistant"), text: z.string().trim().min(1).max(6000) }),
      ]),
    )
    .min(1)
    .max(CHAT_MAX_TURNS)
    .refine((m) => m[0].role === "user" && m[m.length - 1].role === "user", "must start and end with a user message"),
  /** The voice agent: short answers without lists. */
  voice: z.boolean().optional(),
});

/** POST /api/chat { messages, voice? } → { answer, sources, web, searchHtml? }. Signed-in farmers; nothing is stored. */
export const POST = wrap(async (req) => {
  const { user } = await requireFarmer();
  const { messages, voice } = await readJson(req, Body);
  await enforceRateLimit(`chat:user:${user._id}`, 8, 60);
  await enforceRateLimit(`chat:user-day:${user._id}`, 60, 24 * 60 * 60);
  return chat(messages, { voice });
});
