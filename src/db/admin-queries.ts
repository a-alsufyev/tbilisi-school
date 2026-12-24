import { asc, eq, ne, and } from "drizzle-orm";
import { suggestSlug } from "../admin/slug";
import { ADMIN_LOCALES, blankTranslations, type AdminSchool, type AdminSchoolInput } from "../admin/types";
import { isAdminLocale } from "../admin/validate";
import { costBoundOf, costCurrencyOf, costPeriodOf, costYearOf, isCostStatus } from "../lib/cost";
import { geocodeAddress } from "../lib/geocode";
import { isSafeSchoolIdentifier } from "../lib/schools";
import { db } from "./index";
import { InvalidLookupSelection, listLookupLinks, lookupIdsForSchool, replaceSchoolLookups } from "./lookup-queries";
import { schoolTranslations, schools } from "./schema";

type SchoolRow = typeof schools.$inferSelect;

function toAdminSchool(
  row: SchoolRow,
  translations: AdminSchool["translations"],
  lookups: { programIds: string[]; internationalStatusIds: string[]; accreditationIds: string[] }
): AdminSchool {
  return {
    id: row.id,
    slug: row.slug,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    languages: row.languages,
    website: row.website,
    costStatus: isCostStatus(row.costStatus) ? row.costStatus : costBoundOf(row, "min") || costBoundOf(row, "max") ? "approximate" : "unknown",
    costMin: costBoundOf(row, "min"),
    costMax: costBoundOf(row, "max"),
    costCurrency: costCurrencyOf(row),
    costYear: costYearOf(row),
    costPeriod: costPeriodOf(row),
    programIds: lookups.programIds,
    internationalStatusIds: lookups.internationalStatusIds,
    accreditationIds: lookups.accreditationIds,
    nameLocale: isAdminLocale(row.nameLocale) ? row.nameLocale : "en",
    translations,
  };
}

function translationRows(schoolId: string, input: AdminSchoolInput) {
  return ADMIN_LOCALES.map((locale) => ({
    schoolId,
    locale,
    name: input.translations[locale].name,
    description: input.translations[locale].description,
  }));
}

export function isSlugConflict(error: unknown): boolean {
  const candidates = [error];
  if (error && typeof error === "object" && "cause" in error) {
    candidates.push((error as { cause?: unknown }).cause);
  }
  return candidates.some((item) => {
    if (!item || typeof item !== "object" || !("code" in item)) return false;
    return String((item as { code: unknown }).code) === "23505";
  });
}

export async function isSlugTaken(slug: string, exceptId?: string): Promise<boolean> {
  const where = exceptId
    ? and(eq(schools.slug, slug), ne(schools.id, exceptId))
    : eq(schools.slug, slug);
  const [row] = await db.select({ id: schools.id }).from(schools).where(where).limit(1);
  return !!row;
}

export async function ensureUniqueSlug(base: string, exceptId?: string): Promise<string> {
  const root = isSafeSchoolIdentifier(base) ? base : "school";
  let candidate = root;
  for (let n = 2; n < 100; n += 1) {
    if (!(await isSlugTaken(candidate, exceptId))) return candidate;
    candidate = `${root}-${n}`;
  }
  return `${root}-${Date.now().toString(36)}`;
}

export async function assignSlug(input: AdminSchoolInput, exceptId?: string): Promise<AdminSchoolInput> {
  if (input.slug) return input;
  const slug = await ensureUniqueSlug(
    suggestSlug([
      input.translations.en.name,
      input.translations.ru.name,
      input.translations.ka.name,
      input.translations.de.name,
      input.translations.hy.name,
      input.translations.tr.name,
    ]),
    exceptId
  );
  return { ...input, slug };
}

export async function listAdminSchools(): Promise<AdminSchool[]> {
  const rows = await db.select().from(schools).orderBy(asc(schools.slug));
  const translations = await db.select().from(schoolTranslations);
  const bySchool = new Map<string, AdminSchool["translations"]>();

  for (const row of translations) {
    const current = bySchool.get(row.schoolId) ?? blankTranslations();
    if (isAdminLocale(row.locale)) {
      current[row.locale] = { name: row.name, description: row.description };
    }
    bySchool.set(row.schoolId, current);
  }

  const links = await listLookupLinks();
  return rows.map((row) => {
    const ids = lookupIdsForSchool(links, row.id);
    return toAdminSchool(row, bySchool.get(row.id) ?? blankTranslations(), {
      programIds: ids.program,
      internationalStatusIds: ids.international_status,
      accreditationIds: ids.accreditation,
    });
  });
}

export async function createAdminSchool(
  input: AdminSchoolInput
): Promise<{ school: AdminSchool; geocodeWarning: boolean }> {
  const coords = await geocodeAddress(input.address);
  const school = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(schools)
      .values({
        slug: input.slug,
        address: input.address,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        languages: input.languages,
        website: input.website,
        cost: null,
        costStatus: input.costStatus,
        costMin: input.costMin,
        costMax: input.costMax,
        costCurrency: input.costCurrency,
        costYear: input.costYear,
        costPeriod: input.costPeriod,
        nameLocale: input.nameLocale,
      })
      .returning();

    await tx.insert(schoolTranslations).values(translationRows(row.id, input));
    await replaceSchoolLookups(tx, row.id, {
      program: input.programIds,
      international_status: input.internationalStatusIds,
      accreditation: input.accreditationIds,
    });
    return toAdminSchool(row, input.translations, {
      programIds: input.programIds,
      internationalStatusIds: input.internationalStatusIds,
      accreditationIds: input.accreditationIds,
    });
  });
  return { school, geocodeWarning: coords === null };
}

export async function updateAdminSchool(
  id: string,
  input: AdminSchoolInput
): Promise<{ school: AdminSchool; geocodeWarning: boolean } | null> {
  const [existing] = await db.select().from(schools).where(eq(schools.id, id)).limit(1);
  if (!existing) return null;

  const addressChanged = existing.address.trim() !== input.address.trim();
  let lat = existing.lat;
  let lng = existing.lng;
  let geocodeWarning = false;
  if (addressChanged) {
    const coords = await geocodeAddress(input.address);
    lat = coords?.lat ?? null;
    lng = coords?.lng ?? null;
    geocodeWarning = coords === null;
  }

  const school = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(schools)
      .set({
        slug: input.slug,
        address: input.address,
        lat,
        lng,
        languages: input.languages,
        website: input.website,
        cost: null,
        costStatus: input.costStatus,
        costMin: input.costMin,
        costMax: input.costMax,
        costCurrency: input.costCurrency,
        costYear: input.costYear,
        costPeriod: input.costPeriod,
        nameLocale: input.nameLocale,
        updatedAt: new Date(),
      })
      .where(eq(schools.id, id))
      .returning();

    if (!row) return null;

    await tx.delete(schoolTranslations).where(eq(schoolTranslations.schoolId, row.id));
    await tx.insert(schoolTranslations).values(translationRows(row.id, input));
    await replaceSchoolLookups(tx, row.id, {
      program: input.programIds,
      international_status: input.internationalStatusIds,
      accreditation: input.accreditationIds,
    });

    return toAdminSchool(row, input.translations, {
      programIds: input.programIds,
      internationalStatusIds: input.internationalStatusIds,
      accreditationIds: input.accreditationIds,
    });
  });

  if (!school) return null;
  return { school, geocodeWarning };
}
