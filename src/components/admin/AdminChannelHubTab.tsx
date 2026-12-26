"use client";

import { useState } from "react";
import type {
  ChannelHubItem,
  ChannelHubState,
  ChannelPermissionRow,
  CmsRole,
  Gate1Status,
  Gate2Status,
  PublishQueueItem,
  ThuysTalkChannelId,
} from "@/lib/content/types";
import { AdminLocalBridgePanel } from "./AdminLocalBridgePanel";

interface AdminChannelHubTabProps {
  userRole: CmsRole;
  hubState: ChannelHubState;
  publishQueue: PublishQueueItem[];
  onRefresh: () => Promise<void>;
  onNotice: (kind: "success" | "error", text: string) => void;
}

const CHANNEL_LABELS: Record<ThuysTalkChannelId, string> = {
  facebook: "Facebook ThuysTalk",
  youtube: "YouTube @thuystalk",
  website: "Website ThuysTalk",
  zalo: "Zalo 0767.648.862",
};

const GATE1_LABELS: Record<Gate1Status, string> = {
  draft: "Nháp lịch tuần",
  pending_gate1: "Chờ duyệt Cổng 1",
  approved: "Đã chốt lịch Thứ 2",
  revision_requested: "Cần sửa lịch tuần",
};

const GATE2_LABELS: Record<Gate2Status, string> = {
  not_ready: "Chưa gửi Cổng 2",
  pending_gate2: "Chờ duyệt cuối (>= 4h)",
  approved: "Đã duyệt cuối",
  revision_requested: "Yêu cầu sửa",
};

function defaultScheduleDateTimeLocal(): string {
  const d = new Date(Date.now() + 24 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T09:00`;
}

function getLeadTimeBadge(item: ChannelHubItem): {
  isShort: boolean;
  label: string;
} {
  if (!item.scheduledPublishAt || item.gate2Status === "approved" || item.publishedUrl) {
    return { isShort: false, label: "" };
  }
  const targetMs = Date.parse(item.scheduledPublishAt);
  if (!Number.isFinite(targetMs)) return { isShort: false, label: "" };
  const hours = (targetMs - Date.now()) / 3600000;
  if (hours < 4) {
    const rounded = Math.max(0, Math.round(hours * 10) / 10);
    return {
      isShort: true,
      label:
        hours < 0
          ? "Quá giờ dự kiến — cần xử lý gấp"
          : `Cảnh báo < 4h (còn ${rounded}h)`,
    };
  }
  return { isShort: false, label: "" };
}

export function AdminChannelHubTab({
  userRole,
  hubState,
  publishQueue,
  onRefresh,
  onNotice,
}: AdminChannelHubTabProps) {
  const isAdmin = userRole === "admin";
  const [subView, setSubView] = useState<"coordination" | "local_sources" | "publish_queue">(
    "coordination"
  );
  const [filterMode, setFilterMode] = useState<
    "all" | "pending" | "short_lead" | "revision" | "approved" | "published"
  >("all");
  const [channelFilter, setChannelFilter] = useState<"all" | ThuysTalkChannelId>("all");

  // Item creation/edit form
  const [editingId, setEditingId] = useState("");
  const [weekCode, setWeekCode] = useState(hubState.activeWeekCode);
  const [channelId, setChannelId] = useState<ThuysTalkChannelId>("facebook");
  const [title, setTitle] = useState("");
  const [format, setFormat] = useState("Bài viết Facebook / Case Study");
  const [pillarOrCm, setPillarOrCm] = useState("TN");
  const [sourceRef, setSourceRef] = useState("");
  const [contentPreview, setContentPreview] = useState("");
  const [scheduledPublishAt, setScheduledPublishAt] = useState(defaultScheduleDateTimeLocal);
  const [savingItem, setSavingItem] = useState(false);

  // Per-item revision note & published URL inputs
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [urlDrafts, setUrlDrafts] = useState<Record<string, string>>({});
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

  // Permissions editor (Admin only)
  const [editingPerms, setEditingPerms] = useState(false);
  const [permDrafts, setPermDrafts] = useState<ChannelPermissionRow[]>(hubState.permissions);
  const [savingPerms, setSavingPerms] = useState(false);

  function resetForm() {
    setEditingId("");
    setWeekCode(hubState.activeWeekCode);
    setChannelId("facebook");
    setTitle("");
    setFormat("Bài viết Facebook / Case Study");
    setPillarOrCm("TN");
    setSourceRef("");
    setContentPreview("");
    setScheduledPublishAt(defaultScheduleDateTimeLocal());
  }

  function startEditItem(item: ChannelHubItem) {
    setEditingId(item.id);
    setWeekCode(item.weekCode);
    setChannelId(item.channelId);
    setTitle(item.title);
    setFormat(item.format);
    setPillarOrCm(item.pillarOrCm);
    setSourceRef(item.sourceRef);
    setContentPreview(item.contentPreview);
    setScheduledPublishAt(
      item.scheduledPublishAt ? item.scheduledPublishAt.slice(0, 16) : defaultScheduleDateTimeLocal()
    );
  }

  async function handleSaveItem(e: React.FormEvent) {
    e.preventDefault();
    setSavingItem(true);
    try {
      const isoSchedule = scheduledPublishAt.includes("Z") || /[+-]\d{2}:\d{2}$/.test(scheduledPublishAt)
        ? scheduledPublishAt
        : `${scheduledPublishAt}:00+07:00`;

      const res = await fetch("/api/admin/channel-hub", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsert_item",
          ...(editingId ? { id: editingId } : {}),
          weekCode,
          channelId,
          title,
          format,
          pillarOrCm,
          sourceRef,
          contentPreview,
          scheduledPublishAt: isoSchedule,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        leadTime?: { isLeadTimeShort?: boolean; warningText?: string };
      };
      if (!res.ok || !data.ok) {
        onNotice("error", data.error || "Không thể lưu lịch điều phối kênh.");
        return;
      }
      if (data.leadTime?.isLeadTimeShort && data.leadTime.warningText) {
        onNotice("success", `Đã lưu lịch kênh. Lưu ý: ${data.leadTime.warningText}`);
      } else {
        onNotice("success", "Đã lưu mục điều phối kênh ThuysTalk.");
      }
      resetForm();
      await onRefresh();
    } catch {
      onNotice("error", "Lỗi kết nối khi lưu mục điều phối.");
    } finally {
      setSavingItem(false);
    }
  }

  async function runHubAction(
    itemId: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) {
    setBusyItemId(itemId);
    try {
      const res = await fetch("/api/admin/channel-hub", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: itemId, ...payload }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        leadTimeWarning?: string;
      };
      if (!res.ok || !data.ok) {
        onNotice("error", data.error || "Thao tác không thành công.");
        return;
      }
      onNotice(
        "success",
        data.leadTimeWarning ? `${successMsg} (${data.leadTimeWarning})` : successMsg
      );
      await onRefresh();
    } catch {
      onNotice("error", "Lỗi kết nối máy chủ.");
    } finally {
      setBusyItemId(null);
    }
  }

  async function handleDeleteItem(itemId: string) {
    setBusyItemId(itemId);
    try {
      const res = await fetch("/api/admin/channel-hub", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: itemId }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        onNotice("error", data.error || "Không thể xóa mục điều phối.");
        return;
      }
      onNotice("success", "Đã xóa mục điều phối.");
      if (editingId === itemId) resetForm();
      await onRefresh();
    } finally {
      setBusyItemId(null);
    }
  }

  async function handleSavePermissions(e: React.FormEvent) {
    e.preventDefault();
    setSavingPerms(true);
    try {
      const res = await fetch("/api/admin/channel-hub", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_permissions",
          permissions: permDrafts,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        onNotice("error", data.error || "Không thể lưu ma trận phân quyền.");
        return;
      }
      onNotice("success", "Đã cập nhật Bảng Quản trị Quyền Kênh (Zero-Password).");
      setEditingPerms(false);
      await onRefresh();
    } catch {
      onNotice("error", "Lỗi kết nối khi lưu phân quyền.");
    } finally {
      setSavingPerms(false);
    }
  }

  const visibleItems = hubState.items.filter((item) => {
    if (channelFilter !== "all" && item.channelId !== channelFilter) return false;
    if (filterMode === "pending") {
      return item.gate1Status === "pending_gate1" || item.gate2Status === "pending_gate2";
    }
    if (filterMode === "short_lead") {
      return getLeadTimeBadge(item).isShort;
    }
    if (filterMode === "revision") {
      return (
        item.gate1Status === "revision_requested" ||
        item.gate2Status === "revision_requested"
      );
    }
    if (filterMode === "approved") {
      return item.gate2Status === "approved";
    }
    if (filterMode === "published") {
      return Boolean(item.publishedUrl);
    }
    return true;
  });

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div className="tt-admin-card" style={{ padding: "12px 16px" }}>
        <div className="filter-tabs">
          <button
            type="button"
            className={`filter-tab${subView === "coordination" ? " active" : ""}`}
            onClick={() => setSubView("coordination")}
          >
            Điều phối 2 Cổng &amp; KPI Tuần
          </button>
          <button
            type="button"
            className={`filter-tab${subView === "local_sources" ? " active" : ""}`}
            onClick={() => setSubView("local_sources")}
          >
            Nguồn AI Cục Bộ (Excel &amp; OneDrive)
          </button>
          <button
            type="button"
            className={`filter-tab${subView === "publish_queue" ? " active" : ""}`}
            onClick={() => setSubView("publish_queue")}
          >
            Hàng đợi Xuất bản ({publishQueue.length})
          </button>
        </div>
      </div>

      {subView === "local_sources" && (
        <AdminLocalBridgePanel
          mode="sources"
          userRole={userRole}
          publishQueue={publishQueue}
          onRefresh={onRefresh}
          onNotice={onNotice}
        />
      )}

      {subView === "publish_queue" && (
        <AdminLocalBridgePanel
          mode="queue"
          userRole={userRole}
          publishQueue={publishQueue}
          onRefresh={onRefresh}
          onNotice={onNotice}
        />
      )}

      {subView === "coordination" && (
        <>
      {/* Header + 4 ThuysTalk channels & Weekly KPI Tracker */}
      <div className="tt-admin-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 14,
          }}
        >
          <div>
            <h2 style={{ fontSize: "1.16rem", color: "var(--jade-900)" }}>
              Trung tâm Kênh Nhân hiệu ThuysTalk &amp; Định mức KPI Tuần ({hubState.activeWeekCode})
            </h2>
            <p style={{ fontSize: "0.84rem", color: "var(--ink-600)", marginTop: 4 }}>
              Tách bạch 100% 4 kênh ThuysTalk khỏi hệ thống EUREKA. Quy trình 2 cổng nhẹ:
              <strong> Cổng 1 (Chốt lịch tuần Thứ 2)</strong> &rarr;{" "}
              <strong>Cổng 2 (Kiểm duyệt cuối &ge; 4 giờ trước giờ đăng)</strong>.
            </p>
          </div>
          <span className="tt-badge-danger">
            Chờ duyệt ({hubState.pendingApprovalCount})
          </span>
        </div>

        <div className="tt-hub-kpi-grid">
          {hubState.weeklyKpis.map((kpi) => {
            const chInfo = hubState.channels.find((c) => c.channelId === kpi.channelId);
            const targetText =
              kpi.channelId === "zalo"
                ? "KPI: SLA < 30 phút & Lead (không ép số tin tuần)"
                : kpi.weeklyMax !== null
                ? `Mục tiêu: ${kpi.weeklyMin}–${kpi.weeklyMax} ${kpi.unit}`
                : `Mục tiêu: >= ${kpi.weeklyMin} ${kpi.unit}`;
            return (
              <div key={kpi.channelId} className="tt-hub-channel-card">
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                  <strong style={{ color: "var(--jade-900)", fontSize: "0.95rem" }}>
                    {kpi.label}
                  </strong>
                  {chInfo && (
                    <a
                      href={chInfo.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ fontSize: "0.76rem", color: "#C85609", fontWeight: 700 }}
                    >
                      Mở kênh &rarr;
                    </a>
                  )}
                </div>

                {kpi.channelId === "zalo" ? (
                  <div style={{ display: "flex", gap: 12, alignItems: "baseline", marginTop: 6 }}>
                    <span className="tt-admin-kpi-val" style={{ fontSize: "1.3rem" }}>
                      {kpi.leadsCount ?? 0} Lead
                    </span>
                    <span style={{ fontSize: "0.78rem", color: "var(--jade-800)", fontWeight: 700 }}>
                      SLA &lt; 30 phút
                    </span>
                  </div>
                ) : (
                  <div style={{ display: "flex", gap: 10, alignItems: "baseline", marginTop: 6 }}>
                    <span className="tt-admin-kpi-val" style={{ fontSize: "1.3rem" }}>
                      {kpi.publishedCount}
                      <span style={{ fontSize: "0.82rem", fontWeight: 600, color: "var(--ink-500)" }}>
                        {" "}
                        / {kpi.weeklyMax !== null ? `${kpi.weeklyMin}–${kpi.weeklyMax}` : `>=${kpi.weeklyMin}`}
                      </span>
                    </span>
                    <span style={{ fontSize: "0.76rem", color: "var(--ink-600)" }}>
                      ({kpi.approvedCount} đã duyệt cuối)
                    </span>
                  </div>
                )}

                <div style={{ fontSize: "0.76rem", color: "var(--ink-600)", marginTop: 4 }}>
                  {targetText}
                </div>
                {chInfo && (
                  <div style={{ fontSize: "0.74rem", color: "var(--ink-500)", marginTop: 4 }}>
                    {chInfo.purpose}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 2-Gate Schedule & Approval Workflow */}
      <div className="tt-admin-split">
        <form onSubmit={handleSaveItem} className="tt-admin-card" style={{ display: "grid", gap: 10 }}>
          <h3 style={{ fontSize: "1.02rem", color: "var(--jade-900)" }}>
            {editingId ? "Cập nhật lịch điều phối kênh" : "Lên lịch điều phối / Gửi duyệt"}
          </h3>

          <div className="form-grid-2">
            <div className="form-group">
              <label htmlFor="hubChannel">Kênh ThuysTalk</label>
              <select
                id="hubChannel"
                className="form-control"
                value={channelId}
                onChange={(e) => setChannelId(e.target.value as ThuysTalkChannelId)}
              >
                <option value="facebook">Facebook ThuysTalk</option>
                <option value="youtube">YouTube @thuystalk</option>
                <option value="website">Website ThuysTalk</option>
                <option value="zalo">Zalo 0767.648.862</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="hubWeek">Tuần (YYYY-Www)</label>
              <input
                id="hubWeek"
                type="text"
                className="form-control"
                required
                pattern="\d{4}-W\d{2}"
                value={weekCode}
                onChange={(e) => setWeekCode(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="hubTitle">Tiêu đề nội dung *</label>
            <input
              id="hubTitle"
              type="text"
              className="form-control"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Cảnh báo sai mã HS máy biến áp & cách phòng tránh"
            />
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label htmlFor="hubPillar">Chuyên mục / Nhóm</label>
              <input
                id="hubPillar"
                type="text"
                className="form-control"
                value={pillarOrCm}
                onChange={(e) => setPillarOrCm(e.target.value)}
                placeholder="TN / CS / CM1 / CM2..."
              />
            </div>
            <div className="form-group">
              <label htmlFor="hubFormat">Định dạng</label>
              <input
                id="hubFormat"
                type="text"
                className="form-control"
                value={format}
                onChange={(e) => setFormat(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="hubScheduledAt">Giờ dự kiến đăng (Cổng 2 kiểm tra &ge; 4h) *</label>
            <input
              id="hubScheduledAt"
              type="datetime-local"
              className="form-control"
              required
              value={scheduledPublishAt}
              onChange={(e) => setScheduledPublishAt(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label htmlFor="hubSourceRef">Mã PO / Tham chiếu nguồn</label>
            <input
              id="hubSourceRef"
              type="text"
              className="form-control"
              value={sourceRef}
              onChange={(e) => setSourceRef(e.target.value)}
              placeholder="VD: PO-2026-W52-01"
            />
          </div>

          <div className="form-group">
            <label htmlFor="hubPreview">Tóm tắt nội dung kiểm duyệt</label>
            <textarea
              id="hubPreview"
              className="form-control"
              rows={3}
              value={contentPreview}
              onChange={(e) => setContentPreview(e.target.value)}
              placeholder="Hook, thông điệp chính, CTA & lưu ý kiểm chứng..."
            />
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={savingItem}>
              {savingItem ? "Đang lưu..." : editingId ? "Lưu cập nhật" : "Thêm vào lịch điều phối"}
            </button>
            {editingId && (
              <button type="button" className="btn btn-outline btn-sm" onClick={resetForm}>
                Hủy sửa
              </button>
            )}
          </div>
        </form>

        <div className="tt-admin-card" style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <h3 style={{ fontSize: "1.05rem", color: "var(--jade-900)" }}>
              Bảng Điều phối 2 Cổng ({visibleItems.length})
            </h3>
            <select
              className="form-control"
              style={{ width: 200 }}
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value as "all" | ThuysTalkChannelId)}
            >
              <option value="all">Tất cả 4 kênh</option>
              <option value="facebook">Facebook ThuysTalk</option>
              <option value="youtube">YouTube @thuystalk</option>
              <option value="website">Website ThuysTalk</option>
              <option value="zalo">Zalo 0767.648.862</option>
            </select>
          </div>

          <div className="filter-tabs">
            {[
              { key: "all", label: `Tất cả (${hubState.items.length})` },
              { key: "pending", label: `Chờ duyệt (${hubState.pendingApprovalCount})` },
              { key: "short_lead", label: "Cảnh báo < 4h" },
              { key: "revision", label: "Yêu cầu sửa" },
              { key: "approved", label: "Đã duyệt cuối" },
              { key: "published", label: "Đã gắn link đăng" },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={`filter-tab${filterMode === tab.key ? " active" : ""}`}
                onClick={() => setFilterMode(tab.key as typeof filterMode)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {visibleItems.length === 0 ? (
            <div style={{ padding: 24, textAlign: "center", color: "var(--ink-500)", background: "#f8faf9", borderRadius: 12 }}>
              Chưa có mục điều phối nào trong bộ lọc hiện tại. Hãy thêm lịch tuần bên trái để bắt đầu quy trình 2 cổng.
            </div>
          ) : (
            <div style={{ display: "grid", gap: 12 }}>
              {visibleItems.map((item) => {
                const leadBadge = getLeadTimeBadge(item);
                const noteVal = noteDrafts[item.id] ?? "";
                const urlVal = urlDrafts[item.id] ?? item.publishedUrl ?? "";
                const isBusy = busyItemId === item.id;

                return (
                  <div key={item.id} className="tt-hub-item-card">
                    <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                        <span className="tt-hub-pill">{CHANNEL_LABELS[item.channelId]}</span>
                        <span className="tt-hub-pill neutral">{item.weekCode}</span>
                        {item.pillarOrCm && (
                          <span className="tt-hub-pill neutral">{item.pillarOrCm}</span>
                        )}
                        <span className={`tt-hub-pill status-${item.gate1Status}`}>
                          Cổng 1: {GATE1_LABELS[item.gate1Status]}
                        </span>
                        <span className={`tt-hub-pill status-${item.gate2Status}`}>
                          Cổng 2: {GATE2_LABELS[item.gate2Status]}
                        </span>
                      </div>
                      <span style={{ fontSize: "0.78rem", color: "var(--ink-600)" }}>
                        Dự kiến: <strong>{item.scheduledPublishAt.replace("T", " ").slice(0, 16)}</strong>
                      </span>
                    </div>

                    <div style={{ marginTop: 8 }}>
                      <strong style={{ fontSize: "0.96rem", color: "var(--ink-900)" }}>
                        {item.title}
                      </strong>
                      {item.sourceRef && (
                        <span style={{ marginLeft: 8, fontSize: "0.76rem", color: "var(--ink-500)" }}>
                          ({item.sourceRef})
                        </span>
                      )}
                      {item.contentPreview && (
                        <p style={{ fontSize: "0.83rem", color: "var(--ink-700)", marginTop: 4 }}>
                          {item.contentPreview}
                        </p>
                      )}
                    </div>

                    {leadBadge.isShort && (
                      <div className="tt-inline-alert error" style={{ marginTop: 8, padding: "8px 12px" }}>
                        {leadBadge.label}
                      </div>
                    )}

                    {(item.gate1Note || item.gate2Note) && (
                      <div className="tt-inline-alert success" style={{ marginTop: 8, padding: "8px 12px", background: "#fffbeb", borderColor: "#fcd34d", color: "#92400e" }}>
                        <strong>Ghi chú kiểm duyệt:</strong>{" "}
                        {item.gate2Note || item.gate1Note}
                      </div>
                    )}

                    {item.publishedUrl && (
                      <div style={{ marginTop: 6, fontSize: "0.82rem" }}>
                        Link kết quả:{" "}
                        <a
                          href={item.publishedUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: "var(--jade-800)", fontWeight: 700 }}
                        >
                          {item.publishedUrl}
                        </a>
                      </div>
                    )}

                    {/* Action bar */}
                    <div style={{ display: "grid", gap: 8, marginTop: 10, paddingTop: 10, borderTop: "1px solid var(--ink-100)" }}>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => startEditItem(item)}
                        >
                          Sửa thông tin
                        </button>

                        {item.gate1Status !== "pending_gate1" && item.gate1Status !== "approved" && (
                          <button
                            type="button"
                            className="btn btn-jade btn-sm"
                            disabled={isBusy}
                            onClick={() =>
                              runHubAction(
                                item.id,
                                { action: "submit_gate1" },
                                "Đã gửi duyệt Cổng 1 (lịch tuần)."
                              )
                            }
                          >
                            Gửi duyệt Cổng 1
                          </button>
                        )}

                        {isAdmin && item.gate1Status !== "approved" && (
                          <>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={isBusy}
                              onClick={() =>
                                runHubAction(
                                  item.id,
                                  { action: "approve_gate1", note: noteVal },
                                  "Đã duyệt Cổng 1 (chốt lịch tuần)."
                                )
                              }
                            >
                              Duyệt Cổng 1
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              disabled={isBusy}
                              onClick={() => {
                                if (!noteVal.trim()) {
                                  onNotice(
                                    "error",
                                    "Vui lòng nhập ghi chú yêu cầu chỉnh sửa lịch tuần Cổng 1."
                                  );
                                  return;
                                }
                                runHubAction(
                                  item.id,
                                  { action: "reject_gate1", note: noteVal.trim() },
                                  "Đã gửi yêu cầu sửa lịch tuần Cổng 1."
                                );
                              }}
                            >
                              Yêu cầu sửa Cổng 1
                            </button>
                          </>
                        )}

                        {item.gate2Status !== "pending_gate2" && item.gate2Status !== "approved" && (
                          <button
                            type="button"
                            className="btn btn-jade btn-sm"
                            disabled={isBusy}
                            onClick={() =>
                              runHubAction(
                                item.id,
                                { action: "submit_gate2" },
                                "Đã gửi duyệt Cổng 2 (kiểm duyệt cuối)."
                              )
                            }
                          >
                            Gửi duyệt Cổng 2
                          </button>
                        )}

                        {isAdmin && item.gate2Status !== "approved" && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={isBusy}
                            onClick={() =>
                              runHubAction(
                                item.id,
                                { action: "approve_gate2", note: noteVal },
                                "Đã Duyệt cuối Cổng 2 — sẵn sàng xuất bản."
                              )
                            }
                          >
                            Duyệt cuối (Cổng 2)
                          </button>
                        )}

                        {isAdmin && (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            disabled={isBusy}
                            onClick={() => handleDeleteItem(item.id)}
                          >
                            Xóa
                          </button>
                        )}
                      </div>

                      {isAdmin && (
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <input
                            type="text"
                            className="form-control"
                            style={{ flex: 1, minWidth: 220 }}
                            placeholder="Nhập ghi chú nếu yêu cầu sửa (bắt buộc khi trả lại)..."
                            value={noteVal}
                            onChange={(e) =>
                              setNoteDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                          />
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            disabled={isBusy}
                            onClick={() => {
                              if (!noteVal.trim()) {
                                onNotice("error", "Vui lòng nhập ghi chú yêu cầu sửa trước khi trả lại.");
                                return;
                              }
                              runHubAction(
                                item.id,
                                { action: "request_revision", note: noteVal.trim() },
                                "Đã gửi yêu cầu sửa kèm ghi chú."
                              );
                            }}
                          >
                            Yêu cầu sửa (Cổng 2)
                          </button>
                        </div>
                      )}

                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <input
                          type="url"
                          className="form-control"
                          style={{ flex: 1, minWidth: 220 }}
                          placeholder="Dán link đã đăng (https://...) để ghi nhận KPI tuần..."
                          value={urlVal}
                          onChange={(e) =>
                            setUrlDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                        />
                        <button
                          type="button"
                          className="btn btn-jade btn-sm"
                          disabled={isBusy}
                          onClick={() =>
                            runHubAction(
                              item.id,
                              { action: "attach_published_url", publishedUrl: urlVal.trim() },
                              "Đã gắn link kết quả & cập nhật KPI tuần."
                            )
                          }
                        >
                          Gắn link đã đăng
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Zero-Password Ownership & Permissions Matrix */}
      <div className="tt-admin-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 12,
          }}
        >
          <div>
            <h3 style={{ fontSize: "1.06rem", color: "var(--jade-900)" }}>
              Bảng Quản trị Quyền Kênh (Chính chủ — Không lưu mật khẩu MXH)
            </h3>
            <p style={{ fontSize: "0.82rem", color: "var(--ink-600)", marginTop: 2 }}>
              Mạng xã hội phân quyền theo cơ chế chính thức của từng nền tảng. Hệ thống web &amp; Firestore tuyệt đối không lưu mật khẩu hay cookie MXH.
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                setPermDrafts(hubState.permissions);
                setEditingPerms((v) => !v);
              }}
            >
              {editingPerms ? "Đóng chỉnh sửa" : "Cập nhật phân quyền"}
            </button>
          )}
        </div>

        {editingPerms && isAdmin ? (
          <form onSubmit={handleSavePermissions} style={{ display: "grid", gap: 12 }}>
            {permDrafts.map((row, idx) => (
              <div
                key={row.channelId}
                style={{
                  border: "1px solid var(--ink-200)",
                  borderRadius: 12,
                  padding: 12,
                  display: "grid",
                  gap: 8,
                }}
              >
                <strong style={{ color: "var(--jade-900)" }}>{row.channelName}</strong>
                <div className="form-grid-2">
                  <div className="form-group">
                    <label>Chủ kênh chính chủ</label>
                    <input
                      type="text"
                      className="form-control"
                      value={row.primaryOwner}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPermDrafts((prev) =>
                          prev.map((p, i) => (i === idx ? { ...p, primaryOwner: val } : p))
                        );
                      }}
                    />
                  </div>
                  <div className="form-group">
                    <label>Phương thức phân quyền nền tảng</label>
                    <input
                      type="text"
                      className="form-control"
                      value={row.authMethod}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPermDrafts((prev) =>
                          prev.map((p, i) => (i === idx ? { ...p, authMethod: val } : p))
                        );
                      }}
                    />
                  </div>
                </div>
                <div className="form-grid-2">
                  <div className="form-group">
                    <label>Phạm vi Trợ lý</label>
                    <input
                      type="text"
                      className="form-control"
                      value={row.assistantScope}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPermDrafts((prev) =>
                          prev.map((p, i) => (i === idx ? { ...p, assistantScope: val } : p))
                        );
                      }}
                    />
                  </div>
                  <div className="form-group">
                    <label>Ghi chú bảo mật</label>
                    <input
                      type="text"
                      className="form-control"
                      value={row.securityNote}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPermDrafts((prev) =>
                          prev.map((p, i) => (i === idx ? { ...p, securityNote: val } : p))
                        );
                      }}
                    />
                  </div>
                </div>
              </div>
            ))}
            <div>
              <button type="submit" className="btn btn-primary btn-sm" disabled={savingPerms}>
                {savingPerms ? "Đang lưu..." : "Lưu Bảng Quyền Kênh"}
              </button>
            </div>
          </form>
        ) : (
          <div className="tt-admin-table-wrap">
            <table className="tt-admin-table">
              <thead>
                <tr>
                  <th>Kênh ThuysTalk</th>
                  <th>Chính chủ (Admin)</th>
                  <th>Phạm vi Trợ lý (Assistant)</th>
                  <th>Cơ chế phân quyền &amp; Bảo mật</th>
                </tr>
              </thead>
              <tbody>
                {hubState.permissions.map((row) => (
                  <tr key={row.channelId}>
                    <td>
                      <strong>{row.channelName}</strong>
                      <div>
                        <a
                          href={row.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ fontSize: "0.76rem", color: "#C85609" }}
                        >
                          {row.officialUrl}
                        </a>
                      </div>
                    </td>
                    <td>{row.primaryOwner}</td>
                    <td>{row.assistantScope}</td>
                    <td>
                      <div style={{ fontWeight: 600, color: "var(--jade-900)" }}>
                        {row.authMethod}
                      </div>
                      <div style={{ fontSize: "0.78rem", color: "var(--ink-600)", marginTop: 4 }}>
                        {row.securityNote}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}
