import createIntlMiddleware from "next-intl/middleware";
import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { routing } from "./i18n/routing";
import { IS_DEMO, SUPABASE_KEY, SUPABASE_URL } from "./lib/supabase/env";
import { DEMO_COOKIE } from "./lib/demo/engine";

const intl = createIntlMiddleware(routing);
const PROTECTED = ["/dashboard", "/admin", "/account"];

export async function proxy(request: NextRequest) {
  // 0. A confirmation link that landed on a normal page (e.g. "/?code=…" when Supabase falls back
  //    to its Site URL): hand it to the auth callback so the login still completes.
  const { searchParams } = request.nextUrl;
  if (!IS_DEMO && (searchParams.has("code") || searchParams.has("error_code"))) {
    const [, first] = request.nextUrl.pathname.split("/");
    const loc = (routing.locales as readonly string[]).includes(first) ? first : routing.defaultLocale;
    const url = request.nextUrl.clone();
    url.pathname = "/api/auth/callback";
    url.search = "";
    searchParams.forEach((v, k) => url.searchParams.set(k, v));
    if (!url.searchParams.has("next")) url.searchParams.set("next", `/${loc}/dashboard`);
    return NextResponse.redirect(url);
  }

  // 1. Language routing (/uz, /ru, /en). New visitors start in Uzbek whatever their browser's language;
  //    a language someone picked before (next-intl's NEXT_LOCALE cookie) is still remembered.
  let intlRequest = request;
  if (!request.cookies.has("NEXT_LOCALE")) {
    const headers = new Headers(request.headers);
    headers.set("accept-language", routing.defaultLocale);
    intlRequest = new NextRequest(request, { headers });
  }
  const response = intl(intlRequest);

  // 2. Keep the Supabase session fresh (demo mode: just read the demo cookie)
  let user: unknown = null;
  let tempPassword = false; // signed in with a temporary password the editor set
  if (IS_DEMO) {
    user = request.cookies.get(DEMO_COOKIE)?.value ?? null;
  } else {
    const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    });
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();
    user = authUser;
    tempPassword = !!authUser?.user_metadata?.temp_password;
  }

  // 3. Send signed-out visitors away from private areas
  const [, maybeLocale, ...rest] = request.nextUrl.pathname.split("/");
  const locale = (routing.locales as readonly string[]).includes(maybeLocale)
    ? maybeLocale
    : routing.defaultLocale;
  const path = "/" + rest.join("/");
  if (!user && PROTECTED.some((p) => path === p || path.startsWith(p + "/"))) {
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}/login`;
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }

  // 4. A temporary password works only until the person picks their own on the Account page
  if (tempPassword && ["/dashboard", "/admin"].some((p) => path === p || path.startsWith(p + "/"))) {
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}/account`;
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: "/((?!api|oai|_next|_vercel|demo|opengraph-image|.*\\..*).*)",
};
