import { NextRequest, NextResponse } from "next/server";
import { getSessionCookieConfig } from "@/lib/security/sessionCookie";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function buildCsp(nonce: string, useSecureTransport: boolean): string {
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://challenges.cloudflare.com`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https://i.ytimg.com https://*.public.blob.vercel-storage.com https://firebasestorage.googleapis.com",
    "font-src 'self' data:",
    "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://challenges.cloudflare.com",
    "frame-src https://www.youtube-nocookie.com https://www.youtube.com https://challenges.cloudflare.com https://*.firebaseapp.com https://accounts.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  if (useSecureTransport) {
    directives.push("upgrade-insecure-requests");
  }
  return directives.join("; ") + ";";
}

function isAllowedOrigin(request: NextRequest): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return false;
  }

  const origin = request.headers.get("origin");
  if (!origin) {
    // Fail-closed for mutating API requests without Origin unless explicit test/same-origin header is verified
    return false;
  }

  const allowedOrigins = new Set<string>([request.nextUrl.origin]);
  const configuredSiteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "").trim();
  if (configuredSiteUrl) {
    try {
      allowedOrigins.add(new URL(configuredSiteUrl).origin);
    } catch {
      // Ignore malformed env URL
    }
  }
  if (process.env.VERCEL_URL) {
    allowedOrigins.add(`https://${process.env.VERCEL_URL}`);
  }

  const rawHost = (
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    ""
  )
    .split(",")[0]
    .trim();
  const rawProto = (
    request.headers.get("x-forwarded-proto") ||
    request.nextUrl.protocol ||
    "https"
  )
    .split(",")[0]
    .trim()
    .toLowerCase()
    .replace(/:$/, "");

  const isValidHost =
    /^[a-z0-9.-]+(:\d+)?$/i.test(rawHost) ||
    /^\[[0-9a-f:]+\](:\d+)?$/i.test(rawHost);

  if (rawHost && isValidHost && (rawProto === "https" || rawProto === "http")) {
    allowedOrigins.add(`${rawProto}://${rawHost}`);
  }

  return allowedOrigins.has(origin);
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const cookieCfg = getSessionCookieConfig({
    host: request.headers.get("host") || request.nextUrl.host,
    forwardedProto: request.headers.get("x-forwarded-proto"),
    protocol: request.nextUrl.protocol,
  });

  // 1. Fail-closed CSRF / Origin check on mutating API routes (SEC-15)
  if (pathname.startsWith("/api/") && MUTATING_METHODS.has(request.method)) {
    if (!isAllowedOrigin(request)) {
      return NextResponse.json(
        { ok: false, error: "Forbidden origin" },
        { status: 403 }
      );
    }
  }

  // 2. Server-side Admin gate in Edge Middleware before rendering CMS UI (SEC-07, SEC-22)
  if (pathname.startsWith("/admin") && pathname !== "/admin/login") {
    const sessionCookie = request.cookies.get(cookieCfg.name)?.value;
    if (!sessionCookie) {
      const loginUrl = new URL("/admin/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      const redirectRes = NextResponse.redirect(loginUrl, 307);
      redirectRes.headers.set("X-Robots-Tag", "noindex, nofollow");
      return redirectRes;
    }
  }

  // 3. Per-request cryptographic nonce for CSP (SEC-10)
  const nonceBytes = new Uint8Array(16);
  crypto.getRandomValues(nonceBytes);
  const nonce = btoa(String.fromCharCode(...nonceBytes));

  const csp = buildCsp(nonce, cookieCfg.secure);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  response.headers.set(
    "Referrer-Policy",
    pathname.startsWith("/tai-khoan") ? "no-referrer" : "strict-origin-when-cross-origin"
  );

  if (pathname.startsWith("/admin") || pathname.startsWith("/tai-khoan")) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  if (cookieCfg.secure) {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=63072000; includeSubDomains; preload"
    );
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)",
  ],
};
