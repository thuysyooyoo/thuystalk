import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAdminDb, requireCmsSession } from "@/lib/firebase/admin";
import { safeApiError } from "@/lib/security/errors";
import { sanitizePublicDisplayText } from "@/lib/security/sanitize";
import { getAiBridgeReviews, getAllContent } from "@/lib/content/repository";
import { getCurrentIsoWeekCode } from "@/lib/content/channelHub";
import { isLocalBridgeEnabled } from "@/lib/localBridge/security";
import {
  getLocalAiItemPreview,
  mapPillarToArticle,
  mapPillarToVideoCm,
  markdownToCleanPublicHtml,
  scanLocalAiOutputs,
} from "@/lib/localBridge/scanners";
import type {
  PublishQueueItem,
  PublishQueueWebsiteSyncStatus,
  ThuysTalkChannelId,
} from "@/lib/content/types";

const ChannelIdSchema = z.enum(["facebook", "youtube", "website", "zalo"]);

const ApproveAndQueueSchema = z.object({
  action: z.literal("approve_and_queue"),
  itemId: z.string().trim().min(3).max(120),
  targetChannels: z.array(ChannelIdSchema).min(1).max(4).optional(),
  websiteSyncStatus: z
    .enum(["not_synced", "draft", "scheduled", "published"])
    .optional()
    .default("draft"),
  websiteContentKind: z.enum(["article", "video"]).optional(),
  scheduledAt: z.string().trim().max(80).optional(),
  localMediaRef: z.string().trim().max(400).optional(),
  titleOverride: z.string().trim().max(240).optional(),
  copyTextOverride: z.string().trim().max(40000).optional(),
});

const RequestRevisionSchema = z.object({
  action: z.literal("request_revision"),
  itemId: z.string().trim().min(3).max(120),
  revisionNote: z
    .string()
    .trim()
    .min(2, "Vui lòng nhập ghi chú yêu cầu chỉnh sửa.")
    .max(1000),
});

const PostActionSchema = z.discriminatedUnion("action", [
  ApproveAndQueueSchema,
  RequestRevisionSchema,
]);

function slugifyVi(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

const ISO_DATETIME_WITH_OFFSET_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

export async function GET(request: NextRequest) {
  const auth = await requireCmsSession(["admin", "assistant"]);
  if (!auth.ok) return auth.response;

  if (!isLocalBridgeEnabled(request)) {
    return safeApiError(
      403,
      "Cầu nối tệp cục bộ chỉ khả dụng khi chạy trực tiếp tại http://localhost:3015."
    );
  }

  const sp = request.nextUrl.searchParams;
  const itemId = sp.get("itemId")?.trim();
  const reviews = await getAiBridgeReviews();

  if (itemId) {
    const item = await getLocalAiItemPreview(itemId);
    if (!item) {
      return safeApiError(404, "Không tìm thấy mục nội dung cục bộ tương ứng.");
    }
    const rev = reviews[item.id];
    return NextResponse.json({
      ok: true,
      item: {
        ...item,
        reviewStatus: rev?.status || item.reviewStatus,
        revisionNote: rev?.revisionNote || item.revisionNote,
      },
    });
  }

  const result = await scanLocalAiOutputs({
    source: sp.get("source") || undefined,
    week: sp.get("week") || undefined,
    q: sp.get("q") || undefined,
    page: Number(sp.get("page") || 1),
    limit: Number(sp.get("limit") || 25),
  });

  const mergedItems = result.items.map((item) => {
    const rev = reviews[item.id];
    return {
      ...item,
      reviewStatus: rev?.status || item.reviewStatus,
      revisionNote: rev?.revisionNote || item.revisionNote,
    };
  });

  return NextResponse.json({
    ok: true,
    ...result,
    items: mergedItems,
  });
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireCmsSession(["admin"]);
    if (!auth.ok) return auth.response;
    const { session } = auth;

    if (!isLocalBridgeEnabled(request)) {
      return safeApiError(
        403,
        "Cầu nối tệp cục bộ chỉ khả dụng khi chạy trực tiếp tại http://localhost:3015."
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = PostActionSchema.safeParse(body);
    if (!parsed.success) {
      return safeApiError(400, "Yêu cầu duyệt nguồn cục bộ không hợp lệ.");
    }

    const db = getAdminDb();
    if (!db) {
      return safeApiError(503, "Chưa cấu hình cơ sở dữ liệu máy chủ.");
    }

    const nowIso = new Date().toISOString();
    const item = await getLocalAiItemPreview(parsed.data.itemId);
    if (!item) {
      return safeApiError(404, "Không tìm thấy mục nguồn cục bộ cần xử lý.");
    }

    if (parsed.data.action === "request_revision") {
      await db
        .collection("ai_bridge_reviews")
        .doc(item.id)
        .set(
          {
            id: item.id,
            code: item.code,
            status: "revision_requested",
            revisionNote: parsed.data.revisionNote,
            reviewedBy: session.uid,
            updatedAt: nowIso,
          },
          { merge: true }
        );

      const hubId = `hub-${item.id}`;
      const hubSnap = await db.collection("channel_hub_items").doc(hubId).get();
      if (hubSnap.exists) {
        await db.collection("channel_hub_items").doc(hubId).set(
          {
            gate2Status: "revision_requested",
            gate2Note: parsed.data.revisionNote,
            gate2ReviewedAt: nowIso,
            updatedAt: nowIso,
          },
          { merge: true }
        );
      }

      return NextResponse.json({
        ok: true,
        itemId: item.id,
        reviewStatus: "revision_requested",
        revisionNote: parsed.data.revisionNote,
      });
    }

    // action === "approve_and_queue"
    const {
      websiteSyncStatus,
      websiteContentKind,
      scheduledAt,
      localMediaRef,
      titleOverride,
      copyTextOverride,
    } = parsed.data;

    if (websiteSyncStatus === "scheduled") {
      const sched = String(scheduledAt || "").trim();
      if (
        !sched ||
        !ISO_DATETIME_WITH_OFFSET_REGEX.test(sched) ||
        !Number.isFinite(Date.parse(sched))
      ) {
        return safeApiError(
          400,
          "Chế độ hẹn giờ (scheduled) yêu cầu ngày giờ ISO hợp lệ kèm múi giờ (VD: 2026-12-26T09:00:00+07:00)."
        );
      }
    }

    const finalTitle = (titleOverride || item.title).trim();
    const copyReadyPostText = (copyTextOverride || item.fullContentMarkdown).trim();
    const targetChannels: ThuysTalkChannelId[] =
      parsed.data.targetChannels && parsed.data.targetChannels.length > 0
        ? Array.from(new Set(parsed.data.targetChannels))
        : Array.from(new Set([item.channel, "website"]));

    // 1. Save review state
    await db
      .collection("ai_bridge_reviews")
      .doc(item.id)
      .set(
        {
          id: item.id,
          code: item.code,
          status: "approved",
          revisionNote: "",
          reviewedBy: session.uid,
          updatedAt: nowIso,
        },
        { merge: true }
      );

    // 2. Sync sanitized Website content (NEVER persist OS paths / localMediaRef / sourceFileRef!)
    let syncedKind: "article" | "video" | undefined;
    let syncedContentId: string | undefined;
    let syncedSlug: string | undefined;
    const effectiveWebsiteSync: PublishQueueWebsiteSyncStatus =
      targetChannels.includes("website") ? websiteSyncStatus : "not_synced";

    if (effectiveWebsiteSync !== "not_synced") {
      syncedKind =
        websiteContentKind || (item.channel === "youtube" ? "video" : "article");
      const publicTitle = sanitizePublicDisplayText(finalTitle);
      const cleanHtml = markdownToCleanPublicHtml(copyReadyPostText);
      const publicExcerpt = sanitizePublicDisplayText(
        item.excerpt || publicTitle
      ).slice(0, 500);

      const baseSlug = slugifyVi(publicTitle) || `noi-dung-${item.id.slice(-8)}`;
      const contentId =
        syncedKind === "article"
          ? `art-bridge-${item.id.slice(-10)}`
          : `vid-bridge-${item.id.slice(-10)}`;

      const merged = await getAllContent({ includeUnpublished: true });
      const existingList =
        syncedKind === "article" ? merged.articles : merged.videos;
      const slugConflict = existingList.some(
        (other) => other.slug === baseSlug && other.id !== contentId
      );
      syncedSlug = slugConflict ? `${baseSlug}-${item.id.slice(-4)}` : baseSlug;
      syncedContentId = contentId;

      if (syncedKind === "article") {
        const pillar = mapPillarToArticle(item.pillarOrCm, publicTitle);
        const pillarLabels = {
          CS: { vi: "Case Study | Pháp Lý", en: "Case Study | Legal" },
          TN: { vi: "Tin Ngành | Hải Quan", en: "Regulatory News | Customs" },
          HT: { vi: "Hướng Dẫn Thực Hành", en: "Practical Guide" },
        }[pillar];

        await db
          .collection("articles")
          .doc(contentId)
          .set(
            {
              id: contentId,
              slug: syncedSlug,
              pillar,
              pillarLabel: pillarLabels,
              date: new Date().toLocaleDateString("vi-VN"),
              readTime: { vi: "6 phút đọc", en: "6 min read" },
              photoSlot: "customsAward",
              coverAlt: { vi: publicTitle, en: publicTitle },
              seoTitle: publicTitle.slice(0, 150),
              metaDescription: publicExcerpt.slice(0, 300),
              focusKeyword: item.seoKeywords[0] || "",
              tags: item.seoKeywords.slice(0, 6),
              title: { vi: publicTitle, en: publicTitle },
              excerpt: { vi: publicExcerpt, en: publicExcerpt },
              body: { vi: cleanHtml, en: cleanHtml },
              publishStatus: effectiveWebsiteSync,
              scheduledAt: scheduledAt || "",
              sourceOrderCode: item.code,
              deleted: false,
              updatedBy: session.uid,
              updatedByRole: session.role,
              updatedAt: nowIso,
            },
            { merge: true }
          );

        if (
          effectiveWebsiteSync === "published" ||
          effectiveWebsiteSync === "scheduled"
        ) {
          revalidatePath("/");
          revalidatePath("/bai-viet");
          revalidatePath(`/bai-viet/${syncedSlug}`);
          revalidatePath("/sitemap.xml");
        }
      } else {
        const cm = mapPillarToVideoCm(item.pillarOrCm);
        const cmLabels = {
          CM1: { vi: "CM1: Văn bản nóng", en: "CM1: Hot Regulations" },
          CM2: { vi: "CM2: XNK easy", en: "CM2: Easy Import-Export" },
          CM3: {
            vi: "CM3: Câu chuyện thương mại quốc tế",
            en: "CM3: International Trade Stories",
          },
          CM4: { vi: "CM4: Chuyện nghề", en: "CM4: Trade Career Stories" },
        }[cm];

        await db
          .collection("videos")
          .doc(contentId)
          .set(
            {
              id: contentId,
              slug: syncedSlug,
              cm,
              cmLabel: cmLabels,
              duration: "08:00",
              date: new Date().toLocaleDateString("vi-VN").slice(3),
              thumbSlot: "aboutSpeaker",
              coverAlt: { vi: publicTitle, en: publicTitle },
              seoTitle: publicTitle.slice(0, 150),
              metaDescription: publicExcerpt.slice(0, 300),
              focusKeyword: item.seoKeywords[0] || "",
              youtubeUrl: "https://www.youtube.com/@thuystalk",
              youtubeEmbedId: "",
              title: { vi: publicTitle, en: publicTitle },
              desc: { vi: publicExcerpt, en: publicExcerpt },
              summaryHtml: { vi: cleanHtml, en: cleanHtml },
              publishStatus: effectiveWebsiteSync,
              scheduledAt: scheduledAt || "",
              sourceOrderCode: item.code,
              deleted: false,
              updatedBy: session.uid,
              updatedByRole: session.role,
              updatedAt: nowIso,
            },
            { merge: true }
          );

        if (
          effectiveWebsiteSync === "published" ||
          effectiveWebsiteSync === "scheduled"
        ) {
          revalidatePath("/");
          revalidatePath("/video");
          revalidatePath(`/video/${syncedSlug}`);
          revalidatePath("/sitemap.xml");
        }
      }
    }

    // 3. Upsert Publish Queue item with Assistant copy-ready bundle & media ref
    const queueId = `pq-${item.id}`;
    const chosenMediaRef =
      localMediaRef ||
      item.linkedMediaFiles[0]?.relativePath ||
      undefined;

    const queueRecord: PublishQueueItem = {
      id: queueId,
      sourceItemId: item.id,
      sourceCode: item.code,
      title: finalTitle,
      primaryChannel: item.channel,
      targetChannels,
      pillarOrCm: item.pillarOrCm,
      weekCode: item.weekCode || getCurrentIsoWeekCode(),
      copyReadyPostText,
      hashtags: item.hashtags,
      firstComment: item.firstComment || "",
      seoKeywords: item.seoKeywords,
      visualBrief: item.visualBrief || "",
      ...(chosenMediaRef ? { localMediaRef: chosenMediaRef } : {}),
      sourceFileRef: item.sourceFileRef,
      ...(syncedKind ? { websiteContentKind: syncedKind } : {}),
      ...(syncedContentId ? { websiteContentId: syncedContentId } : {}),
      ...(syncedSlug ? { websiteSlug: syncedSlug } : {}),
      websiteSyncStatus: effectiveWebsiteSync,
      ...(scheduledAt ? { scheduledAt } : {}),
      publishedUrls: {},
      approvedByUid: session.uid,
      approvedAt: nowIso,
      updatedAt: nowIso,
    };

    await db.collection("publish_queue").doc(queueId).set(queueRecord, { merge: true });

    // 4. Upsert Channel Hub coordination item with Gate 2 approved
    const hubId = `hub-${item.id}`;
    await db
      .collection("channel_hub_items")
      .doc(hubId)
      .set(
        {
          id: hubId,
          weekCode: item.weekCode || getCurrentIsoWeekCode(),
          channelId: item.channel,
          title: finalTitle,
          format: item.visualBrief || item.source,
          pillarOrCm: item.pillarOrCm,
          sourceRef: item.code,
          contentPreview: item.excerpt.slice(0, 500),
          scheduledPublishAt: scheduledAt || nowIso,
          gate1Status: "approved",
          gate1Note: "Đồng bộ từ duyệt nhanh nguồn AI cục bộ",
          gate1ReviewedAt: nowIso,
          gate2Status: "approved",
          gate2Note: "",
          gate2ReviewedAt: nowIso,
          createdByRole: "admin",
          updatedBy: session.uid,
          updatedByRole: session.role,
          updatedAt: nowIso,
        },
        { merge: true }
      );

    return NextResponse.json({
      ok: true,
      queueItem: queueRecord,
      websiteSync: syncedContentId
        ? {
            kind: syncedKind,
            id: syncedContentId,
            slug: syncedSlug,
            publishStatus: effectiveWebsiteSync,
          }
        : null,
    });
  } catch (err) {
    return safeApiError(500, "Không thể duyệt và đẩy vào hàng đợi xuất bản.", err);
  }
}
