import { plainAssistantReply } from "./assistant-text";
import { costCurrencyOf, costPeriodOf, costYearOf, isCostStatus } from "./cost";
import { isSupportedUiLang } from "./schools";
import type { School } from "../types";

const STORAGE_KEY = "tbilisi-school-assistant-dialogue";
const MAX_STORED_TURNS = 24;

export type DialogueTurn = {
  role: "user" | "assistant";
  content: string;
  schools?: School[];
  comparison?: School[];
  messageId?: string;
  rating?: "up" | "down";
  ratingComment?: string;
};

type DialogueState = {
  conversationId: string;
  turns: DialogueTurn[];
  draft: string;
  pending: boolean;
  error: string | null;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function newConversationId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const nibble = Math.floor(Math.random() * 16);
    const value = char === "x" ? nibble : (nibble & 0x3) | 0x8;
    return value.toString(16);
  });
}

function asConversationId(value: unknown): string {
  return typeof value === "string" && UUID_RE.test(value) ? value : newConversationId();
}

type Listener = () => void;

function stringList(value: unknown, legacy?: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === "string" && item.trim() !== "");
  }
  if (typeof legacy === "string" && legacy.trim()) return [legacy.trim()];
  return [];
}

function asSchool(value: unknown): School | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.slug !== "string") return null;
  const names = row.names && typeof row.names === "object" ? (row.names as Record<string, unknown>) : {};
  const rawLocale = typeof row.nameLocale === "string" ? row.nameLocale : "";
  const rawCostStatus = typeof row.costStatus === "string" ? row.costStatus : "";
  const costMin = typeof row.costMin === "number" ? row.costMin : null;
  const costMax = typeof row.costMax === "number" ? row.costMax : null;
  const rawCurrency = typeof row.costCurrency === "string" ? row.costCurrency : "";
  return {
    id: row.id,
    slug: row.slug,
    name: typeof row.name === "string" ? row.name : "",
    nameLocale: isSupportedUiLang(rawLocale) ? rawLocale : "en",
    names: {
      en: typeof names.en === "string" ? names.en : "",
      ru: typeof names.ru === "string" ? names.ru : "",
      ka: typeof names.ka === "string" ? names.ka : typeof names.ge === "string" ? names.ge : "",
      de: typeof names.de === "string" ? names.de : "",
      hy: typeof names.hy === "string" ? names.hy : "",
      tr: typeof names.tr === "string" ? names.tr : "",
    },
    address: typeof row.address === "string" ? row.address : "",
    coordinates: typeof row.coordinates === "string" ? row.coordinates : "",
    languages: typeof row.languages === "string" ? row.languages : "",
    website: typeof row.website === "string" ? row.website : undefined,
    costStatus: isCostStatus(rawCostStatus) ? rawCostStatus : costMin || costMax ? "approximate" : "unknown",
    costMin,
    costMax,
    costCurrency: costCurrencyOf({ costStatus: rawCostStatus, costMin, costMax, costCurrency: rawCurrency }),
    costYear: costYearOf({
      costStatus: rawCostStatus,
      costMin,
      costMax,
      costYear: typeof row.costYear === "number" ? row.costYear : null,
    }),
    costPeriod: costPeriodOf({
      costStatus: rawCostStatus,
      costMin,
      costMax,
      costPeriod: typeof row.costPeriod === "string" ? row.costPeriod : null,
    }),
    programs: stringList(row.programs, row.program),
    internationalStatuses: stringList(row.internationalStatuses ?? row.authorizations),
    accreditations: stringList(row.accreditations),
    comment: typeof row.comment === "string" ? row.comment : undefined,
    district: typeof row.district === "string" ? row.district : row.district === null ? null : undefined,
  };
}

function asSchools(value: unknown): School[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const schools = value.map(asSchool).filter((school): school is School => school !== null);
  return schools;
}

function asTurn(value: unknown): DialogueTurn | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if ((row.role !== "user" && row.role !== "assistant") || typeof row.content !== "string") return null;
  const raw = row.content.slice(0, 4000);
  const turn: DialogueTurn = {
    role: row.role,
    content: row.role === "assistant" ? plainAssistantReply(raw) || raw : raw,
  };
  const schools = asSchools(row.schools);
  const comparison = asSchools(row.comparison);
  if (schools && schools.length > 0) turn.schools = schools;
  if (comparison && comparison.length >= 2) turn.comparison = comparison.slice(0, 4);
  if (row.role === "assistant" && typeof row.messageId === "string" && UUID_RE.test(row.messageId)) {
    turn.messageId = row.messageId;
  }
  if (row.role === "assistant" && (row.rating === "up" || row.rating === "down")) {
    turn.rating = row.rating;
  }
  if (row.role === "assistant" && typeof row.ratingComment === "string" && row.ratingComment.trim()) {
    turn.ratingComment = row.ratingComment.trim().slice(0, 500);
  }
  return turn;
}

function load(): DialogueState {
  const blank: DialogueState = {
    conversationId: newConversationId(),
    turns: [],
    draft: "",
    pending: false,
    error: null,
  };
  if (typeof sessionStorage === "undefined") return blank;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return blank;
    const parsed = JSON.parse(raw) as { conversationId?: unknown; turns?: unknown; draft?: unknown; error?: unknown };
    const turns = Array.isArray(parsed.turns) ? parsed.turns.map(asTurn).filter((turn): turn is DialogueTurn => turn !== null) : [];
    return {
      conversationId: asConversationId(parsed.conversationId),
      turns: turns.slice(-MAX_STORED_TURNS),
      draft: typeof parsed.draft === "string" ? parsed.draft.slice(0, 4000) : "",
      pending: false,
      error: typeof parsed.error === "string" ? parsed.error : null,
    };
  } catch {
    return blank;
  }
}

function persist(current: DialogueState) {
  if (typeof sessionStorage === "undefined") return;
  try {
    const inFlight = current.pending && current.turns.at(-1)?.role === "user";
    const turns = inFlight ? current.turns.slice(0, -1) : current.turns;
    const draft = inFlight ? (current.turns.at(-1)?.content ?? current.draft) : current.draft;
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        conversationId: current.conversationId,
        turns: turns.slice(-MAX_STORED_TURNS),
        draft,
        error: current.error,
      }),
    );
  } catch {
    // The tab can keep the dialogue in memory when storage is unavailable.
  }
}

let state: DialogueState = load();
let requestId = 0;
const listeners = new Set<Listener>();

function emit() {
  persist(state);
  for (const listener of listeners) listener();
}

export function subscribeDialogue(listener: Listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getDialogue() {
  return state;
}

export function setDialogueDraft(draft: string) {
  if (state.draft === draft) return;
  state = { ...state, draft };
  emit();
}

export function clearDialogue() {
  requestId += 1;
  state = { conversationId: newConversationId(), turns: [], draft: "", pending: false, error: null };
  emit();
}

function errorKey(status: number, code: unknown): string {
  if (status === 503 || code === "assistant_unavailable") return "assistant.unavailable";
  if (status === 429 || code === "rate_limited") return "assistant.rateLimited";
  if (status === 400) return "assistant.invalid";
  return "assistant.error";
}

export async function sendDialogueMessage(locale: string | undefined) {
  const text = state.draft.trim();
  if (!text || state.pending) return;
  const id = ++requestId;

  const history = [
    ...state.turns.map((turn) => ({
      role: turn.role,
      content: turn.content,
      shown: (turn.comparison?.length ? turn.comparison : turn.schools)?.map((school) => school.slug),
    })),
    { role: "user" as const, content: text },
  ].slice(-12);

  state = {
    ...state,
    turns: [...state.turns, { role: "user", content: text }],
    draft: "",
    error: null,
    pending: true,
  };
  emit();

  try {
    const response = await fetch("/api/assistant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locale, conversationId: state.conversationId, messages: history }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      reply?: string;
      schools?: School[];
      comparison?: School[] | null;
      messageId?: string;
      error?: string;
    };
    if (id !== requestId) return;
    if (!response.ok || typeof data.reply !== "string") {
      state = {
        ...state,
        turns: state.turns.slice(0, -1),
        draft: state.draft || text,
        error: errorKey(response.status, data.error),
        pending: false,
      };
      emit();
      return;
    }
    if (id !== requestId) return;
    const schools = asSchools(data.schools) ?? [];
    const comparison = asSchools(data.comparison);
    const messageId = typeof data.messageId === "string" && UUID_RE.test(data.messageId) ? data.messageId : undefined;
    state = {
      ...state,
      turns: [
        ...state.turns,
        {
          role: "assistant",
          content: plainAssistantReply(data.reply) || data.reply,
          schools,
          comparison: comparison && comparison.length >= 2 ? comparison.slice(0, 4) : undefined,
          messageId,
        },
      ],
      pending: false,
    };
    emit();
  } catch {
    if (id !== requestId) return;
    state = {
      ...state,
      turns: state.turns.slice(0, -1),
      draft: state.draft || text,
      error: "assistant.error",
      pending: false,
    };
    emit();
  }
}

export async function rateAssistantReply(messageId: string, value: "up" | "down", comment?: string): Promise<boolean> {
  const turn = state.turns.find((item) => item.role === "assistant" && item.messageId === messageId);
  if (!turn) return false;
  const previous = { rating: turn.rating, ratingComment: turn.ratingComment };
  const nextComment = value === "down" ? comment?.trim().slice(0, 500) : undefined;
  state = {
    ...state,
    turns: state.turns.map((item) =>
      item.messageId === messageId
        ? { ...item, rating: value, ratingComment: nextComment || undefined }
        : item
    ),
  };
  emit();

  try {
    const response = await fetch("/api/assistant/rating", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        conversationId: state.conversationId,
        messageId,
        value,
        comment: nextComment || undefined,
      }),
    });
    if (response.ok) return true;
  } catch {
    // Keep the previous rating if the request never reached the server.
  }

  state = {
    ...state,
    turns: state.turns.map((item) =>
      item.messageId === messageId
        ? { ...item, rating: previous.rating, ratingComment: previous.ratingComment }
        : item
    ),
  };
  emit();
  return false;
}
