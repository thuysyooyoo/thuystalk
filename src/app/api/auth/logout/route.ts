import { NextRequest, NextResponse } from "next/server";
import {
  getAdminAuth,
  verifyServerSession,
} from "@/lib/firebase/admin";
import { getSessionCookieConfig } from "@/lib/security/sessionCookie";

export async function POST(request: NextRequest) {
  try {
    const session = await verifyServerSession();
    const auth = getAdminAuth();
    if (session && auth) {
      await auth.revokeRefreshTokens(session.uid).catch(() => undefined);
    }
  } catch {
    // Still clear cookie cleanly
  }

  const cookieCfg = getSessionCookieConfig({
    host: request.headers.get("host") || request.nextUrl.host,
    forwardedProto: request.headers.get("x-forwarded-proto"),
    protocol: request.nextUrl.protocol,
  });
  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: cookieCfg.name,
    value: "",
    httpOnly: true,
    secure: cookieCfg.secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
