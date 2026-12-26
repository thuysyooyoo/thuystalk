import { getAdminDb } from "@/lib/firebase/admin";
import { safeHttpsUrl } from "@/lib/security/sanitize";
import { toPlainValue } from "./repository";
import type {
  ChannelHubItem,
  ChannelHubState,
  ChannelKpiTarget,
  ChannelPermissionRow,
  ChannelWeeklyKpiSummary,
  CmsRole,
  Gate1Status,
  Gate2Status,
  ThuysTalkChannelId,
  ThuysTalkChannelInfo,
} from "./types";

export const THUYSTALK_CHANNELS: ThuysTalkChannelInfo[] = [
  {
    channelId: "facebook",
    channelName: "Facebook ThuysTalk",
    officialUrl: "https://www.facebook.com/Th.xuatnhapkhau",
    purpose: "Chia sẻ tình huống XNK thực tế, thảo luận nghiệp vụ & kết nối cộng đồng doanh nghiệp.",
  },
  {
    channelId: "youtube",
    channelName: "YouTube @thuystalk",
    officialUrl: "https://www.youtube.com/@thuystalk",
    purpose: "Video phân tích chuyên sâu 4 chuyên mục CM1–CM4 và hướng dẫn quy trình A–Z.",
  },
  {
    channelId: "website",
    channelName: "Website ThuysTalk",
    officialUrl: "https://thuystalk.vn",
    purpose: "Kho bài viết chuẩn SEO, video đồng bộ, tài liệu thực tế và form tư vấn 1-1.",
  },
  {
    channelId: "zalo",
    channelName: "Zalo ThuysTalk (0767.648.862)",
    officialUrl: "https://zalo.me/84767648862",
    purpose: "Tư vấn nhanh 1-1, phản hồi SLA < 30 phút và tiếp nhận Lead chuyển đổi.",
  },
];

export const DEFAULT_CHANNEL_PERMISSIONS: ChannelPermissionRow[] = [
  {
    channelId: "facebook",
    channelName: "Facebook ThuysTalk",
    officialUrl: "https://www.facebook.com/Th.xuatnhapkhau",
    primaryOwner: "Chị Thúy (Quản trị chính chủ - Toàn quyền)",
    assistantScope: "Trợ lý: Lên nháp bài đăng, gửi duyệt 2 cổng, gắn link sau khi đăng qua Meta Business Suite.",
    authMethod: "Cấp quyền cộng tác viên chính thức trên Meta Business Suite (Editor / Moderator).",
    securityNote: "Tuyệt đối KHÔNG lưu mật khẩu hay cookie đăng nhập Facebook lên Web hoặc Firestore.",
  },
  {
    channelId: "youtube",
    channelName: "YouTube @thuystalk",
    officialUrl: "https://www.youtube.com/@thuystalk",
    primaryOwner: "Chị Thúy (Channel Owner - Toàn quyền)",
    assistantScope: "Trợ lý: Chuẩn bị tiêu đề/mô tả SEO, tải bản nháp riêng tư, gắn link video sau khi duyệt cuối.",
    authMethod: "Phân quyền YouTube Studio Permissions (Editor - Không cấp quyền xóa kênh).",
    securityNote: "Không chia sẻ mật khẩu Google cá nhân; đăng nhập bằng tài khoản Google riêng của Trợ lý.",
  },
  {
    channelId: "website",
    channelName: "Website ThuysTalk",
    officialUrl: "https://thuystalk.vn",
    primaryOwner: "Chị Thúy (CMS Admin - Duyệt & Xuất bản)",
    assistantScope: "Trợ lý (role: assistant): Soạn bản nháp/chờ duyệt, xem Khách tư vấn (không xóa/xuất CSV).",
    authMethod: "Google Sign-In + Firebase Custom Claim role='assistant' (phiên HttpOnly Cookie).",
    securityNote: "Mọi thao tác xuất bản, chỉnh sửa bài đang live, Trang chủ, Tài liệu và Kênh EUREKA đều khóa chỉ Admin.",
  },
  {
    channelId: "zalo",
    channelName: "Zalo ThuysTalk (0767.648.862)",
    officialUrl: "https://zalo.me/84767648862",
    primaryOwner: "Chị Thúy (Chính chủ số Zalo 0767.648.862)",
    assistantScope: "Trợ lý: Theo dõi SLA phản hồi < 30 phút, điều phối hộp thư & ghi nhận Lead cần tư vấn.",
    authMethod: "Phân quyền nhân viên trên Zalo OA / Quy trình phối hợp trực tiếp.",
    securityNote: "Tuyệt đối KHÔNG lưu mật khẩu Zalo hay QR session lên hệ thống Web.",
  },
];

export const DEFAULT_KPI_TARGETS: ChannelKpiTarget[] = [
  {
    channelId: "facebook",
    label: "Facebook ThuysTalk",
    weeklyMin: 4,
    weeklyMax: 5,
    unit: "bài/tuần",
  },
  {
    channelId: "youtube",
    label: "YouTube @thuystalk",
    weeklyMin: 1,
    weeklyMax: 2,
    unit: "video/tuần",
  },
  {
    channelId: "website",
    label: "Website ThuysTalk",
    weeklyMin: 2,
    weeklyMax: null,
    unit: "bài/video đồng bộ/tuần",
  },
  {
    channelId: "zalo",
    label: "Zalo ThuysTalk (0767.648.862)",
    weeklyMin: 0,
    weeklyMax: null,
    unit: "SLA < 30 phút & Lead",
    measureSlaMinutes: 30,
    trackLeads: true,
  },
];

const FORBIDDEN_CREDENTIAL_KEY_REGEX =
  /^(password|pass|passwd|matkhau|pwd|secret|clientsecret|accesstoken|refreshtoken|token|cookie|cookies|sessioncookie|apikey|privatekey)$/i;

function normalizeKeyForCredentialCheck(key: string): string {
  return key
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase();
}

export function hasCredentialLeakKeys(payload: unknown): boolean {
  if (payload === null || payload === undefined || typeof payload !== "object") {
    return false;
  }
  if (Array.isArray(payload)) {
    return payload.some((item) => hasCredentialLeakKeys(item));
  }
  for (const [key, val] of Object.entries(payload as Record<string, unknown>)) {
    const normalized = normalizeKeyForCredentialCheck(key);
    if (
      FORBIDDEN_CREDENTIAL_KEY_REGEX.test(normalized) ||
      normalized.includes("password") ||
      normalized.includes("matkhau") ||
      normalized.includes("secret") ||
      normalized.includes("accesstoken") ||
      normalized.includes("cookie")
    ) {
      return true;
    }
    if (hasCredentialLeakKeys(val)) return true;
  }
  return false;
}

export function getCurrentIsoWeekCode(date = new Date()): string {
  const utcDate = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  );
  const dayNum = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((utcDate.getTime() - yearStart.getTime()) / 86400000 + 1) / 7
  );
  return `${utcDate.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function evaluateGate2LeadTime(
  scheduledPublishAt: string | undefined,
  nowMs = Date.now()
): {
  hoursUntilPublish: number | null;
  isLeadTimeShort: boolean;
  warningText: string;
} {
  if (!scheduledPublishAt) {
    return {
      hoursUntilPublish: null,
      isLeadTimeShort: false,
      warningText: "",
    };
  }
  const targetMs = Date.parse(scheduledPublishAt);
  if (!Number.isFinite(targetMs)) {
    return {
      hoursUntilPublish: null,
      isLeadTimeShort: false,
      warningText: "",
    };
  }
  const hours = (targetMs - nowMs) / 3600000;
  const rounded = Math.round(hours * 10) / 10;
  if (hours < 4) {
    return {
      hoursUntilPublish: rounded,
      isLeadTimeShort: true,
      warningText:
        hours < 0
          ? "Đã quá giờ dự kiến xuất bản — cần Cổng 2 kiểm duyệt gấp."
          : `Chỉ còn ${Math.max(0, rounded)} giờ trước giờ đăng (quy chuẩn tối thiểu 4 giờ).`,
    };
  }
  return {
    hoursUntilPublish: rounded,
    isLeadTimeShort: false,
    warningText: "",
  };
}

export function countPendingApprovals(items: ChannelHubItem[]): number {
  return items.filter(
    (item) =>
      item.gate1Status === "pending_gate1" || item.gate2Status === "pending_gate2"
  ).length;
}

export function computeWeeklyKpiSummaries(
  items: ChannelHubItem[],
  targets: ChannelKpiTarget[],
  weekCode: string,
  leadsCount = 0
): ChannelWeeklyKpiSummary[] {
  const weekItems = items.filter((item) => item.weekCode === weekCode);

  return targets.map((target) => {
    const channelItems = weekItems.filter(
      (item) => item.channelId === target.channelId
    );
    const publishedCount = channelItems.filter(
      (item) => Boolean(item.publishedUrl) || Boolean(item.publishedAt)
    ).length;
    const approvedCount = channelItems.filter(
      (item) => item.gate2Status === "approved"
    ).length;
    const scheduledCount = channelItems.length;

    const metTarget =
      target.channelId === "zalo"
        ? true
        : publishedCount >= target.weeklyMin &&
          (target.weeklyMax === null || publishedCount <= target.weeklyMax);

    return {
      channelId: target.channelId,
      label: target.label,
      publishedCount,
      approvedCount,
      scheduledCount,
      weeklyMin: target.weeklyMin,
      weeklyMax: target.weeklyMax,
      unit: target.unit,
      measureSlaMinutes: target.measureSlaMinutes,
      trackLeads: target.trackLeads,
      leadsCount: target.trackLeads ? leadsCount : undefined,
      metTarget,
    };
  });
}

function normalizeChannelId(raw: unknown): ThuysTalkChannelId {
  if (raw === "facebook" || raw === "youtube" || raw === "website" || raw === "zalo") {
    return raw;
  }
  return "facebook";
}

function normalizeGate1Status(raw: unknown): Gate1Status {
  if (
    raw === "draft" ||
    raw === "pending_gate1" ||
    raw === "approved" ||
    raw === "revision_requested"
  ) {
    return raw;
  }
  return "draft";
}

function normalizeGate2Status(raw: unknown): Gate2Status {
  if (
    raw === "not_ready" ||
    raw === "pending_gate2" ||
    raw === "approved" ||
    raw === "revision_requested"
  ) {
    return raw;
  }
  return "not_ready";
}

function normalizeRole(raw: unknown): CmsRole {
  return raw === "assistant" ? "assistant" : "admin";
}

export function sanitizeChannelHubItem(raw: Partial<ChannelHubItem> & { id?: string }): ChannelHubItem {
  const plain = toPlainValue(raw);
  const validPublishedUrl = plain.publishedUrl ? safeHttpsUrl(plain.publishedUrl) : null;
  return {
    id: String(plain.id || ""),
    weekCode: String(plain.weekCode || getCurrentIsoWeekCode()),
    channelId: normalizeChannelId(plain.channelId),
    title: String(plain.title || ""),
    format: String(plain.format || ""),
    pillarOrCm: String(plain.pillarOrCm || ""),
    sourceRef: String(plain.sourceRef || ""),
    contentPreview: String(plain.contentPreview || ""),
    scheduledPublishAt: String(plain.scheduledPublishAt || ""),
    gate1Status: normalizeGate1Status(plain.gate1Status),
    gate1Note: String(plain.gate1Note || ""),
    ...(plain.gate1ReviewedAt ? { gate1ReviewedAt: String(plain.gate1ReviewedAt) } : {}),
    gate2Status: normalizeGate2Status(plain.gate2Status),
    gate2Note: String(plain.gate2Note || ""),
    ...(plain.gate2SubmittedAt ? { gate2SubmittedAt: String(plain.gate2SubmittedAt) } : {}),
    ...(plain.gate2ReviewedAt ? { gate2ReviewedAt: String(plain.gate2ReviewedAt) } : {}),
    ...(validPublishedUrl ? { publishedUrl: validPublishedUrl } : {}),
    ...(plain.publishedAt ? { publishedAt: String(plain.publishedAt) } : {}),
    createdByRole: normalizeRole(plain.createdByRole),
    updatedAt: String(plain.updatedAt || new Date().toISOString()),
  };
}

export async function getChannelHubState(options?: {
  weekCode?: string;
  leadsCount?: number;
}): Promise<ChannelHubState> {
  const activeWeekCode = options?.weekCode || getCurrentIsoWeekCode();
  const db = getAdminDb();

  let items: ChannelHubItem[] = [];
  let permissions: ChannelPermissionRow[] = DEFAULT_CHANNEL_PERMISSIONS;
  let kpiTargets: ChannelKpiTarget[] = DEFAULT_KPI_TARGETS;

  if (db) {
    try {
      const [itemsSnap, permSnap, kpiSnap] = await Promise.all([
        db.collection("channel_hub_items").get(),
        db.collection("channel_permissions").get(),
        db.collection("channel_kpi_settings").get(),
      ]);

      if (!itemsSnap.empty) {
        items = itemsSnap.docs
          .map((d) => {
            const data = toPlainValue(d.data() as Partial<ChannelHubItem>);
            return sanitizeChannelHubItem({ ...data, id: data.id || d.id });
          })
          .filter((item) => Boolean(item.id && item.title))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      }

      if (!permSnap.empty) {
        const permMap = new Map<ThuysTalkChannelId, ChannelPermissionRow>(
          DEFAULT_CHANNEL_PERMISSIONS.map((p) => [p.channelId, p])
        );
        for (const doc of permSnap.docs) {
          const d = toPlainValue(doc.data() as Partial<ChannelPermissionRow>);
          const cid = normalizeChannelId(d.channelId || doc.id);
          const base = permMap.get(cid);
          if (!base) continue;
          permMap.set(cid, {
            channelId: cid,
            channelName: String(d.channelName || base.channelName),
            officialUrl: safeHttpsUrl(d.officialUrl) || base.officialUrl,
            primaryOwner: String(d.primaryOwner || base.primaryOwner),
            assistantScope: String(d.assistantScope || base.assistantScope),
            authMethod: String(d.authMethod || base.authMethod),
            securityNote: String(d.securityNote || base.securityNote),
            ...(d.updatedAt ? { updatedAt: String(d.updatedAt) } : {}),
          });
        }
        permissions = THUYSTALK_CHANNELS.map(
          (ch) => permMap.get(ch.channelId)!
        );
      }

      if (!kpiSnap.empty) {
        const kpiMap = new Map<ThuysTalkChannelId, ChannelKpiTarget>(
          DEFAULT_KPI_TARGETS.map((k) => [k.channelId, k])
        );
        for (const doc of kpiSnap.docs) {
          const d = toPlainValue(doc.data() as Partial<ChannelKpiTarget>);
          const cid = normalizeChannelId(d.channelId || doc.id);
          const base = kpiMap.get(cid);
          if (!base) continue;
          kpiMap.set(cid, {
            channelId: cid,
            label: String(d.label || base.label),
            weeklyMin: Number.isFinite(Number(d.weeklyMin))
              ? Number(d.weeklyMin)
              : base.weeklyMin,
            weeklyMax:
              d.weeklyMax === null
                ? null
                : Number.isFinite(Number(d.weeklyMax))
                ? Number(d.weeklyMax)
                : base.weeklyMax,
            unit: String(d.unit || base.unit),
            ...(base.measureSlaMinutes
              ? { measureSlaMinutes: Number(d.measureSlaMinutes || base.measureSlaMinutes) }
              : {}),
            ...(base.trackLeads ? { trackLeads: true } : {}),
          });
        }
        kpiTargets = THUYSTALK_CHANNELS.map((ch) => kpiMap.get(ch.channelId)!);
      }
    } catch (err) {
      console.warn("[CHANNEL_HUB_READ_ERROR]", err);
    }
  }

  return {
    activeWeekCode,
    channels: THUYSTALK_CHANNELS,
    items,
    permissions,
    kpiTargets,
    weeklyKpis: computeWeeklyKpiSummaries(
      items,
      kpiTargets,
      activeWeekCode,
      options?.leadsCount || 0
    ),
    pendingApprovalCount: countPendingApprovals(items),
  };
}
