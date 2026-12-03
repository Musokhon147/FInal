import "server-only";
import { IS_DEMO, SUPABASE_KEY, SUPABASE_URL } from "./supabase/env";

/**
 * Whether "Sign in with Google" is switched on in Supabase (Authentication → Sign In / Providers → Google).
 * Read from Supabase's public auth settings and re-checked every few minutes, so the button on the
 * login and register pages appears by itself once Google is set up, and disappears if it is turned off.
 * Demo mode has no Supabase; DEMO_GOOGLE=1 shows the button there for previews.
 */
export async function googleEnabled(): Promise<boolean> {
  if (IS_DEMO) return process.env.DEMO_GOOGLE === "1";
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_KEY },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return false;
    const settings = (await res.json()) as { external?: Record<string, boolean> };
    return settings.external?.google === true;
  } catch {
    return false;
  }
}
