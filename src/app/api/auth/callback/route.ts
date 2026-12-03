import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Where Supabase sends people back to: email-confirmation links and "Continue with Google"
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  let next = searchParams.get("next") ?? "/";
  if (!next.startsWith("/") || next.startsWith("//")) next = "/";
  const locale = next.match(/^\/(uz|ru|en)(?=\/|$)/)?.[1] ?? "uz";

  const google = searchParams.get("via") === "google";

  // Supabase sends errors back as ?error=...&error_code=otp_expired (or access_denied when someone cancels at Google)
  if (searchParams.get("error_code") || searchParams.get("error")) {
    return NextResponse.redirect(`${origin}/${locale}/login?link=${google ? "google" : "expired"}`);
  }
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error && google) return NextResponse.redirect(`${origin}/${locale}/login?link=google`);
    // Opened in another browser or device: the email is confirmed, but this browser has no session yet
    if (error) return NextResponse.redirect(`${origin}/${locale}/login?confirmed=1`);
  }
  return NextResponse.redirect(`${origin}${next}`);
}
