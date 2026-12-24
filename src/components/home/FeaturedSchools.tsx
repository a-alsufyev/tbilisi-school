import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import SchoolCard from "../SchoolCard";
import { confirmedInternationalStatuses } from "../../lib/lookups";
import type { School } from "../../types";

const FEATURED_LIMIT = 6;

function fallbackSchools(schools: School[]): School[] {
  return [...schools].sort(
    (a, b) =>
      confirmedInternationalStatuses(b.internationalStatuses).length -
      confirmedInternationalStatuses(a.internationalStatuses).length
  );
}

function pickFeatured(schools: School[], rankedSlugs: string[] | null): School[] {
  const fallback = fallbackSchools(schools);
  if (!rankedSlugs || rankedSlugs.length === 0) return fallback.slice(0, FEATURED_LIMIT);

  const bySlug = new Map(schools.map((school) => [school.slug, school]));
  const picked: School[] = [];
  const seen = new Set<string>();

  for (const slug of rankedSlugs) {
    const school = bySlug.get(slug);
    if (!school || seen.has(slug)) continue;
    picked.push(school);
    seen.add(slug);
    if (picked.length === FEATURED_LIMIT) return picked;
  }

  for (const school of fallback) {
    if (seen.has(school.slug)) continue;
    picked.push(school);
    seen.add(school.slug);
    if (picked.length === FEATURED_LIMIT) break;
  }

  return picked;
}

export default function FeaturedSchools({ schools, prefix }: { schools: School[]; prefix: string }) {
  const { t } = useTranslation();
  const [rankedSlugs, setRankedSlugs] = useState<string[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch("/api/featured");
        if (!response.ok) throw new Error("load failed");
        const data = (await response.json()) as { slugs?: unknown };
        const slugs = Array.isArray(data.slugs)
          ? data.slugs.filter((slug): slug is string => typeof slug === "string")
          : [];
        if (!cancelled) setRankedSlugs(slugs);
      } catch {
        if (!cancelled) setRankedSlugs([]);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const featured = useMemo(() => pickFeatured(schools, rankedSlugs), [schools, rankedSlugs]);

  if (featured.length === 0) return null;

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex items-end justify-between mb-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">{t("home.featuredTitle")}</h2>
          <p className="text-sm text-gray-500 mt-1">{t("home.place")}</p>
        </div>
        <Link to={`${prefix}/schools`} className="text-indigo-600 font-semibold hover:underline">
          {t("home.allSchools")} →
        </Link>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {featured.map((school) => (
          <div key={school.id} className="h-full">
            <SchoolCard school={school} prefix={prefix} />
          </div>
        ))}
      </div>
    </section>
  );
}
