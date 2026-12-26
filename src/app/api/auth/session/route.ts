import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getAdminAuth,
  resolveCmsRole,
  SESSION_MAX_AGE_SECONDS,
} from "@/lib/firebase/admin";
import { enforceRateLimit, getTrustedClientIp } from "@/lib/security/ratelimit";
import { safeApiError } from "@/lib/security/errors";
import { getSessionCookieConfig } from "@/lib/security/sessionCookie";

const BodySchema = z.object({
  idToken: z.string().min(20).max(8192),
});

export async function POST(request: NextRequest) {
  try {
    const ip = getTrustedClientIp(request);
    const rl = await enforceRateLimit({
      bucket: "auth-session",
      identifier: ip,
      limit: 20,
      windowSeconds: 300,
    });
    if (!rl.allowed) {
      return safeApiError(429, "Quá nhiều yêu cầu đăng nhập. Vui lòng thử lại sau ít phút.");
    }

    const body = await request.json().catch(() => null);
    const parsed = BodySchema.safeParse(body);
    if (!parsed.success) {
      return safeApiError(400, "Phiên xác thực không hợp lệ.");
    }

    const auth = getAdminAuth();
    if (!auth) {
      return safeApiError(503, "Dịch vụ xác thực máy chủ chưa được cấu hình môi trường.");
    }

    // SEC-07: Verify ID token with checkRevoked = true
    const decoded = await auth.verifyIdToken(parsed.data.idToken, true);
    if (decoded.email_verified !== true) {
      return safeApiError(403, "Vui lòng xác thực địa chỉ email trước khi đăng nhập.");
    }

    const sessionCookie = await auth.createSessionCookie(parsed.data.idToken, {
      expiresIn: SESSION_MAX_AGE_SECONDS * 1000,
    });

    const role = resolveCmsRole(decoded);
    const isAdmin = role === "admin";
    const isAssistant = role === "assistant";
    const canAccessAdmin = isAdmin || isAssistant;

    const cookieCfg = getSessionCookieConfig({
      host: request.headers.get("host") || request.nextUrl.host,
      forwardedProto: request.headers.get("x-forwarded-proto"),
      protocol: request.nextUrl.protocol,
    });
    const response = NextResponse.json({
      ok: true,
      user: {
        uid: decoded.uid,
        email: decoded.email || "",
        role,
        isAdmin,
        isAssistant,
        canAccessAdmin,
      },
    });

    response.cookies.set({
      name: cookieCfg.name,
      value: sessionCookie,
      httpOnly: true,
      secure: cookieCfg.secure,
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS,
    });

    return response;
  } catch (err) {
    return safeApiError(401, "Không thể xác minh phiên đăng nhập.", err);
  }
}
