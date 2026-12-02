"use client";

import { Link, usePathname } from "@/i18n/navigation";

type Item = { href: string; label: string; badge?: number };
type Group = { title: string; items: Item[]; folded?: boolean };

/**
 * Admin menu in four groups; "Tools" stays folded unless you are on one of its pages.
 * On phones the whole menu folds into one button showing the current page, so the page itself comes first.
 */
export default function AdminNav({ groups }: { groups: Group[] }) {
  const path = usePathname();
  const active = (href: string) => (href === "/admin" ? path === "/admin" : path === href || path.startsWith(`${href}/`));
  const current = groups.flatMap((g) => g.items).find((i) => active(i.href));
  const waiting = groups.flatMap((g) => g.items).reduce((n, i) => n + (i.badge ?? 0), 0);

  const list = (items: Item[]) => (
    <ul className="space-y-0.5">
      {items.map((it) => (
        <li key={it.href}>
          <Link href={it.href} aria-current={active(it.href) ? "page" : undefined}
            className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm transition md:py-2 ${active(it.href) ? "bg-brand-600 font-semibold text-ink" : "text-slate-700 hover:bg-brand-50 hover:text-brand-700"}`}>
            <span>{it.label}</span>
            {!!it.badge && <span className={`rounded-full px-2 text-xs font-bold ${active(it.href) ? "bg-ink/20" : "bg-accent text-ink"}`}>{it.badge}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );

  const body = groups.map((g) => g.folded ? (
    <details key={g.title} className="group" open={g.items.some((i) => active(i.href))}>
      <summary className="cursor-pointer list-none px-3 py-1 text-[11px] font-semibold text-slate-500 hover:text-slate-900">
        <span className="inline-block transition group-open:rotate-90">›</span> {g.title}
      </summary>
      <div className="mt-1">{list(g.items)}</div>
    </details>
  ) : (
    <div key={g.title}>
      <p className="px-3 pb-1 text-[11px] font-semibold text-slate-500">{g.title}</p>
      {list(g.items)}
    </div>
  ));

  return (
    <>
      {/* phones: one button; keyed on the path so it closes after each navigation */}
      <details key={path} className="card group/menu p-0 md:hidden">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-semibold text-slate-900">
          <span className="flex items-center gap-3">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
            {current?.label ?? groups[0]?.items[0]?.label}
          </span>
          <span className="flex items-center gap-2">
            {waiting > 0 && <span className="rounded-full bg-accent px-2 text-xs font-bold text-ink">{waiting}</span>}
            <span aria-hidden="true" className="transition group-open/menu:rotate-180">▾</span>
          </span>
        </summary>
        <nav className="space-y-4 border-t border-slate-200 p-3" aria-label="Admin">{body}</nav>
      </details>
      <nav className="card sticky top-28 hidden max-h-[calc(100vh-8rem)] space-y-4 overflow-y-auto p-3 md:block xl:top-20 xl:max-h-[calc(100vh-6rem)]" aria-label="Admin">{body}</nav>
    </>
  );
}
