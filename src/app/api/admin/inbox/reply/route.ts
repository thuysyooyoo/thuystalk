import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminDb, requireCmsSession } from "@/lib/firebase/admin";
import { safeApiError } from "@/lib/security/errors";
import { safeHttpsUrl } from "@/lib/security/sanitize";
import {
  evaluateThreadSla,
  materializeLeadThreadIfNeeded,
  validateLoopbackZaloBridgeUrl,
} from "@/lib/content/omnichannel";
import type {
  InboxMessage,
  InboxMessageDeliveryMode,
  OmnichannelThread,
} from "@/lib/content/types";

const ReplySchema = z.object({
  threadId: z.string().trim().min(2).max(160),
  text: z.string().trim().min(1, "Vui lòng nhập nội dung phản hồi.").max(2000),
  mode: z.enum(["send", "log_manual"]).optional().default("send"),
});

export async function POST(request: NextRequest) {
  try {
    const auth = await requireCmsSession(["admin", "assistant"]);
    if (!auth.ok) return auth.response;
    const { session } = auth;

    const body = await request.json().catch(() => null);
    const parsed = ReplySchema.safeParse(body);
    if (!parsed.success) {
      return safeApiError(400, "Nội dung phản hồi không hợp lệ (1–2000 ký tự).");
    }

    const db = getAdminDb();
    if (!db) {
      return safeApiError(503, "Chưa cấu hình cơ sở dữ liệu máy chủ.");
    }

    const { threadId, text, mode } = parsed.data;
    const current = await materializeLeadThreadIfNeeded(db, threadId);
    if (!current) {
      return safeApiError(404, "Không tìm thấy luồng hội thoại.");
    }

    let deliveryMode: InboxMessageDeliveryMode = "manual_logged";
    let openUrl: string | null = safeHttpsUrl(current.channelUrl);

    if (current.channel === "website") {
      const resendKey = (process.env.RESEND_API_KEY || "").trim();
      const resendFrom = (process.env.RESEND_FROM_EMAIL || "").trim();
      if (mode === "send" && resendKey && resendFrom && current.customerEmail) {
        try {
          const emailRes = await fetch("https://api.resend.com/emails", {
            method: "POST",
            signal: AbortSignal.timeout(8000),
            headers: {
              Authorization: `Bearer ${resendKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: resendFrom,
              to: [current.customerEmail],
              subject: `[ThuysTalk] Phản hồi: ${current.subject}`,
              text,
            }),
          });
          if (!emailRes.ok) {
            return safeApiError(502, "Không thể gửi email phản hồi qua Resend lúc này.");
          }
          deliveryMode = "email_sent";
        } catch (err) {
          return safeApiError(502, "Lỗi kết nối khi gửi email qua Resend.", err);
        }
      } else {
        deliveryMode = "website_lead";
      }
    } else if (current.channel === "zalo") {
      if (mode === "log_manual") {
        deliveryMode = "manual_logged";
      } else {
        const bridgeUrl = validateLoopbackZaloBridgeUrl(
          process.env.LOCAL_ZALO_BRIDGE_URL
        );
        if (!bridgeUrl) {
          return safeApiError(
            503,
            "Cầu nối Zalo cục bộ chưa được cấu hình hoặc không phải địa chỉ loopback hợp lệ (127.0.0.1/localhost)."
          );
        }

        const bridgeSecret = (process.env.LOCAL_ZALO_BRIDGE_SECRET || "").trim();
        try {
          const bridgeRes = await fetch(bridgeUrl.toString(), {
            method: "POST",
            redirect: "error",
            signal: AbortSignal.timeout(8000),
            headers: {
              "Content-Type": "application/json",
              ...(bridgeSecret ? { "X-Local-Bridge-Secret": bridgeSecret } : {}),
            },
            body: JSON.stringify({
              threadId: current.id,
              customerName: current.customerName,
              customerContact: current.customerContact,
              text,
            }),
          });
          if (!bridgeRes.ok) {
            return safeApiError(
              502,
              "Cầu nối Zalo cục bộ trả về lỗi — phản hồi chưa được gửi đi."
            );
          }
          deliveryMode = "zalo_bridge_sent";
        } catch (err) {
          return safeApiError(
            502,
            "Không thể kết nối tới cầu nối Zalo cục bộ.",
            err
          );
        }
      }
    } else {
      // Facebook / YouTube: no official direct-reply API — log & surface safe https:// quick-open link
      deliveryMode = "manual_logged";
      openUrl = safeHttpsUrl(current.channelUrl);
    }

    const nowIso = new Date().toISOString();
    const outboundMsg: InboxMessage = {
      id: `msg-${crypto.randomUUID().slice(0, 10)}`,
      direction: "outbound",
      senderName: session.email || session.role,
      senderRole: session.role,
      text,
      createdAt: nowIso,
      deliveryMode,
    };

    const nextStatus =
      current.status === "new" ? "waiting_customer" : current.status;
    const firstRespondedAt = current.firstRespondedAt || nowIso;

    const updated: OmnichannelThread = {
      ...current,
      status: nextStatus,
      firstRespondedAt,
      lastOutboundAt: nowIso,
      messages: [...current.messages, outboundMsg],
      updatedAt: nowIso,
    };

    await db.collection("omnichannel_threads").doc(current.id).set(
      {
        status: updated.status,
        firstRespondedAt: updated.firstRespondedAt,
        lastOutboundAt: updated.lastOutboundAt,
        messages: updated.messages,
        updatedAt: nowIso,
        updatedBy: session.uid,
        updatedByRole: session.role,
      },
      { merge: true }
    );

    if (current.linkedLeadId) {
      await db.collection("leads").doc(current.linkedLeadId).set(
        {
          status: "contacted",
          updatedAt: nowIso,
          updatedBy: session.uid,
        },
        { merge: true }
      );
    }

    return NextResponse.json({
      ok: true,
      thread: {
        ...updated,
        sla: evaluateThreadSla(updated),
      },
      deliveryMode,
      ...(openUrl ? { openUrl } : {}),
    });
  } catch (err) {
    return safeApiError(500, "Không thể xử lý phản hồi khách hàng.", err);
  }
}
