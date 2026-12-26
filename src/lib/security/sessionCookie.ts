export const PROD_SESSION_COOKIE_NAME = "__Host-session";
export const DEV_SESSION_COOKIE_NAME = "tt_session";

export interface SessionCookieContext {
  host?: string | null;
  forwardedProto?: string | null;
  protocol?: string | null;
}

export function isLoopbackHost(hostHeader?: string | null): boolean {
  if (!hostHeader) return false;
  const trimmed = hostHeader.trim().toLowerCase();
  if (!trimmed) return false;

  let hostname = trimmed;
  if (trimmed.startsWith("[")) {
    const closeBracket = trimmed.indexOf("]");
    if (closeBracket === -1) return false;
    hostname = trimmed.slice(0, closeBracket + 1);
  } else {
    const firstColon = trimmed.indexOf(":");
    const lastColon = trimmed.lastIndexOf(":");
    if (firstColon !== -1 && firstColon === lastColon) {
      hostname = trimmed.slice(0, firstColon);
    }
  }

  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]" ||
    hostname === "::1"
  );
}

export function shouldUseSecureCookie(ctx: SessionCookieContext = {}): boolean {
  if (process.env.VERCEL === "1") {
    return true;
  }

  const rawProto = (ctx.forwardedProto || ctx.protocol || "")
    .split(",")[0]
    .trim()
    .toLowerCase()
    .replace(/:$/, "");

  if (rawProto === "https") {
    return true;
  }

  if (isLoopbackHost(ctx.host)) {
    return false;
  }

  return process.env.NODE_ENV === "production";
}

export function getSessionCookieConfig(ctx: SessionCookieContext = {}): {
  name: string;
  secure: boolean;
} {
  const secure = shouldUseSecureCookie(ctx);
  return {
    name: secure ? PROD_SESSION_COOKIE_NAME : DEV_SESSION_COOKIE_NAME,
    secure,
  };
}
