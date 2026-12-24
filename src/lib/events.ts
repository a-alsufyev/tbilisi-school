import {
  incrementEventCount,
  listEventTotals,
  listSchools,
  schoolSlugExists,
} from "../db/queries";
import { isSafeSchoolIdentifier } from "./schools";
import { tbilisiDay, tbilisiDayDaysAgo } from "./visits";

export const TRACK_EVENTS = ["school_view", "school_website", "page_view"] as const;
export type TrackEvent = (typeof TRACK_EVENTS)[number];

export const PAGE_TARGETS = ["home", "catalog", "map", "assistant"] as const;
export type PageTarget = (typeof PAGE_TARGETS)[number];

export const FEATURED_LIMIT = 6;
export const STATS_WINDOW_DAYS = 30;
const WEBSITE_CLICK_WEIGHT = 3;

export type ParsedEvent = { event: TrackEvent; target: string };

export type SchoolInterest = {
  slug: string;
  name: string;
  views: number;
  websiteClicks: number;
  score: number;
};

export type PageInterest = { target: PageTarget; count: number };

export type AdminEventStats = {
  schools: SchoolInterest[];
  pages: PageInterest[];
};

function isTrackEvent(value: string): value is TrackEvent {
  return (TRACK_EVENTS as readonly string[]).includes(value);
}

function isPageTarget(value: string): value is PageTarget {
  return (PAGE_TARGETS as readonly string[]).includes(value);
}

export function parseEventBody(body: unknown): ParsedEvent | null {
  if (!body || typeof body !== "object") return null;
  const event = "event" in body && typeof body.event === "string" ? body.event : "";
  const target = "target" in body && typeof body.target === "string" ? body.target.trim() : "";
  if (!isTrackEvent(event) || !target) return null;
  if (event === "page_view") {
    return isPageTarget(target) ? { event, target } : null;
  }
  return isSafeSchoolIdentifier(target) ? { event, target } : null;
}

export async function recordEvent(parsed: ParsedEvent): Promise<"ok" | "unknown_school"> {
  if (parsed.event !== "page_view" && !(await schoolSlugExists(parsed.target))) {
    return "unknown_school";
  }
  await incrementEventCount(tbilisiDay(), parsed.event, parsed.target);
  return "ok";
}

function statsFromDay(): string {
  return tbilisiDayDaysAgo(STATS_WINDOW_DAYS - 1);
}

function scoreOf(views: number, websiteClicks: number): number {
  return views + WEBSITE_CLICK_WEIGHT * websiteClicks;
}

async function schoolInterest(): Promise<SchoolInterest[]> {
  const [totals, schools] = await Promise.all([
    listEventTotals(statsFromDay(), ["school_view", "school_website"]),
    listSchools(),
  ]);

  const views = new Map<string, number>();
  const clicks = new Map<string, number>();
  for (const row of totals) {
    if (row.event === "school_view") views.set(row.target, row.count);
    if (row.event === "school_website") clicks.set(row.target, row.count);
  }

  return schools
    .map((school) => {
      const viewCount = views.get(school.slug) ?? 0;
      const websiteClicks = clicks.get(school.slug) ?? 0;
      return {
        slug: school.slug,
        name: school.name,
        views: viewCount,
        websiteClicks,
        score: scoreOf(viewCount, websiteClicks),
      };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || b.views - a.views || a.slug.localeCompare(b.slug));
}

export async function featuredSchoolSlugs(): Promise<string[]> {
  const ranked = await schoolInterest();
  return ranked.slice(0, FEATURED_LIMIT).map((row) => row.slug);
}

export async function adminEventStats(): Promise<AdminEventStats> {
  const [schools, totals] = await Promise.all([
    schoolInterest(),
    listEventTotals(statsFromDay(), ["page_view"]),
  ]);
  const counts = new Map(totals.map((row) => [row.target, row.count]));
  return {
    schools,
    pages: PAGE_TARGETS.map((target) => ({ target, count: counts.get(target) ?? 0 })),
  };
}
