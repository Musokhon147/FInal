"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { setTempPassword } from "../actions";

/** "Temporary password" for one person: ask once, then show the new password to read out to them. */
export default function TempPassword({ id, name }: { id: string; name: string }) {
  const t = useTranslations("admin");
  const [step, setStep] = useState<"idle" | "confirm" | "done">("idle");
  const [password, setPassword] = useState("");
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();

  const run = () =>
    start(async () => {
      setFailed(false);
      const res = await setTempPassword(id);
      if (res.password) { setPassword(res.password); setStep("done"); } else setFailed(true);
    });

  if (step === "idle") {
    return (
      <button type="button" onClick={() => setStep("confirm")} className="mt-1 text-xs text-brand-600 underline-offset-2 hover:underline">
        {t("tempPw")}
      </button>
    );
  }

  if (step === "confirm") {
    return (
      <div className="mt-2 max-w-sm rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm" role="group" aria-label={t("tempPw")}>
        <p className="text-slate-700">{t("tempPwConfirm", { name })}</p>
        {failed && <p className="mt-2 text-red-400" role="alert">{t("tempPwFailed")}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={run} disabled={pending} className="btn-primary py-1.5 text-sm">{pending ? "…" : t("tempPwYes")}</button>
          <button type="button" onClick={() => { setStep("idle"); setFailed(false); }} disabled={pending} className="btn-secondary py-1.5 text-sm">{t("cancel")}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-2 max-w-sm rounded-xl border border-accent/40 bg-accent/10 p-3 text-sm" role="status">
      <p className="text-slate-700">{t("tempPwDone", { name })}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <code className="rounded-lg bg-slate-100 px-3 py-1.5 whitespace-nowrap font-mono text-base tracking-wider text-slate-900 select-all">{password}</code>
        <button type="button" className="btn-secondary py-1.5 text-sm"
          onClick={() => navigator.clipboard?.writeText(password).then(() => setCopied(true), () => {})}>
          {copied ? `✓ ${t("copied")}` : t("copy")}
        </button>
      </div>
      <p className="mt-2 text-xs text-slate-500">{t("tempPwNext")}</p>
    </div>
  );
}
