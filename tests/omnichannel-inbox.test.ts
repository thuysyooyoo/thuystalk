import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ChannelHubItem,
  LeadRecord,
  OmnichannelThread,
} from "@/lib/content/types";
import { DEFAULT_KPI_TARGETS } from "@/lib/content/channelHub";

// --- In-memory Firestore & Session Mocks ---
type DocRecord = Record<string, unknown>;
const mockCollections = new Map<string, Map<string, DocRecord>>();

function getCollectionMap(name: string): Map<string, DocRecord> {
  let map = mockCollections.get(name);
  if (!map) {
    map = new Map<string, DocRecord>();
    mockCollections.set(name, map);
  }
  return map;
}

function makeDocRef(collectionName: string, id: string) {
  return {
    id,
    async get() {
      const data = getCollectionMap(collectionName).get(id);
      return {
        exists: Boolean(data),
        id,
        data: () => (data ? { ...data } : undefined),
      };
    },
    async set(data: DocRecord, options?: { merge?: boolean }) {
      const col = getCollectionMap(collectionName);
      const prev = col.get(id);
      if (options?.merge && prev) {
        col.set(id, { ...prev, ...data });
      } else {
        col.set(id, { ...data });
      }
    },
    async delete() {
      getCollectionMap(collectionName).delete(id);
    },
  };
}

const mockDb = {
  collection(name: string) {
    return {
      doc(id: string) {
        return makeDocRef(name, id);
      },
      async get() {
        const entries = Array.from(getCollectionMap(name).entries());
        return {
          empty: entries.length === 0,
          docs: entries.map(([id, data]) => ({
            id,
            data: () => ({ ...data }),
          })),
        };
      },
      limit(n: number) {
        return {
          async get() {
            const entries = Array.from(getCollectionMap(name).entries()).slice(0, n);
            return {
              empty: entries.length === 0,
              docs: entries.map(([id, data]) => ({
                id,
                data: () => ({ ...data }),
              })),
            };
          },
        };
      },
    };
  },
};

let activeRole: "admin" | "assistant" | null = null;

vi.mock("firebase-admin/firestore", () => ({
  FieldValue: {
    serverTimestamp: () => new Date().toISOString(),
  },
}));

vi.mock("@/lib/firebase/admin", async () => {
  const actual = await vi.importActual<typeof import("@/lib/firebase/admin")>(
    "@/lib/firebase/admin"
  );
  const { safeApiError } = await import("@/lib/security/errors");

  return {
    ...actual,
    getAdminDb: () => mockDb,
    requireCmsSession: async (allowedRoles = ["admin", "assistant"]) => {
      if (!activeRole) {
        return {
          ok: false,
          response: safeApiError(401, "Vui lòng đăng nhập phiên quản trị hợp lệ."),
        };
      }
      if (!allowedRoles.includes(activeRole)) {
        return {
          ok: false,
          response: safeApiError(
            403,
            "Vai trò Trợ lý không có quyền thực hiện thao tác này."
          ),
        };
      }
      return {
        ok: true,
        session: {
          uid: activeRole === "admin" ? "admin-uid" : "assistant-uid",
          email:
            activeRole === "admin"
              ? "thuystalk.official@gmail.com"
              : "troly@gmail.com",
          role: activeRole,
          isAdmin: activeRole === "admin",
          isAssistant: activeRole === "assistant",
          canAccessAdmin: true,
          emailVerified: true,
        },
      };
    },
  };
});

import {
  computeChannelResultSummaries,
  evaluateThreadSla,
  mergeLeadsIntoInboxThreads,
  validateLoopbackZaloBridgeUrl,
} from "@/lib/content/omnichannel";
import {
  DELETE as inboxDelete,
  GET as inboxGet,
  PATCH as inboxPatch,
  POST as inboxPost,
} from "@/app/api/admin/inbox/route";
import { POST as inboxReplyPost } from "@/app/api/admin/inbox/reply/route";
import { POST as convertLeadPost } from "@/app/api/admin/inbox/convert-lead/route";

const ORIG_ENV = { ...process.env };

function jsonReq(url: string, method: string, body?: unknown): NextRequest {
  return new NextRequest(url, {
    method,
    headers: {
      "content-type": "application/json",
      origin: "http://localhost:3015",
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

beforeEach(() => {
  mockCollections.clear();
  activeRole = null;
});

afterEach(() => {
  process.env = { ...ORIG_ENV };
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("1. SLA < 30m, 4-channel summary & Lead merging", () => {
  it("evaluates awaitingResponse, warning (20..30m), breach (>30m), and clears on outbound or resolved", () => {
    const nowMs = Date.parse("2026-12-25T10:00:00Z");

    const ok10m = evaluateThreadSla(
      {
        status: "new",
        lastInboundAt: "2026-12-25T09:50:00Z",
      },
      nowMs
    );
    expect(ok10m).toMatchObject({
      awaitingResponse: true,
      elapsedMinutes: 10,
      remainingMinutes: 20,
      isSlaWarning: false,
      isSlaBreached: false,
    });

    const warn25m = evaluateThreadSla(
      {
        status: "in_progress",
        lastInboundAt: "2026-12-25T09:35:00Z",
      },
      nowMs
    );
    expect(warn25m).toMatchObject({
      awaitingResponse: true,
      elapsedMinutes: 25,
      remainingMinutes: 5,
      isSlaWarning: true,
      isSlaBreached: false,
    });

    const breach45m = evaluateThreadSla(
      {
        status: "new",
        lastInboundAt: "2026-12-25T09:15:00Z",
      },
      nowMs
    );
    expect(breach45m).toMatchObject({
      awaitingResponse: true,
      elapsedMinutes: 45,
      remainingMinutes: 0,
      isSlaWarning: false,
      isSlaBreached: true,
    });

    // Cleared once outbound >= inbound
    const replied = evaluateThreadSla(
      {
        status: "waiting_customer",
        lastInboundAt: "2026-12-25T09:15:00Z",
        lastOutboundAt: "2026-12-25T09:20:00Z",
      },
      nowMs
    );
    expect(replied.awaitingResponse).toBe(false);
    expect(replied.isSlaWarning).toBe(false);
    expect(replied.isSlaBreached).toBe(false);

    // Cleared when resolved
    const resolved = evaluateThreadSla(
      {
        status: "resolved",
        lastInboundAt: "2026-12-25T09:15:00Z",
      },
      nowMs
    );
    expect(resolved.awaitingResponse).toBe(false);
    expect(resolved.isSlaBreached).toBe(false);
  });

  it("merges unlinked Website leads as lead-thread-* without duplicates and aggregates 4-channel summaries", () => {
    const nowMs = Date.parse("2026-12-25T10:00:00Z");
    const existingThreads: OmnichannelThread[] = [
      {
        id: "thr-fb-1",
        channel: "facebook",
        customerName: "Nguyễn A",
        customerContact: "fb/a",
        subject: "Hỏi mã HS",
        channelUrl: "https://www.facebook.com/Th.xuatnhapkhau",
        status: "waiting_customer",
        assignee: "assistant",
        lastInboundAt: "2026-12-25T09:00:00Z",
        firstRespondedAt: "2026-12-25T09:10:00Z",
        lastOutboundAt: "2026-12-25T09:10:00Z",
        slaTargetMinutes: 30,
        linkedLeadId: "lead-linked",
        messages: [],
        updatedAt: "2026-12-25T09:10:00Z",
      },
      {
        id: "thr-zalo-1",
        channel: "zalo",
        customerName: "Trần B",
        customerContact: "0909000111",
        subject: "Tư vấn C/O",
        channelUrl: "https://zalo.me/84767648862",
        status: "new",
        assignee: "assistant",
        lastInboundAt: "2026-12-25T09:15:00Z", // 45m -> breached
        slaTargetMinutes: 30,
        messages: [],
        updatedAt: "2026-12-25T09:15:00Z",
      },
    ];

    const leads: LeadRecord[] = [
      {
        id: "lead-linked",
        name: "Nguyễn A",
        phone: "0901111111",
        email: "",
        topic: "Hỏi mã HS",
        message: "Đã liên kết",
        status: "contacted",
        source: "inbox-facebook",
        createdAt: "2026-12-25T09:05:00Z",
      },
      {
        id: "lead-web-1",
        name: "Lê C",
        phone: "0902222222",
        email: "lec@company.vn",
        topic: "Kiểm tra sau thông quan",
        message: "Cần hỗ trợ hồ sơ.",
        status: "new",
        source: "web",
        createdAt: "2026-12-25T09:50:00Z",
      },
    ];

    const merged = mergeLeadsIntoInboxThreads(existingThreads, leads);
    expect(merged.some((t) => t.id === "lead-thread-lead-linked")).toBe(false);
    expect(merged.some((t) => t.id === "lead-thread-lead-web-1")).toBe(true);

    const hubItems: ChannelHubItem[] = [
      {
        id: "hub-fb-1",
        weekCode: "2026-W52",
        channelId: "facebook",
        title: "Bài FB",
        format: "Post",
        pillarOrCm: "TN",
        sourceRef: "",
        contentPreview: "",
        scheduledPublishAt: "2026-12-25T08:00:00Z",
        gate1Status: "approved",
        gate1Note: "",
        gate2Status: "approved",
        gate2Note: "",
        publishedUrl: "https://www.facebook.com/Th.xuatnhapkhau/posts/1",
        createdByRole: "admin",
        updatedAt: "2026-12-25T08:00:00Z",
      },
    ];

    const summaries = computeChannelResultSummaries({
      threads: merged,
      hubItems,
      kpiTargets: DEFAULT_KPI_TARGETS,
      leads,
      weekCode: "2026-W52",
      nowMs,
    });

    expect(summaries).toHaveLength(4);
    const fb = summaries.find((s) => s.channel === "facebook")!;
    const zalo = summaries.find((s) => s.channel === "zalo")!;
    const web = summaries.find((s) => s.channel === "website")!;

    expect(fb).toMatchObject({
      publishedCount: 1,
      totalThreads: 1,
      slaCompliantRate: 100,
      avgResponseMinutes: 10,
      leadsConverted: 1,
    });
    expect(zalo).toMatchObject({
      totalThreads: 1,
      openThreads: 1,
      slaBreachedCount: 1,
      slaCompliantRate: 0,
    });
    expect(web).toMatchObject({
      totalThreads: 1,
      leadsConverted: 1,
    });
  });
});

describe("2. Loopback Zalo Bridge SSRF guard (validateLoopbackZaloBridgeUrl)", () => {
  it("accepts loopback URLs and rejects external hosts, credentials, unsafe schemes, and Vercel", () => {
    delete process.env.VERCEL;

    expect(validateLoopbackZaloBridgeUrl("http://127.0.0.1:8098/reply")?.hostname).toBe(
      "127.0.0.1"
    );
    expect(validateLoopbackZaloBridgeUrl("http://localhost:3099/zalo")?.hostname).toBe(
      "localhost"
    );
    expect(validateLoopbackZaloBridgeUrl("http://[::1]:5000/send")?.hostname).toBe(
      "[::1]"
    );

    expect(validateLoopbackZaloBridgeUrl("https://evil.com/reply")).toBeNull();
    expect(validateLoopbackZaloBridgeUrl("http://169.254.169.254/latest")).toBeNull();
    expect(
      validateLoopbackZaloBridgeUrl("http://user:pass@127.0.0.1:8098/reply")
    ).toBeNull();
    expect(validateLoopbackZaloBridgeUrl("file:///etc/passwd")).toBeNull();
    expect(validateLoopbackZaloBridgeUrl("javascript:alert(1)")).toBeNull();

    process.env.VERCEL = "1";
    expect(validateLoopbackZaloBridgeUrl("http://127.0.0.1:8098/reply")).toBeNull();
  });
});

describe("3. Inbox API routes, lazy materialization & RBAC", () => {
  it("supports GET/POST/PATCH for assistant & admin, validates channelUrl, lazily materializes lead threads, and enforces admin-only DELETE", async () => {
    getCollectionMap("leads").set("lead-site-1", {
      id: "lead-site-1",
      name: "Phạm D",
      phone: "0903333444",
      email: "phamd@corp.vn",
      topic: "Tư vấn thuế xuất khẩu",
      message: "Hỏi thủ tục hoàn thuế.",
      status: "new",
      source: "web",
      createdAt: new Date(Date.now() - 5 * 60000).toISOString(),
    });

    activeRole = "assistant";

    const getRes = await inboxGet();
    expect(getRes.status).toBe(200);
    const getBody = await getRes.json();
    expect(getBody.summaries).toHaveLength(4);
    expect(
      getBody.threads.some((t: { id: string }) => t.id === "lead-thread-lead-site-1")
    ).toBe(true);

    // POST rejects unsafe channelUrl
    const badPostRes = await inboxPost(
      jsonReq("http://localhost:3015/api/admin/inbox", "POST", {
        channel: "facebook",
        customerName: "Khách FB",
        customerContact: "fb/khach",
        subject: "Hỏi C/O",
        message: "Cần hỗ trợ",
        channelUrl: "http://facebook.com/post",
      })
    );
    expect(badPostRes.status).toBe(400);

    const jsPostRes = await inboxPost(
      jsonReq("http://localhost:3015/api/admin/inbox", "POST", {
        channel: "facebook",
        customerName: "Khách FB",
        customerContact: "fb/khach",
        subject: "Hỏi C/O",
        message: "Cần hỗ trợ",
        channelUrl: "javascript:alert(1)",
      })
    );
    expect(jsPostRes.status).toBe(400);

    // POST valid interaction
    const okPostRes = await inboxPost(
      jsonReq("http://localhost:3015/api/admin/inbox", "POST", {
        channel: "facebook",
        customerName: "Khách FB",
        customerContact: "fb/khach",
        subject: "Hỏi C/O",
        message: "Cần hỗ trợ",
        channelUrl: "https://www.facebook.com/Th.xuatnhapkhau/posts/111",
      })
    );
    expect(okPostRes.status).toBe(200);
    const createdThreadId = (await okPostRes.json()).thread.id;

    // PATCH lazily materializes lead-thread-lead-site-1 into omnichannel_threads
    const patchLeadThreadRes = await inboxPatch(
      jsonReq("http://localhost:3015/api/admin/inbox", "PATCH", {
        threadId: "lead-thread-lead-site-1",
        status: "in_progress",
        assignee: "admin",
        internalNote: "Chuyển chị Thúy rà soát thuế.",
      })
    );
    expect(patchLeadThreadRes.status).toBe(200);
    const materialized = getCollectionMap("omnichannel_threads").get(
      "lead-thread-lead-site-1"
    )!;
    expect(materialized).toBeDefined();
    expect(materialized.linkedLeadId).toBe("lead-site-1");
    expect(materialized.status).toBe("in_progress");
    expect(materialized.assignee).toBe("admin");
    expect(
      getCollectionMap("leads").get("lead-site-1")?.status
    ).toBe("contacted");

    // DELETE blocked (403) for assistant, allowed (200) for admin
    const delAstRes = await inboxDelete(
      jsonReq("http://localhost:3015/api/admin/inbox", "DELETE", {
        threadId: createdThreadId,
      })
    );
    expect(delAstRes.status).toBe(403);

    activeRole = "admin";
    const delAdmRes = await inboxDelete(
      jsonReq("http://localhost:3015/api/admin/inbox", "DELETE", {
        threadId: createdThreadId,
      })
    );
    expect(delAdmRes.status).toBe(200);
    expect(getCollectionMap("omnichannel_threads").has(createdThreadId)).toBe(false);
  });
});

describe("4. Omnichannel reply flows (/api/admin/inbox/reply)", () => {
  it("handles Website (Resend email_sent vs website_lead), lazy materialization, and sets firstRespondedAt", async () => {
    activeRole = "assistant";
    getCollectionMap("leads").set("lead-web-reply", {
      id: "lead-web-reply",
      name: "Khách Web",
      phone: "0905556666",
      email: "khach@example.vn",
      topic: "Rà soát HS",
      message: "Nhờ kiểm tra mã HS.",
      status: "new",
      source: "web",
      createdAt: "2026-12-25T09:00:00Z",
    });

    // Without RESEND_API_KEY -> website_lead + lazy materialization
    delete process.env.RESEND_API_KEY;
    delete process.env.RESEND_FROM_EMAIL;
    const resLocal = await inboxReplyPost(
      jsonReq("http://localhost:3015/api/admin/inbox/reply", "POST", {
        threadId: "lead-thread-lead-web-reply",
        text: "Đã ghi nhận yêu cầu, chị Thúy sẽ liên hệ ngay.",
        mode: "send",
      })
    );
    expect(resLocal.status).toBe(200);
    const bodyLocal = await resLocal.json();
    expect(bodyLocal.deliveryMode).toBe("website_lead");
    expect(bodyLocal.thread.firstRespondedAt).toBeTruthy();
    expect(bodyLocal.thread.lastOutboundAt).toBeTruthy();
    expect(
      getCollectionMap("omnichannel_threads").has("lead-thread-lead-web-reply")
    ).toBe(true);

    // With RESEND_API_KEY -> calls Resend & records email_sent
    process.env.RESEND_API_KEY = "re_test_123";
    process.env.RESEND_FROM_EMAIL = "no-reply@thuystalk.vn";
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Response(JSON.stringify({ id: "em-1" }), { status: 200 })
    );
    vi.stubGlobal("fetch", fetchMock);

    const resEmail = await inboxReplyPost(
      jsonReq("http://localhost:3015/api/admin/inbox/reply", "POST", {
        threadId: "lead-thread-lead-web-reply",
        text: "Gửi anh/chị bảng đối soát chi tiết qua email.",
        mode: "send",
      })
    );
    expect(resEmail.status).toBe(200);
    expect((await resEmail.json()).deliveryMode).toBe("email_sent");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.resend.com/emails");
  });

  it("handles Zalo reply (manual_logged, 503 missing/invalid URL, 502 upstream error, and 200 loopback bridge with redirect:error)", async () => {
    activeRole = "assistant";
    getCollectionMap("omnichannel_threads").set("thr-zalo-reply", {
      id: "thr-zalo-reply",
      channel: "zalo",
      customerName: "Khách Zalo",
      customerContact: "0907778888",
      subject: "Hỏi lịch tàu",
      channelUrl: "https://zalo.me/84767648862",
      status: "new",
      assignee: "assistant",
      lastInboundAt: "2026-12-25T09:50:00Z",
      slaTargetMinutes: 30,
      messages: [],
      updatedAt: "2026-12-25T09:50:00Z",
    });

    // log_manual -> 200 manual_logged
    const manualRes = await inboxReplyPost(
      jsonReq("http://localhost:3015/api/admin/inbox/reply", "POST", {
        threadId: "thr-zalo-reply",
        text: "Đã trả lời trực tiếp trên Zalo điện thoại.",
        mode: "log_manual",
      })
    );
    expect(manualRes.status).toBe(200);
    expect((await manualRes.json()).deliveryMode).toBe("manual_logged");

    // mode: send without LOCAL_ZALO_BRIDGE_URL -> 503
    delete process.env.LOCAL_ZALO_BRIDGE_URL;
    const missingBridgeRes = await inboxReplyPost(
      jsonReq("http://localhost:3015/api/admin/inbox/reply", "POST", {
        threadId: "thr-zalo-reply",
        text: "Xin chào",
        mode: "send",
      })
    );
    expect(missingBridgeRes.status).toBe(503);

    // mode: send with non-loopback URL -> 503
    process.env.LOCAL_ZALO_BRIDGE_URL = "https://evil.example/zalo";
    const ssrfBridgeRes = await inboxReplyPost(
      jsonReq("http://localhost:3015/api/admin/inbox/reply", "POST", {
        threadId: "thr-zalo-reply",
        text: "Xin chào",
        mode: "send",
      })
    );
    expect(ssrfBridgeRes.status).toBe(503);

    // mode: send with loopback URL returning HTTP 500 -> 502
    process.env.LOCAL_ZALO_BRIDGE_URL = "http://127.0.0.1:8098/reply";
    process.env.LOCAL_ZALO_BRIDGE_SECRET = "local-secret-xyz";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("upstream error", { status: 500 }))
    );
    const badUpstreamRes = await inboxReplyPost(
      jsonReq("http://localhost:3015/api/admin/inbox/reply", "POST", {
        threadId: "thr-zalo-reply",
        text: "Xin chào",
        mode: "send",
      })
    );
    expect(badUpstreamRes.status).toBe(502);

    // mode: send with loopback URL returning HTTP 200 -> 200 zalo_bridge_sent + redirect: "error" + secret header
    const okFetch = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Response(JSON.stringify({ ok: true }), { status: 200 })
    );
    vi.stubGlobal("fetch", okFetch);
    const okZaloRes = await inboxReplyPost(
      jsonReq("http://localhost:3015/api/admin/inbox/reply", "POST", {
        threadId: "thr-zalo-reply",
        text: "Chào anh/chị, ThuysTalk xin gửi thông tin.",
        mode: "send",
      })
    );
    expect(okZaloRes.status).toBe(200);
    expect((await okZaloRes.json()).deliveryMode).toBe("zalo_bridge_sent");
    expect(okFetch).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = okFetch.mock.calls[0]!;
    expect(calledUrl).toBe("http://127.0.0.1:8098/reply");
    expect(calledInit?.redirect).toBe("error");
    expect(
      (calledInit?.headers as Record<string, string>)?.["X-Local-Bridge-Secret"]
    ).toBe("local-secret-xyz");
  });

  it("handles Facebook and YouTube replies with manual_logged + safe openUrl", async () => {
    activeRole = "assistant";
    getCollectionMap("omnichannel_threads").set("thr-yt-reply", {
      id: "thr-yt-reply",
      channel: "youtube",
      customerName: "Khách YT",
      customerContact: "@khachyt",
      subject: "Bình luận video DPP",
      channelUrl: "https://www.youtube.com/watch?v=89D3QY2Cjs8",
      status: "new",
      assignee: "assistant",
      lastInboundAt: "2026-12-25T09:40:00Z",
      slaTargetMinutes: 30,
      messages: [],
      updatedAt: "2026-12-25T09:40:00Z",
    });

    const ytRes = await inboxReplyPost(
      jsonReq("http://localhost:3015/api/admin/inbox/reply", "POST", {
        threadId: "thr-yt-reply",
        text: "Cảm ơn bạn đã quan tâm, xem thêm link hướng dẫn tại website ThuysTalk.",
      })
    );
    expect(ytRes.status).toBe(200);
    const ytBody = await ytRes.json();
    expect(ytBody.deliveryMode).toBe("manual_logged");
    expect(ytBody.openUrl).toBe("https://www.youtube.com/watch?v=89D3QY2Cjs8");
  });
});

describe("5. Convert-to-Lead idempotency (/api/admin/inbox/convert-lead)", () => {
  it("converts an unlinked FB/YT/Zalo thread once and returns alreadyLinked:true on repeat without duplicate leads", async () => {
    activeRole = "assistant";
    getCollectionMap("omnichannel_threads").set("thr-conv-1", {
      id: "thr-conv-1",
      channel: "facebook",
      customerName: "Doanh nghiệp Minh Anh",
      customerContact: "0908889999",
      customerEmail: "minhanh@export.vn",
      subject: "Cần tư vấn C/O form D",
      channelUrl: "https://www.facebook.com/Th.xuatnhapkhau/posts/333",
      status: "in_progress",
      assignee: "assistant",
      lastInboundAt: "2026-12-25T09:30:00Z",
      slaTargetMinutes: 30,
      messages: [
        {
          id: "m1",
          direction: "inbound",
          senderName: "Doanh nghiệp Minh Anh",
          senderRole: "customer",
          text: "Bên mình cần rà soát tiêu chí RVC trên form D.",
          createdAt: "2026-12-25T09:30:00Z",
          deliveryMode: "manual_logged",
        },
      ],
      updatedAt: "2026-12-25T09:30:00Z",
    });

    const firstRes = await convertLeadPost(
      jsonReq("http://localhost:3015/api/admin/inbox/convert-lead", "POST", {
        threadId: "thr-conv-1",
      })
    );
    expect(firstRes.status).toBe(200);
    const firstBody = await firstRes.json();
    expect(firstBody.alreadyLinked).toBe(false);
    expect(firstBody.leadId).toMatch(/^lead-/);
    expect(getCollectionMap("leads").size).toBe(1);
    expect(
      getCollectionMap("omnichannel_threads").get("thr-conv-1")?.linkedLeadId
    ).toBe(firstBody.leadId);

    const secondRes = await convertLeadPost(
      jsonReq("http://localhost:3015/api/admin/inbox/convert-lead", "POST", {
        threadId: "thr-conv-1",
      })
    );
    expect(secondRes.status).toBe(200);
    const secondBody = await secondRes.json();
    expect(secondBody).toEqual({
      ok: true,
      leadId: firstBody.leadId,
      alreadyLinked: true,
    });
    expect(getCollectionMap("leads").size).toBe(1);
  });

  it("materializes synthetic lead-thread-* and returns alreadyLinked:true with existing leadId", async () => {
    activeRole = "assistant";
    getCollectionMap("leads").set("lead-existing-77", {
      id: "lead-existing-77",
      name: "Khách đã có Lead",
      phone: "0901231234",
      email: "",
      topic: "Kiểm tra sau thông quan",
      message: "Cần hỗ trợ gấp.",
      status: "new",
      source: "web",
      createdAt: "2026-12-25T09:45:00Z",
    });

    const res = await convertLeadPost(
      jsonReq("http://localhost:3015/api/admin/inbox/convert-lead", "POST", {
        threadId: "lead-thread-lead-existing-77",
      })
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      leadId: "lead-existing-77",
      alreadyLinked: true,
    });
    expect(getCollectionMap("leads").size).toBe(1);
    expect(
      getCollectionMap("omnichannel_threads").has("lead-thread-lead-existing-77")
    ).toBe(true);
  });
});
