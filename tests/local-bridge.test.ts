import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ExcelJS from "exceljs";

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

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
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
  getLocalBridgeRoots,
  isLocalBridgeEnabled,
  resolveSafeLocalPath,
} from "@/lib/localBridge/security";
import {
  cellToString,
  mapPillarToArticle,
  mapPillarToVideoCm,
  markdownToCleanPublicHtml,
  normalizeCalendarPlatform,
  scanLocalAiOutputs,
} from "@/lib/localBridge/scanners";
import { getPublishQueue } from "@/lib/content/repository";
import {
  GET as localBridgeGet,
  POST as localBridgePost,
} from "@/app/api/admin/local-bridge/route";
import {
  GET as publishQueueGet,
  PATCH as publishQueuePatch,
} from "@/app/api/admin/publish-queue/route";

const ORIG_ENV = { ...process.env };

function makeLocalRequest(
  url: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: unknown;
  } = {}
): NextRequest {
  const headers: Record<string, string> = {
    host: "localhost:3015",
    origin: "http://localhost:3015",
    ...(options.headers || {}),
  };
  if (options.body !== undefined) {
    headers["content-type"] = "application/json";
  }
  return new NextRequest(url, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

beforeEach(() => {
  mockCollections.clear();
  activeRole = null;
});

afterEach(() => {
  process.env = { ...ORIG_ENV };
  vi.clearAllMocks();
});

describe("1. Local execution & spoof defense (isLocalBridgeEnabled)", () => {
  it("allows localhost, 127.0.0.1, and [::1] in non-production and in production when ENABLE_LOCAL_BRIDGE=true", () => {
    delete process.env.VERCEL;
    vi.stubEnv("NODE_ENV", "development");

    expect(
      isLocalBridgeEnabled(
        makeLocalRequest("http://localhost:3015/api/admin/local-bridge", {
          headers: { host: "localhost:3015" },
        })
      )
    ).toBe(true);

    expect(
      isLocalBridgeEnabled(
        makeLocalRequest("http://127.0.0.1:3015/api/admin/local-bridge", {
          headers: { host: "127.0.0.1:3015" },
        })
      )
    ).toBe(true);

    expect(
      isLocalBridgeEnabled(
        makeLocalRequest("http://[::1]:3015/api/admin/local-bridge", {
          headers: { host: "[::1]:3015" },
        })
      )
    ).toBe(true);

    vi.stubEnv("NODE_ENV", "production");
    delete process.env.ENABLE_LOCAL_BRIDGE;
    expect(
      isLocalBridgeEnabled(
        makeLocalRequest("http://localhost:3015/api/admin/local-bridge")
      )
    ).toBe(false);

    process.env.ENABLE_LOCAL_BRIDGE = "true";
    expect(
      isLocalBridgeEnabled(
        makeLocalRequest("http://localhost:3015/api/admin/local-bridge")
      )
    ).toBe(true);

    vi.unstubAllEnvs();
  });

  it("rejects Vercel, x-vercel-id, spoofed x-forwarded-host, and non-loopback Host with false / HTTP 403", async () => {
    vi.stubEnv("NODE_ENV", "development");
    activeRole = "admin";

    // x-vercel-id header
    const vercelReq = makeLocalRequest("http://localhost:3015/api/admin/local-bridge", {
      headers: { host: "localhost:3015", "x-vercel-id": "iad1::abc" },
    });
    expect(isLocalBridgeEnabled(vercelReq)).toBe(false);
    expect((await localBridgeGet(vercelReq)).status).toBe(403);

    // Non-loopback x-forwarded-host
    const xfhReq = makeLocalRequest("http://localhost:3015/api/admin/local-bridge", {
      headers: { host: "localhost:3015", "x-forwarded-host": "evil.com" },
    });
    expect(isLocalBridgeEnabled(xfhReq)).toBe(false);
    expect((await localBridgeGet(xfhReq)).status).toBe(403);

    // Non-loopback Host header
    const hostSpoofReq = makeLocalRequest(
      "http://localhost:3015/api/admin/local-bridge",
      {
        headers: { host: "thuystalk.vn" },
      }
    );
    expect(isLocalBridgeEnabled(hostSpoofReq)).toBe(false);
    expect((await localBridgeGet(hostSpoofReq)).status).toBe(403);

    // VERCEL=1 even with ENABLE_LOCAL_BRIDGE=true
    process.env.VERCEL = "1";
    process.env.ENABLE_LOCAL_BRIDGE = "true";
    expect(
      isLocalBridgeEnabled(
        makeLocalRequest("http://localhost:3015/api/admin/local-bridge")
      )
    ).toBe(false);

    vi.unstubAllEnvs();
  });
});

describe("2. Leaf-only path containment (resolveSafeLocalPath)", () => {
  it("rejects traversal, null bytes, UNC, drive colons, symlink/junction escapes, and blocks parent workspace files (.env.local, scripts/)", async () => {
    const roots = getLocalBridgeRoots();

    await expect(
      resolveSafeLocalPath(roots.reportsDir, "../thuystalk-next/.env.local")
    ).rejects.toThrow("UNSAFE_LOCAL_PATH");
    await expect(
      resolveSafeLocalPath(roots.productionOrdersDir, "../../thuystalk-next/.env.local")
    ).rejects.toThrow("UNSAFE_LOCAL_PATH");
    await expect(
      resolveSafeLocalPath(roots.reportsDir, "../scripts/scan_fb_groups_daily.py")
    ).rejects.toThrow("UNSAFE_LOCAL_PATH");
    await expect(
      resolveSafeLocalPath(roots.reportsDir, "plan1/Weekly_Content_Calendar.xlsx\0.txt")
    ).rejects.toThrow("UNSAFE_LOCAL_PATH");
    await expect(
      resolveSafeLocalPath(roots.reportsDir, "\\\\attacker\\share\\file.xlsx")
    ).rejects.toThrow("UNSAFE_LOCAL_PATH");
    await expect(
      resolveSafeLocalPath(roots.reportsDir, "C:\\Windows\\System32\\drivers\\etc\\hosts")
    ).rejects.toThrow("UNSAFE_LOCAL_PATH");

    // Verify valid leaf file resolves cleanly
    const validPath = await resolveSafeLocalPath(
      roots.reportsDir,
      "plan1/Weekly_Content_Calendar.xlsx"
    );
    expect(validPath.toLowerCase()).toContain("weekly_content_calendar.xlsx");

    // Symlink / junction escape test inside temp dir
    const tmpBase = await fs.mkdtemp(path.join(os.tmpdir(), "tt-bridge-escape-"));
    try {
      const safeRoot = path.join(tmpBase, "safe_root");
      const outsideDir = path.join(tmpBase, "outside");
      await fs.mkdir(safeRoot, { recursive: true });
      await fs.mkdir(outsideDir, { recursive: true });
      await fs.writeFile(path.join(outsideDir, "secret.txt"), "top-secret");

      const junctionPath = path.join(safeRoot, "escape-link");
      await fs.symlink(
        outsideDir,
        junctionPath,
        process.platform === "win32" ? "junction" : "dir"
      );

      await expect(
        resolveSafeLocalPath(safeRoot, "escape-link/secret.txt")
      ).rejects.toThrow("UNSAFE_LOCAL_PATH");
    } finally {
      await fs.rm(tmpBase, { recursive: true, force: true });
    }
  });
});

describe("3. cellToString(), platform/pillar mapping & markdownToCleanPublicHtml()", () => {
  it("extracts strings from ExcelJS richText, hyperlink, formula result, and Date without [object Object]", () => {
    expect(
      cellToString({
        richText: [{ text: "Kiểm tra " }, { text: "sau thông quan" }],
      })
    ).toBe("Kiểm tra sau thông quan");
    expect(
      cellToString({
        text: "DRAFT-FB-W33.md",
        hyperlink: "file:///d:/AI%20AGENT/draft.md",
      })
    ).toBe("DRAFT-FB-W33.md");
    expect(cellToString({ formula: "A1+B1", result: 42 })).toBe("42");
    expect(cellToString(new Date("2026-12-25T00:00:00Z"))).toBe("2026-12-25");
    expect(cellToString({ unknownObject: true })).not.toContain("[object Object]");
  });

  it("maps FF, LinkedIn, and TikTok/Shorts deterministically and sanitizes markdown HTML", () => {
    expect(mapPillarToArticle("FF", "Câu chuyện container 1956")).toBe("CS");
    expect(mapPillarToArticle("FF", "Hướng dẫn học thực chiến kiểm tra chứng từ")).toBe(
      "HT"
    );
    expect(mapPillarToVideoCm("FF")).toBe("CM3");
    expect(normalizeCalendarPlatform("LinkedIn")).toEqual({
      channel: "website",
      repurposeTag: "LinkedIn",
    });
    expect(normalizeCalendarPlatform("TikTok / Shorts")).toEqual({
      channel: "youtube",
      repurposeTag: "Shorts",
    });

    const dirtyMd = [
      "#[BẢN THẢO NỘI BỘ]",
      "**Mã sản xuất:** PO-2026-W52-01",
      "**Trạng thái kiểm duyệt:** PASSED — AGENT 08",
      "## Nội dung chính",
      "Công cụ AI Agent giúp đối soát chứng từ <script>alert(1)</script>.",
      "AI có thể có sai sót, hãy liên hệ với Thúy 0767.648.862 để được tư vấn cụ thể.",
      "## Báo cáo Thẩm định SSoT",
      "Ghi chú nội bộ không được lên web.",
      "## Bình luận đầu tiên",
      "Comment nội bộ.",
    ].join("\n");

    const cleanHtml = markdownToCleanPublicHtml(dirtyMd);
    expect(cleanHtml).not.toContain("<script");
    expect(cleanHtml).not.toContain("PO-2026-W52-01");
    expect(cleanHtml).not.toContain("Ghi chú nội bộ không được lên web");
    expect(cleanHtml).not.toContain("Comment nội bộ");
    expect(cleanHtml).not.toContain("AI Agent");
    expect(cleanHtml).toContain("AI có thể có sai sót");
    expect(cleanHtml).toContain("Nội dung chính");
  });
});

describe("4. Real workspace scan & OneDrive cloud_placeholder resilience", () => {
  it("scans real local AI workspace sources cleanly, supports pagination/preview, and survives cloud_placeholder Excel errors", async () => {
    const page1 = await scanLocalAiOutputs({ page: 1, limit: 10 });
    expect(page1.available).toBe(true);
    expect(page1.total).toBeGreaterThan(0);
    expect(page1.items.length).toBeGreaterThan(0);
    expect(page1.items.length).toBeLessThanOrEqual(10);

    const sourceKeys = page1.sources.map((s) => s.key);
    expect(sourceKeys).toContain("weekly_calendar");
    expect(sourceKeys).toContain("production_orders");
    expect(sourceKeys).toContain("daily_notes");
    expect(sourceKeys).toContain("branding_media");
    expect(sourceKeys).toContain("youtube_series_excel");

    const wcStatus = page1.sources.find((s) => s.key === "weekly_calendar")!;
    expect(wcStatus.availability).toBe("local");
    expect(wcStatus.itemCount).toBeGreaterThan(0);

    const ytSeriesStatus = page1.sources.find((s) => s.key === "youtube_series_excel")!;
    expect(["local", "cloud_placeholder", "missing"]).toContain(
      ytSeriesStatus.availability
    );

    // List mode omits fullContentMarkdown to stay lightweight; ?itemId= preview fetches it
    expect("fullContentMarkdown" in page1.items[0]).toBe(false);

    activeRole = "assistant";
    const previewRes = await localBridgeGet(
      makeLocalRequest(
        `http://localhost:3015/api/admin/local-bridge?itemId=${encodeURIComponent(page1.items[0].id)}`
      )
    );
    expect(previewRes.status).toBe(200);
    const previewBody = await previewRes.json();
    expect(previewBody.item.id).toBe(page1.items[0].id);
    expect(typeof previewBody.item.fullContentMarkdown).toBe("string");

    // Explicit simulated cloud_placeholder error inside ExcelJS readFile -> graceful fallback
    const tmpBranding = await fs.mkdtemp(path.join(os.tmpdir(), "tt-cloud-sim-"));
    try {
      await fs.writeFile(
        path.join(tmpBranding, "Ke_Hoach_Phat_Song_YouTube_Series.xlsx"),
        "not-a-valid-zip-cloud-stub"
      );
      process.env.LOCAL_BRANDING_ONEDRIVE_ROOT = tmpBranding;
      const cloudRes = await scanLocalAiOutputs({ page: 1, limit: 5 });
      const simStatus = cloudRes.sources.find((s) => s.key === "youtube_series_excel")!;
      expect(simStatus.availability).toBe("cloud_placeholder");
    } finally {
      await fs.rm(tmpBranding, { recursive: true, force: true });
    }
  });
});

describe("5. RBAC, Approve -> Publish Queue -> Website Sync & Assistant URL paste-back", () => {
  it("enforces RBAC on local-bridge & publish-queue and keeps OS paths out of public Website docs", async () => {
    // Prepare isolated fast fixture workspace so test runs deterministically
    const tmpWs = await fs.mkdtemp(path.join(os.tmpdir(), "tt-bridge-ws-"));
    try {
      const reportsDir = path.join(tmpWs, "reports");
      const poDir = path.join(tmpWs, "scratch", "production_orders");
      const draftsDir = path.join(tmpWs, "scratch", "drafts_pending");
      const dailyNotesFile = path.join(tmpWs, "scratch", "daily_notes.md");
      const brandingDir = path.join(tmpWs, "BRANDING");

      await fs.mkdir(path.join(reportsDir, "plan1", "facebook"), { recursive: true });
      await fs.mkdir(poDir, { recursive: true });
      await fs.mkdir(draftsDir, { recursive: true });
      await fs.mkdir(path.join(brandingDir, "Video_Clean"), { recursive: true });

      const wb = new ExcelJS.Workbook();
      const wc = wb.addWorksheet("Weekly Calendar");
      wc.getRow(4).values = [
        "STT",
        "Tuần / Ngày đăng",
        "Nền tảng",
        "Chuyên mục",
        "Storytelling",
        "Định dạng",
        "Option A",
      ];
      wc.getRow(5).values = [
        1,
        "[W52] Thứ Sáu (25/12/2026)",
        "Facebook",
        "FF",
        "Hook số liệu",
        "Bài phân tích",
        "Kiểm tra chứng từ xuất nhập khẩu cuối năm",
      ];
      await wb.xlsx.writeFile(path.join(reportsDir, "plan1", "Weekly_Content_Calendar.xlsx"));

      await fs.writeFile(
        path.join(poDir, "DRAFT-FB-W52-01.md"),
        [
          "**Mã sản xuất:** PO-2026-W52-99",
          "**Content Pillar:** CS",
          "# Kinh nghiệm đối soát C/O form E trước thông quan",
          "",
          "## Nội dung Bài viết",
          "Doanh nghiệp cần rà soát kỹ tiêu chí xuất xứ và mô tả hàng hóa trên C/O form E.",
        ].join("\n"),
        "utf8"
      );
      await fs.writeFile(dailyNotesFile, "## Ngày 25/12/2026\n", "utf8");
      await fs.writeFile(
        path.join(brandingDir, "Video_Clean", "PO-2026-W52-99_Clean.mp4"),
        "dummy-mp4-bytes"
      );

      process.env.LOCAL_AI_REPORTS_DIR = reportsDir;
      process.env.LOCAL_AI_PO_DIR = poDir;
      process.env.LOCAL_AI_DRAFTS_DIR = draftsDir;
      process.env.LOCAL_AI_DAILY_NOTES_FILE = dailyNotesFile;
      process.env.LOCAL_BRANDING_ONEDRIVE_ROOT = brandingDir;

      // Assistant: GET 200, POST 403
      activeRole = "assistant";
      const listRes = await localBridgeGet(
        makeLocalRequest("http://localhost:3015/api/admin/local-bridge?page=1&limit=20")
      );
      expect(listRes.status).toBe(200);
      const listBody = await listRes.json();
      const poItem = listBody.items.find(
        (it: { source: string }) => it.source === "production_order"
      );
      expect(poItem).toBeDefined();

      const assistantApproveRes = await localBridgePost(
        makeLocalRequest("http://localhost:3015/api/admin/local-bridge", {
          method: "POST",
          body: {
            action: "approve_and_queue",
            itemId: poItem.id,
          },
        })
      );
      expect(assistantApproveRes.status).toBe(403);

      // Admin: request_revision works
      activeRole = "admin";
      const revRes = await localBridgePost(
        makeLocalRequest("http://localhost:3015/api/admin/local-bridge", {
          method: "POST",
          body: {
            action: "request_revision",
            itemId: poItem.id,
            revisionNote: "Bổ sung dẫn chiếu Thông tư 38.",
          },
        })
      );
      expect(revRes.status).toBe(200);
      expect(getCollectionMap("ai_bridge_reviews").get(poItem.id)).toMatchObject({
        status: "revision_requested",
        revisionNote: "Bổ sung dẫn chiếu Thông tư 38.",
      });

      // Admin: approve_and_queue writes queue, reviews, hub, and sanitized article WITHOUT OS paths
      const approveRes = await localBridgePost(
        makeLocalRequest("http://localhost:3015/api/admin/local-bridge", {
          method: "POST",
          body: {
            action: "approve_and_queue",
            itemId: poItem.id,
            targetChannels: ["facebook", "website"],
            websiteSyncStatus: "draft",
            localMediaRef: "Video_Clean/PO-2026-W52-99_Clean.mp4",
          },
        })
      );
      expect(approveRes.status).toBe(200);
      const approveBody = await approveRes.json();
      expect(approveBody.queueItem.localMediaRef).toBe(
        "Video_Clean/PO-2026-W52-99_Clean.mp4"
      );
      expect(approveBody.websiteSync).toMatchObject({
        kind: "article",
        publishStatus: "draft",
      });

      const syncedArticle = getCollectionMap("articles").get(
        approveBody.websiteSync.id
      )!;
      expect(syncedArticle).toBeDefined();
      expect(syncedArticle.publishStatus).toBe("draft");
      expect("localMediaRef" in syncedArticle).toBe(false);
      expect("sourceFileRef" in syncedArticle).toBe(false);
      expect(JSON.stringify(syncedArticle)).not.toContain("Video_Clean/");
      expect(JSON.stringify(syncedArticle)).not.toContain("scratch/production_orders");

      expect(getCollectionMap("channel_hub_items").get(`hub-${poItem.id}`)).toMatchObject({
        gate2Status: "approved",
      });

      // Assistant: PATCH /api/admin/publish-queue for facebook (valid https -> 200, unsafe -> 400, website -> 403)
      activeRole = "assistant";
      const badUrlRes = await publishQueuePatch(
        makeLocalRequest("http://localhost:3015/api/admin/publish-queue", {
          method: "PATCH",
          body: {
            id: approveBody.queueItem.id,
            channelId: "facebook",
            publishedUrl: "javascript:alert(1)",
          },
        })
      );
      expect(badUrlRes.status).toBe(400);

      const httpUrlRes = await publishQueuePatch(
        makeLocalRequest("http://localhost:3015/api/admin/publish-queue", {
          method: "PATCH",
          body: {
            id: approveBody.queueItem.id,
            channelId: "facebook",
            publishedUrl: "http://facebook.com/post/123",
          },
        })
      );
      expect(httpUrlRes.status).toBe(400);

      const assistantWebRes = await publishQueuePatch(
        makeLocalRequest("http://localhost:3015/api/admin/publish-queue", {
          method: "PATCH",
          body: {
            id: approveBody.queueItem.id,
            channelId: "website",
            publishedUrl: "https://thuystalk.vn/bai-viet/demo",
          },
        })
      );
      expect(assistantWebRes.status).toBe(403);

      const okFbRes = await publishQueuePatch(
        makeLocalRequest("http://localhost:3015/api/admin/publish-queue", {
          method: "PATCH",
          body: {
            id: approveBody.queueItem.id,
            channelId: "facebook",
            publishedUrl: "https://www.facebook.com/Th.xuatnhapkhau/posts/999",
          },
        })
      );
      expect(okFbRes.status).toBe(200);
      expect((await okFbRes.json()).publishedUrl).toBe(
        "https://www.facebook.com/Th.xuatnhapkhau/posts/999"
      );
    } finally {
      await fs.rm(tmpWs, { recursive: true, force: true });
    }
  });

  it("strips non-HTTPS / javascript: URLs from publishedUrls in getPublishQueue() while preserving valid https:// URLs", async () => {
    getCollectionMap("publish_queue").set("pq-xss-regression", {
      id: "pq-xss-regression",
      sourceItemId: "item-1",
      sourceCode: "PO-2026-W52-77",
      title: "Kiểm tra URL an toàn trong hàng đợi",
      primaryChannel: "facebook",
      targetChannels: ["facebook", "youtube", "website", "zalo"],
      pillarOrCm: "TN",
      copyReadyPostText: "Nội dung đã duyệt.",
      hashtags: [],
      firstComment: "",
      seoKeywords: [],
      visualBrief: "",
      websiteSyncStatus: "draft",
      publishedUrls: {
        facebook: "javascript:alert(1)",
        youtube: "https://www.youtube.com/watch?v=89D3QY2Cjs8",
        website: "http://thuystalk.vn/insecure",
        zalo: "data:text/html,<script>alert(1)</script>",
      },
      approvedByUid: "admin-uid",
      approvedAt: "2026-12-25T05:00:00.000Z",
      updatedAt: "2026-12-25T05:00:00.000Z",
    });

    const items = await getPublishQueue();
    expect(items).toHaveLength(1);
    expect(items[0].publishedUrls).toEqual({
      youtube: "https://www.youtube.com/watch?v=89D3QY2Cjs8",
    });
    expect(items[0].publishedUrls.facebook).toBeUndefined();
    expect(items[0].publishedUrls.website).toBeUndefined();
    expect(items[0].publishedUrls.zalo).toBeUndefined();

    activeRole = "assistant";
    const res = await publishQueueGet();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items[0].publishedUrls).toEqual({
      youtube: "https://www.youtube.com/watch?v=89D3QY2Cjs8",
    });
  });
});
