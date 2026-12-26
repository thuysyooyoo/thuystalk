import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb, requireCmsSession } from "@/lib/firebase/admin";
import { safeApiError } from "@/lib/security/errors";
import { materializeLeadThreadIfNeeded } from "@/lib/content/omnichannel";

const ConvertLeadSchema = z.object({
  threadId: z.string().trim().min(2).max(160),
  topicOverride: z.string().trim().max(300).optional(),
  note: z.string().trim().max(1000).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const auth = await requireCmsSession(["admin", "assistant"]);
    if (!auth.ok) return auth.response;
    const { session } = auth;

    const body = await request.json().catch(() => null);
    const parsed = ConvertLeadSchema.safeParse(body);
    if (!parsed.success) {
      return safeApiError(400, "Mã luồng hội thoại không hợp lệ.");
    }

    const db = getAdminDb();
    if (!db) {
      return safeApiError(503, "Chưa cấu hình cơ sở dữ liệu máy chủ.");
    }

    const { threadId, topicOverride, note } = parsed.data;
    const thread = await materializeLeadThreadIfNeeded(db, threadId);
    if (!thread) {
      return safeApiError(404, "Không tìm thấy luồng hội thoại.");
    }

    // Idempotent guard: never create duplicate Lead if already linked
    if (thread.linkedLeadId) {
      return NextResponse.json({
        ok: true,
        leadId: thread.linkedLeadId,
        alreadyLinked: true,
      });
    }

    const nowIso = new Date().toISOString();
    const leadId = `lead-${crypto.randomUUID().slice(0, 12)}`;
    const firstInbound = thread.messages.find((m) => m.direction === "inbound");
    const summaryText =
      note ||
      firstInbound?.text ||
      thread.subject ||
      "Khách hàng chuyển đổi từ hộp thư đa kênh";

    await db.collection("leads").doc(leadId).set({
      id: leadId,
      type: "consult",
      name: thread.customerName,
      phone: thread.customerContact || "Chưa cập nhật",
      email: (thread.customerEmail || "").toLowerCase(),
      topic: topicOverride || thread.subject,
      message: summaryText,
      status: "new",
      source: `inbox-${thread.channel}`,
      sourceThreadId: thread.id,
      createdBy: session.uid,
      createdByRole: session.role,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: nowIso,
    });

    await db.collection("omnichannel_threads").doc(thread.id).set(
      {
        linkedLeadId: leadId,
        updatedAt: nowIso,
        updatedBy: session.uid,
      },
      { merge: true }
    );

    return NextResponse.json({
      ok: true,
      leadId,
      alreadyLinked: false,
    });
  } catch (err) {
    return safeApiError(500, "Không thể chuyển hội thoại thành Khách tư vấn (Lead).", err);
  }
}
