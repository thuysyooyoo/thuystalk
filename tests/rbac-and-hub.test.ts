import { execFileSync } from "node:child_process";
import path from "node:path";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChannelHubItem } from "@/lib/content/types";
import { SEED_ARTICLES, SEED_VIDEOS } from "@/lib/content/seed";

// --- In-memory Firestore & Session Mocks (no network / no live Firebase) ---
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
    _collection: collectionName,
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
  batch() {
    const ops: Array<() => Promise<void>> = [];
    return {
      set(
        ref: ReturnType<typeof makeDocRef>,
        data: DocRecord,
        options?: { merge?: boolean }
      ) {
        ops.push(() => ref.set(data, options));
      },
      async commit() {
        for (const op of ops) {
          await op();
        }
      },
    };
  },
};

type MockTokenPayload = Record<string, unknown> | null;
let activeDecodedToken: MockTokenPayload = null;
let nextVerifiedIdToken: Record<string, unknown> = {
  uid: "user-1",
  email: "user@example.com",
  email_verified: true,
  role: "assistant",
};

const mockAuth = {
  verifyIdToken: vi.fn(async () => nextVerifiedIdToken),
  createSessionCookie: vi.fn(async () => "mock-session-cookie-value"),
  verifySessionCookie: vi.fn(async () => {
    if (!activeDecodedToken) throw new Error("No session");
    return activeDecodedToken;
  }),
};

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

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
    getAdminAuth: () => mockAuth,
    verifyServerSession: async () => {
      if (!activeDecodedToken) return null;
      const role = actual.resolveCmsRole(activeDecodedToken);
      return {
        uid: String(activeDecodedToken.uid || "mock-uid"),
        email: String(activeDecodedToken.email || ""),
        role,
        isAdmin: role === "admin",
        isAssistant: role === "assistant",
        canAccessAdmin: role === "admin" || role === "assistant",
        emailVerified: activeDecodedToken.email_verified === true,
      };
    },
    requireCmsSession: async (allowedRoles = ["admin", "assistant"]) => {
      if (!activeDecodedToken) {
        return {
          ok: false,
          response: safeApiError(401, "Vui lòng đăng nhập phiên quản trị hợp lệ."),
        };
      }
      const role = actual.resolveCmsRole(activeDecodedToken);
      if (!role) {
        return {
          ok: false,
          response: safeApiError(
            403,
            "Tài khoản chưa được cấp quyền truy cập hệ thống quản trị."
          ),
        };
      }
      if (!allowedRoles.includes(role)) {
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
          uid: String(activeDecodedToken.uid || "mock-uid"),
          email: String(activeDecodedToken.email || ""),
          role,
          isAdmin: role === "admin",
          isAssistant: role === "assistant",
          canAccessAdmin: true,
          emailVerified: true,
        },
      };
    },
  };
});

// Import routes and domain helpers AFTER mocks are registered
import { isAdminClaims, resolveCmsRole } from "@/lib/firebase/admin";
import { getAllContent, isPubliclyVisible } from "@/lib/content/repository";
import {
  computeWeeklyKpiSummaries,
  countPendingApprovals,
  DEFAULT_KPI_TARGETS,
  evaluateGate2LeadTime,
} from "@/lib/content/channelHub";
import { POST as sessionPost } from "@/app/api/auth/session/route";
import { GET as overviewGet } from "@/app/api/admin/overview/route";
import {
  GET as homepageGet,
  POST as homepagePost,
} from "@/app/api/admin/homepage/route";
import {
  DELETE as companyLinksDelete,
  GET as companyLinksGet,
  POST as companyLinksPost,
} from "@/app/api/admin/company-links/route";
import {
  DELETE as contentDelete,
  GET as contentGet,
  POST as contentPost,
} from "@/app/api/admin/content/route";
import {
  DELETE as leadsDelete,
  PATCH as leadsPatch,
  POST as leadsPost,
} from "@/app/api/admin/leads/route";
import { GET as leadsExportGet } from "@/app/api/admin/leads/export/route";
import {
  DELETE as hubDelete,
  GET as hubGet,
  POST as hubPost,
} from "@/app/api/admin/channel-hub/route";

function setSessionAs(role: "admin" | "assistant" | "unverified" | "member" | null) {
  if (role === null) {
    activeDecodedToken = null;
  } else if (role === "admin") {
    activeDecodedToken = {
      uid: "admin-uid",
      email: "thuystalk.official@gmail.com",
      email_verified: true,
      role: "admin",
      admin: true,
    };
  } else if (role === "assistant") {
    activeDecodedToken = {
      uid: "assistant-uid",
      email: "troly@gmail.com",
      email_verified: true,
      role: "assistant",
      admin: false,
    };
  } else if (role === "unverified") {
    activeDecodedToken = {
      uid: "unverified-uid",
      email: "unverified@gmail.com",
      email_verified: false,
      role: "admin",
    };
  } else {
    activeDecodedToken = {
      uid: "member-uid",
      email: "member@gmail.com",
      email_verified: true,
      role: "learner",
    };
  }
}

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

function validHomepagePayload() {
  return {
    careerStartYear: 2017,
    heroEyebrow: "International Trade Advisor",
    heroFullName: "Nguyễn Thị Ngọc Thúy",
    heroRole: "Cố vấn xuất nhập khẩu quốc tế trọn gói A-Z",
    heroBioSuffix: "năm đồng hành cùng doanh nghiệp xuất nhập khẩu tại Việt Nam.",
    headings: {
      expertiseEyebrow: "Dịch vụ",
      expertiseTitle: "Hỗ trợ doanh nghiệp",
      elearningEyebrow: "Tài liệu",
      elearningTitle: "Tài liệu thực tế",
      elearningDesc: "Chọn chuyên đề để xem hướng dẫn chi tiết.",
      videoEyebrow: "Video",
      videoTitle: "Video chia sẻ",
      videoDesc: "Giải thích quy định hải quan dễ hiểu.",
      articlesEyebrow: "Bài viết",
      articlesTitle: "Bài viết pháp lý",
      articlesDesc: "Phân tích công văn và tình huống thực tế.",
      consultEyebrow: "Tư vấn",
      consultTitle: "Kết nối tư vấn",
      consultDesc: "Trực tiếp rà soát mã HS và hồ sơ thông quan.",
      consultFormTitle: "Gửi thông tin tư vấn",
    },
    servicePillars: [
      {
        code: "01",
        tone: "jade",
        title: "Kiểm tra hồ sơ thông quan",
        desc: "Đối soát chứng từ xuất nhập khẩu trọn gói A-Z.",
        tag: "Hồ sơ",
        consultTopic: "Kiểm tra hồ sơ",
      },
    ],
    contact: {
      zaloPhone: "0767.648.862",
      zaloHref: "https://zalo.me/84767648862",
      email: "tthuyn@erktransport.com",
      youtubeChannelUrl: "https://www.youtube.com/@thuystalk",
      facebookUrl: "https://www.facebook.com/Th.xuatnhapkhau",
    },
  };
}

function validArticleBody(overrides: Record<string, unknown> = {}) {
  return {
    kind: "article",
    id: "art-draft-1",
    slug: "bai-nhap-kiem-tra-ho-so-1",
    pillar: "TN",
    titleVi: "Hướng dẫn đối soát chứng từ xuất nhập khẩu",
    excerptVi: "Tóm tắt các bước đối soát chứng từ quan trọng trước khi mở tờ khai.",
    bodyVi: "<h2>Nội dung chính</h2><p>Kiểm tra hóa đơn thương mại và vận đơn.</p>",
    ...overrides,
  };
}

function validVideoBody(overrides: Record<string, unknown> = {}) {
  return {
    kind: "video",
    id: "vid-draft-1",
    slug: "video-nhap-kiem-tra-hs-1",
    cm: "CM2",
    youtubeUrl: "https://www.youtube.com/watch?v=89D3QY2Cjs8",
    titleVi: "Cách kiểm tra mã HS cơ bản cho doanh nghiệp",
    descVi: "Phân tích tình huống phân loại mã HS thực tế khi nhập khẩu.",
    summaryHtmlVi: "<h2>Nội dung chính</h2><p>Áp dụng 6 quy tắc tổng quát GRI.</p>",
    ...overrides,
  };
}

beforeEach(() => {
  mockCollections.clear();
  setSessionAs(null);
  vi.clearAllMocks();
});

describe("1. Role resolution & claims (resolveCmsRole, isAdminClaims, /api/auth/session)", () => {
  it("resolves admin, assistant, legacy admin:true, unverified email, and unknown roles accurately", () => {
    expect(resolveCmsRole({ email_verified: true, role: "admin" })).toBe("admin");
    expect(resolveCmsRole({ email_verified: true, admin: true })).toBe("admin");
    expect(resolveCmsRole({ email_verified: true, role: "assistant" })).toBe("assistant");
    expect(resolveCmsRole({ email_verified: false, role: "admin" })).toBeNull();
    expect(resolveCmsRole({ email_verified: false, admin: true })).toBeNull();
    expect(resolveCmsRole({ email_verified: true, role: "viewer" })).toBeNull();
    expect(resolveCmsRole(null)).toBeNull();

    expect(isAdminClaims({ email_verified: true, role: "admin" })).toBe(true);
    expect(isAdminClaims({ email_verified: true, admin: true })).toBe(true);
    expect(isAdminClaims({ email_verified: true, role: "assistant" })).toBe(false);
    expect(isAdminClaims({ email_verified: false, role: "admin" })).toBe(false);
  });

  it("POST /api/auth/session returns role flags for assistant, admin, and rejects unverified email", async () => {
    nextVerifiedIdToken = {
      uid: "ast-1",
      email: "troly@gmail.com",
      email_verified: true,
      role: "assistant",
    };
    const resAssistant = await sessionPost(
      jsonReq("http://localhost:3015/api/auth/session", "POST", {
        idToken: "x".repeat(32),
      })
    );
    expect(resAssistant.status).toBe(200);
    const bodyAssistant = await resAssistant.json();
    expect(bodyAssistant.user).toMatchObject({
      role: "assistant",
      isAdmin: false,
      isAssistant: true,
      canAccessAdmin: true,
    });

    nextVerifiedIdToken = {
      uid: "usr-unknown",
      email: "guest@gmail.com",
      email_verified: true,
      role: "guest",
    };
    const resGuest = await sessionPost(
      jsonReq("http://localhost:3015/api/auth/session", "POST", {
        idToken: "x".repeat(32),
      })
    );
    expect(resGuest.status).toBe(200);
    const bodyGuest = await resGuest.json();
    expect(bodyGuest.user).toMatchObject({
      role: null,
      canAccessAdmin: false,
    });

    nextVerifiedIdToken = {
      uid: "unv-1",
      email: "unv@gmail.com",
      email_verified: false,
      role: "admin",
    };
    const resUnv = await sessionPost(
      jsonReq("http://localhost:3015/api/auth/session", "POST", {
        idToken: "x".repeat(32),
      })
    );
    expect(resUnv.status).toBe(403);
  });
});

describe("2. Server-side API RBAC (unauthenticated 401, assistant 403/200, admin 200)", () => {
  it("returns 401 when unauthenticated across protected admin routes", async () => {
    setSessionAs(null);
    expect((await overviewGet()).status).toBe(401);
    expect((await homepageGet()).status).toBe(401);
    expect((await companyLinksGet()).status).toBe(401);
    expect(
      (await contentGet(new NextRequest("http://localhost:3015/api/admin/content"))).status
    ).toBe(401);
    expect((await leadsExportGet()).status).toBe(401);
    expect(
      (await hubGet(new NextRequest("http://localhost:3015/api/admin/channel-hub"))).status
    ).toBe(401);
  });

  it("blocks assistant with HTTP 403 on homepage, company-links, courses, content delete, leads delete/export, and admin hub actions", async () => {
    setSessionAs("assistant");

    // Homepage (Tab 2)
    expect((await homepageGet()).status).toBe(403);
    expect(
      (
        await homepagePost(
          jsonReq("http://localhost:3015/api/admin/homepage", "POST", validHomepagePayload())
        )
      ).status
    ).toBe(403);

    // Company links (Tab 7 EUREKA)
    expect((await companyLinksGet()).status).toBe(403);
    expect(
      (
        await companyLinksPost(
          jsonReq("http://localhost:3015/api/admin/company-links", "POST", {
            id: "l1",
            title: "Báo cáo",
            category: "BaoCaoKinhDoanh",
            url: "https://example.com",
          })
        )
      ).status
    ).toBe(403);
    expect(
      (
        await companyLinksDelete(
          jsonReq("http://localhost:3015/api/admin/company-links", "DELETE", { id: "l1" })
        )
      ).status
    ).toBe(403);

    // Courses (Tab 5 Tài liệu) & content delete
    expect(
      (
        await contentGet(
          new NextRequest("http://localhost:3015/api/admin/content?kind=course")
        )
      ).status
    ).toBe(403);
    expect(
      (
        await contentPost(
          jsonReq("http://localhost:3015/api/admin/content", "POST", {
            kind: "course",
            id: "c-new",
            badgeVi: "MIỄN PHÍ",
            metaVi: "Chuyên đề",
            titleVi: "Tài liệu mới",
            descVi: "Mô tả tài liệu mới tối thiểu 10 ký tự.",
            deliverableVi: "Biểu mẫu Excel",
            lessonTitleVi: "Phần 1",
            lessonContentVi: "<p>Nội dung phần 1 đầy đủ.</p>",
            miniTest: [
              {
                q: "Câu hỏi kiểm tra?",
                options: ["A", "B"],
                correctIndex: 0,
                explanation: "Giải thích đáp án A.",
              },
            ],
          })
        )
      ).status
    ).toBe(403);
    expect(
      (
        await contentDelete(
          jsonReq("http://localhost:3015/api/admin/content", "DELETE", {
            kind: "article",
            id: "art-1",
          })
        )
      ).status
    ).toBe(403);

    // Leads delete & CSV export
    expect(
      (
        await leadsDelete(
          jsonReq("http://localhost:3015/api/admin/leads", "DELETE", { id: "lead-1" })
        )
      ).status
    ).toBe(403);
    expect((await leadsExportGet()).status).toBe(403);

    // Channel Hub admin-only actions & DELETE
    await getCollectionMap("channel_hub_items").set("hub-1", {
      id: "hub-1",
      weekCode: "2026-W52",
      channelId: "facebook",
      title: "Bài test cổng duyệt",
      scheduledPublishAt: new Date(Date.now() + 8 * 3600000).toISOString(),
      gate1Status: "pending_gate1",
      gate2Status: "pending_gate2",
      createdByRole: "assistant",
      updatedAt: new Date().toISOString(),
    });

    for (const payload of [
      { action: "approve_gate1", id: "hub-1" },
      { action: "reject_gate1", id: "hub-1", note: "Cần sửa lại lịch" },
      { action: "approve_gate2", id: "hub-1" },
      { action: "request_revision", id: "hub-1", note: "Thiếu căn cứ pháp lý" },
      {
        action: "save_permissions",
        permissions: [
          {
            channelId: "facebook",
            channelName: "Facebook ThuysTalk",
            officialUrl: "https://www.facebook.com/Th.xuatnhapkhau",
            primaryOwner: "Chị Thúy",
            assistantScope: "Soạn nháp",
            authMethod: "Meta Business Suite",
            securityNote: "Không lưu mật khẩu",
          },
        ],
      },
      {
        action: "save_kpi_targets",
        targets: [
          {
            channelId: "facebook",
            label: "Facebook",
            weeklyMin: 4,
            weeklyMax: 5,
            unit: "bài/tuần",
          },
        ],
      },
    ]) {
      const res = await hubPost(
        jsonReq("http://localhost:3015/api/admin/channel-hub", "POST", payload)
      );
      expect(res.status).toBe(403);
    }

    expect(
      (
        await hubDelete(
          jsonReq("http://localhost:3015/api/admin/channel-hub", "DELETE", {
            id: "hub-1",
          })
        )
      ).status
    ).toBe(403);
  });

  it("blocks assistant with HTTP 403 when attempting published/approved/scheduled or overwriting live/seed items", async () => {
    setSessionAs("assistant");

    for (const forbiddenStatus of ["published", "approved", "scheduled"] as const) {
      const extra =
        forbiddenStatus === "scheduled"
          ? { scheduledAt: "2026-12-27T09:00:00+07:00" }
          : {};
      const resArt = await contentPost(
        jsonReq(
          "http://localhost:3015/api/admin/content",
          "POST",
          validArticleBody({ publishStatus: forbiddenStatus, ...extra })
        )
      );
      expect(resArt.status).toBe(403);

      const resVid = await contentPost(
        jsonReq(
          "http://localhost:3015/api/admin/content",
          "POST",
          validVideoBody({ publishStatus: forbiddenStatus, ...extra })
        )
      );
      expect(resVid.status).toBe(403);
    }

    // Legacy Firestore item without publishStatus counts as published -> protected from assistant overwrite
    getCollectionMap("articles").set("legacy-live-art", {
      id: "legacy-live-art",
      slug: "legacy-live-art-slug",
      pillar: "TN",
      title: { vi: "Bài legacy", en: "Legacy" },
      excerpt: { vi: "Mô tả bài legacy", en: "Legacy" },
      body: { vi: "<p>Nội dung</p>", en: "<p>Body</p>" },
    });

    const overwriteLegacyRes = await contentPost(
      jsonReq(
        "http://localhost:3015/api/admin/content",
        "POST",
        validArticleBody({
          id: "legacy-live-art",
          slug: "legacy-live-art-slug",
          publishStatus: "draft",
        })
      )
    );
    expect(overwriteLegacyRes.status).toBe(403);

    // Seed item (without publishStatus) is also live -> protected from assistant overwrite
    const seedArticle = SEED_ARTICLES[0];
    const overwriteSeedRes = await contentPost(
      jsonReq(
        "http://localhost:3015/api/admin/content",
        "POST",
        validArticleBody({
          id: seedArticle.id,
          slug: seedArticle.slug,
          publishStatus: "draft",
        })
      )
    );
    expect(overwriteSeedRes.status).toBe(403);
  });

  it("allows assistant on overview (omitting restricted keys), draft/pending_review content + 409 slug collision, leads create/patch, and hub draft/submit/attach", async () => {
    setSessionAs("assistant");

    // Overview omits companyLinks, courses, homepageConfig
    const ovRes = await overviewGet();
    expect(ovRes.status).toBe(200);
    const ovBody = await ovRes.json();
    expect(ovBody.ok).toBe(true);
    expect(ovBody.role).toBe("assistant");
    expect(ovBody.channelHub).toBeDefined();
    expect(Array.isArray(ovBody.articles)).toBe(true);
    expect(Array.isArray(ovBody.videos)).toBe(true);
    expect(Array.isArray(ovBody.leads)).toBe(true);
    expect("companyLinks" in ovBody).toBe(false);
    expect("courses" in ovBody).toBe(false);
    expect("homepageConfig" in ovBody).toBe(false);

    // Create draft article & pending_review video
    const draftArtRes = await contentPost(
      jsonReq(
        "http://localhost:3015/api/admin/content",
        "POST",
        validArticleBody({ id: "art-ast-1", slug: "slug-tro-ly-1", publishStatus: "draft" })
      )
    );
    expect(draftArtRes.status).toBe(200);
    expect((await draftArtRes.json()).publishStatus).toBe("draft");

    const pendingVidRes = await contentPost(
      jsonReq(
        "http://localhost:3015/api/admin/content",
        "POST",
        validVideoBody({
          id: "vid-ast-1",
          slug: "video-tro-ly-1",
          publishStatus: "pending_review",
        })
      )
    );
    expect(pendingVidRes.status).toBe(200);
    expect((await pendingVidRes.json()).publishStatus).toBe("pending_review");

    // Slug collision with another ID -> 409 Conflict
    const collisionRes = await contentPost(
      jsonReq(
        "http://localhost:3015/api/admin/content",
        "POST",
        validArticleBody({
          id: "art-ast-2",
          slug: "slug-tro-ly-1",
          publishStatus: "draft",
        })
      )
    );
    expect(collisionRes.status).toBe(409);

    // Leads POST & PATCH allowed for assistant
    const leadCreateRes = await leadsPost(
      jsonReq("http://localhost:3015/api/admin/leads", "POST", {
        name: "Công ty ABC",
        phone: "0901234567",
        email: "abc@company.vn",
        topic: "Tư vấn mã HS",
        message: "Cần đối soát mã HS máy nén khí.",
      })
    );
    expect(leadCreateRes.status).toBe(200);
    const createdLead = (await leadCreateRes.json()).lead;
    expect(createdLead.id).toMatch(/^lead-/);

    const leadPatchRes = await leadsPatch(
      jsonReq("http://localhost:3015/api/admin/leads", "PATCH", {
        id: createdLead.id,
        status: "contacted",
      })
    );
    expect(leadPatchRes.status).toBe(200);

    // Channel Hub assistant workflow: upsert_item -> submit_gate1 -> submit_gate2 -> attach_published_url
    const upsertRes = await hubPost(
      jsonReq("http://localhost:3015/api/admin/channel-hub", "POST", {
        action: "upsert_item",
        id: "hub-ast-1",
        weekCode: "2026-W52",
        channelId: "facebook",
        title: "Case study kiểm tra sau thông quan",
        scheduledPublishAt: new Date(Date.now() + 2 * 3600000).toISOString(),
      })
    );
    expect(upsertRes.status).toBe(200);
    expect((await upsertRes.json()).leadTime.isLeadTimeShort).toBe(true);

    expect(
      (
        await hubPost(
          jsonReq("http://localhost:3015/api/admin/channel-hub", "POST", {
            action: "submit_gate1",
            id: "hub-ast-1",
          })
        )
      ).status
    ).toBe(200);

    const g2Res = await hubPost(
      jsonReq("http://localhost:3015/api/admin/channel-hub", "POST", {
        action: "submit_gate2",
        id: "hub-ast-1",
      })
    );
    expect(g2Res.status).toBe(200);
    expect((await g2Res.json()).leadTimeWarning).toBeTruthy();

    const attachRes = await hubPost(
      jsonReq("http://localhost:3015/api/admin/channel-hub", "POST", {
        action: "attach_published_url",
        id: "hub-ast-1",
        publishedUrl: "https://www.facebook.com/Th.xuatnhapkhau/posts/123456",
      })
    );
    expect(attachRes.status).toBe(200);
    expect((await attachRes.json()).item.publishedUrl).toBe(
      "https://www.facebook.com/Th.xuatnhapkhau/posts/123456"
    );
  });

  it("allows admin on CSV export (with csvSafeCell neutralization) and Gate 1 / Gate 2 approvals", async () => {
    getCollectionMap("leads").set("lead-csv-1", {
      id: "lead-csv-1",
      name: "=CMD('calc')",
      phone: "+84901234567",
      email: "lead@example.com",
      topic: "Tư vấn HS",
      message: "Kiểm tra hóa đơn",
      status: "new",
      source: "web",
      createdAt: "2026-12-25T05:00:00.000Z",
    });

    getCollectionMap("channel_hub_items").set("hub-adm-1", {
      id: "hub-adm-1",
      weekCode: "2026-W52",
      channelId: "youtube",
      title: "Video phân tích quy định mới",
      scheduledPublishAt: new Date(Date.now() + 10 * 3600000).toISOString(),
      gate1Status: "pending_gate1",
      gate2Status: "pending_gate2",
      createdByRole: "assistant",
      updatedAt: new Date().toISOString(),
    });

    setSessionAs("admin");

    const exportRes = await leadsExportGet();
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers.get("content-type")).toContain("text/csv");
    const csvText = await exportRes.text();
    expect(csvText).toContain('"\'=CMD(\'calc\')"');
    expect(csvText).toContain('"\'+84901234567"');

    const g1Approve = await hubPost(
      jsonReq("http://localhost:3015/api/admin/channel-hub", "POST", {
        action: "approve_gate1",
        id: "hub-adm-1",
        note: "Chốt lịch thứ 2",
      })
    );
    expect(g1Approve.status).toBe(200);
    expect((await g1Approve.json()).item.gate1Status).toBe("approved");

    const g2Approve = await hubPost(
      jsonReq("http://localhost:3015/api/admin/channel-hub", "POST", {
        action: "approve_gate2",
        id: "hub-adm-1",
        note: "Đạt chuẩn phát sóng",
      })
    );
    expect(g2Approve.status).toBe(200);
    expect((await g2Approve.json()).item.gate2Status).toBe("approved");
  });

  it("rejects credential leak keys (password, matKhau, secret, accessToken, cookie) with HTTP 400", async () => {
    setSessionAs("admin");

    for (const badKey of ["password", "matKhau", "secret", "accessToken", "cookie"]) {
      const res = await hubPost(
        jsonReq("http://localhost:3015/api/admin/channel-hub", "POST", {
          action: "save_permissions",
          permissions: [
            {
              channelId: "facebook",
              channelName: "Facebook ThuysTalk",
              officialUrl: "https://www.facebook.com/Th.xuatnhapkhau",
              primaryOwner: "Chị Thúy",
              assistantScope: "Soạn nháp",
              authMethod: "Meta Business Suite",
              securityNote: "Không lưu mật khẩu",
              [badKey]: "should-be-blocked",
            },
          ],
        })
      );
      expect(res.status).toBe(400);
    }
  });
});

describe("3. Seed preservation & draft filtering (isPubliclyVisible, getAllContent)", () => {
  it("evaluates isPubliclyVisible correctly across statuses and scheduled timestamps", () => {
    const now = Date.parse("2026-12-25T10:00:00Z");
    expect(isPubliclyVisible({}, now)).toBe(true);
    expect(isPubliclyVisible({ publishStatus: "published" }, now)).toBe(true);
    expect(isPubliclyVisible({ publishStatus: "draft" }, now)).toBe(false);
    expect(isPubliclyVisible({ publishStatus: "pending_review" }, now)).toBe(false);
    expect(isPubliclyVisible({ publishStatus: "revision_requested" }, now)).toBe(false);
    expect(isPubliclyVisible({ publishStatus: "approved" }, now)).toBe(false);
    expect(
      isPubliclyVisible(
        { publishStatus: "scheduled", scheduledAt: "2026-12-25T12:00:00Z" },
        now
      )
    ).toBe(false);
    expect(
      isPubliclyVisible(
        { publishStatus: "scheduled", scheduledAt: "2026-12-25T09:00:00Z" },
        now
      )
    ).toBe(true);
    expect(isPubliclyVisible({ publishStatus: "published", deleted: true }, now)).toBe(
      false
    );
  });

  it("preserves SEED_ARTICLES/SEED_VIDEOS when a draft exists in Firestore and filters unpublished items on public reads", async () => {
    getCollectionMap("articles").set("art-draft-only", {
      id: "art-draft-only",
      slug: "bai-nhap-noi-bo",
      pillar: "TN",
      title: { vi: "Bài nháp nội bộ", en: "Draft" },
      excerpt: { vi: "Tóm tắt bài nháp nội bộ.", en: "Excerpt" },
      body: { vi: "<p>Nội dung nháp</p>", en: "<p>Draft</p>" },
      publishStatus: "draft",
    });

    getCollectionMap("videos").set("vid-future-sched", {
      id: "vid-future-sched",
      slug: "video-hen-gio-tuong-lai",
      cm: "CM1",
      youtubeUrl: "https://www.youtube.com/watch?v=89D3QY2Cjs8",
      title: { vi: "Video hẹn giờ tương lai", en: "Future video" },
      desc: { vi: "Mô tả video hẹn giờ.", en: "Desc" },
      summaryHtml: { vi: "<p>Tóm tắt</p>", en: "<p>Summary</p>" },
      publishStatus: "scheduled",
      scheduledAt: "2099-01-01T09:00:00Z",
    });

    // Public read excludes draft and future-scheduled, while keeping all SEED_ARTICLES & SEED_VIDEOS
    const pubContent = await getAllContent();
    expect(pubContent.articles.some((a) => a.id === "art-draft-only")).toBe(false);
    expect(pubContent.videos.some((v) => v.id === "vid-future-sched")).toBe(false);
    for (const seedArt of SEED_ARTICLES) {
      expect(pubContent.articles.some((a) => a.id === seedArt.id)).toBe(true);
    }
    for (const seedVid of SEED_VIDEOS) {
      expect(pubContent.videos.some((v) => v.id === seedVid.id)).toBe(true);
    }

    // Admin/Assistant read includes drafts and future-scheduled, excludes deleted tombstones
    getCollectionMap("articles").set("art-deleted", {
      id: "art-deleted",
      slug: "art-deleted",
      pillar: "TN",
      title: { vi: "Đã xóa", en: "Deleted" },
      excerpt: { vi: "Đã xóa khỏi kho.", en: "Deleted" },
      body: { vi: "<p>Đã xóa</p>", en: "<p>Deleted</p>" },
      publishStatus: "published",
      deleted: true,
    });

    const allContent = await getAllContent({ includeUnpublished: true });
    expect(allContent.articles.some((a) => a.id === "art-draft-only")).toBe(true);
    expect(allContent.videos.some((v) => v.id === "vid-future-sched")).toBe(true);
    expect(allContent.articles.some((a) => a.id === "art-deleted")).toBe(false);
  });
});

describe("4. Channel Hub helpers & set-admin-claims CLI validation", () => {
  it("evaluates Gate 2 >= 4h lead time, counts pending approvals, and computes weekly KPIs", () => {
    const nowMs = Date.parse("2026-12-25T08:00:00Z");
    const shortLead = evaluateGate2LeadTime("2026-12-25T10:30:00Z", nowMs);
    expect(shortLead.isLeadTimeShort).toBe(true);
    expect(shortLead.hoursUntilPublish).toBe(2.5);
    expect(shortLead.warningText).toContain("4 giờ");

    const okLead = evaluateGate2LeadTime("2026-12-25T14:00:00Z", nowMs);
    expect(okLead.isLeadTimeShort).toBe(false);
    expect(okLead.hoursUntilPublish).toBe(6);

    const week = "2026-W52";
    const mkItem = (
      id: string,
      channelId: ChannelHubItem["channelId"],
      gate1Status: ChannelHubItem["gate1Status"],
      gate2Status: ChannelHubItem["gate2Status"],
      publishedUrl?: string
    ): ChannelHubItem => ({
      id,
      weekCode: week,
      channelId,
      title: `Item ${id}`,
      format: "Post",
      pillarOrCm: "TN",
      sourceRef: "",
      contentPreview: "",
      scheduledPublishAt: "2026-12-26T09:00:00Z",
      gate1Status,
      gate1Note: "",
      gate2Status,
      gate2Note: "",
      publishedUrl,
      createdByRole: "assistant",
      updatedAt: "2026-12-25T08:00:00Z",
    });

    const items: ChannelHubItem[] = [
      mkItem("fb1", "facebook", "approved", "approved", "https://fb.com/1"),
      mkItem("fb2", "facebook", "approved", "approved", "https://fb.com/2"),
      mkItem("fb3", "facebook", "approved", "approved", "https://fb.com/3"),
      mkItem("fb4", "facebook", "approved", "approved", "https://fb.com/4"),
      mkItem("yt1", "youtube", "pending_gate1", "not_ready"),
      mkItem("web1", "website", "approved", "pending_gate2", "https://thuystalk.vn/1"),
      mkItem("web2", "website", "approved", "approved", "https://thuystalk.vn/2"),
    ];

    expect(countPendingApprovals(items)).toBe(2);

    const kpis = computeWeeklyKpiSummaries(items, DEFAULT_KPI_TARGETS, week, 5);
    const fbKpi = kpis.find((k) => k.channelId === "facebook")!;
    const ytKpi = kpis.find((k) => k.channelId === "youtube")!;
    const webKpi = kpis.find((k) => k.channelId === "website")!;
    const zaloKpi = kpis.find((k) => k.channelId === "zalo")!;

    expect(fbKpi).toMatchObject({ publishedCount: 4, weeklyMin: 4, weeklyMax: 5, metTarget: true });
    expect(ytKpi).toMatchObject({ publishedCount: 0, weeklyMin: 1, weeklyMax: 2, metTarget: false });
    expect(webKpi).toMatchObject({ publishedCount: 2, weeklyMin: 2, weeklyMax: null, metTarget: true });
    expect(zaloKpi).toMatchObject({ measureSlaMinutes: 30, trackLeads: true, leadsCount: 5, metTarget: true });
  });

  it("validates scripts/set-admin-claims.mjs CLI (--help, invalid --role, missing assistant email)", () => {
    const scriptPath = path.resolve(process.cwd(), "scripts", "set-admin-claims.mjs");

    const helpOut = execFileSync(process.execPath, [scriptPath, "--help"], {
      encoding: "utf8",
    });
    expect(helpOut).toContain("--role assistant");
    expect(helpOut).toContain("revokeRefreshTokens");

    try {
      execFileSync(process.execPath, [scriptPath, "--role", "superadmin", "a@b.com"], {
        encoding: "utf8",
        stdio: "pipe",
      });
      expect.fail("Expected invalid --role to exit with non-zero code");
    } catch (err) {
      const e = err as { status: number; stderr: string };
      expect(e.status).toBe(1);
      expect(e.stderr).toContain("Vai tro khong hop le");
    }

    try {
      execFileSync(process.execPath, [scriptPath, "--role", "assistant"], {
        encoding: "utf8",
        stdio: "pipe",
      });
      expect.fail("Expected --role assistant without email to exit with non-zero code");
    } catch (err) {
      const e = err as { status: number; stderr: string };
      expect(e.status).toBe(1);
      expect(e.stderr).toContain("email");
    }
  });
});
