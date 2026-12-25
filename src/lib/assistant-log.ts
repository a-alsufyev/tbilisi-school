import {
  ASSISTANT_RATING_VALUES,
  findAssistantTurn,
  recordAssistantTurn,
  saveAssistantRating,
  type AssistantRatingValue,
  type AssistantTurnStatus,
} from "../db/assistant-queries";
import { isSafeSchoolIdentifier, normalizeUiLanguage } from "./schools";
import type { AssistantReply, AssistantTurn } from "./assistant";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_COMMENT = 500;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function latestUserText(messages: AssistantTurn[]): string {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index]?.role === "user") return messages[index].content;
  }
  return "";
}

export function shownSlugsFromReply(reply: AssistantReply): string[] {
  const schools = reply.comparison && reply.comparison.length >= 2 ? reply.comparison : reply.schools;
  return schools
    .map((school) => school.slug)
    .filter((slug) => isSafeSchoolIdentifier(slug))
    .slice(0, 30);
}

export async function logAssistantTurn(input: {
  conversationId: string;
  locale: string;
  userText: string;
  assistantText: string | null;
  shownSlugs: string[];
  status: AssistantTurnStatus;
}): Promise<string | null> {
  try {
    return await recordAssistantTurn({
      ...input,
      locale: normalizeUiLanguage(input.locale),
    });
  } catch (error) {
    console.error("[assistant] log failed", error);
    return null;
  }
}

export type ParsedAssistantRating = {
  conversationId: string;
  messageId: string;
  value: AssistantRatingValue;
  comment: string | null;
};

function isRatingValue(value: string): value is AssistantRatingValue {
  return (ASSISTANT_RATING_VALUES as readonly string[]).includes(value);
}

export function parseAssistantRating(body: unknown): ParsedAssistantRating | null {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  const conversationId = typeof record.conversationId === "string" ? record.conversationId.trim() : "";
  const messageId = typeof record.messageId === "string" ? record.messageId.trim() : "";
  const value = typeof record.value === "string" ? record.value.trim() : "";
  if (!isUuid(conversationId) || !isUuid(messageId) || !isRatingValue(value)) return null;

  let comment: string | null = null;
  if (record.comment != null) {
    if (typeof record.comment !== "string") return null;
    const trimmed = record.comment.trim();
    if (trimmed.length > MAX_COMMENT) return null;
    comment = trimmed || null;
  }
  if (value === "up") comment = null;
  return { conversationId, messageId, value, comment };
}

export async function rateAssistantTurn(input: ParsedAssistantRating): Promise<"ok" | "not_found" | "not_rateable"> {
  const turn = await findAssistantTurn(input.conversationId, input.messageId);
  if (!turn) return "not_found";
  if (turn.status !== "ok") return "not_rateable";
  await saveAssistantRating({
    turnId: turn.id,
    value: input.value,
    comment: input.comment,
  });
  return "ok";
}
