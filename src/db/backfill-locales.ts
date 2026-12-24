import fs from "fs";
import path from "path";
import { db } from "./index";
import { schools, schoolTranslations } from "./schema";
import { FILE_SLUG_TO_URL_SLUG } from "./slug-map";

type NameEntry = { en?: string; ru?: string; ka?: string; de?: string; hy?: string; tr?: string };

const EXTRA_LOCALES = ["hy", "tr"] as const;

export async function backfillMissingLocales(): Promise<void> {
  const namesPath = path.resolve(process.cwd(), "data", "school-names.json");
  const namesByFileSlug = JSON.parse(fs.readFileSync(namesPath, "utf-8")) as Record<string, NameEntry>;
  const namesByUrlSlug = new Map<string, NameEntry>();
  for (const [fileSlug, names] of Object.entries(namesByFileSlug)) {
    const urlSlug = FILE_SLUG_TO_URL_SLUG[fileSlug];
    if (urlSlug) namesByUrlSlug.set(urlSlug, names);
  }

  const schoolRows = await db.select({ id: schools.id, slug: schools.slug }).from(schools);
  const translations = await db.select().from(schoolTranslations);
  const bySchool = new Map<string, typeof translations>();
  for (const row of translations) {
    const current = bySchool.get(row.schoolId) ?? [];
    current.push(row);
    bySchool.set(row.schoolId, current);
  }

  let inserted = 0;
  for (const school of schoolRows) {
    const rows = bySchool.get(school.id) ?? [];
    const byLocale = new Map(rows.map((row) => [row.locale, row]));
    const source = byLocale.get("en") ?? byLocale.get("ru") ?? byLocale.get("ka") ?? rows[0];
    if (!source) continue;
    const names = namesByUrlSlug.get(school.slug);

    for (const locale of EXTRA_LOCALES) {
      if (byLocale.has(locale)) continue;
      const wanted = names?.[locale]?.trim() ?? "";
      await db
        .insert(schoolTranslations)
        .values({
          schoolId: school.id,
          locale,
          name: wanted || source.name,
          description: source.description,
        })
        .onConflictDoNothing();
      inserted += 1;
    }
  }

  if (inserted > 0) {
    console.log(`[DB] Inserted ${inserted} missing hy/tr translation rows`);
  }
}
