import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminDb, requireCmsSession } from "@/lib/firebase/admin";
import { getCompanyLinks } from "@/lib/content/repository";
import { safeApiError } from "@/lib/security/errors";
import { safeHttpsUrl } from "@/lib/security/sanitize";

const LinkUpsertSchema = z.object({
  id: z.string().trim().min(2).max(120),
  title: z.string().trim().min(2).max(180),
  category: z.enum([
    "BaoCaoKinhDoanh",
    "KenhTruyenThong",
    "CongCuNoiBo",
    "TaiLieuChienLuoc",
  ]),
  url: z.string().trim().min(8).max(500),
  description: z.string().trim().max(400).optional().default(""),
  owner: z.string().trim().max(120).optional().default(""),
  pinned: z.boolean().optional().default(false),
});

const LinkDeleteSchema = z.object({
  id: z.string().trim().min(2).max(120),
});

export async function GET() {
  const auth = await requireCmsSession(["admin"]);
  if (!auth.ok) return auth.response;

  const links = await getCompanyLinks();
  return NextResponse.json({ ok: true, links });
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireCmsSession(["admin"]);
    if (!auth.ok) return auth.response;
    const { session } = auth;

    const body = await request.json().catch(() => null);
    const parsed = LinkUpsertSchema.safeParse(body);
    if (!parsed.success) {
      return safeApiError(400, "Thông tin liên kết không hợp lệ.");
    }

    // SEC-03: Strictly allow https:// links only
    const validUrl = safeHttpsUrl(parsed.data.url);
    if (!validUrl) {
      return safeApiError(400, "Đường dẫn báo cáo / kênh phải sử dụng giao thức https:// hợp lệ.");
    }

    const db = getAdminDb();
    if (!db) {
      return safeApiError(503, "Chưa cấu hình cơ sở dữ liệu máy chủ.");
    }

    const record = {
      id: parsed.data.id,
      title: parsed.data.title,
      category: parsed.data.category,
      url: validUrl,
      description: parsed.data.description,
      owner: parsed.data.owner,
      pinned: parsed.data.pinned,
      updatedBy: session.uid,
      updatedAt: new Date().toISOString(),
    };

    await db.collection("company_links").doc(record.id).set(record, { merge: true });
    return NextResponse.json({ ok: true, link: record });
  } catch (err) {
    return safeApiError(500, "Không thể lưu liên kết công ty.", err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireCmsSession(["admin"]);
    if (!auth.ok) return auth.response;

    const body = await request.json().catch(() => null);
    const parsed = LinkDeleteSchema.safeParse(body);
    if (!parsed.success) {
      return safeApiError(400, "Mã liên kết không hợp lệ.");
    }

    const db = getAdminDb();
    if (!db) {
      return safeApiError(503, "Chưa cấu hình cơ sở dữ liệu máy chủ.");
    }

    await db.collection("company_links").doc(parsed.data.id).delete();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return safeApiError(500, "Không thể xóa liên kết công ty.", err);
  }
}
