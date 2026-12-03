"use server";

import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";

export type PasswordState = { error?: string; ok?: boolean } | undefined;

/**
 * Change (or, for Google accounts, add) the password of the signed-in person.
 * Asks for the current password first, except right after logging in with a temporary one
 * from the editor: then the new password simply replaces it and the dashboard opens.
 */
export async function changePassword(_: PasswordState, formData: FormData): Promise<PasswordState> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) return { error: "signedOut" };

  const password = String(formData.get("password") ?? "");
  if (password.length < 8) return { error: "short" };
  if (password.length > 72) return { error: "long" };
  if (password !== String(formData.get("password2") ?? "")) return { error: "mismatch" };

  const forced = !!user.user_metadata?.temp_password;
  const hasPassword = user.identities ? user.identities.some((i) => i.provider === "email") : true;
  if (hasPassword && !forced) {
    const { error } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: String(formData.get("current") ?? ""),
    });
    if (error) return { error: "wrongCurrent" };
  }

  const { error } = await supabase.auth.updateUser({ password, data: { temp_password: null } });
  if (error) {
    const known: Record<string, string> = { same_password: "same", weak_password: "weak", reauthentication_needed: "reauth" };
    return { error: known[error.code ?? ""] ?? "failed" };
  }
  if (forced) redirect({ href: "/dashboard", locale: await getLocale() });
  return { ok: true };
}
