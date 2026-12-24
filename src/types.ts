export type CostStatus = "official" | "approximate" | "unknown";
export type CostPeriod = "month" | "year";
export type CostCurrency = "USD" | "EUR" | "GEL";

export interface SchoolNames {
  en: string;
  ru: string;
  ka: string;
  de: string;
  hy: string;
  tr: string;
}

export function emptySchoolNames(): SchoolNames {
  return { en: "", ru: "", ka: "", de: "", hy: "", tr: "" };
}

export interface School {
  id: string;
  slug: string;
  name: string;
  nameLocale: "en" | "ru" | "ka" | "de" | "hy" | "tr";
  names: SchoolNames;
  address: string;
  coordinates: string;
  languages: string;
  website?: string;
  costStatus: CostStatus;
  costMin: number | null;
  costMax: number | null;
  costCurrency: CostCurrency | null;
  costYear: number | null;
  costPeriod: CostPeriod | null;
  programs: string[];
  internationalStatuses: string[];
  accreditations: string[];
  comment?: string;
  district?: string | null;
}

export interface Config {
  yandexMapsApiKey: string;
}
