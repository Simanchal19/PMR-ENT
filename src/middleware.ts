import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";

const AUTH_COOKIE = "tpm_auth_session";

// Public auth routes (redirect to dashboard if already authenticated)
const AUTH_ROUTES = ["/login", "/owner-login", "/manager-login", "/admin-login"];

// Public home route (accessible whether signed in or signed out)
const PUBLIC_HOME_ROUTE = "/";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  // Verify and refresh Supabase SSR session when configured
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  let hasSupabaseUser = true;
  const pendingCookies: Array<{ name: string; value: string; options: CookieOptions }> = [];

  const applyPendingCookies = (targetResponse: NextResponse) => {
    for (const c of pendingCookies) {
      targetResponse.cookies.set({ name: c.name, value: c.value, ...c.options });
    }
    return targetResponse;
  };

  if (supabaseUrl && supabaseAnonKey) {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        get(name: string) {
          return request.cookies.get(name)?.value;
        },
        set(name: string, value: string, options: CookieOptions) {
          request.cookies.set({ name, value, ...options });
          pendingCookies.push({ name, value, options });
          response = applyPendingCookies(
            NextResponse.next({
              request: { headers: request.headers },
            })
          );
        },
        remove(name: string, options: CookieOptions) {
          request.cookies.set({ name, value: "", ...options });
          pendingCookies.push({ name, value: "", options: { ...options, maxAge: 0 } });
          response = applyPendingCookies(
            NextResponse.next({
              request: { headers: request.headers },
            })
          );
        },
      },
    });

    const {
      data: { user },
    } = await supabase.auth.getUser();
    hasSupabaseUser = Boolean(user);
  } else {
    hasSupabaseUser = false;
  }

  // Read portal session cookie
  const sessionCookie = request.cookies.get(AUTH_COOKIE)?.value;
  let isCookieValid = false;
  let userRole = "owner";

  if (sessionCookie) {
    try {
      const parsed = JSON.parse(decodeURIComponent(sessionCookie));
      if (parsed?.expiresAt && parsed.expiresAt > Date.now() && parsed?.user?.role) {
        isCookieValid = true;
        userRole = parsed.user.role;
      }
    } catch {
      isCookieValid = false;
    }
  }

  const isAuthenticated = hasSupabaseUser && isCookieValid;
  const isHomeRoute = pathname === PUBLIC_HOME_ROUTE;
  const isAuthRoute = AUTH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );

  // Case 0: Public Home Page is always accessible without redirect
  if (isHomeRoute) {
    return response;
  }

  // Case 1: Authenticated user visiting login pages -> redirect to appropriate workspace
  if (isAuthenticated && isAuthRoute) {
    const target = userRole === "admin" ? "/settings" : "/dashboard";
    return applyPendingCookies(NextResponse.redirect(new URL(target, request.url)));
  }

  // Case 2: Unauthenticated user visiting protected pages -> redirect to login
  if (!isAuthenticated && !isAuthRoute) {
    const loginUrl = new URL("/login", request.url);
    if (pathname !== "/dashboard") {
      loginUrl.searchParams.set("from", pathname);
    }
    const redirectResponse = applyPendingCookies(NextResponse.redirect(loginUrl));
    if (sessionCookie && !hasSupabaseUser) {
      redirectResponse.cookies.set({ name: AUTH_COOKIE, value: "", path: "/", maxAge: 0 });
    }
    return redirectResponse;
  }

  // Case 3: Authenticated user without Owner/Admin role visiting /admin -> redirect to dashboard
  if (
    isAuthenticated &&
    (pathname === "/admin" || pathname.startsWith("/admin/")) &&
    userRole !== "owner" &&
    userRole !== "admin"
  ) {
    return applyPendingCookies(NextResponse.redirect(new URL("/dashboard", request.url)));
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|robots\\.txt|sitemap\\.xml|manifest\\.webmanifest|manifest\\.json|sw\\.js|offline\\.html|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff|woff2|css|js|xml|txt|webmanifest)$).*)",
  ],
};
