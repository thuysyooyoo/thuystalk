"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type {
  ChannelHubState,
  ChannelResultSummary,
  CmsRole,
  CompanyReportLink,
  HomepageConfig,
  LeadRecord,
  LegalArticle,
  OmnichannelThreadWithSla,
  PublishQueueItem,
  ResourceCourse,
  VideoEpisode,
} from "@/lib/content/types";
import { AdminChannelHubTab } from "./admin/AdminChannelHubTab";
import { AdminOmnichannelTab } from "./admin/AdminOmnichannelTab";
import { AdminHomepageTab } from "./admin/AdminHomepageTab";
import { AdminArticlesTab } from "./admin/AdminArticlesTab";
import { AdminVideosTab } from "./admin/AdminVideosTab";
import { AdminCoursesTab } from "./admin/AdminCoursesTab";
import { AdminLeadsTab } from "./admin/AdminLeadsTab";
import { AdminCompanyHubTab } from "./admin/AdminCompanyHubTab";

interface AdminDashboardProps {
  adminEmail: string;
  userRole: CmsRole;
  initialChannelHub: ChannelHubState;
  initialPublishQueue: PublishQueueItem[];
  initialInboxSummaries: ChannelResultSummary[];
  initialInboxThreads: OmnichannelThreadWithSla[];
  initialHomepage: HomepageConfig | null;
  initialArticles: LegalArticle[];
  initialVideos: VideoEpisode[];
  initialCourses: ResourceCourse[];
  initialLeads: LeadRecord[];
  initialCompanyLinks: CompanyReportLink[];
}

type TabKey =
  | "hub"
  | "inbox"
  | "homepage"
  | "articles"
  | "videos"
  | "courses"
  | "leads"
  | "company";

export function AdminDashboard({
  adminEmail,
  userRole,
  initialChannelHub,
  initialPublishQueue,
  initialInboxSummaries,
  initialInboxThreads,
  initialHomepage,
  initialArticles,
  initialVideos,
  initialCourses,
  initialLeads,
  initialCompanyLinks,
}: AdminDashboardProps) {
  const router = useRouter();
  const isAdmin = userRole === "admin";
  const [activeTab, setActiveTab] = useState<TabKey>("hub");
  const [channelHub, setChannelHub] = useState(initialChannelHub);
  const [publishQueue, setPublishQueue] = useState(initialPublishQueue);
  const [inboxSummaries, setInboxSummaries] = useState(initialInboxSummaries);
  const [inboxThreads, setInboxThreads] = useState(initialInboxThreads);
  const [homepageConfig, setHomepageConfig] = useState(initialHomepage);
  const [articles, setArticles] = useState(initialArticles);
  const [videos, setVideos] = useState(initialVideos);
  const [courses, setCourses] = useState(initialCourses);
  const [leads, setLeads] = useState(initialLeads);
  const [companyLinks, setCompanyLinks] = useState(initialCompanyLinks);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(
    null
  );

  const handleNotice = useCallback((kind: "success" | "error", text: string) => {
    setNotice({ kind, text });
  }, []);

  async function refreshOverview() {
    const res = await fetch("/api/admin/overview", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as {
      ok?: boolean;
      channelHub?: ChannelHubState;
      publishQueue?: PublishQueueItem[];
      inboxSummaries?: ChannelResultSummary[];
      inboxThreads?: OmnichannelThreadWithSla[];
      homepageConfig?: HomepageConfig;
      articles?: LegalArticle[];
      videos?: VideoEpisode[];
      courses?: ResourceCourse[];
      leads?: LeadRecord[];
      companyLinks?: CompanyReportLink[];
    };
    if (!data.ok) return;
    if (data.channelHub) setChannelHub(data.channelHub);
    if (data.publishQueue) setPublishQueue(data.publishQueue);
    if (data.inboxSummaries) setInboxSummaries(data.inboxSummaries);
    if (data.inboxThreads) setInboxThreads(data.inboxThreads);
    if (data.homepageConfig) setHomepageConfig(data.homepageConfig);
    if (data.articles) setArticles(data.articles);
    if (data.videos) setVideos(data.videos);
    if (data.courses) setCourses(data.courses);
    if (data.leads) setLeads(data.leads);
    if (data.companyLinks) setCompanyLinks(data.companyLinks);
    router.refresh();
  }

  async function handleLogout() {
    setNotice({ kind: "success", text: "Đang thu hồi phiên quản trị..." });
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/admin/login");
    router.refresh();
  }

  const newLeadsCount = leads.filter((l) => l.status === "new").length;
  const pendingCount = channelHub.pendingApprovalCount;
  const awaitingInboxCount = inboxThreads.filter(
    (t) => t.sla.awaitingResponse
  ).length;

  const tabs: Array<{ key: TabKey; label: string; badge?: string }> = [
    {
      key: "hub",
      label: "0. Trung tâm Kênh & Điều phối",
      badge: `Chờ duyệt (${pendingCount})`,
    },
    {
      key: "inbox",
      label: `1. Kết quả & Hộp thư Đa kênh (${awaitingInboxCount})`,
    },
    ...(isAdmin
      ? [{ key: "homepage" as const, label: "2. Trang chủ & Dịch vụ" }]
      : []),
    { key: "articles", label: `Bài viết SEO (${articles.length})` },
    { key: "videos", label: `Video (${videos.length})` },
    ...(isAdmin
      ? [{ key: "courses" as const, label: `Tài liệu (${courses.length})` }]
      : []),
    { key: "leads", label: `Khách tư vấn (${leads.length})` },
    ...(isAdmin
      ? [
          {
            key: "company" as const,
            label: `Báo cáo & Kênh Công ty (${companyLinks.length})`,
          },
        ]
      : []),
  ];

  return (
    <div className="tt-admin-shell">
      <div className="container" style={{ display: "grid", gap: 18 }}>
        <div
          className="tt-admin-card"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h1 style={{ fontSize: "1.42rem", color: "var(--jade-900)" }}>
                Hệ Thống Quản Trị Nội Bộ ThuysTalk (CMS Studio)
              </h1>
              <span className={`tt-role-pill ${isAdmin ? "admin" : "assistant"}`}>
                {isAdmin ? "Vai trò: Quản trị viên (Admin)" : "Vai trò: Trợ lý (Assistant)"}
              </span>
            </div>
            <p style={{ fontSize: "0.88rem", color: "var(--ink-600)", marginTop: 4 }}>
              Phiên xác thực máy chủ: <strong>{adminEmail}</strong>
            </p>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Link href="/" target="_blank" className="btn btn-jade btn-sm">
              Xem Trang chủ &rarr;
            </Link>
            <button type="button" className="btn btn-outline btn-sm" onClick={handleLogout}>
              Đăng xuất &amp; thu hồi phiên
            </button>
          </div>
        </div>

        <div className="tt-admin-kpi-grid">
          <div className="tt-admin-kpi">
            <span className="tt-admin-kpi-val">{pendingCount}</span>
            <span className="tt-admin-kpi-lbl">Mục chờ duyệt (2 cổng)</span>
          </div>
          <div className="tt-admin-kpi">
            <span className="tt-admin-kpi-val">{articles.length}</span>
            <span className="tt-admin-kpi-lbl">Bài viết chuẩn SEO</span>
          </div>
          <div className="tt-admin-kpi">
            <span className="tt-admin-kpi-val">{videos.length}</span>
            <span className="tt-admin-kpi-lbl">Video chia sẻ kinh nghiệm</span>
          </div>
          <div className="tt-admin-kpi">
            <span className="tt-admin-kpi-val">{newLeadsCount}</span>
            <span className="tt-admin-kpi-lbl">Khách tư vấn mới / {leads.length} tổng</span>
          </div>
        </div>

        <div className="tt-admin-tabs" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={activeTab === t.key}
              className={`tt-admin-tab${activeTab === t.key ? " active" : ""}`}
              onClick={() => {
                setActiveTab(t.key);
                setNotice(null);
              }}
            >
              <span>{t.label}</span>
              {t.badge && <span className="tt-tab-badge-danger">{t.badge}</span>}
            </button>
          ))}
        </div>

        {notice && <div className={`tt-inline-alert ${notice.kind}`}>{notice.text}</div>}

        {activeTab === "hub" && (
          <AdminChannelHubTab
            userRole={userRole}
            hubState={channelHub}
            publishQueue={publishQueue}
            onRefresh={refreshOverview}
            onNotice={handleNotice}
          />
        )}
        {activeTab === "inbox" && (
          <AdminOmnichannelTab
            userRole={userRole}
            summaries={inboxSummaries}
            threads={inboxThreads}
            onRefresh={refreshOverview}
            onNotice={handleNotice}
          />
        )}
        {activeTab === "homepage" && isAdmin && homepageConfig && (
          <AdminHomepageTab
            initialConfig={homepageConfig}
            onRefresh={refreshOverview}
            onNotice={(kind, text) => setNotice({ kind, text })}
          />
        )}
        {activeTab === "articles" && (
          <AdminArticlesTab
            userRole={userRole}
            articles={articles}
            videos={videos}
            onRefresh={refreshOverview}
            onNotice={(kind, text) => setNotice({ kind, text })}
          />
        )}
        {activeTab === "videos" && (
          <AdminVideosTab
            userRole={userRole}
            videos={videos}
            onRefresh={refreshOverview}
            onNotice={(kind, text) => setNotice({ kind, text })}
          />
        )}
        {activeTab === "courses" && isAdmin && (
          <AdminCoursesTab
            courses={courses}
            onRefresh={refreshOverview}
            onNotice={(kind, text) => setNotice({ kind, text })}
          />
        )}
        {activeTab === "leads" && (
          <AdminLeadsTab
            userRole={userRole}
            leads={leads}
            onRefresh={refreshOverview}
            onNotice={(kind, text) => setNotice({ kind, text })}
          />
        )}
        {activeTab === "company" && isAdmin && (
          <AdminCompanyHubTab
            links={companyLinks}
            onRefresh={refreshOverview}
            onNotice={(kind, text) => setNotice({ kind, text })}
          />
        )}
      </div>
    </div>
  );
}
