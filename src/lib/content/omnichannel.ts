import type { Firestore } from "firebase-admin/firestore";
import { safeHttpsUrl } from "@/lib/security/sanitize";
import { THUYSTALK_CHANNELS } from "./channelHub";
import { toPlainValue } from "./repository";
import type {
  ChannelHubItem,
  ChannelKpiTarget,
  ChannelResultSummary,
  CmsRole,
  InboxMessage,
  InboxMessageDeliveryMode,
  InboxStatus,
  LeadRecord,
  OmnichannelThread,
  OmnichannelThreadWithSla,
  ThreadSlaStatus,
  ThuysTalkChannelId,
} from "./types";

export const SLA_TARGET_MINUTES = 30;

const CHANNEL_DEFAULT_URLS: Record<ThuysTalkChannelId, string> = {
  facebook: "https://www.facebook.com/Th.xuatnhapkhau",
  youtube: "https://www.youtube.com/@thuystalk",
  website: "https://thuystalk.vn/#tu-van",
  zalo: "https://zalo.me/84767648862",
};

const LOOPBACK_HOSTNAMES = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

export function validateLoopbackZaloBridgeUrl(
  rawUrl: string | undefined | null
): URL | null {
  if (process.env.VERCEL) return null;
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    const hostLower = parsed.hostname.toLowerCase();
    if (!LOOPBACK_HOSTNAMES.has(hostLower)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function evaluateThreadSla(
  thread: Pick<OmnichannelThread, "status" | "lastInboundAt" | "lastOutboundAt">,
  nowMs = Date.now()
): ThreadSlaStatus {
  const lastInboundMs = Date.parse(thread.lastInboundAt);
  const lastOutboundMs = thread.lastOutboundAt
    ? Date.parse(thread.lastOutboundAt)
    : NaN;

  const awaitingResponse =
    thread.status !== "resolved" &&
    (!Number.isFinite(lastOutboundMs) ||
      (Number.isFinite(lastInboundMs) && lastOutboundMs < lastInboundMs));

  const elapsedMinutes = Number.isFinite(lastInboundMs)
    ? Math.max(0, Math.round(((nowMs - lastInboundMs) / 60000) * 10) / 10)
    : 0;

  const remainingMinutes = Math.max(
    0,
    Math.round((SLA_TARGET_MINUTES - elapsedMinutes) * 10) / 10
  );

  const isSlaBreached = awaitingResponse && elapsedMinutes > SLA_TARGET_MINUTES;
  const isSlaWarning =
    awaitingResponse &&
    elapsedMinutes >= 20 &&
    elapsedMinutes <= SLA_TARGET_MINUTES;

  return {
    awaitingResponse,
    elapsedMinutes,
    remainingMinutes,
    isSlaBreached,
    isSlaWarning,
  };
}

function normalizeInboxStatus(raw: unknown): InboxStatus {
  if (
    raw === "new" ||
    raw === "in_progress" ||
    raw === "waiting_customer" ||
    raw === "resolved"
  ) {
    return raw;
  }
  return "new";
}

function normalizeChannel(raw: unknown): ThuysTalkChannelId {
  if (raw === "facebook" || raw === "youtube" || raw === "website" || raw === "zalo") {
    return raw;
  }
  return "website";
}

function normalizeDeliveryMode(raw: unknown): InboxMessageDeliveryMode {
  if (
    raw === "website_lead" ||
    raw === "email_sent" ||
    raw === "zalo_bridge_sent" ||
    raw === "manual_logged" ||
    raw === "internal_note"
  ) {
    return raw;
  }
  return "manual_logged";
}

export function sanitizeOmnichannelThread(
  raw: Partial<OmnichannelThread> & { id?: string }
): OmnichannelThread {
  const plain = toPlainValue(raw);
  const channel = normalizeChannel(plain.channel);
  const channelUrl =
    safeHttpsUrl(plain.channelUrl) || CHANNEL_DEFAULT_URLS[channel];
  const assignee: CmsRole = plain.assignee === "admin" ? "admin" : "assistant";
  const fallbackTime = plain.updatedAt || new Date().toISOString();

  const messages: InboxMessage[] = Array.isArray(plain.messages)
    ? plain.messages.map((m, idx) => ({
        id: String(m.id || `msg-${idx + 1}`),
        direction:
          m.direction === "outbound" || m.direction === "internal_note"
            ? m.direction
            : "inbound",
        senderName: String(m.senderName || "Khách hàng"),
        ...(m.senderRole === "admin" ||
        m.senderRole === "assistant" ||
        m.senderRole === "customer"
          ? { senderRole: m.senderRole }
          : {}),
        text: String(m.text || ""),
        createdAt: String(m.createdAt || fallbackTime),
        deliveryMode: normalizeDeliveryMode(m.deliveryMode),
      }))
    : [];

  return {
    id: String(plain.id || ""),
    channel,
    ...(plain.externalThreadId
      ? { externalThreadId: String(plain.externalThreadId) }
      : {}),
    customerName: String(plain.customerName || "Khách hàng"),
    customerContact: String(plain.customerContact || ""),
    ...(plain.customerEmail ? { customerEmail: String(plain.customerEmail) } : {}),
    subject: String(plain.subject || "Yêu cầu hỗ trợ"),
    channelUrl,
    status: normalizeInboxStatus(plain.status),
    assignee,
    lastInboundAt: String(plain.lastInboundAt || fallbackTime),
    ...(plain.firstRespondedAt
      ? { firstRespondedAt: String(plain.firstRespondedAt) }
      : {}),
    ...(plain.lastOutboundAt
      ? { lastOutboundAt: String(plain.lastOutboundAt) }
      : {}),
    slaTargetMinutes: Number(plain.slaTargetMinutes || SLA_TARGET_MINUTES),
    ...(plain.linkedLeadId ? { linkedLeadId: String(plain.linkedLeadId) } : {}),
    messages,
    updatedAt: String(plain.updatedAt || fallbackTime),
  };
}

export function buildThreadFromLead(lead: LeadRecord): OmnichannelThread {
  const created = lead.createdAt || new Date().toISOString();
  const status: InboxStatus =
    lead.status === "done"
      ? "resolved"
      : lead.status === "contacted"
      ? "waiting_customer"
      : "new";

  return {
    id: `lead-thread-${lead.id}`,
    channel: "website",
    customerName: lead.name || "Khách tư vấn Website",
    customerContact: lead.phone || "",
    ...(lead.email ? { customerEmail: lead.email } : {}),
    subject: lead.topic || "Tư vấn 1-1 từ Website",
    channelUrl: CHANNEL_DEFAULT_URLS.website,
    status,
    assignee: "assistant",
    lastInboundAt: created,
    slaTargetMinutes: SLA_TARGET_MINUTES,
    linkedLeadId: lead.id,
    messages: [
      {
        id: `msg-init-${lead.id}`,
        direction: "inbound",
        senderName: lead.name || "Khách hàng",
        senderRole: "customer",
        text: lead.message || "(Khách đăng ký tư vấn qua Website)",
        createdAt: created,
        deliveryMode: "website_lead",
      },
    ],
    updatedAt: created,
  };
}

export function mergeLeadsIntoInboxThreads(
  threads: OmnichannelThread[],
  leads: LeadRecord[]
): OmnichannelThread[] {
  const linkedLeadIds = new Set<string>();
  for (const t of threads) {
    if (t.linkedLeadId) linkedLeadIds.add(t.linkedLeadId);
  }

  const synthetic: OmnichannelThread[] = [];
  for (const lead of leads) {
    if (!lead.id || linkedLeadIds.has(lead.id)) continue;
    if (threads.some((t) => t.id === `lead-thread-${lead.id}`)) continue;
    synthetic.push(buildThreadFromLead(lead));
  }

  return [...threads, ...synthetic].sort((a, b) =>
    (b.lastInboundAt || b.updatedAt).localeCompare(a.lastInboundAt || a.updatedAt)
  );
}

export function attachSlaToThreads(
  threads: OmnichannelThread[],
  nowMs = Date.now()
): OmnichannelThreadWithSla[] {
  return threads.map((t) => ({
    ...t,
    sla: evaluateThreadSla(t, nowMs),
  }));
}

export function computeChannelResultSummaries(params: {
  threads: OmnichannelThread[];
  hubItems: ChannelHubItem[];
  kpiTargets: ChannelKpiTarget[];
  leads: LeadRecord[];
  weekCode: string;
  nowMs?: number;
}): ChannelResultSummary[] {
  const nowMs = params.nowMs ?? Date.now();
  const weekHubItems = params.hubItems.filter(
    (item) => item.weekCode === params.weekCode
  );

  return THUYSTALK_CHANNELS.map((ch) => {
    const target = params.kpiTargets.find((k) => k.channelId === ch.channelId);
    const chHubItems = weekHubItems.filter((i) => i.channelId === ch.channelId);
    const publishedCount = chHubItems.filter(
      (i) => Boolean(i.publishedUrl) || Boolean(i.publishedAt)
    ).length;

    const targetLabel =
      ch.channelId === "zalo"
        ? "SLA < 30 phút & Lead"
        : target
        ? target.weeklyMax !== null
          ? `${target.weeklyMin}–${target.weeklyMax} ${target.unit}`
          : `>= ${target.weeklyMin} ${target.unit}`
        : "";

    const chThreads = params.threads.filter((t) => t.channel === ch.channelId);
    const openThreads = chThreads.filter((t) => t.status !== "resolved").length;
    const slaBreachedCount = chThreads.filter(
      (t) => evaluateThreadSla(t, nowMs).isSlaBreached
    ).length;

    const responseLatencies: number[] = [];
    let compliantCount = 0;

    for (const t of chThreads) {
      const sla = evaluateThreadSla(t, nowMs);
      if (t.firstRespondedAt) {
        const inboundMs = Date.parse(t.lastInboundAt);
        const firstRespMs = Date.parse(t.firstRespondedAt);
        if (Number.isFinite(inboundMs) && Number.isFinite(firstRespMs)) {
          const mins = Math.max(0, (firstRespMs - inboundMs) / 60000);
          responseLatencies.push(mins);
          if (mins <= SLA_TARGET_MINUTES && !sla.isSlaBreached) {
            compliantCount += 1;
          }
          continue;
        }
      }
      if (!sla.isSlaBreached) {
        compliantCount += 1;
      }
    }

    const avgResponseMinutes =
      responseLatencies.length > 0
        ? Math.round(
            (responseLatencies.reduce((a, b) => a + b, 0) /
              responseLatencies.length) *
              10
          ) / 10
        : 0;

    const slaCompliantRate =
      chThreads.length > 0
        ? Math.round((compliantCount / chThreads.length) * 100)
        : 100;

    const leadsConverted = chThreads.filter((t) => Boolean(t.linkedLeadId)).length;

    return {
      channel: ch.channelId,
      channelName: ch.channelName,
      publishedCount,
      targetLabel,
      totalThreads: chThreads.length,
      openThreads,
      slaCompliantRate,
      slaBreachedCount,
      avgResponseMinutes,
      leadsConverted,
    };
  });
}

export async function materializeLeadThreadIfNeeded(
  db: Firestore,
  threadId: string
): Promise<OmnichannelThread | null> {
  const threadRef = db.collection("omnichannel_threads").doc(threadId);
  const existingSnap = await threadRef.get();
  if (existingSnap.exists) {
    return sanitizeOmnichannelThread({
      ...(existingSnap.data() as Partial<OmnichannelThread>),
      id: existingSnap.id,
    });
  }

  if (!threadId.startsWith("lead-thread-")) {
    return null;
  }

  const leadId = threadId.slice("lead-thread-".length);
  if (!leadId) return null;

  const leadSnap = await db.collection("leads").doc(leadId).get();
  if (!leadSnap.exists) {
    return null;
  }

  const d = toPlainValue(leadSnap.data() as Record<string, unknown>);
  const lead: LeadRecord = {
    id: leadSnap.id,
    name: String(d.name || "Khách tư vấn Website"),
    phone: String(d.phone || ""),
    email: String(d.email || ""),
    topic: String(d.topic || "Tư vấn 1-1"),
    message: String(d.message || ""),
    status:
      d.status === "contacted" || d.status === "done" ? d.status : "new",
    source: String(d.source || "web"),
    createdAt:
      typeof d.createdAt === "string"
        ? d.createdAt
        : typeof d.updatedAt === "string"
        ? d.updatedAt
        : new Date().toISOString(),
  };

  const materialized = buildThreadFromLead(lead);
  await threadRef.set(materialized, { merge: true });
  return materialized;
}
