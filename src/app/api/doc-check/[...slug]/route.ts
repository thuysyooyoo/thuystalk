import { NextRequest, NextResponse } from "next/server";
import { verifyServerSession } from "@/lib/firebase/admin";
import { enforceRateLimit, getTrustedClientIp } from "@/lib/security/ratelimit";
import { safeApiError } from "@/lib/security/errors";

const ALLOWED_SLUGS = new Set(["quota", "analyze", "job", "end", "send"]);

function getUpstreamConfig() {
  return {
    baseUrl: (process.env.LEGACY_PYTHON_BACKEND_URL || "").trim().replace(/\/+$/, ""),
    secret: (process.env.THUYSTALK_BRIDGE_SECRET || "").trim(),
  };
}

async function handleProxy(
  request: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
) {
  try {
    const { slug } = await context.params;
    const action = slug.length === 1 ? slug[0] : "";
    if (!ALLOWED_SLUGS.has(action)) {
      return safeApiError(404, "Endpoint không tồn tại.");
    }

    const ip = getTrustedClientIp(request);
    const session = await verifyServerSession();

    // SEC-17: Enforce privacy consent check via verified session for authenticated actions
    const rl = await enforceRateLimit({
      bucket: `doc-check:${action}`,
      identifier: session ? `u:${session.uid}` : `ip:${ip}`,
      limit: action === "quota" || action === "job" ? 60 : 12,
      windowSeconds: 3600,
    });
    if (!rl.allowed) {
      return safeApiError(429, "Vượt giới hạn lượt kiểm tra chứng từ. Vui lòng thử lại sau.");
    }

    const { baseUrl, secret } = getUpstreamConfig();
    if (!baseUrl) {
      if (action === "quota") {
        return NextResponse.json({
          ok: true,
          mode: "standalone-nextjs",
          authenticated: Boolean(session),
          remainingTurns: session ? 5 : 2,
          message: "Máy chủ phân tích chứng từ Kho E đang ở chế độ chờ kết nối backend.",
        });
      }
      return safeApiError(
        503,
        "Dịch vụ phân tích Kho E đang kết nối tới cụm xử lý riêng. Vui lòng gửi bộ chứng từ qua Zalo 0767.648.862 hoặc thử lại sau."
      );
    }

    const targetUrl = new URL(`${baseUrl}/api/doc-check/${action}`);
    request.nextUrl.searchParams.forEach((v, k) => {
      if (k === "id") targetUrl.searchParams.set(k, v);
    });

    const headers: Record<string, string> = {
      "X-Forwarded-User-Uid": session?.uid || "",
      "X-Forwarded-User-Email": session?.email || "",
      "X-Trusted-Client-Ip": ip,
    };
    if (secret) {
      headers["X-ThuysTalk-Bridge-Secret"] = secret;
    }

    const contentType = request.headers.get("content-type");
    if (contentType) {
      headers["Content-Type"] = contentType;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      const upstream = await fetch(targetUrl.toString(), {
        method: request.method,
        headers,
        body: request.method === "GET" ? undefined : await request.arrayBuffer(),
        signal: controller.signal,
        cache: "no-store",
      });
      const text = await upstream.text();
      return new NextResponse(text, {
        status: upstream.status,
        headers: { "Content-Type": upstream.headers.get("content-type") || "application/json" },
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return safeApiError(502, "Không thể kết nối cụm xử lý Kho E.", err);
  }
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
) {
  return handleProxy(request, context);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
) {
  return handleProxy(request, context);
}
