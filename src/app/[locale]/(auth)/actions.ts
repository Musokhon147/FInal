"use server";

import { headers } from "next/headers";
import { redirect as redirectTo } from "next/navigation";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { IS_DEMO } from "@/lib/supabase/env";

export type AuthState = { error?: string; message?: string; email?: string } | undefined;

/** Where the confirmation email link sends people: the callback finishes the login, then opens the dashboard. */
async function confirmRedirect(locale: string) {
  const origin = (await headers()).get("origin") ?? "";
  return `${origin}/api/auth/callback?next=/${locale}/dashboard`;
}

function safeNext(next: FormDataEntryValue | null) {
  const v = typeof next === "string" ? next : "";
  // only allow local paths, and strip the locale prefix (redirect() adds it back)
  if (!v.startsWith("/") || v.startsWith("//")) return "/dashboard";
  return v.replace(/^\/(uz|ru|en)(?=\/|$)/, "") || "/dashboard";
}

export async function login(_: AuthState, formData: FormData): Promise<AuthState> {
  const supabase = await createClient();
  const email = String(formData.get("email") ?? "").trim();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: String(formData.get("password") ?? ""),
  });
  if (error) return error.code === "email_not_confirmed" ? { error: "unconfirmed", email } : { error: "invalid" };
  const locale = await getLocale();
  // Signed in with a temporary password from the editor: choose your own one first.
  if (data.user?.user_metadata?.temp_password) redirect({ href: "/account", locale });
  redirect({ href: safeNext(formData.get("next")), locale });
}

/**
 * "Continue with Google". Supabase gives back Google's sign-in address; the browser goes there,
 * then comes back to /api/auth/callback, which finishes the login. New people get an account on the way.
 */
export async function signInWithGoogle(formData: FormData) {
  const locale = await getLocale();
  const next = `/${locale}${safeNext(formData.get("next"))}`;
  if (IS_DEMO) redirect({ href: "/login", locale });
  const origin = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/api/auth/callback?via=google&next=${encodeURIComponent(next)}`,
      skipBrowserRedirect: true,
      queryParams: { prompt: "select_account" }, // let people pick the right Google account on shared computers
    },
  });
  if (error || !data.url) redirect({ href: "/login?link=google", locale });
  redirectTo(data.url!);
}

export async function register(_: AuthState, formData: FormData): Promise<AuthState> {
  const supabase = await createClient();
  const locale = await getLocale();
  const email = String(formData.get("email") ?? "").trim();
  const { data, error } = await supabase.auth.signUp({
    email,
    password: String(formData.get("password") ?? ""),
    options: {
      emailRedirectTo: await confirmRedirect(locale),
      data: {
        full_name: String(formData.get("full_name") ?? ""),
        affiliation: String(formData.get("affiliation") ?? ""),
        locale,
      },
    },
  });
  if (error) return { error: error.message };
  // If email confirmation is off in Supabase, the user is signed in immediately.
  if (data.session) redirect({ href: "/dashboard", locale });
  return { message: "checkEmail", email };
}

/** Sends the sign-up confirmation email again. */
export async function resendConfirmation(email: string): Promise<{ ok: boolean }> {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup", email, options: { emailRedirectTo: await confirmRedirect(await getLocale()) },
  });
  return { ok: !error };
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const locale = await getLocale();
  redirect({ href: "/", locale });
}
