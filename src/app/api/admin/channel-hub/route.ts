import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminDb, requireCmsSession } from "@/lib/firebase/admin";
import { safeApiError } from "@/lib/security/errors";
import { safeHttpsUrl } from "@/lib/security/sanitize";
import {
  DEFAULT_CHANNEL_PERMISSIONS,
  DEFAULT_KPI_TARGETS,
  evaluateGate2LeadTime,
  getChannelHubState,
  getCurrentIsoWeekCode,
  hasCredentialLeakKeys,
  sanitizeChannelHubItem,
} from "@/lib/content/channelHub";
import { getLeads } from "@/lib/content/repository";
import type { ChannelHubItem } from "@/lib/content/types";

const ChannelIdSchema = z.enum(["facebook", "youtube", "website", "zalo"]);

const UpsertItemSchema = z.object({
  action: z.literal("upsert_item"),
  id: z.string().trim().min(2).max(120).optional(),
  weekCode: z.string().trim().regex(/^\d{4}-W\d{2}$/).optional(),
  channelId: ChannelIdSchema,
  title: z.string().trim().min(3).max(240),
  format: z.string().trim().min(1).max(100).optional().default("Bài viết / Video"),
  pillarOrCm: z.string().trim().max(60).optional().default("TN"),
  sourceRef: z.string().trim().max(200).optional().default(""),
  contentPreview: z.string().trim().max(2000).optional().default(""),
  scheduledPublishAt: z.string().trim().min(8).max(80),
  gate1Status: z.enum(["draft", "pending_gate1", "approved", "revision_requested"]).optional(),
  gate2Status: z.enum(["not_ready", "pending_gate2", "approved", "revision_requested"]).optional(),
});

const SubmitGate1Schema = z.object({
  action: z.literal("submit_gate1"),
  id: z.string().trim().min(2).max(120),
});

const ApproveGate1Schema = z.object({
  action: z.literal("approve_gate1"),
  id: z.string().trim().min(2).max(120),
  note: z.string().trim().max(500).optional().default(""),
});

const RejectGate1Schema = z.object({
  action: z.literal("reject_gate1"),
  id: z.string().trim().min(2).max(120),
  note: z.string().trim().min(2, "Cần nhập ghi chú khi yêu cầu chỉnh sửa lịch tuần.").max(500),
});

const SubmitGate2Schema = z.object({
  action: z.literal("submit_gate2"),
  id: z.string().trim().min(2).max(120),
});

const ApproveGate2Schema = z.object({
  action: z.literal("approve_gate2"),
  id: z.string().trim().min(2).max(120),
  note: z.string().trim().max(500).optional().default(""),
});

const RequestRevisionSchema = z.object({
  action: z.literal("request_revision"),
  id: z.string().trim().min(2).max(120),
  note: z.string().trim().min(2, "Cần nhập ghi chú rõ ràng khi yêu cầu sửa.").max(800),
});

const AttachPublishedUrlSchema = z.object({
  action: z.literal("attach_published_url"),
  id: z.string().trim().min(2).max(120),
  publishedUrl: z.string().trim().min(8).max(500),
  publishedAt: z.string().trim().max(80).optional(),
});

const PermissionRowSchema = z.object({
  channelId: ChannelIdSchema,
  channelName: z.string().trim().min(2).max(120),
  officialUrl: z.string().trim().min(8).max(300),
  primaryOwner: z.string().trim().min(2).max(200),
  assistantScope: z.string().trim().min(2).max(400),
  authMethod: z.string().trim().min(2).max(300),
  securityNote: z.string().trim().min(2).max(400),
});

const SavePermissionsSchema = z.object({
  action: z.literal("save_permissions"),
  permissions: z.array(PermissionRowSchema).min(1).max(4),
});

const KpiTargetSchema = z.object({
  channelId: ChannelIdSchema,
  label: z.string().trim().min(2).max(120),
  weeklyMin: z.number().int().min(0).max(50),
  weeklyMax: z.number().int().min(0).max(50).nullable(),
  unit: z.string().trim().min(2).max(80),
  measureSlaMinutes: z.number().int().min(5).max(1440).optional(),
  trackLeads: z.boolean().optional(),
});

const SaveKpiTargetsSchema = z.object({
  action: z.literal("save_kpi_targets"),
  targets: z.array(KpiTargetSchema).min(1).max(4),
});

const ChannelHubActionSchema = z.discriminatedUnion("action", [
  UpsertItemSchema,
  SubmitGate1Schema,
  ApproveGate1Schema,
  RejectGate1Schema,
  SubmitGate2Schema,
  ApproveGate2Schema,
  RequestRevisionSchema,
  AttachPublishedUrlSchema,
  SavePermissionsSchema,
  SaveKpiTargetsSchema,
]);

const DeleteItemSchema = z.object({
  id: z.string().trim().min(2).max(120),
});

const ADMIN_ONLY_ACTIONS = new Set([
  "approve_gate1",
  "reject_gate1",
  "approve_gate2",
  "request_revision",
  "save_permissions",
  "save_kpi_targets",
]);

export async function GET(request: NextRequest) {
  const auth = await requireCmsSession(["admin", "assistant"]);
  if (!auth.ok) return auth.response;

  const weekParam = request.nextUrl.searchParams.get("week") || undefined;
  const leads = await getLeads();
  const state = await getChannelHubState({
    weekCode: weekParam,
    leadsCount: leads.length,
  });

  return NextResponse.json({
    ok: true,
    role: auth.session.role,
    ...state,
  });
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireCmsSession(["admin", "assistant"]);
    if (!auth.ok) return auth.response;
    const { session } = auth;

    const rawBody = await request.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object") {
      return safeApiError(400, "Dữ liệu yêu cầu không hợp lệ.");
    }

    // Zero-password security guard: reject any credential fields immediately with HTTP 400
    if (hasCredentialLeakKeys(rawBody)) {
      return safeApiError(
        400,
        "Vi phạm chính sách bảo mật: Tuyệt đối không lưu mật khẩu, token hoặc cookie đăng nhập mạng xã hội lên hệ thống."
      );
    }

    const parsed = ChannelHubActionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return safeApiError(400, "Dữ liệu điều phối kênh không hợp lệ hoặc thiếu trường bắt buộc.");
    }

    const payload = parsed.data;
    if (session.isAssistant && ADMIN_ONLY_ACTIONS.has(payload.action)) {
      return safeApiError(
        403,
        "Vai trò Trợ lý không có quyền phê duyệt cổng kiểm duyệt hoặc sửa phân quyền/KPI."
      );
    }

    const db = getAdminDb();
    if (!db) {
      return safeApiError(503, "Chưa cấu hình cơ sở dữ liệu máy chủ.");
    }

    const nowIso = new Date().toISOString();

    if (payload.action === "upsert_item") {
      if (
        session.isAssistant &&
        (payload.gate1Status === "approved" || payload.gate2Status === "approved")
      ) {
        return safeApiError(
          403,
          "Vai trò Trợ lý không thể tự đặt trạng thái Đã duyệt."
        );
      }

      const scheduledMs = Date.parse(payload.scheduledPublishAt);
      if (!Number.isFinite(scheduledMs)) {
        return safeApiError(400, "Thời gian dự kiến đăng không hợp lệ.");
      }

      const itemId = payload.id || `hub-${crypto.randomUUID().slice(0, 10)}`;
      const existingSnap = await db.collection("channel_hub_items").doc(itemId).get();
      const existingData = existingSnap.exists
        ? (existingSnap.data() as Partial<ChannelHubItem>)
        : {};

      const record: ChannelHubItem = sanitizeChannelHubItem({
        ...existingData,
        id: itemId,
        weekCode: payload.weekCode || existingData.weekCode || getCurrentIsoWeekCode(),
        channelId: payload.channelId,
        title: payload.title,
        format: payload.format,
        pillarOrCm: payload.pillarOrCm,
        sourceRef: payload.sourceRef,
        contentPreview: payload.contentPreview,
        scheduledPublishAt: payload.scheduledPublishAt,
        gate1Status:
          payload.gate1Status ||
          existingData.gate1Status ||
          "draft",
        gate1Note: existingData.gate1Note || "",
        gate2Status:
          payload.gate2Status ||
          existingData.gate2Status ||
          "not_ready",
        gate2Note: existingData.gate2Note || "",
        createdByRole: existingData.createdByRole || session.role,
        updatedAt: nowIso,
      });

      await db.collection("channel_hub_items").doc(itemId).set(
        {
          ...record,
          updatedBy: session.uid,
          updatedByRole: session.role,
        },
        { merge: true }
      );

      const leadTime = evaluateGate2LeadTime(record.scheduledPublishAt);
      return NextResponse.json({ ok: true, item: record, leadTime });
    }

    if (
      payload.action === "submit_gate1" ||
      payload.action === "approve_gate1" ||
      payload.action === "reject_gate1" ||
      payload.action === "submit_gate2" ||
      payload.action === "approve_gate2" ||
      payload.action === "request_revision" ||
      payload.action === "attach_published_url"
    ) {
      const docRef = db.collection("channel_hub_items").doc(payload.id);
      const snap = await docRef.get();
      if (!snap.exists) {
        return safeApiError(404, "Không tìm thấy mục điều phối kênh.");
      }
      const current = sanitizeChannelHubItem({
        ...(snap.data() as Partial<ChannelHubItem>),
        id: snap.id,
      });

      let updates: Partial<ChannelHubItem> = { updatedAt: nowIso };
      let leadTimeWarning = "";

      if (payload.action === "submit_gate1") {
        updates = { ...updates, gate1Status: "pending_gate1" };
      } else if (payload.action === "approve_gate1") {
        updates = {
          ...updates,
          gate1Status: "approved",
          gate1Note: payload.note || "",
          gate1ReviewedAt: nowIso,
        };
      } else if (payload.action === "reject_gate1") {
        updates = {
          ...updates,
          gate1Status: "revision_requested",
          gate1Note: payload.note,
          gate1ReviewedAt: nowIso,
        };
      } else if (payload.action === "submit_gate2") {
        const leadTime = evaluateGate2LeadTime(current.scheduledPublishAt);
        leadTimeWarning = leadTime.warningText;
        updates = {
          ...updates,
          gate2Status: "pending_gate2",
          gate2SubmittedAt: nowIso,
        };
      } else if (payload.action === "approve_gate2") {
        updates = {
          ...updates,
          gate2Status: "approved",
          gate2Note: payload.note || "",
          gate2ReviewedAt: nowIso,
        };
      } else if (payload.action === "request_revision") {
        updates = {
          ...updates,
          gate2Status: "revision_requested",
          gate2Note: payload.note,
          gate2ReviewedAt: nowIso,
        };
      } else if (payload.action === "attach_published_url") {
        const validUrl = safeHttpsUrl(payload.publishedUrl);
        if (!validUrl) {
          return safeApiError(400, "Link kết quả đã đăng phải là URL https:// hợp lệ.");
        }
        updates = {
          ...updates,
          publishedUrl: validUrl,
          publishedAt: payload.publishedAt || nowIso,
        };
      }

      const nextItem = sanitizeChannelHubItem({ ...current, ...updates });
      await docRef.set(
        {
          ...updates,
          updatedBy: session.uid,
          updatedByRole: session.role,
        },
        { merge: true }
      );

      return NextResponse.json({
        ok: true,
        item: nextItem,
        leadTimeWarning: leadTimeWarning || undefined,
      });
    }

    if (payload.action === "save_permissions") {
      const batch = db.batch();
      const savedRows = [];
      for (const row of payload.permissions) {
        const base = DEFAULT_CHANNEL_PERMISSIONS.find(
          (d) => d.channelId === row.channelId
        );
        const validUrl = safeHttpsUrl(row.officialUrl) || base?.officialUrl || "";
        if (!validUrl) {
          return safeApiError(400, `URL kênh ${row.channelId} phải bắt đầu bằng https://.`);
        }
        const record = {
          ...row,
          officialUrl: validUrl,
          updatedBy: session.uid,
          updatedAt: nowIso,
        };
        batch.set(db.collection("channel_permissions").doc(row.channelId), record, {
          merge: true,
        });
        savedRows.push(record);
      }
      await batch.commit();
      return NextResponse.json({ ok: true, permissions: savedRows });
    }

    if (payload.action === "save_kpi_targets") {
      const batch = db.batch();
      const savedTargets = [];
      for (const target of payload.targets) {
        const base = DEFAULT_KPI_TARGETS.find(
          (d) => d.channelId === target.channelId
        );
        const record = {
          ...base,
          ...target,
          updatedBy: session.uid,
          updatedAt: nowIso,
        };
        batch.set(db.collection("channel_kpi_settings").doc(target.channelId), record, {
          merge: true,
        });
        savedTargets.push(record);
      }
      await batch.commit();
      return NextResponse.json({ ok: true, kpiTargets: savedTargets });
    }

    return safeApiError(400, "Thao tác không được hỗ trợ.");
  } catch (err) {
    return safeApiError(500, "Không thể xử lý yêu cầu điều phối kênh.", err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireCmsSession(["admin"]);
    if (!auth.ok) return auth.response;

    const body = await request.json().catch(() => null);
    const parsed = DeleteItemSchema.safeParse(body);
    if (!parsed.success) {
      return safeApiError(400, "Mã mục điều phối không hợp lệ.");
    }

    const db = getAdminDb();
    if (!db) {
      return safeApiError(503, "Chưa cấu hình cơ sở dữ liệu máy chủ.");
    }

    await db.collection("channel_hub_items").doc(parsed.data.id).delete();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return safeApiError(500, "Không thể xóa mục điều phối.", err);
  }
}
