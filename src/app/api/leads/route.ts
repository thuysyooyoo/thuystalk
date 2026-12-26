import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { enforceRateLimit, getTrustedClientIp } from "@/lib/security/ratelimit";
import { safeApiError } from "@/lib/security/errors";

const CURRENT_PRIVACY_CONSENT_VERSION = 2;

const LeadSchema = z.object({
  name: z.string().trim().min(2, "Vui lòng nhập họ tên.").max(120),
  phone: z.string().trim().min(6, "Vui lòng nhập số điện thoại hoặc Zalo.").max(40),
  email: z.string().trim().email("Địa chỉ email không hợp lệ.").max(160),
  topic: z.string().trim().min(2).max(300),
  message: z.string().trim().min(5, "Vui lòng mô tả ngắn tình huống cần tư vấn.").max(3000),
  consent_nd13: z.literal(true),
  consentVersion: z.number().int().min(CURRENT_PRIVACY_CONSENT_VERSION).default(CURRENT_PRIVACY_CONSENT_VERSION),
  hpWebsite: z.string().max(0).optional().default(""),
  turnstileToken: z.string().max(4096).optional().default(""),
  source: z.string().trim().max(120).optional().default("nextjs-web"),
});

async function verifyTurnstileIfConfigured(token: string, ip: string): Promise<boolean> {
  const secret = (process.env.TURNSTILE_SECRET_KEY || "").trim();
  if (!secret) return true;
  if (!token) return false;

  const form = new URLSearchParams();
  form.set("secret", secret);
  form.set("response", token);
  form.set("remoteip", ip);

  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: form,
    cache: "no-store",
  });
  if (!res.ok) return false;
  const data = (await res.json()) as { success?: boolean };
  return data.success === true;
}

export async function POST(request: NextRequest) {
  try {
    const ip = getTrustedClientIp(request);
    const rl = await enforceRateLimit({
      bucket: "consult-leads",
      identifier: ip,
      limit: 5,
      windowSeconds: 300,
    });
    if (!rl.allowed) {
      return safeApiError(429, "Bạn đã gửi yêu cầu quá nhanh. Vui lòng thử lại sau ít phút.");
    }

    const raw = await request.json().catch(() => null);
    const parsed = LeadSchema.safeParse(raw);
    if (!parsed.success) {
      return safeApiError(400, "Thông tin đăng ký chưa hợp lệ hoặc chưa đồng ý chính sách bảo mật.");
    }

    // Silent honeypot drop
    if (parsed.data.hpWebsite) {
      return NextResponse.json({ ok: true, id: "accepted" });
    }

    const turnstileOk = await verifyTurnstileIfConfigured(parsed.data.turnstileToken, ip);
    if (!turnstileOk) {
      return safeApiError(400, "Xác thực chống spam chưa đạt. Vui lòng thử lại.");
    }

    const db = getAdminDb();
    const recordId = `lead-${crypto.randomUUID().slice(0, 12)}`;
    if (db) {
      await db.collection("leads").doc(recordId).set({
        id: recordId,
        type: "consult",
        name: parsed.data.name,
        phone: parsed.data.phone,
        email: parsed.data.email.toLowerCase(),
        topic: parsed.data.topic,
        message: parsed.data.message,
        consent_nd13: true,
        consentVersion: parsed.data.consentVersion,
        source: parsed.data.source,
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    return NextResponse.json({
      ok: true,
      id: recordId,
      persisted: Boolean(db),
      message: "Đã tiếp nhận yêu cầu tư vấn thành công. Nguyễn Thị Ngọc Thúy sẽ phản hồi trong 24h.",
    });
  } catch (err) {
    return safeApiError(500, "Không thể gửi yêu cầu tư vấn lúc này. Vui lòng liên hệ Zalo 0767.648.862.", err);
  }
}
