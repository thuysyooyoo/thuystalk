import { cert, getApps, initializeApp, App } from "firebase-admin/app";
import { DecodedIdToken, getAuth, Auth } from "firebase-admin/auth";
import { getFirestore, Firestore } from "firebase-admin/firestore";
import { cookies, headers } from "next/headers";
import type { NextResponse } from "next/server";
import type { CmsRole } from "@/lib/content/types";
import { safeApiError } from "@/lib/security/errors";
import { getSessionCookieConfig } from "@/lib/security/sessionCookie";

export type { CmsRole };

export const SESSION_COOKIE_NAME =
  process.env.NODE_ENV === "production" ? "__Host-session" : "tt_session";

export async function resolveServerSessionCookieConfig() {
  try {
    const hdrs = await headers();
    return getSessionCookieConfig({
      host: hdrs.get("host"),
      forwardedProto: hdrs.get("x-forwarded-proto"),
    });
  } catch {
    return getSessionCookieConfig({});
  }
}

export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 5; // 5 days

let cachedApp: App | null = null;

export function getFirebaseAdminApp(): App | null {
  if (cachedApp) return cachedApp;
  const existing = getApps()[0];
  if (existing) {
    cachedApp = existing;
    return cachedApp;
  }

  const projectId = (process.env.FIREBASE_PROJECT_ID || "").trim();
  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || "").trim();
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || "")
    .replace(/\\n/g, "\n")
    .trim();

  if (!projectId || !clientEmail || !privateKey) {
    return null;
  }

  cachedApp = initializeApp({
    credential: cert({
      projectId,
      clientEmail,
      privateKey,
    }),
  });
  return cachedApp;
}

export function getAdminAuth(): Auth | null {
  const app = getFirebaseAdminApp();
  return app ? getAuth(app) : null;
}

export function getAdminDb(): Firestore | null {
  const app = getFirebaseAdminApp();
  return app ? getFirestore(app) : null;
}

export function resolveCmsRole(
  decoded: Partial<DecodedIdToken> | Record<string, unknown> | null | undefined
): CmsRole | null {
  if (!decoded || decoded.email_verified !== true) return null;
  if (decoded.role === "admin" || decoded.admin === true) return "admin";
  if (decoded.role === "assistant") return "assistant";
  return null;
}

export function isAdminClaims(
  decoded: Partial<DecodedIdToken> | Record<string, unknown> | null | undefined
): boolean {
  return resolveCmsRole(decoded) === "admin";
}

export interface ServerSessionUser {
  uid: string;
  email: string;
  role: CmsRole | null;
  isAdmin: boolean;
  isAssistant: boolean;
  canAccessAdmin: boolean;
  emailVerified: boolean;
}

export async function verifyServerSession(): Promise<ServerSessionUser | null> {
  const auth = getAdminAuth();
  if (!auth) return null;

  const cookieStore = await cookies();
  const { name: cookieName } = await resolveServerSessionCookieConfig();
  const sessionCookie = cookieStore.get(cookieName)?.value;
  if (!sessionCookie) return null;

  try {
    // SEC-07: checkRevoked = true ensures revoked sessions are immediately rejected
    const decoded = await auth.verifySessionCookie(sessionCookie, true);
    const role = resolveCmsRole(decoded);
    return {
      uid: decoded.uid,
      email: typeof decoded.email === "string" ? decoded.email : "",
      role,
      isAdmin: role === "admin",
      isAssistant: role === "assistant",
      canAccessAdmin: role === "admin" || role === "assistant",
      emailVerified: decoded.email_verified === true,
    };
  } catch {
    return null;
  }
}

export async function requireCmsSession(
  allowedRoles: CmsRole[] = ["admin", "assistant"]
): Promise<
  | { ok: true; session: ServerSessionUser & { role: CmsRole } }
  | { ok: false; response: NextResponse }
> {
  const session = await verifyServerSession();
  if (!session) {
    return {
      ok: false,
      response: safeApiError(401, "Vui lòng đăng nhập phiên quản trị hợp lệ."),
    };
  }

  if (!session.canAccessAdmin || !session.role) {
    return {
      ok: false,
      response: safeApiError(
        403,
        "Tài khoản chưa được cấp quyền truy cập hệ thống quản trị."
      ),
    };
  }

  if (!allowedRoles.includes(session.role)) {
    return {
      ok: false,
      response: safeApiError(
        403,
        "Vai trò Trợ lý không có quyền thực hiện thao tác này."
      ),
    };
  }

  return {
    ok: true,
    session: {
      ...session,
      role: session.role,
    },
  };
}
