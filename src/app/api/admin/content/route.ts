import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAdminDb, requireCmsSession } from "@/lib/firebase/admin";
import { safeApiError } from "@/lib/security/errors";
import {
  extractYoutubeVideoId,
  safeMediaUrl,
  safeYoutubeUrl,
  sanitizePublicDisplayText,
  sanitizeRichHtmlServer,
} from "@/lib/security/sanitize";
import { getAllContent, normalizePublishStatus } from "@/lib/content/repository";
import { SEED_ARTICLES, SEED_COURSES, SEED_VIDEOS } from "@/lib/content/seed";
import type { ContentPublishStatus } from "@/lib/content/types";

const PublishStatusSchema = z.enum([
  "draft",
  "pending_review",
  "revision_requested",
  "approved",
  "scheduled",
  "published",
]);

const ArticleUpsertSchema = z.object({
  kind: z.literal("article"),
  id: z.string().trim().min(2).max(120),
  slug: z.string().trim().min(2).max(140).regex(/^[a-z0-9-]+$/),
  pillar: z.enum(["CS", "TN", "HT"]),
  date: z.string().trim().min(4).max(30).optional(),
  readTimeVi: z.string().trim().min(2).max(40).optional(),
  photoSlot: z.string().trim().max(40).optional().default("customsAward"),
  customCover: z.string().trim().max(400).optional().default(""),
  coverAltVi: z.string().trim().max(240).optional().default(""),
  titleVi: z.string().trim().min(4).max(240),
  excerptVi: z.string().trim().min(10).max(600),
  bodyVi: z.string().trim().min(10).max(80000),
  seoTitle: z.string().trim().max(160).optional(),
  metaDescription: z.string().trim().max(320).optional(),
  focusKeyword: z.string().trim().max(100).optional(),
  tags: z.array(z.string().trim().max(60)).max(12).optional(),
  publishStatus: PublishStatusSchema.optional(),
  scheduledAt: z.string().trim().max(80).optional(),
  revisionNote: z.string().trim().max(1000).optional(),
  sourceOrderCode: z.string().trim().max(80).optional(),
});

const VideoUpsertSchema = z.object({
  kind: z.literal("video"),
  id: z.string().trim().min(2).max(120),
  slug: z.string().trim().min(2).max(140).regex(/^[a-z0-9-]+$/),
  cm: z.enum(["CM1", "CM2", "CM3", "CM4"]),
  duration: z.string().trim().max(20).optional().default("08:00"),
  date: z.string().trim().max(30).optional().default("12/2026"),
  thumbSlot: z.string().trim().max(40).optional().default("aboutSpeaker"),
  customCover: z.string().trim().max(400).optional().default(""),
  coverAltVi: z.string().trim().max(240).optional().default(""),
  youtubeUrl: z.string().trim().max(400),
  titleVi: z.string().trim().min(4).max(240),
  descVi: z.string().trim().min(10).max(600),
  summaryHtmlVi: z.string().trim().min(10).max(80000),
  seoTitle: z.string().trim().max(160).optional(),
  metaDescription: z.string().trim().max(320).optional(),
  focusKeyword: z.string().trim().max(100).optional(),
  publishStatus: PublishStatusSchema.optional(),
  scheduledAt: z.string().trim().max(80).optional(),
  revisionNote: z.string().trim().max(1000).optional(),
  sourceOrderCode: z.string().trim().max(80).optional(),
});

const MiniTestQuestionSchema = z.object({
  q: z.string().trim().min(4).max(400),
  options: z.array(z.string().trim().min(1).max(300)).min(2).max(5),
  correctIndex: z.number().int().min(0).max(4),
  explanation: z.string().trim().min(4).max(500),
});

const CourseUpsertSchema = z.object({
  kind: z.literal("course"),
  id: z.string().trim().min(2).max(120),
  photoSlot: z.string().trim().max(40).optional().default("aboutSpeaker"),
  badgeVi: z.string().trim().min(2).max(80),
  metaVi: z.string().trim().min(2).max(120),
  titleVi: z.string().trim().min(4).max(240),
  descVi: z.string().trim().min(10).max(600),
  deliverableVi: z.string().trim().min(4).max(400),
  lessonTitleVi: z.string().trim().min(4).max(240),
  lessonContentVi: z.string().trim().min(10).max(60000),
  exerciseVi: z.string().trim().max(800).optional().default(""),
  miniTest: z.array(MiniTestQuestionSchema).min(1).max(15),
});

const UpsertUnionSchema = z.discriminatedUnion("kind", [
  ArticleUpsertSchema,
  VideoUpsertSchema,
  CourseUpsertSchema,
]);

const DeleteSchema = z.object({
  kind: z.enum(["article", "video", "course"]),
  id: z.string().trim().min(2).max(120),
});

const PROTECTED_LIVE_STATUSES = new Set<ContentPublishStatus>([
  "published",
  "approved",
  "scheduled",
]);

const ASSISTANT_ALLOWED_TARGET_STATUSES = new Set<ContentPublishStatus>([
  "draft",
  "pending_review",
]);

const ISO_DATETIME_WITH_OFFSET_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

export async function GET(request: NextRequest) {
  const auth = await requireCmsSession(["admin", "assistant"]);
  if (!auth.ok) return auth.response;

  const { session } = auth;
  const kind = request.nextUrl.searchParams.get("kind");

  if (kind === "course" && session.isAssistant) {
    return safeApiError(
      403,
      "Vai trò Trợ lý không có quyền truy cập mục Tài liệu."
    );
  }

  const content = await getAllContent({ includeUnpublished: true });
  return NextResponse.json({
    ok: true,
    role: session.role,
    admin: { uid: session.uid, email: session.email, role: session.role },
    articles: content.articles,
    videos: content.videos,
    courses: session.isAdmin ? content.courses : [],
  });
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireCmsSession(["admin", "assistant"]);
    if (!auth.ok) return auth.response;
    const { session } = auth;

    const body = await request.json().catch(() => null);
    const parsed = UpsertUnionSchema.safeParse(body);
    if (!parsed.success) {
      return safeApiError(400, "Dữ liệu nội dung không hợp lệ hoặc thiếu trường bắt buộc.");
    }

    const item = parsed.data;

    if (item.kind === "course" && session.isAssistant) {
      return safeApiError(
        403,
        "Vai trò Trợ lý không có quyền chỉnh sửa mục Tài liệu."
      );
    }

    const db = getAdminDb();
    if (!db) {
      return safeApiError(503, "Chưa cấu hình kết nối cơ sở dữ liệu máy chủ.");
    }

    const nowIso = new Date().toISOString();

    if (item.kind === "article" || item.kind === "video") {
      const targetStatus: ContentPublishStatus =
        item.publishStatus || (session.isAssistant ? "draft" : "published");

      if (
        session.isAssistant &&
        !ASSISTANT_ALLOWED_TARGET_STATUSES.has(targetStatus)
      ) {
        return safeApiError(
          403,
          "Vai trò Trợ lý chỉ được lưu bản nháp (draft) hoặc gửi chờ duyệt (pending_review)."
        );
      }

      if (targetStatus === "scheduled") {
        const rawScheduled = String(item.scheduledAt || "").trim();
        if (
          !rawScheduled ||
          !ISO_DATETIME_WITH_OFFSET_REGEX.test(rawScheduled) ||
          !Number.isFinite(Date.parse(rawScheduled))
        ) {
          return safeApiError(
            400,
            "Trạng thái hẹn giờ (scheduled) yêu cầu ngày giờ chuẩn ISO kèm múi giờ (VD: 2026-12-26T09:00:00+07:00)."
          );
        }
      }

      const collectionName = item.kind === "article" ? "articles" : "videos";
      const existingSnap = await db.collection(collectionName).doc(item.id).get();
      let existingEffectiveStatus: ContentPublishStatus | null = null;

      if (existingSnap.exists) {
        const rawExisting = existingSnap.data() as {
          deleted?: boolean;
          publishStatus?: ContentPublishStatus;
        };
        if (!rawExisting.deleted) {
          existingEffectiveStatus = normalizePublishStatus(rawExisting.publishStatus);
        }
      } else {
        const inSeed =
          item.kind === "article"
            ? SEED_ARTICLES.find((a) => a.id === item.id)
            : SEED_VIDEOS.find((v) => v.id === item.id);
        if (inSeed) {
          existingEffectiveStatus = normalizePublishStatus(inSeed.publishStatus);
        }
      }

      if (
        session.isAssistant &&
        existingEffectiveStatus &&
        PROTECTED_LIVE_STATUSES.has(existingEffectiveStatus)
      ) {
        return safeApiError(
          403,
          "Vai trò Trợ lý không được phép chỉnh sửa đè nội dung đã duyệt hoặc đang hiển thị công khai."
        );
      }

      // Enforce slug uniqueness across distinct IDs
      const merged = await getAllContent({ includeUnpublished: true });
      const existingList = item.kind === "article" ? merged.articles : merged.videos;
      const duplicateSlug = existingList.find(
        (other) => other.slug === item.slug && other.id !== item.id
      );
      if (duplicateSlug) {
        return safeApiError(
          409,
          "Đường dẫn SEO (slug) này đã được sử dụng cho nội dung khác. Vui lòng chọn slug khác."
        );
      }

      if (item.kind === "article") {
        const cleanBodyVi = sanitizeRichHtmlServer(item.bodyVi);
        const pillarLabels = {
          CS: { vi: "Case Study | Pháp Lý", en: "Case Study | Legal" },
          TN: { vi: "Tin Ngành | Hải Quan", en: "Regulatory News | Customs" },
          HT: { vi: "Hướng Dẫn Thực Hành", en: "Practical Guide" },
        }[item.pillar];

        await db
          .collection("articles")
          .doc(item.id)
          .set(
            {
              id: item.id,
              slug: item.slug,
              pillar: item.pillar,
              pillarLabel: pillarLabels,
              date: item.date || new Date().toLocaleDateString("vi-VN"),
              readTime: { vi: item.readTimeVi || "6 phút đọc", en: "6 min read" },
              photoSlot: item.photoSlot || "customsAward",
              customCover: item.customCover ? safeMediaUrl(item.customCover, "") : "",
              coverAlt: {
                vi: sanitizePublicDisplayText(item.coverAltVi || item.titleVi),
                en: sanitizePublicDisplayText(item.coverAltVi || item.titleVi),
              },
              seoTitle: sanitizePublicDisplayText(item.seoTitle || item.titleVi),
              metaDescription: sanitizePublicDisplayText(
                item.metaDescription || item.excerptVi
              ),
              focusKeyword: item.focusKeyword || "",
              tags: item.tags || [],
              title: {
                vi: sanitizePublicDisplayText(item.titleVi),
                en: sanitizePublicDisplayText(item.titleVi),
              },
              excerpt: {
                vi: sanitizePublicDisplayText(item.excerptVi),
                en: sanitizePublicDisplayText(item.excerptVi),
              },
              body: { vi: cleanBodyVi, en: cleanBodyVi },
              publishStatus: targetStatus,
              scheduledAt: item.scheduledAt || "",
              revisionNote: item.revisionNote || "",
              sourceOrderCode: item.sourceOrderCode || "",
              deleted: false,
              updatedByRole: session.role,
              updatedBy: session.uid,
              updatedAt: nowIso,
            },
            { merge: true }
          );

        if (targetStatus === "published" || targetStatus === "scheduled") {
          revalidatePath("/");
          revalidatePath("/bai-viet");
          revalidatePath(`/bai-viet/${item.slug}`);
          revalidatePath("/sitemap.xml");
        }
        return NextResponse.json({
          ok: true,
          id: item.id,
          publishStatus: targetStatus,
        });
      }

      // Video upsert
      const safeYtUrl = safeYoutubeUrl(item.youtubeUrl);
      const ytId = extractYoutubeVideoId(safeYtUrl);
      const cleanSummary = sanitizeRichHtmlServer(item.summaryHtmlVi);
      const cmLabels = {
        CM1: { vi: "CM1: Văn bản nóng", en: "CM1: Hot Regulations" },
        CM2: { vi: "CM2: XNK easy", en: "CM2: Easy Import-Export" },
        CM3: {
          vi: "CM3: Câu chuyện thương mại quốc tế",
          en: "CM3: International Trade Stories",
        },
        CM4: { vi: "CM4: Chuyện nghề", en: "CM4: Trade Career Stories" },
      }[item.cm];

      await db
        .collection("videos")
        .doc(item.id)
        .set(
          {
            id: item.id,
            slug: item.slug,
            cm: item.cm,
            cmLabel: cmLabels,
            duration: item.duration,
            date: item.date,
            thumbSlot: item.thumbSlot || "aboutSpeaker",
            customCover: item.customCover ? safeMediaUrl(item.customCover, "") : "",
            coverAlt: {
              vi: sanitizePublicDisplayText(item.coverAltVi || item.titleVi),
              en: sanitizePublicDisplayText(item.coverAltVi || item.titleVi),
            },
            seoTitle: sanitizePublicDisplayText(item.seoTitle || item.titleVi),
            metaDescription: sanitizePublicDisplayText(
              item.metaDescription || item.descVi
            ),
            focusKeyword: item.focusKeyword || "",
            youtubeUrl: safeYtUrl,
            youtubeEmbedId: ytId,
            title: {
              vi: sanitizePublicDisplayText(item.titleVi),
              en: sanitizePublicDisplayText(item.titleVi),
            },
            desc: {
              vi: sanitizePublicDisplayText(item.descVi),
              en: sanitizePublicDisplayText(item.descVi),
            },
            summaryHtml: { vi: cleanSummary, en: cleanSummary },
            publishStatus: targetStatus,
            scheduledAt: item.scheduledAt || "",
            revisionNote: item.revisionNote || "",
            sourceOrderCode: item.sourceOrderCode || "",
            deleted: false,
            updatedByRole: session.role,
            updatedBy: session.uid,
            updatedAt: nowIso,
          },
          { merge: true }
        );

      if (targetStatus === "published" || targetStatus === "scheduled") {
        revalidatePath("/");
        revalidatePath("/video");
        revalidatePath(`/video/${item.slug}`);
        revalidatePath("/sitemap.xml");
      }
      return NextResponse.json({
        ok: true,
        id: item.id,
        publishStatus: targetStatus,
      });
    }

    // Course upsert (admin only — already guarded above)
    const cleanLesson = sanitizeRichHtmlServer(item.lessonContentVi);
    await db
      .collection("courses")
      .doc(item.id)
      .set(
        {
          id: item.id,
          photoSlot: item.photoSlot || "aboutSpeaker",
          badge: { vi: item.badgeVi, en: item.badgeVi },
          meta: { vi: item.metaVi, en: item.metaVi },
          title: { vi: sanitizePublicDisplayText(item.titleVi), en: item.titleVi },
          desc: { vi: sanitizePublicDisplayText(item.descVi), en: item.descVi },
          deliverable: { vi: item.deliverableVi, en: item.deliverableVi },
          lessons: [
            {
              id: `${item.id}-l1`,
              title: { vi: item.lessonTitleVi, en: item.lessonTitleVi },
              duration: "10:00",
              summary: { vi: item.descVi, en: item.descVi },
              content: { vi: cleanLesson, en: cleanLesson },
              exercise: { vi: item.exerciseVi, en: item.exerciseVi },
              miniTest: item.miniTest.map((q) => ({
                q: { vi: q.q, en: q.q },
                options: { vi: q.options, en: q.options },
                correctIndex: q.correctIndex,
                explanation: { vi: q.explanation, en: q.explanation },
              })),
            },
          ],
          deleted: false,
          updatedByRole: session.role,
          updatedBy: session.uid,
          updatedAt: nowIso,
        },
        { merge: true }
      );

    revalidatePath("/");
    revalidatePath("/tai-lieu");
    return NextResponse.json({ ok: true, id: item.id });
  } catch (err) {
    return safeApiError(500, "Không thể lưu nội dung.", err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireCmsSession(["admin"]);
    if (!auth.ok) return auth.response;
    const { session } = auth;

    const body = await request.json().catch(() => null);
    const parsed = DeleteSchema.safeParse(body);
    if (!parsed.success) {
      return safeApiError(400, "Yêu cầu xóa không hợp lệ.");
    }

    const db = getAdminDb();
    if (!db) {
      return safeApiError(503, "Chưa cấu hình kết nối cơ sở dữ liệu máy chủ.");
    }

    const collectionMap = {
      article: "articles",
      video: "videos",
      course: "courses",
    } as const;

    const { kind, id } = parsed.data;
    const isSeeded =
      kind === "article"
        ? SEED_ARTICLES.some((a) => a.id === id)
        : kind === "video"
        ? SEED_VIDEOS.some((v) => v.id === id)
        : SEED_COURSES.some((c) => c.id === id);

    const docRef = db.collection(collectionMap[kind]).doc(id);
    if (isSeeded) {
      await docRef.set(
        {
          id,
          deleted: true,
          updatedBy: session.uid,
          updatedByRole: session.role,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } else {
      await docRef.delete();
    }

    revalidatePath("/");
    revalidatePath("/bai-viet");
    revalidatePath("/video");
    revalidatePath("/tai-lieu");
    revalidatePath("/sitemap.xml");

    return NextResponse.json({ ok: true });
  } catch (err) {
    return safeApiError(500, "Không thể xóa mục đã chọn.", err);
  }
}
