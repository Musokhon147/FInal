"use client";

import { useLocale } from "next-intl";
import { useTransition } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";

const NAMES: Record<string, string> = { uz: "O‘zbekcha", ru: "Русский", en: "English" };

/** Three pills on wider screens; on phones one compact picker that opens the phone's own chooser. */
export default function LanguageSwitcher() {
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const go = (l: string) => start(() => router.replace(pathname, { locale: l as Locale }));
  return (
    <>
      {/* the visible pill shows the short code; the transparent select on top opens the full list */}
      <label className="relative flex h-10 items-center gap-1.5 rounded-full border border-slate-200 pl-3 pr-2.5 text-xs font-semibold text-slate-900 focus-within:ring-2 focus-within:ring-brand-600 sm:hidden">
        <span aria-hidden="true">{locale.toUpperCase()}</span>
        <svg className="text-slate-500" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 3.5 5 7l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
        <select value={locale} disabled={pending} onChange={(e) => go(e.target.value)} aria-label="Language"
          className="absolute inset-0 h-full w-full cursor-pointer appearance-none rounded-full opacity-0">
          {routing.locales.map((l) => <option key={l} value={l}>{NAMES[l] ?? l}</option>)}
        </select>
      </label>
      <div className="hidden rounded-full border border-slate-200 p-0.5 sm:flex" role="group" aria-label="Language">
        {routing.locales.map((l) => (
          <button
            key={l}
            disabled={pending}
            aria-pressed={l === locale}
            onClick={() => go(l)}
            className={`rounded-full px-2.5 py-1.5 text-xs font-semibold transition ${l === locale ? "bg-slate-900 text-ink" : "text-slate-600 hover:text-slate-900"}`}
          >
            {l.toUpperCase()}
          </button>
        ))}
      </div>
    </>
  );
}
