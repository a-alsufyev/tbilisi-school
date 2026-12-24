import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Map as MapIcon, Info, Globe, MessageCircle, ChevronDown } from "lucide-react";
import { isSupportedUiLang, replaceLangPrefix, type UiLang } from "../lib/schools";

const languages: { code: UiLang; label: string; nativeName: string; flag: string }[] = [
  { code: "en", label: "EN", nativeName: "English", flag: "🇬🇧" },
  { code: "ka", label: "KA", nativeName: "ქართული", flag: "🇬🇪" },
  { code: "ru", label: "RU", nativeName: "Русский", flag: "🇷🇺" },
  { code: "de", label: "DE", nativeName: "Deutsch", flag: "🇩🇪" },
  { code: "hy", label: "HY", nativeName: "Հայերեն", flag: "🇦🇲" },
  { code: "tr", label: "TR", nativeName: "Türkçe", flag: "🇹🇷" },
];

function navClass(isActive: boolean): string {
  return `flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${
    isActive
      ? "bg-indigo-100 text-indigo-700"
      : "text-gray-500 hover:text-gray-700 hover:bg-gray-100"
  }`;
}

export default function Header() {
  const { t } = useTranslation();
  const { lang } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const prefix = isSupportedUiLang(lang) ? `/${lang}` : "/en";
  const currentLang = isSupportedUiLang(lang) ? lang : "en";
  const current = languages.find((item) => item.code === currentLang) ?? languages[0];
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const changeLanguage = (next: UiLang) => {
    setOpen(false);
    navigate(replaceLangPrefix(location.pathname, next) + location.search, { state: location.state });
  };

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <header className="bg-white border-b border-gray-200 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between min-h-16 py-2 items-center gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <NavLink to={prefix} end className="flex items-center gap-2 shrink-0">
              <Globe className="w-6 h-6 text-indigo-600 shrink-0" />
              <span className="leading-tight">
                <span className="block text-xl font-bold text-indigo-600 border-b-2 border-[#7A1F2B] w-fit leading-none pb-0.5">
                  GeoEduGuide
                </span>
                <span className="block text-[11px] font-medium text-gray-500 mt-1 max-w-[9.5rem] sm:max-w-[14rem] leading-snug">
                  {t("brand.slogan")}
                </span>
              </span>
            </NavLink>
            <nav className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
              <NavLink to={`${prefix}/map`} className={({ isActive }) => navClass(isActive)}>
                <MapIcon className="w-4 h-4" />
                {t("nav.map")}
              </NavLink>
              <NavLink
                to={`${prefix}/schools`}
                className={({ isActive }) => navClass(isActive)}
              >
                <Globe className="w-4 h-4" />
                {t("nav.catalog")}
              </NavLink>
              <NavLink
                to={`${prefix}/directory`}
                className={({ isActive }) => navClass(isActive)}
              >
                <Info className="w-4 h-4" />
                {t("nav.directory")}
              </NavLink>
              <NavLink
                to={`${prefix}/assistant`}
                className={({ isActive }) => navClass(isActive)}
              >
                <MessageCircle className="w-4 h-4" />
                {t("nav.assistant")}
              </NavLink>
              <NavLink
                to={`${prefix}/about`}
                className={({ isActive }) => navClass(isActive)}
              >
                <Info className="w-4 h-4" />
                {t("nav.about")}
              </NavLink>
            </nav>
          </div>

          <div ref={rootRef} className="relative shrink-0">
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={open}
              aria-label={current.nativeName}
              onClick={() => setOpen((value) => !value)}
              className="flex items-center gap-1 rounded-md px-2 py-1.5 text-lg hover:bg-gray-100 transition-colors"
            >
              <span>{current.flag}</span>
              <ChevronDown className={`h-4 w-4 text-gray-500 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
            {open && (
              <ul
                role="listbox"
                className="absolute right-0 z-50 mt-1 min-w-[10.5rem] rounded-md border border-gray-200 bg-white py-1 shadow-lg"
              >
                {languages.map((item) => (
                  <li key={item.code} role="option" aria-selected={currentLang === item.code}>
                    <button
                      type="button"
                      onClick={() => changeLanguage(item.code)}
                      className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-gray-50 ${
                        currentLang === item.code ? "bg-indigo-50 text-indigo-700 font-medium" : "text-gray-700"
                      }`}
                    >
                      <span className="text-lg leading-none">{item.flag}</span>
                      <span>{item.nativeName}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
