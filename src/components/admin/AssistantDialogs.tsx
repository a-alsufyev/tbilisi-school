import { useEffect, useState } from "react";

type ConversationListItem = {
  id: string;
  locale: string;
  createdAt: string;
  updatedAt: string;
  turnCount: number;
  lastUserText: string;
  upCount: number;
  downCount: number;
};

type ConversationTurn = {
  id: string;
  userText: string;
  assistantText: string | null;
  shownSlugs: string[];
  status: string;
  createdAt: string;
  rating: { value: "up" | "down"; comment: string | null } | null;
};

type ConversationDetail = {
  id: string;
  locale: string;
  createdAt: string;
  updatedAt: string;
  turns: ConversationTurn[];
};

type AssistantDialogsProps = {
  onUnauthorized: () => void;
};

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function statusLabel(status: string): string {
  if (status === "ok") return "Ответ получен";
  if (status === "assistant_unavailable") return "Ассистент не настроен";
  if (status === "assistant_failed") return "Сбой ответа";
  return status;
}

function turnWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return "ход";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "хода";
  return "ходов";
}

function ratingLabel(turn: ConversationTurn): string {
  if (!turn.rating) return "Без оценки";
  if (turn.rating.value === "up") return "Полезно";
  return turn.rating.comment ? `Не полезно: ${turn.rating.comment}` : "Не полезно";
}

export default function AssistantDialogs({ onUnauthorized }: AssistantDialogsProps) {
  const [list, setList] = useState<ConversationListItem[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ConversationDetail | null>(null);
  const [error, setError] = useState(false);
  const [detailError, setDetailError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch("/api/admin/assistant/conversations");
        if (response.status === 401) {
          onUnauthorized();
          return;
        }
        if (!response.ok) throw new Error("load failed");
        const data = (await response.json()) as ConversationListItem[];
        if (!cancelled) setList(data);
      } catch {
        if (!cancelled) setError(true);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [onUnauthorized]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      setDetailError(false);
      return;
    }
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch(`/api/admin/assistant/conversations/${selectedId}`);
        if (response.status === 401) {
          onUnauthorized();
          return;
        }
        if (!response.ok) throw new Error("load failed");
        const data = (await response.json()) as ConversationDetail;
        if (!cancelled) {
          setDetail(data);
          setDetailError(false);
        }
      } catch {
        if (!cancelled) {
          setDetail(null);
          setDetailError(true);
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [selectedId, onUnauthorized]);

  return (
    <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-[320px_minmax(0,1fr)]">
      <aside className="flex min-h-0 flex-col border-gray-200 bg-white md:border-r">
        <div className="border-b border-gray-100 p-4">
          <h2 className="text-lg font-semibold text-gray-900">Диалоги</h2>
          <p className="mt-1 text-sm text-gray-500">Анонимные переписки с ассистентом.</p>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {list === null && !error && <p className="px-2 py-3 text-sm text-gray-500">Загрузка...</p>}
          {error && <p className="px-2 py-3 text-sm text-red-600">Не удалось загрузить диалоги</p>}
          {list && list.length === 0 && <p className="px-2 py-3 text-sm text-gray-500">Пока нет диалогов.</p>}
          {list?.map((item) => {
            const active = item.id === selectedId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className={`mb-1 w-full rounded-md px-3 py-2 text-left ${
                  active ? "bg-indigo-50 text-indigo-800" : "text-gray-800 hover:bg-gray-50"
                }`}
              >
                <span className="block truncate text-sm font-medium">{item.lastUserText || "Без текста"}</span>
                <span className="mt-0.5 block text-xs text-gray-500">
                  {formatWhen(item.updatedAt)} · {item.locale} · {item.turnCount} {turnWord(item.turnCount)}
                  {item.upCount + item.downCount > 0 ? ` · +${item.upCount} / −${item.downCount}` : ""}
                </span>
              </button>
            );
          })}
        </div>
      </aside>
      <section className="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
        {!selectedId && <p className="text-sm text-gray-500">Выберите диалог слева.</p>}
        {detailError && <p className="text-sm text-red-600">Не удалось загрузить диалог</p>}
        {detail && (
          <div className="max-w-3xl space-y-4">
            <div>
              <h3 className="text-base font-semibold text-gray-900">Переписка</h3>
              <p className="mt-1 text-xs text-gray-500">
                {detail.locale} · начат {formatWhen(detail.createdAt)} · id {detail.id}
              </p>
            </div>
            {detail.turns.map((turn) => (
              <article key={turn.id} className="rounded-xl border border-gray-200 bg-white p-4">
                <p className="text-xs text-gray-500">{formatWhen(turn.createdAt)}</p>
                <p className="mt-2 whitespace-pre-wrap text-sm text-gray-900">
                  <span className="font-medium">Пользователь: </span>
                  {turn.userText}
                </p>
                <p className="mt-2 whitespace-pre-wrap text-sm text-gray-800">
                  <span className="font-medium">Ассистент: </span>
                  {turn.assistantText || "—"}
                </p>
                {turn.shownSlugs.length > 0 && (
                  <p className="mt-2 text-xs text-gray-500">Школы: {turn.shownSlugs.join(", ")}</p>
                )}
                <p className="mt-2 text-xs text-gray-500">
                  {statusLabel(turn.status)} · {ratingLabel(turn)}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
