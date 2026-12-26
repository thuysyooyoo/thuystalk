import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAdminDb, requireCmsSession } from "@/lib/firebase/admin";
import { getHomepageConfig } from "@/lib/content/repository";
import { safeApiError } from "@/lib/security/errors";
import { safeHttpsUrl, sanitizePublicDisplayText } from "@/lib/security/sanitize";

const ServicePillarSchema = z.object({
  code: z.string().trim().min(1).max(8),
  tone: z.enum(["jade", "orange"]),
  title: z.string().trim().min(2).max(160),
  desc: z.string().trim().min(5).max(500),
  tag: z.string().trim().min(2).max(80),
  consultTopic: z.string().trim().min(2).max(200),
});

const HomepageConfigSchema = z.object({
  careerStartYear: z.number().int().min(1990).max(2035),
  heroEyebrow: z.string().trim().min(2).max(180),
  heroFullName: z.string().trim().min(2).max(120),
  heroRole: z.string().trim().min(5).max(400),
  heroBioSuffix: z.string().trim().min(10).max(800),
  headings: z.object({
    expertiseEyebrow: z.string().trim().min(2).max(140),
    expertiseTitle: z.string().trim().min(2).max(140),
    elearningEyebrow: z.string().trim().min(2).max(140),
    elearningTitle: z.string().trim().min(2).max(140),
    elearningDesc: z.string().trim().min(5).max(400),
    videoEyebrow: z.string().trim().min(2).max(140),
    videoTitle: z.string().trim().min(2).max(140),
    videoDesc: z.string().trim().min(5).max(400),
    articlesEyebrow: z.string().trim().min(2).max(140),
    articlesTitle: z.string().trim().min(2).max(140),
    articlesDesc: z.string().trim().min(5).max(400),
    consultEyebrow: z.string().trim().min(2).max(140),
    consultTitle: z.string().trim().min(2).max(140),
    consultDesc: z.string().trim().min(5).max(500),
    consultFormTitle: z.string().trim().min(2).max(140),
  }),
  servicePillars: z.array(ServicePillarSchema).min(1).max(6),
  contact: z.object({
    zaloPhone: z.string().trim().min(6).max(40),
    zaloHref: z.string().trim().min(8).max(260),
    email: z.string().trim().email().max(160),
    youtubeChannelUrl: z.string().trim().min(8).max(260),
    facebookUrl: z.string().trim().min(8).max(260),
  }),
});

export async function GET() {
  const auth = await requireCmsSession(["admin"]);
  if (!auth.ok) return auth.response;

  const homepageConfig = await getHomepageConfig();
  return NextResponse.json({ ok: true, homepageConfig });
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireCmsSession(["admin"]);
    if (!auth.ok) return auth.response;
    const { session } = auth;

    const body = await request.json().catch(() => null);
    const parsed = HomepageConfigSchema.safeParse(body);
    if (!parsed.success) {
      return safeApiError(400, "Dữ liệu cấu hình trang chủ chưa hợp lệ.");
    }

    const data = parsed.data;
    const zaloHref = safeHttpsUrl(data.contact.zaloHref);
    const ytHref = safeHttpsUrl(data.contact.youtubeChannelUrl);
    const fbHref = safeHttpsUrl(data.contact.facebookUrl);

    if (!zaloHref || !ytHref || !fbHref) {
      return safeApiError(400, "Đường dẫn Zalo / YouTube / Facebook phải bắt đầu bằng https:// hợp lệ.");
    }

    const db = getAdminDb();
    if (!db) {
      return safeApiError(503, "Chưa cấu hình cơ sở dữ liệu máy chủ.");
    }

    const nowIso = new Date().toISOString();
    const cleanPayload = {
      ...data,
      heroEyebrow: sanitizePublicDisplayText(data.heroEyebrow),
      heroFullName: sanitizePublicDisplayText(data.heroFullName),
      heroRole: sanitizePublicDisplayText(data.heroRole),
      heroBioSuffix: sanitizePublicDisplayText(data.heroBioSuffix),
      contact: {
        ...data.contact,
        zaloHref,
        youtubeChannelUrl: ytHref,
        facebookUrl: fbHref,
      },
      updatedBy: session.uid,
      updatedAt: nowIso,
    };

    await Promise.all([
      db.collection("site_settings").doc("homepage_cms").set(cleanPayload, { merge: true }),
      db
        .collection("site_settings")
        .doc("profile_meta")
        .set({ careerStartYear: data.careerStartYear, updatedAt: nowIso }, { merge: true }),
    ]);

    revalidatePath("/");
    revalidatePath("/bai-viet");
    revalidatePath("/video");
    revalidatePath("/tai-lieu");

    return NextResponse.json({ ok: true, homepageConfig: cleanPayload });
  } catch (err) {
    return safeApiError(500, "Không thể lưu cấu hình trang chủ.", err);
  }
}
