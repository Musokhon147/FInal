"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { changePassword } from "./actions";

/** New password twice; the current one too, unless the person has none yet or just used a temporary one. */
export default function PasswordForm({ needCurrent }: { needCurrent: boolean }) {
  const t = useTranslations("account");
  const [state, action, pending] = useActionState(changePassword, undefined);

  return (
    <form action={action} className="space-y-4">
      {needCurrent && (
        <div>
          <label className="label" htmlFor="current">{t("current")}</label>
          <input className="input" id="current" name="current" type="password" required autoComplete="current-password" />
          <p className="mt-1 text-xs text-slate-500">{t("forgotCurrent")}</p>
        </div>
      )}
      <div>
        <label className="label" htmlFor="password">{t("new")}</label>
        <input className="input" id="password" name="password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" />
        <p className="mt-1 text-xs text-slate-500">{t("hint")}</p>
      </div>
      <div>
        <label className="label" htmlFor="password2">{t("again")}</label>
        <input className="input" id="password2" name="password2" type="password" required minLength={8} maxLength={72} autoComplete="new-password" />
      </div>
      {state?.error && <p className="text-sm text-red-400" role="alert">{t(`err_${state.error}` as "err_failed")}</p>}
      {state?.ok && <p className="text-sm text-accent" role="status">✓ {t("saved")}</p>}
      <button className="btn-primary" disabled={pending}>{t("save")}</button>
    </form>
  );
}
