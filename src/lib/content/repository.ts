import { getAdminDb } from "@/lib/firebase/admin";
import {
  sanitizePublicDisplayText,
  sanitizeRichHtmlServer,
  safeHttpsUrl,
  safeMediaUrl,
  safeYoutubeUrl,
  extractYoutubeVideoId,
} from "@/lib/security/sanitize";
import {
  DEFAULT_COMPANY_LINKS,
  DEFAULT_HOMEPAGE_CONFIG,
  SEED_ARTICLES,
  SEED_COURSES,
  SEED_VIDEOS,
} from "./seed";
import type {
  CmsRole,
  CompanyReportLink,
  ContentPublishStatus,
  HomepageConfig,
  LeadRecord,
  LeadStatus,
  LegalArticle,
  LocalAiReviewStatus,
  OmnichannelThread,
  PublishQueueItem,
  ResourceCourse,
  VideoCategoryCode,
  VideoEpisode,
} from "./types";
import { sanitizeOmnichannelThread } from "./omnichannel";

const VALID_PUBLISH_STATUSES = new Set<ContentPublishStatus>([
  "draft",
  "pending_review",
  "revision_requested",
  "approved",
  "scheduled",
  "published",
]);

export function toPlainValue<T>(input: T): T {
  if (input === null || input === undefined) return input;
  if (typeof input === "object") {
    const maybeTs = input as { toDate?: () => Date; _seconds?: number };
    if (typeof maybeTs.toDate === "function") {
      return maybeTs.toDate().toISOString() as unknown as T;
    }
    if (typeof maybeTs._seconds === "number") {
      return new Date(maybeTs._seconds * 1000).toISOString() as unknown as T;
    }
    if (Array.isArray(input)) {
      return input.map((item) => toPlainValue(item)) as unknown as T;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (typeof v !== "function" && v !== undefined) {
        out[k] = toPlainValue(v);
      }
    }
    return out as T;
  }
  return input;
}

export function normalizePublishStatus(raw: unknown): ContentPublishStatus {
  if (typeof raw === "string" && VALID_PUBLISH_STATUSES.has(raw as ContentPublishStatus)) {
    return raw as ContentPublishStatus;
  }
  return "published";
}

export function isPubliclyVisible(
  item: {
    deleted?: boolean;
    publishStatus?: ContentPublishStatus;
    scheduledAt?: string;
  },
  nowMs = Date.now()
): boolean {
  if (item.deleted) return false;
  if (!item.publishStatus || item.publishStatus === "published") return true;
  if (item.publishStatus === "scheduled" && item.scheduledAt) {
    const scheduledMs = Date.parse(item.scheduledAt);
    return Number.isFinite(scheduledMs) && scheduledMs <= nowMs;
  }
  return false;
}

function normalizeRole(raw: unknown): CmsRole | undefined {
  if (raw === "admin" || raw === "assistant") return raw;
  return undefined;
}

function normalizeVideoCategory(cm: unknown): VideoCategoryCode {
  if (cm === "CM1" || cm === "CM2" || cm === "CM3" || cm === "CM4") return cm;
  return "CM3";
}

function defaultCategoryLabel(cm: VideoCategoryCode) {
  const map: Record<VideoCategoryCode, { vi: string; en: string }> = {
    CM1: { vi: "CM1: Văn bản nóng", en: "CM1: Hot Regulations" },
    CM2: { vi: "CM2: XNK easy", en: "CM2: Easy Import-Export" },
    CM3: { vi: "CM3: Câu chuyện thương mại quốc tế", en: "CM3: International Trade Stories" },
    CM4: { vi: "CM4: Chuyện nghề", en: "CM4: Trade Career Stories" },
  };
  return map[cm];
}

function sanitizeArticleRecord(raw: LegalArticle): LegalArticle {
  const plain = toPlainValue(raw);
  const publishStatus = normalizePublishStatus(plain.publishStatus);
  return {
    id: String(plain.id || ""),
    slug: String(plain.slug || ""),
    pillar: plain.pillar === "CS" || plain.pillar === "HT" ? plain.pillar : "TN",
    pillarLabel: {
      vi: String(plain.pillarLabel?.vi || "Tin Ngành | Hải Quan"),
      en: String(plain.pillarLabel?.en || "Regulatory News"),
    },
    date: String(plain.date || ""),
    readTime: {
      vi: String(plain.readTime?.vi || "6 phút đọc"),
      en: String(plain.readTime?.en || "6 min read"),
    },
    photoSlot: String(plain.photoSlot || "customsAward"),
    customCover: plain.customCover ? safeMediaUrl(plain.customCover, "") : undefined,
    coverAlt: {
      vi: sanitizePublicDisplayText(plain.coverAlt?.vi || plain.title?.vi || ""),
      en: sanitizePublicDisplayText(plain.coverAlt?.en || plain.title?.en || ""),
    },
    seoTitle: sanitizePublicDisplayText(plain.seoTitle || plain.title?.vi || ""),
    metaDescription: sanitizePublicDisplayText(plain.metaDescription || plain.excerpt?.vi || ""),
    focusKeyword: String(plain.focusKeyword || ""),
    tags: Array.isArray(plain.tags) ? plain.tags.map(String) : [],
    title: {
      vi: sanitizePublicDisplayText(plain.title?.vi || ""),
      en: sanitizePublicDisplayText(plain.title?.en || ""),
    },
    excerpt: {
      vi: sanitizePublicDisplayText(plain.excerpt?.vi || ""),
      en: sanitizePublicDisplayText(plain.excerpt?.en || ""),
    },
    body: {
      vi: sanitizeRichHtmlServer(plain.body?.vi || ""),
      en: sanitizeRichHtmlServer(plain.body?.en || ""),
    },
    publishStatus,
    ...(plain.scheduledAt ? { scheduledAt: String(plain.scheduledAt) } : {}),
    ...(plain.sourceOrderCode ? { sourceOrderCode: String(plain.sourceOrderCode) } : {}),
    ...(plain.revisionNote ? { revisionNote: String(plain.revisionNote) } : {}),
    ...(normalizeRole(plain.updatedByRole)
      ? { updatedByRole: normalizeRole(plain.updatedByRole) }
      : {}),
    ...(plain.deleted ? { deleted: true } : {}),
  };
}

function sanitizeVideoRecord(raw: VideoEpisode): VideoEpisode {
  const plain = toPlainValue(raw);
  const cm = normalizeVideoCategory(plain.cm);
  const youtubeUrl = safeYoutubeUrl(plain.youtubeUrl);
  const ytId = extractYoutubeVideoId(plain.youtubeEmbedId || youtubeUrl);
  const publishStatus = normalizePublishStatus(plain.publishStatus);
  return {
    id: String(plain.id || ""),
    slug: String(plain.slug || ""),
    cm,
    cmLabel: defaultCategoryLabel(cm),
    duration: String(plain.duration || ""),
    date: String(plain.date || ""),
    thumbSlot: String(plain.thumbSlot || "aboutSpeaker"),
    customCover: plain.customCover ? safeMediaUrl(plain.customCover, "") : undefined,
    coverAlt: {
      vi: sanitizePublicDisplayText(plain.coverAlt?.vi || plain.title?.vi || ""),
      en: sanitizePublicDisplayText(plain.coverAlt?.en || plain.title?.en || ""),
    },
    seoTitle: sanitizePublicDisplayText(plain.seoTitle || plain.title?.vi || ""),
    metaDescription: sanitizePublicDisplayText(plain.metaDescription || plain.desc?.vi || ""),
    focusKeyword: String(plain.focusKeyword || ""),
    youtubeUrl,
    youtubeEmbedId: ytId,
    title: {
      vi: sanitizePublicDisplayText(plain.title?.vi || ""),
      en: sanitizePublicDisplayText(plain.title?.en || ""),
    },
    desc: {
      vi: sanitizePublicDisplayText(plain.desc?.vi || ""),
      en: sanitizePublicDisplayText(plain.desc?.en || ""),
    },
    summaryHtml: {
      vi: sanitizeRichHtmlServer(plain.summaryHtml?.vi || ""),
      en: sanitizeRichHtmlServer(plain.summaryHtml?.en || ""),
    },
    publishStatus,
    ...(plain.scheduledAt ? { scheduledAt: String(plain.scheduledAt) } : {}),
    ...(plain.sourceOrderCode ? { sourceOrderCode: String(plain.sourceOrderCode) } : {}),
    ...(plain.revisionNote ? { revisionNote: String(plain.revisionNote) } : {}),
    ...(normalizeRole(plain.updatedByRole)
      ? { updatedByRole: normalizeRole(plain.updatedByRole) }
      : {}),
    ...(plain.deleted ? { deleted: true } : {}),
  };
}

function sanitizeCourseRecord(raw: ResourceCourse): ResourceCourse {
  const plain = toPlainValue(raw);
  return {
    id: String(plain.id || ""),
    photoSlot: String(plain.photoSlot || "aboutSpeaker"),
    badge: {
      vi: String(plain.badge?.vi || "MIỄN PHÍ | KÈM BIỂU MẪU"),
      en: String(plain.badge?.en || "FREE | WITH TEMPLATES"),
    },
    meta: {
      vi: String(plain.meta?.vi || "Tài liệu chuyên đề"),
      en: String(plain.meta?.en || "Specialized Materials"),
    },
    title: {
      vi: sanitizePublicDisplayText(plain.title?.vi || ""),
      en: sanitizePublicDisplayText(plain.title?.en || ""),
    },
    desc: {
      vi: sanitizePublicDisplayText(plain.desc?.vi || ""),
      en: sanitizePublicDisplayText(plain.desc?.en || ""),
    },
    deliverable: {
      vi: String(plain.deliverable?.vi || ""),
      en: String(plain.deliverable?.en || ""),
    },
    lessons: (Array.isArray(plain.lessons) ? plain.lessons : []).map((lesson) => ({
      id: String(lesson.id || ""),
      title: {
        vi: String(lesson.title?.vi || ""),
        en: String(lesson.title?.en || ""),
      },
      duration: String(lesson.duration || "10:00"),
      summary: {
        vi: String(lesson.summary?.vi || ""),
        en: String(lesson.summary?.en || ""),
      },
      content: {
        vi: sanitizeRichHtmlServer(lesson.content?.vi),
        en: sanitizeRichHtmlServer(lesson.content?.en),
      },
      exercise: {
        vi: String(lesson.exercise?.vi || ""),
        en: String(lesson.exercise?.en || ""),
      },
      miniTest: (Array.isArray(lesson.miniTest) ? lesson.miniTest : []).map((m) => ({
        q: { vi: String(m.q?.vi || ""), en: String(m.q?.en || "") },
        options: {
          vi: Array.isArray(m.options?.vi) ? m.options.vi.map(String) : [],
          en: Array.isArray(m.options?.en) ? m.options.en.map(String) : [],
        },
        correctIndex: Number(m.correctIndex || 0),
        explanation: {
          vi: String(m.explanation?.vi || ""),
          en: String(m.explanation?.en || ""),
        },
      })),
    })),
  };
}

export function mergeWithSeedById<T extends { id: string; deleted?: boolean }>(
  seedItems: T[],
  firestoreDocs: Array<Partial<T> & { id?: string; deleted?: boolean }>,
  isValidFullItem: (item: Partial<T>) => item is T
): T[] {
  const map = new Map<string, T>();
  for (const item of seedItems) {
    map.set(item.id, item);
  }

  for (const rawDoc of firestoreDocs) {
    const plain = toPlainValue(rawDoc);
    const id = String(plain.id || "");
    if (!id) continue;
    if (plain.deleted === true) {
      map.delete(id);
      continue;
    }
    const base = map.get(id);
    const merged = base ? ({ ...base, ...plain, id } as Partial<T>) : plain;
    if (isValidFullItem(merged)) {
      map.set(id, merged);
    }
  }

  return Array.from(map.values());
}

export async function getHomepageConfig(): Promise<HomepageConfig> {
  const db = getAdminDb();
  if (!db) return DEFAULT_HOMEPAGE_CONFIG;

  try {
    const [hpSnap, metaSnap] = await Promise.all([
      db.collection("site_settings").doc("homepage_cms").get(),
      db.collection("site_settings").doc("profile_meta").get(),
    ]);

    const hpData = hpSnap.exists ? toPlainValue(hpSnap.data() as Partial<HomepageConfig>) : {};
    const metaData = metaSnap.exists
      ? toPlainValue(metaSnap.data() as { careerStartYear?: number })
      : {};

    const careerStartYear = Number(
      hpData.careerStartYear || metaData.careerStartYear || DEFAULT_HOMEPAGE_CONFIG.careerStartYear
    );

    const merged: HomepageConfig = {
      careerStartYear:
        Number.isFinite(careerStartYear) && careerStartYear >= 1990 && careerStartYear <= 2035
          ? careerStartYear
          : DEFAULT_HOMEPAGE_CONFIG.careerStartYear,
      heroEyebrow: sanitizePublicDisplayText(hpData.heroEyebrow || DEFAULT_HOMEPAGE_CONFIG.heroEyebrow),
      heroFullName: sanitizePublicDisplayText(hpData.heroFullName || DEFAULT_HOMEPAGE_CONFIG.heroFullName),
      heroRole: sanitizePublicDisplayText(hpData.heroRole || DEFAULT_HOMEPAGE_CONFIG.heroRole),
      heroBioSuffix: sanitizePublicDisplayText(
        hpData.heroBioSuffix || DEFAULT_HOMEPAGE_CONFIG.heroBioSuffix
      ),
      headings: {
        ...DEFAULT_HOMEPAGE_CONFIG.headings,
        ...(hpData.headings || {}),
      },
      servicePillars:
        Array.isArray(hpData.servicePillars) && hpData.servicePillars.length > 0
          ? hpData.servicePillars
          : DEFAULT_HOMEPAGE_CONFIG.servicePillars,
      contact: {
        zaloPhone: hpData.contact?.zaloPhone || DEFAULT_HOMEPAGE_CONFIG.contact.zaloPhone,
        zaloHref:
          safeHttpsUrl(hpData.contact?.zaloHref) || DEFAULT_HOMEPAGE_CONFIG.contact.zaloHref,
        email: hpData.contact?.email || DEFAULT_HOMEPAGE_CONFIG.contact.email,
        youtubeChannelUrl:
          safeHttpsUrl(hpData.contact?.youtubeChannelUrl) ||
          DEFAULT_HOMEPAGE_CONFIG.contact.youtubeChannelUrl,
        facebookUrl:
          safeHttpsUrl(hpData.contact?.facebookUrl) || DEFAULT_HOMEPAGE_CONFIG.contact.facebookUrl,
      },
      updatedAt: hpData.updatedAt,
    };

    return merged;
  } catch (err) {
    console.warn("[HOMEPAGE_CONFIG_FALLBACK]", err);
    return DEFAULT_HOMEPAGE_CONFIG;
  }
}

export async function getAllContent(options?: {
  includeUnpublished?: boolean;
}): Promise<{
  articles: LegalArticle[];
  videos: VideoEpisode[];
  courses: ResourceCourse[];
}> {
  const includeUnpublished = options?.includeUnpublished === true;
  let articles: LegalArticle[] = SEED_ARTICLES;
  let videos: VideoEpisode[] = SEED_VIDEOS;
  let courses: ResourceCourse[] = SEED_COURSES;

  const db = getAdminDb();
  if (db) {
    try {
      const [artSnap, vidSnap, courseSnap] = await Promise.all([
        db.collection("articles").get(),
        db.collection("videos").get(),
        db.collection("courses").get(),
      ]);

      if (!artSnap.empty) {
        const docs = artSnap.docs.map((d) => {
          const data = toPlainValue(d.data() as Partial<LegalArticle>);
          return { ...data, id: data.id || d.id };
        });
        articles = mergeWithSeedById(
          SEED_ARTICLES,
          docs,
          (a): a is LegalArticle => Boolean(a.id && a.slug && a.title?.vi && a.body?.vi)
        );
      }

      if (!vidSnap.empty) {
        const docs = vidSnap.docs.map((d) => {
          const raw = toPlainValue(
            d.data() as Partial<VideoEpisode> & { script?: { vi?: string; en?: string } }
          );
          const rawSummary = raw.summaryHtml || raw.script;
          return {
            ...raw,
            id: raw.id || d.id,
            summaryHtml: {
              vi: String(rawSummary?.vi || ""),
              en: String(rawSummary?.en || ""),
            },
          };
        });
        videos = mergeWithSeedById(
          SEED_VIDEOS,
          docs,
          (v): v is VideoEpisode => Boolean(v.id && v.slug && v.title?.vi)
        );
      }

      if (!courseSnap.empty) {
        const docs = courseSnap.docs.map((d) => {
          const data = toPlainValue(d.data() as Partial<ResourceCourse> & { deleted?: boolean });
          return { ...data, id: data.id || d.id };
        });
        courses = mergeWithSeedById(
          SEED_COURSES as Array<ResourceCourse & { deleted?: boolean }>,
          docs,
          (c): c is ResourceCourse & { deleted?: boolean } =>
            Boolean(c.id && c.title?.vi && Array.isArray(c.lessons))
        );
      }
    } catch (err) {
      console.warn("[CONTENT_REPO_FALLBACK]", err);
    }
  }

  const nowMs = Date.now();
  const sanitizedArticles = articles
    .map(sanitizeArticleRecord)
    .filter((a) => (includeUnpublished ? !a.deleted : isPubliclyVisible(a, nowMs)));

  const sanitizedVideos = videos
    .map(sanitizeVideoRecord)
    .filter((v) => (includeUnpublished ? !v.deleted : isPubliclyVisible(v, nowMs)));

  return {
    articles: sanitizedArticles,
    videos: sanitizedVideos,
    courses: courses.map(sanitizeCourseRecord),
  };
}

export async function getCompanyLinks(): Promise<CompanyReportLink[]> {
  const db = getAdminDb();
  if (!db) return DEFAULT_COMPANY_LINKS;

  try {
    const snap = await db.collection("company_links").get();
    if (snap.empty) return DEFAULT_COMPANY_LINKS;

    const list: CompanyReportLink[] = [];
    for (const doc of snap.docs) {
      const d = toPlainValue(doc.data() as Partial<CompanyReportLink>);
      const validUrl = safeHttpsUrl(d.url);
      if (!d.title || !validUrl) continue;
      list.push({
        id: d.id || doc.id,
        title: d.title,
        category: d.category || "BaoCaoKinhDoanh",
        url: validUrl,
        description: d.description || "",
        owner: d.owner || "",
        pinned: Boolean(d.pinned),
        updatedAt: d.updatedAt,
      });
    }
    return list.sort((a, b) => Number(b.pinned) - Number(a.pinned));
  } catch (err) {
    console.warn("[COMPANY_LINKS_FALLBACK]", err);
    return DEFAULT_COMPANY_LINKS;
  }
}

export async function getLeads(): Promise<LeadRecord[]> {
  const db = getAdminDb();
  if (!db) return [];

  try {
    const snap = await db.collection("leads").limit(150).get();
    const list: LeadRecord[] = snap.docs.map((doc) => {
      const d = toPlainValue(doc.data() as Record<string, unknown>);
      const createdAt =
        typeof d.createdAt === "string"
          ? d.createdAt
          : typeof d.timestamp === "string"
          ? d.timestamp
          : "";
      const rawStatus = String(d.status || "new");
      const status: LeadStatus =
        rawStatus === "contacted" || rawStatus === "done" ? rawStatus : "new";

      return {
        id: doc.id,
        name: String(d.name || ""),
        phone: String(d.phone || ""),
        email: String(d.email || ""),
        topic: String(d.topic || ""),
        message: String(d.message || ""),
        status,
        source: String(d.source || "web"),
        createdAt,
      };
    });

    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    console.warn("[LEADS_READ_ERROR]", err);
    return [];
  }
}

export async function getArticleBySlug(slug: string): Promise<LegalArticle | null> {
  const { articles } = await getAllContent();
  return articles.find((a) => a.slug === slug) || null;
}

export async function getVideoBySlug(slug: string): Promise<VideoEpisode | null> {
  const { videos } = await getAllContent();
  return videos.find((v) => v.slug === slug) || null;
}

export function extractHeadingToc(htmlText: string): Array<{ id: string; text: string }> {
  const toc: Array<{ id: string; text: string }> = [];
  const regex = /<h([23])\b[^>]*>(.*?)<\/h\1>/gi;
  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = regex.exec(htmlText)) !== null) {
    index += 1;
    const rawText = match[2].replace(/<[^>]+>/g, "").trim();
    if (!rawText) continue;
    const id = `sec-${index}`;
    toc.push({ id, text: rawText });
  }
  return toc;
}

export function injectHeadingIds(htmlText: string): string {
  let index = 0;
  return htmlText.replace(/<h([23])\b([^>]*)>(.*?)<\/h\1>/gi, (_m, level, attrs, inner) => {
    index += 1;
    const cleanAttrs = String(attrs || "").replace(/\s+id\s*=\s*"[^"]*"/gi, "");
    return `<h${level}${cleanAttrs} id="sec-${index}">${inner}</h${level}>`;
  });
}

export async function getAiBridgeReviews(): Promise<
  Record<
    string,
    { status: LocalAiReviewStatus; revisionNote?: string; updatedAt?: string }
  >
> {
  const db = getAdminDb();
  if (!db) return {};
  try {
    const snap = await db.collection("ai_bridge_reviews").get();
    const out: Record<
      string,
      { status: LocalAiReviewStatus; revisionNote?: string; updatedAt?: string }
    > = {};
    for (const doc of snap.docs) {
      const d = toPlainValue(doc.data() as Record<string, unknown>);
      const st = d.status;
      const status: LocalAiReviewStatus =
        st === "approved" || st === "revision_requested" ? st : "unreviewed";
      out[doc.id] = {
        status,
        ...(typeof d.revisionNote === "string" && d.revisionNote
          ? { revisionNote: d.revisionNote }
          : {}),
        ...(typeof d.updatedAt === "string" ? { updatedAt: d.updatedAt } : {}),
      };
    }
    return out;
  } catch (err) {
    console.warn("[AI_BRIDGE_REVIEWS_READ_ERROR]", err);
    return {};
  }
}

export async function getPublishQueue(): Promise<PublishQueueItem[]> {
  const db = getAdminDb();
  if (!db) return [];
  try {
    const snap = await db.collection("publish_queue").get();
    const items: PublishQueueItem[] = [];
    for (const doc of snap.docs) {
      const d = toPlainValue(doc.data() as Partial<PublishQueueItem>);
      if (!d.title) continue;
      items.push({
        id: String(d.id || doc.id),
        sourceItemId: String(d.sourceItemId || ""),
        sourceCode: String(d.sourceCode || ""),
        title: String(d.title || ""),
        primaryChannel:
          d.primaryChannel === "youtube" ||
          d.primaryChannel === "website" ||
          d.primaryChannel === "zalo"
            ? d.primaryChannel
            : "facebook",
        targetChannels: Array.isArray(d.targetChannels)
          ? d.targetChannels
          : ["facebook"],
        pillarOrCm: String(d.pillarOrCm || "TN"),
        ...(d.weekCode ? { weekCode: String(d.weekCode) } : {}),
        copyReadyPostText: String(d.copyReadyPostText || ""),
        hashtags: Array.isArray(d.hashtags) ? d.hashtags.map(String) : [],
        firstComment: String(d.firstComment || ""),
        seoKeywords: Array.isArray(d.seoKeywords) ? d.seoKeywords.map(String) : [],
        visualBrief: String(d.visualBrief || ""),
        ...(d.localMediaRef ? { localMediaRef: String(d.localMediaRef) } : {}),
        ...(d.sourceFileRef ? { sourceFileRef: String(d.sourceFileRef) } : {}),
        ...(d.websiteContentKind === "article" || d.websiteContentKind === "video"
          ? { websiteContentKind: d.websiteContentKind }
          : {}),
        ...(d.websiteContentId ? { websiteContentId: String(d.websiteContentId) } : {}),
        ...(d.websiteSlug ? { websiteSlug: String(d.websiteSlug) } : {}),
        websiteSyncStatus:
          d.websiteSyncStatus === "draft" ||
          d.websiteSyncStatus === "scheduled" ||
          d.websiteSyncStatus === "published"
            ? d.websiteSyncStatus
            : "not_synced",
        ...(d.scheduledAt ? { scheduledAt: String(d.scheduledAt) } : {}),
        publishedUrls: (() => {
          const sanitized: PublishQueueItem["publishedUrls"] = {};
          if (d.publishedUrls && typeof d.publishedUrls === "object") {
            for (const ch of ["facebook", "youtube", "website", "zalo"] as const) {
              const rawUrl = (d.publishedUrls as Record<string, unknown>)[ch];
              if (typeof rawUrl === "string") {
                const valid = safeHttpsUrl(rawUrl);
                if (valid) sanitized[ch] = valid;
              }
            }
          }
          return sanitized;
        })(),
        approvedByUid: String(d.approvedByUid || ""),
        approvedAt: String(d.approvedAt || ""),
        updatedAt: String(d.updatedAt || ""),
      });
    }
    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (err) {
    console.warn("[PUBLISH_QUEUE_READ_ERROR]", err);
    return [];
  }
}

export async function getOmnichannelThreads(): Promise<OmnichannelThread[]> {
  const db = getAdminDb();
  if (!db) return [];
  try {
    const snap = await db.collection("omnichannel_threads").limit(200).get();
    const list: OmnichannelThread[] = snap.docs
      .map((doc) =>
        sanitizeOmnichannelThread({
          ...(doc.data() as Partial<OmnichannelThread>),
          id: doc.id,
        })
      )
      .filter((t) => Boolean(t.id));
    return list.sort((a, b) =>
      (b.lastInboundAt || b.updatedAt).localeCompare(a.lastInboundAt || a.updatedAt)
    );
  } catch (err) {
    console.warn("[OMNICHANNEL_THREADS_READ_ERROR]", err);
    return [];
  }
}
