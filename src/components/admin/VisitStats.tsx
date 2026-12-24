import { useEffect, useState } from "react";

type VisitDay = { day: string; countries: { code: string; count: number }[] };
type SchoolInterest = {
  slug: string;
  name: string;
  views: number;
  websiteClicks: number;
  score: number;
};
type PageInterest = { target: string; count: number };
type EventStats = { schools: SchoolInterest[]; pages: PageInterest[] };

type VisitStatsProps = {
  onUnauthorized: () => void;
};

const regionNames = new Intl.DisplayNames(["ru"], { type: "region" });

const PAGE_LABELS: Record<string, string> = {
  home: "Главная",
  catalog: "Каталог",
  map: "Карта",
  assistant: "Ассистент",
};

function countryName(code: string): string {
  if (code === "unknown") return "Не определено";
  try {
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

function formatDay(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return iso;
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function pageLabel(target: string): string {
  return PAGE_LABELS[target] ?? target;
}

export default function VisitStats({ onUnauthorized }: VisitStatsProps) {
  const [days, setDays] = useState<VisitDay[] | null>(null);
  const [events, setEvents] = useState<EventStats | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [visitsResponse, eventsResponse] = await Promise.all([
          fetch("/api/admin/visits"),
          fetch("/api/admin/events"),
        ]);
        if (visitsResponse.status === 401 || eventsResponse.status === 401) {
          onUnauthorized();
          return;
        }
        if (!visitsResponse.ok || !eventsResponse.ok) throw new Error("load failed");
        const visitData = (await visitsResponse.json()) as VisitDay[];
        const eventData = (await eventsResponse.json()) as EventStats;
        if (!cancelled) {
          setDays(visitData);
          setEvents(eventData);
        }
      } catch {
        if (!cancelled) setError(true);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [onUnauthorized]);

  return (
    <section className="flex-1 min-h-0 overflow-y-auto p-4 md:p-8">
      <div className="max-w-3xl space-y-10">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Статистика</h2>
          <p className="mt-1 text-sm text-gray-500">Посещения по странам за каждый день.</p>
          {days === null && !error && <p className="mt-6 text-sm text-gray-500">Загрузка...</p>}
          {error && <p className="mt-6 text-sm text-red-600">Не удалось загрузить статистику</p>}
          {days && days.length === 0 && <p className="mt-6 text-sm text-gray-500">Пока нет посещений.</p>}
          {days && days.length > 0 && (
            <ul className="mt-6 divide-y divide-gray-200 border-y border-gray-200">
              {days.map((day) => (
                <li key={day.day} className="py-3 text-sm text-gray-900">
                  <span className="font-medium">{formatDay(day.day)}</span>
                  <span> — </span>
                  {day.countries.map((country, index) => (
                    <span key={country.code}>
                      {index > 0 ? ", " : ""}
                      {countryName(country.code)} {country.count}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          )}
        </div>

        {events && (
          <>
            <div>
              <h3 className="text-base font-semibold text-gray-900">Популярные школы за 30 дней</h3>
              <p className="mt-1 text-sm text-gray-500">
                Балл: просмотры карточки плюс три клика по сайту школы.
              </p>
              {events.schools.length === 0 ? (
                <p className="mt-4 text-sm text-gray-500">Пока нет просмотров школ.</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm text-gray-900">
                    <thead>
                      <tr className="border-b border-gray-200 text-xs uppercase tracking-wider text-gray-500">
                        <th className="py-2 pr-3 font-medium">Школа</th>
                        <th className="py-2 pr-3 font-medium">Просмотры</th>
                        <th className="py-2 pr-3 font-medium">Сайт</th>
                        <th className="py-2 font-medium">Балл</th>
                      </tr>
                    </thead>
                    <tbody>
                      {events.schools.map((school) => (
                        <tr key={school.slug} className="border-b border-gray-100">
                          <td className="py-2 pr-3">
                            <span className="font-medium">{school.name}</span>
                            <span className="mt-0.5 block text-xs text-gray-500">{school.slug}</span>
                          </td>
                          <td className="py-2 pr-3">{school.views}</td>
                          <td className="py-2 pr-3">{school.websiteClicks}</td>
                          <td className="py-2">{school.score}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <h3 className="text-base font-semibold text-gray-900">Разделы за 30 дней</h3>
              <ul className="mt-4 divide-y divide-gray-200 border-y border-gray-200">
                {events.pages.map((page) => (
                  <li key={page.target} className="flex justify-between py-3 text-sm text-gray-900">
                    <span>{pageLabel(page.target)}</span>
                    <span className="font-medium">{page.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
