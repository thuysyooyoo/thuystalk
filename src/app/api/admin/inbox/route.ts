import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminDb, requireCmsSession } from "@/lib/firebase/admin";
import { safeApiError } from "@/lib/security/errors";
import { safeHttpsUrl } from "@/lib/security/sanitize";
import { getLeads, getOmnichannelThreads } from "@/lib/content/repository";
import { getChannelHubState } from "@/lib/content/channelHub";
import {
  attachSlaToThreads,
  computeChannelResultSummaries,
  evaluateThreadSla,
  materializeLeadThreadIfNeeded,
  mergeLeadsIntoInboxThreads,
  sanitizeOmnichannelThread,
  SLA_TARGET_MINUTES,
} from "@/lib/content/omnichannel";
import type { InboxMessage, OmnichannelThread } from "@/lib/content/types";

const CreateThreadSchema = z.object({
  channel: z.enum(["facebook", "youtube", "website", "zalo"]),
  externalThreadId: z.string().trim().max(160).optional(),
  customerName: z.string().trim().min(2).max(120),
  customerContact: z.string().trim().min(2).max(120),
  customerEmail: z.string().trim().email().max(160).optional().or(z.literal("")),
  subject: z.string().trim().min(2).max(240),
  message: z.string().trim().min(2).max(3000),
  channelUrl: z.string().trim().max(500).optional(),
  assignee: z.enum(["admin", "assistant"]).optional().default("assistant"),
  lastInboundAt: z.string().trim().max(80).optional(),
});

const PatchThreadSchema = z.object({
  threadId: z.string().trim().min(2).max(160),
  status: z.enum(["new", "in_progress", "waiting_customer", "resolved"]).optional(),
  assignee: z.enum(["admin", "assistant"]).optional(),
  internalNote: z.string().trim().min(1).max(2000).optional(),
});

const DeleteThreadSchema = z.object({
  threadId: z.string().trim().min(2).max(160),
});

export async function GET() {
  const auth = await requireCmsSession(["admin", "assistant"]);
  if (!auth.ok) return auth.response;

  const [storedThreads, leads] = await Promise.all([
    getOmnichannelThreads(),
    getLeads(),
  ]);
  const hubState = await getChannelHubState({ leadsCount: leads.length });

  const merged = mergeLeadsIntoInboxThreads(storedThreads, leads);
  const nowMs = Date.now();
  const threadsWithSla = attachSlaToThreads(merged, nowMs);
  const summaries = computeChannelResultSummaries({
    threads: merged,
    hubItems: hubState.items,
    kpiTargets: hubState.kpiTargets,
    leads,
    weekCode: hubState.activeWeekCode,
    nowMs,
  });

  return NextResponse.json({
    ok: true,
    summaries,
    threads: threadsWithSla,
  });
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireCmsSession(["admin", "assistant"]);
    if (!auth.ok) return auth.response;
    const { session } = auth;

    const body = await request.json().catch(() => null);
    const parsed = CreateThreadSchema.safeParse(body);
    if (!parsed.success) {
      return safeApiError(400, "Thông tin tương tác đa kênh chưa hợp lệ hoặc thiếu trường.");
    }

    const { channel, channelUrl } = parsed.data;
    if (channelUrl) {
      const valid = safeHttpsUrl(channelUrl);
      if (!valid) {
        return safeApiError(400, "Đường dẫn kênh gốc phải bắt đầu bằng https:// hợp lệ.");
      }
    }

    const db = getAdminDb();
    if (!db) {
      return safeApiError(503, "Chưa cấu hình cơ sở dữ liệu máy chủ.");
    }

    const nowIso = new Date().toISOString();
    const inboundIso =
      parsed.data.lastInboundAt && Number.isFinite(Date.parse(parsed.data.lastInboundAt))
        ? parsed.data.lastInboundAt
        : nowIso;
    const threadId = `thr-${crypto.randomUUID().slice(0, 12)}`;

    const initialMessage: InboxMessage = {
      id: `msg-${crypto.randomUUID().slice(0, 10)}`,
      direction: "inbound",
      senderName: parsed.data.customerName,
      senderRole: "customer",
      text: parsed.data.message,
      createdAt: inboundIso,
      deliveryMode: channel === "website" ? "website_lead" : "manual_logged",
    };

    const thread = sanitizeOmnichannelThread({
      id: threadId,
      channel,
      ...(parsed.data.externalThreadId
        ? { externalThreadId: parsed.data.externalThreadId }
        : {}),
      customerName: parsed.data.customerName,
      customerContact: parsed.data.customerContact,
      ...(parsed.data.customerEmail
        ? { customerEmail: parsed.data.customerEmail.toLowerCase() }
        : {}),
      subject: parsed.data.subject,
      channelUrl: channelUrl || undefined,
      status: "new",
      assignee: parsed.data.assignee,
      lastInboundAt: inboundIso,
      slaTargetMinutes: SLA_TARGET_MINUTES,
      messages: [initialMessage],
      updatedAt: nowIso,
    });

    await db.collection("omnichannel_threads").doc(threadId).set({
      ...thread,
      createdBy: session.uid,
      createdByRole: session.role,
    });

    return NextResponse.json({
      ok: true,
      thread: {
        ...thread,
        sla: evaluateThreadSla(thread),
      },
    });
  } catch (err) {
    return safeApiError(500, "Không thể ghi nhận tương tác vào hộp thư đa kênh.", err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireCmsSession(["admin", "assistant"]);
    if (!auth.ok) return auth.response;
    const { session } = auth;

    const body = await request.json().catch(() => null);
    const parsed = PatchThreadSchema.safeParse(body);
    if (!parsed.success) {
      return safeApiError(400, "Yêu cầu cập nhật hội thoại không hợp lệ.");
    }

    const db = getAdminDb();
    if (!db) {
      return safeApiError(503, "Chưa cấu hình cơ sở dữ liệu máy chủ.");
    }

    const { threadId, status, assignee, internalNote } = parsed.data;
    const current = await materializeLeadThreadIfNeeded(db, threadId);
    if (!current) {
      return safeApiError(404, "Không tìm thấy luồng hội thoại.");
    }

    const nowIso = new Date().toISOString();
    const nextMessages = [...current.messages];
    if (internalNote) {
      nextMessages.push({
        id: `note-${crypto.randomUUID().slice(0, 10)}`,
        direction: "internal_note",
        senderName: session.email || session.role,
        senderRole: session.role,
        text: internalNote,
        createdAt: nowIso,
        deliveryMode: "internal_note",
      });
    }

    const updated: OmnichannelThread = {
      ...current,
      status: status || current.status,
      assignee: assignee || current.assignee,
      messages: nextMessages,
      updatedAt: nowIso,
    };

    await db.collection("omnichannel_threads").doc(threadId).set(
      {
        status: updated.status,
        assignee: updated.assignee,
        messages: updated.messages,
        updatedAt: nowIso,
        updatedBy: session.uid,
        updatedByRole: session.role,
      },
      { merge: true }
    );

    if (current.linkedLeadId && status) {
      const mappedLeadStatus =
        status === "resolved"
          ? "done"
          : status === "waiting_customer" || status === "in_progress"
          ? "contacted"
          : "new";
      await db.collection("leads").doc(current.linkedLeadId).set(
        {
          status: mappedLeadStatus,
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
    });
  } catch (err) {
    return safeApiError(500, "Không thể cập nhật luồng hội thoại.", err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireCmsSession(["admin"]);
    if (!auth.ok) return auth.response;

    const body = await request.json().catch(() => null);
    const parsed = DeleteThreadSchema.safeParse(body);
    if (!parsed.success) {
      return safeApiError(400, "Mã luồng hội thoại không hợp lệ.");
    }

    const db = getAdminDb();
    if (!db) {
      return safeApiError(503, "Chưa cấu hình cơ sở dữ liệu máy chủ.");
    }

    await db.collection("omnichannel_threads").doc(parsed.data.threadId).delete();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return safeApiError(500, "Không thể xóa luồng hội thoại.", err);
  }
}
