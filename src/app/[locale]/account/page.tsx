import { getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { initLocale } from "@/lib/locale";
import { getSession } from "@/lib/auth";
import PasswordForm from "./PasswordForm";

export default async function AccountPage({ params }: PageProps<"/[locale]/account">) {
  const locale = await initLocale(params);
  const t = await getTranslations("account");
  const { user, profile } = await getSession();
  if (!user) redirect({ href: "/login?next=/account", locale });

  const providers = new Set((user!.identities ?? [{ provider: "email" }]).map((i) => i.provider));
  const hasPassword = providers.has("email");
  const forced = !!user!.user_metadata?.temp_password;

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="text-3xl">{t("title")}</h1>
        <p className="text-slate-600">{profile?.full_name ? `${profile.full_name} · ` : ""}{user!.email}</p>
      </div>

      {forced && (
        <p className="rounded-xl bg-accent/15 px-4 py-3 text-sm text-accent" role="status">{t("forced")}</p>
      )}

      <section className="card">
        <h2 className="mb-1 text-xl">{hasPassword ? t("changeTitle") : t("setTitle")}</h2>
        <p className="mb-5 text-sm text-slate-500">
          {t("signInWith")}{" "}
          {[hasPassword && t("methodPassword"), providers.has("google") && "Google"].filter(Boolean).join(", ")}
          {!hasPassword && <>. {t("setHint")}</>}
        </p>
        <PasswordForm needCurrent={hasPassword && !forced} />
      </section>
    </div>
  );
}
