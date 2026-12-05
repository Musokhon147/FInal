"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { continueZenodoQueue } from "./actions";

/**
 * Shown while articles wait for a Zenodo DOI (after a bulk import, say). Every ten seconds it makes
 * sure a background run is sending them and refreshes the page, so the count and the table update
 * by themselves; it disappears once the queue is empty.
 */
export default function ZenodoQueue({ queued }: { queued: number }) {
  const t = useTranslations("ix");
  const router = useRouter();
  const waiting = queued > 0;

  useEffect(() => {
    if (!waiting) return;
    const tick = () => { continueZenodoQueue().catch(() => {}).finally(() => router.refresh()); };
    tick();
    const id = window.setInterval(tick, 10_000);
    return () => window.clearInterval(id);
  }, [waiting, router]);

  if (!waiting) return null;
  return (
    <p className="flex items-center gap-3 rounded-lg bg-brand-600/10 px-3 py-2 text-sm text-brand-700" role="status">
      <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-brand-600" aria-hidden="true" />
      {t("zQueue", { count: queued })}
    </p>
  );
}
