import { asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "./index";
import { assistantConversations, assistantRatings, assistantTurns } from "./schema";

export const ASSISTANT_TURN_STATUSES = ["ok", "assistant_failed", "assistant_unavailable"] as const;
export type AssistantTurnStatus = (typeof ASSISTANT_TURN_STATUSES)[number];

export const ASSISTANT_RATING_VALUES = ["up", "down"] as const;
export type AssistantRatingValue = (typeof ASSISTANT_RATING_VALUES)[number];

export type AssistantConversationListItem = {
  id: string;
  locale: string;
  createdAt: string;
  updatedAt: string;
  turnCount: number;
  lastUserText: string;
  upCount: number;
  downCount: number;
};

export type AssistantTurnRecord = {
  id: string;
  userText: string;
  assistantText: string | null;
  shownSlugs: string[];
  status: string;
  createdAt: string;
  rating: { value: AssistantRatingValue; comment: string | null } | null;
};

export type AssistantConversationDetail = {
  id: string;
  locale: string;
  createdAt: string;
  updatedAt: string;
  turns: AssistantTurnRecord[];
};

function iso(value: Date): string {
  return value.toISOString();
}

export async function recordAssistantTurn(input: {
  conversationId: string;
  locale: string;
  userText: string;
  assistantText: string | null;
  shownSlugs: string[];
  status: AssistantTurnStatus;
}): Promise<string> {
  const now = new Date();
  await db
    .insert(assistantConversations)
    .values({
      id: input.conversationId,
      locale: input.locale,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: assistantConversations.id,
      set: { updatedAt: now },
    });

  const [row] = await db
    .insert(assistantTurns)
    .values({
      conversationId: input.conversationId,
      userText: input.userText,
      assistantText: input.assistantText,
      shownSlugs: input.shownSlugs,
      status: input.status,
      createdAt: now,
    })
    .returning({ id: assistantTurns.id });

  if (!row) throw new Error("assistant_turn_insert_failed");
  return row.id;
}

export async function findAssistantTurn(conversationId: string, turnId: string) {
  const [row] = await db
    .select({
      id: assistantTurns.id,
      conversationId: assistantTurns.conversationId,
      status: assistantTurns.status,
    })
    .from(assistantTurns)
    .where(eq(assistantTurns.id, turnId))
    .limit(1);
  if (!row || row.conversationId !== conversationId) return null;
  return row;
}

export async function saveAssistantRating(input: {
  turnId: string;
  value: AssistantRatingValue;
  comment: string | null;
}): Promise<void> {
  const now = new Date();
  await db
    .insert(assistantRatings)
    .values({
      turnId: input.turnId,
      value: input.value,
      comment: input.comment,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: assistantRatings.turnId,
      set: {
        value: input.value,
        comment: input.comment,
        updatedAt: now,
      },
    });
}

export async function listAssistantConversations(limit = 80): Promise<AssistantConversationListItem[]> {
  const conversations = await db
    .select()
    .from(assistantConversations)
    .orderBy(desc(assistantConversations.updatedAt))
    .limit(limit);
  if (conversations.length === 0) return [];

  const ids = conversations.map((row) => row.id);
  const turns = await db
    .select()
    .from(assistantTurns)
    .where(inArray(assistantTurns.conversationId, ids))
    .orderBy(asc(assistantTurns.createdAt));
  const turnIds = turns.map((row) => row.id);
  const ratings =
    turnIds.length === 0
      ? []
      : await db.select().from(assistantRatings).where(inArray(assistantRatings.turnId, turnIds));
  const ratingByTurn = new Map(ratings.map((row) => [row.turnId, row]));

  const turnsByConversation = new Map<string, typeof turns>();
  for (const turn of turns) {
    const list = turnsByConversation.get(turn.conversationId) ?? [];
    list.push(turn);
    turnsByConversation.set(turn.conversationId, list);
  }

  return conversations.map((conversation) => {
    const conversationTurns = turnsByConversation.get(conversation.id) ?? [];
    let upCount = 0;
    let downCount = 0;
    for (const turn of conversationTurns) {
      const rating = ratingByTurn.get(turn.id);
      if (rating?.value === "up") upCount += 1;
      if (rating?.value === "down") downCount += 1;
    }
    const last = conversationTurns[conversationTurns.length - 1];
    return {
      id: conversation.id,
      locale: conversation.locale,
      createdAt: iso(conversation.createdAt),
      updatedAt: iso(conversation.updatedAt),
      turnCount: conversationTurns.length,
      lastUserText: last?.userText ?? "",
      upCount,
      downCount,
    };
  });
}

export async function getAssistantConversation(id: string): Promise<AssistantConversationDetail | null> {
  const [conversation] = await db
    .select()
    .from(assistantConversations)
    .where(eq(assistantConversations.id, id))
    .limit(1);
  if (!conversation) return null;

  const turns = await db
    .select()
    .from(assistantTurns)
    .where(eq(assistantTurns.conversationId, id))
    .orderBy(asc(assistantTurns.createdAt));
  const turnIds = turns.map((row) => row.id);
  const ratings =
    turnIds.length === 0
      ? []
      : await db.select().from(assistantRatings).where(inArray(assistantRatings.turnId, turnIds));
  const ratingByTurn = new Map(ratings.map((row) => [row.turnId, row]));

  return {
    id: conversation.id,
    locale: conversation.locale,
    createdAt: iso(conversation.createdAt),
    updatedAt: iso(conversation.updatedAt),
    turns: turns.map((turn) => {
      const rating = ratingByTurn.get(turn.id);
      const value = rating?.value === "up" || rating?.value === "down" ? rating.value : null;
      return {
        id: turn.id,
        userText: turn.userText,
        assistantText: turn.assistantText,
        shownSlugs: turn.shownSlugs ?? [],
        status: turn.status,
        createdAt: iso(turn.createdAt),
        rating: value ? { value, comment: rating?.comment ?? null } : null,
      };
    }),
  };
}
