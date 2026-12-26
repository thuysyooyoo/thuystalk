import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb, requireCmsSession } from "@/lib/firebase/admin";
import { safeApiError } from "@/lib/security/errors";

const CreateLeadSchema = z.object({
  name: z.string().trim().min(2, "Vui lòng nhập họ tên khách hàng.").max(120),
  phone: z.string().trim().min(6, "Vui lòng nhập SĐT hoặc Zalo.").max(40),
  email: z.string().trim().email("Email không hợp lệ.").max(160).optional().or(z.literal("")),
  topic: z.string().trim().min(2, "Vui lòng nhập chủ đề tư vấn.").max(300),
  message: z.string().trim().min(2, "Vui lòng nhập ghi chú/tình huống.").max(3000),
  status: z.enum(["new", "contacted", "done"]).optional().default("new"),
  source: z.string().trim().max(80).optional().default("admin-manual"),
});

const PatchLeadSchema = z.object({
  id: z.string().trim().min(2).max(120),
  status: z.enum(["new", "contacted", "done"]),
});

const DeleteLeadSchema = z.object({
  id: z.string().trim().min(2).max(120),
});

export async function POST(request: NextRequest) {
  try {
    const auth = await requireCmsSession(["admin", "assistant"]);
    if (!auth.ok) return auth.response;
    const { session } = auth;

    const body = await request.json().catch(() => null);
    const parsed = CreateLeadSchema.safeParse(body);
    if (!parsed.success) {
      return safeApiError(400, "Thông tin khách tư vấn chưa hợp lệ hoặc thiếu trường bắt buộc.");
    }

    const db = getAdminDb();
    if (!db) {
      return safeApiError(503, "Chưa cấu hình cơ sở dữ liệu máy chủ.");
    }

    const leadId = `lead-${crypto.randomUUID().slice(0, 12)}`;
    const nowIso = new Date().toISOString();
    const record = {
      id: leadId,
      type: "consult",
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: (parsed.data.email || "").toLowerCase(),
      topic: parsed.data.topic,
      message: parsed.data.message,
      status: parsed.data.status,
      source: parsed.data.source,
      createdBy: session.uid,
      createdByRole: session.role,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: nowIso,
    };

    await db.collection("leads").doc(leadId).set(record);
    return NextResponse.json({
      ok: true,
      lead: {
        ...record,
        createdAt: nowIso,
      },
    });
  } catch (err) {
    return safeApiError(500, "Không thể thêm khách hàng tư vấn.", err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireCmsSession(["admin", "assistant"]);
    if (!auth.ok) return auth.response;
    const { session } = auth;

    const body = await request.json().catch(() => null);
    const parsed = PatchLeadSchema.safeParse(body);
    if (!parsed.success) {
      return safeApiError(400, "Trạng thái lead không hợp lệ.");
    }

    const db = getAdminDb();
    if (!db) {
      return safeApiError(503, "Chưa cấu hình cơ sở dữ liệu máy chủ.");
    }

    await db.collection("leads").doc(parsed.data.id).set(
      {
        status: parsed.data.status,
        updatedBy: session.uid,
        updatedByRole: session.role,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    return safeApiError(500, "Không thể cập nhật trạng thái khách hàng.", err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireCmsSession(["admin"]);
    if (!auth.ok) return auth.response;

    const body = await request.json().catch(() => null);
    const parsed = DeleteLeadSchema.safeParse(body);
    if (!parsed.success) {
      return safeApiError(400, "Mã yêu cầu tư vấn không hợp lệ.");
    }

    const db = getAdminDb();
    if (!db) {
      return safeApiError(503, "Chưa cấu hình cơ sở dữ liệu máy chủ.");
    }

    await db.collection("leads").doc(parsed.data.id).delete();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return safeApiError(500, "Không thể xóa yêu cầu tư vấn.", err);
  }
}
