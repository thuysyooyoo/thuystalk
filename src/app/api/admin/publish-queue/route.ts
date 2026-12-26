import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminDb, requireCmsSession } from "@/lib/firebase/admin";
import { safeApiError } from "@/lib/security/errors";
import { safeHttpsUrl } from "@/lib/security/sanitize";
import { getPublishQueue, toPlainValue } from "@/lib/content/repository";
import { getCurrentIsoWeekCode } from "@/lib/content/channelHub";
import type { PublishQueueItem, ThuysTalkChannelId } from "@/lib/content/types";

const PatchQueueSchema = z.object({
  id: z.string().trim().min(2).max(120),
  channelId: z.enum(["facebook", "youtube", "website", "zalo"]),
  publishedUrl: z.string().trim().min(8).max(500),
  publishedAt: z.string().trim().max(80).optional(),
});

export async function GET() {
  const auth = await requireCmsSession(["admin", "assistant"]);
  if (!auth.ok) return auth.response;

  const items = await getPublishQueue();
  return NextResponse.json({ ok: true, items });
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireCmsSession(["admin", "assistant"]);
    if (!auth.ok) return auth.response;
    const { session } = auth;

    const body = await request.json().catch(() => null);
    const parsed = PatchQueueSchema.safeParse(body);
    if (!parsed.success) {
      return safeApiError(400, "Thông tin cập nhật link kết quả chưa hợp lệ.");
    }

    const { id, channelId, publishedUrl, publishedAt } = parsed.data;
    if (session.isAssistant && channelId === "website") {
      return safeApiError(
        403,
        "Vai trò Trợ lý không thể tự xác nhận xuất bản trực tiếp trên Website ThuysTalk."
      );
    }

    const validUrl = safeHttpsUrl(publishedUrl);
    if (!validUrl) {
      return safeApiError(400, "Đường dẫn đã đăng phải bắt đầu bằng https:// hợp lệ.");
    }

    const db = getAdminDb();
    if (!db) {
      return safeApiError(503, "Chưa cấu hình cơ sở dữ liệu máy chủ.");
    }

    const queueRef = db.collection("publish_queue").doc(id);
    const snap = await queueRef.get();
    if (!snap.exists) {
      return safeApiError(404, "Không tìm thấy mục trong hàng đợi xuất bản.");
    }

    const existing = toPlainValue(snap.data() as Partial<PublishQueueItem>);
    const nowIso = new Date().toISOString();
    const effectivePublishedAt = publishedAt || nowIso;
    const nextUrls: Partial<Record<ThuysTalkChannelId, string>> = {
      ...(existing.publishedUrls || {}),
      [channelId]: validUrl,
    };

    await queueRef.set(
      {
        publishedUrls: nextUrls,
        updatedBy: session.uid,
        updatedByRole: session.role,
        updatedAt: nowIso,
      },
      { merge: true }
    );

    // Sync KPI / publishedUrl into channel_hub_items
    const sourceHubId = existing.sourceItemId
      ? `hub-${existing.sourceItemId}`
      : `hub-${id}`;
    const channelHubDocId =
      existing.primaryChannel === channelId
        ? sourceHubId
        : `${sourceHubId}-${channelId}`;

    await db
      .collection("channel_hub_items")
      .doc(channelHubDocId)
      .set(
        {
          id: channelHubDocId,
          weekCode: existing.weekCode || getCurrentIsoWeekCode(),
          channelId,
          title: existing.title || id,
          format: "Đã xuất bản từ Hàng đợi",
          pillarOrCm: existing.pillarOrCm || "TN",
          sourceRef: existing.sourceCode || id,
          contentPreview: (existing.copyReadyPostText || "").slice(0, 300),
          scheduledPublishAt: existing.scheduledAt || effectivePublishedAt,
          gate1Status: "approved",
          gate2Status: "approved",
          publishedUrl: validUrl,
          publishedAt: effectivePublishedAt,
          createdByRole: session.role,
          updatedBy: session.uid,
          updatedByRole: session.role,
          updatedAt: nowIso,
        },
        { merge: true }
      );

    return NextResponse.json({
      ok: true,
      id,
      channelId,
      publishedUrl: validUrl,
      publishedUrls: nextUrls,
    });
  } catch (err) {
    return safeApiError(500, "Không thể cập nhật đường dẫn kết quả đã đăng.", err);
  }
}
