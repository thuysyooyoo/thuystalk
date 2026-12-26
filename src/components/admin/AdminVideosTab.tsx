"use client";

import { useState } from "react";
import Link from "next/link";
import type {
  CmsRole,
  ContentPublishStatus,
  VideoCategoryCode,
  VideoEpisode,
} from "@/lib/content/types";

interface AdminVideosTabProps {
  userRole: CmsRole;
  videos: VideoEpisode[];
  onRefresh: () => Promise<void>;
  onNotice: (kind: "success" | "error", text: string) => void;
}

const PUBLISH_STATUS_LABELS: Record<ContentPublishStatus, string> = {
  draft: "Bản nháp",
  pending_review: "Chờ duyệt",
  revision_requested: "Yêu cầu sửa",
  approved: "Đã duyệt",
  scheduled: "Hẹn giờ đăng",
  published: "Đang hiển thị",
};

const LOCKED_LIVE_STATUSES = new Set<ContentPublishStatus>([
  "published",
  "approved",
  "scheduled",
]);

export function AdminVideosTab({
  userRole,
  videos,
  onRefresh,
  onNotice,
}: AdminVideosTabProps) {
  const isAdmin = userRole === "admin";
  const [editingId, setEditingId] = useState("");
  const [editingOriginalStatus, setEditingOriginalStatus] =
    useState<ContentPublishStatus | null>(null);
  const [editingRevisionNote, setEditingRevisionNote] = useState("");
  const [titleVi, setTitleVi] = useState("");
  const [slug, setSlug] = useState("");
  const [cm, setCm] = useState<VideoCategoryCode>("CM2");
  const [publishStatus, setPublishStatus] = useState<ContentPublishStatus>(
    isAdmin ? "published" : "draft"
  );
  const [scheduledAt, setScheduledAt] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("https://www.youtube.com/@thuystalk");
  const [duration, setDuration] = useState("08:00");
  const [date, setDate] = useState("12/2026");
  const [descVi, setDescVi] = useState("");
  const [summaryHtmlVi, setSummaryHtmlVi] = useState(
    "<h2>1. Điểm chính từ video</h2>\n<p>Nội dung tóm tắt...</p>"
  );
  const [saving, setSaving] = useState(false);

  const isAssistantLockedItem =
    !isAdmin &&
    Boolean(editingId) &&
    Boolean(editingOriginalStatus && LOCKED_LIVE_STATUSES.has(editingOriginalStatus));

  function startNew() {
    setEditingId("");
    setEditingOriginalStatus(null);
    setEditingRevisionNote("");
    setTitleVi("");
    setSlug("");
    setCm("CM2");
    setPublishStatus(isAdmin ? "published" : "draft");
    setScheduledAt("");
    setYoutubeUrl("https://www.youtube.com/@thuystalk");
    setDuration("08:00");
    setDate("12/2026");
    setDescVi("");
    setSummaryHtmlVi("<h2>1. Điểm chính từ video</h2>\n<p>Nội dung tóm tắt...</p>");
  }

  function startEdit(v: VideoEpisode) {
    const effectiveStatus: ContentPublishStatus = v.publishStatus || "published";
    setEditingId(v.id);
    setEditingOriginalStatus(effectiveStatus);
    setEditingRevisionNote(v.revisionNote || "");
    setTitleVi(v.title.vi);
    setSlug(v.slug);
    setCm(v.cm);
    setPublishStatus(
      !isAdmin && LOCKED_LIVE_STATUSES.has(effectiveStatus)
        ? effectiveStatus
        : !isAdmin && effectiveStatus !== "pending_review"
        ? "draft"
        : effectiveStatus
    );
    setScheduledAt(v.scheduledAt || "");
    setYoutubeUrl(v.youtubeUrl);
    setDuration(v.duration);
    setDate(v.date);
    setDescVi(v.desc.vi);
    setSummaryHtmlVi(v.summaryHtml.vi);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (isAssistantLockedItem) {
      onNotice("error", "Vai trò Trợ lý không được phép sửa video đã duyệt hoặc đang hiển thị.");
      return;
    }
    setSaving(true);
    try {
      const cleanSlug =
        slug.trim() ||
        titleVi
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[đĐ]/g, "d")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 80) ||
        `video-${Date.now()}`;
      const id = editingId || `vid-${cleanSlug.slice(0, 40)}`;
      const res = await fetch("/api/admin/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "video",
          id,
          slug: cleanSlug,
          cm,
          publishStatus,
          scheduledAt: publishStatus === "scheduled" ? scheduledAt : undefined,
          youtubeUrl,
          duration,
          date,
          titleVi,
          descVi,
          summaryHtmlVi,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        onNotice("error", data.error || "Không thể lưu video.");
        return;
      }
      onNotice(
        "success",
        publishStatus === "published"
          ? "Đã xuất bản video & cập nhật trang Video SEO."
          : `Đã lưu video ở trạng thái "${PUBLISH_STATUS_LABELS[publishStatus]}".`
      );
      await onRefresh();
    } catch {
      onNotice("error", "Lỗi kết nối khi lưu video.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!isAdmin) return;
    const res = await fetch("/api/admin/content", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "video", id }),
    });
    if (res.ok) {
      onNotice("success", "Đã xóa video.");
      if (editingId === id) startNew();
      await onRefresh();
    } else {
      const err = (await res.json().catch(() => null)) as { error?: string } | null;
      onNotice("error", err?.error || "Không thể xóa video.");
    }
  }

  return (
    <div className="tt-admin-split">
      <div className="tt-admin-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h2 style={{ fontSize: "1.05rem", color: "var(--jade-900)" }}>
            Video ({videos.length})
          </h2>
          <button type="button" className="btn btn-jade btn-sm" onClick={startNew}>
            + Thêm video
          </button>
        </div>

        <div className="tt-admin-list">
          {videos.map((v) => {
            const st: ContentPublishStatus = v.publishStatus || "published";
            const isLocked = !isAdmin && LOCKED_LIVE_STATUSES.has(st);
            return (
              <div
                key={v.id}
                className={`tt-admin-list-item${editingId === v.id ? " active" : ""}`}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                  <span style={{ fontSize: "0.74rem", fontWeight: 700, color: "var(--jade-800)" }}>
                    {v.cmLabel.vi} · {v.date}
                  </span>
                  <span className={`tt-hub-pill status-${st}`}>
                    {PUBLISH_STATUS_LABELS[st]}
                  </span>
                </div>
                <strong style={{ fontSize: "0.88rem" }}>{v.title.vi}</strong>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => startEdit(v)}
                  >
                    {isLocked ? "Xem chi tiết" : "Sửa"}
                  </button>
                  {st === "published" && (
                    <Link href={`/video/${v.slug}`} target="_blank" className="btn btn-outline btn-sm">
                      Xem
                    </Link>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => handleDelete(v.id)}
                    >
                      Xóa
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <form onSubmit={handleSave} className="tt-admin-card" style={{ display: "grid", gap: 12 }}>
        <h2 style={{ fontSize: "1.08rem", color: "var(--jade-900)" }}>
          {editingId ? "Chỉnh sửa Video" : "Thêm Video mới"}
        </h2>

        {isAssistantLockedItem && (
          <div className="tt-inline-alert error" style={{ marginTop: 0 }}>
            Video đang ở trạng thái <strong>{editingOriginalStatus ? PUBLISH_STATUS_LABELS[editingOriginalStatus] : ""}</strong>. Vai trò Trợ lý không được phép sửa đè nội dung đã duyệt hoặc đang hiển thị công khai — hãy bấm &ldquo;+ Thêm video&rdquo; để tạo bản nháp mới.
          </div>
        )}

        {editingRevisionNote && (
          <div className="tt-inline-alert success" style={{ marginTop: 0, background: "#fffbeb", borderColor: "#fcd34d", color: "#92400e" }}>
            <strong>Ghi chú yêu cầu sửa:</strong> {editingRevisionNote}
          </div>
        )}

        <div className="form-grid-2">
          <div className="form-group">
            <label>Tiêu đề Video *</label>
            <input
              type="text"
              className="form-control"
              required
              disabled={isAssistantLockedItem}
              value={titleVi}
              onChange={(e) => setTitleVi(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label>Slug SEO *</label>
            <input
              type="text"
              className="form-control"
              required
              disabled={isAssistantLockedItem}
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-"))}
            />
          </div>
        </div>

        <div className="form-grid-2">
          <div className="form-group">
            <label>Chuyên mục</label>
            <select
              className="form-control"
              disabled={isAssistantLockedItem}
              value={cm}
              onChange={(e) => setCm(e.target.value as VideoCategoryCode)}
            >
              <option value="CM1">CM1: Văn bản nóng</option>
              <option value="CM2">CM2: XNK easy</option>
              <option value="CM3">CM3: Câu chuyện thương mại quốc tế</option>
              <option value="CM4">CM4: Chuyện nghề</option>
            </select>
          </div>
          <div className="form-group">
            <label>Trạng thái xuất bản</label>
            <select
              className="form-control"
              disabled={isAssistantLockedItem}
              value={publishStatus}
              onChange={(e) => setPublishStatus(e.target.value as ContentPublishStatus)}
            >
              <option value="draft">Bản nháp (draft)</option>
              <option value="pending_review">Chờ duyệt (pending_review)</option>
              {isAdmin && (
                <>
                  <option value="revision_requested">Yêu cầu sửa</option>
                  <option value="approved">Đã duyệt</option>
                  <option value="scheduled">Hẹn giờ xuất bản</option>
                  <option value="published">Xuất bản công khai</option>
                </>
              )}
            </select>
          </div>
        </div>

        {isAdmin && publishStatus === "scheduled" && (
          <div className="form-group">
            <label>Thời điểm hẹn giờ xuất bản (ISO +07:00) *</label>
            <input
              type="text"
              className="form-control"
              required
              placeholder="2026-12-26T09:00:00+07:00"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
            />
          </div>
        )}

        <div className="form-group">
          <label>Link YouTube (watch / youtu.be / kênh)</label>
          <input
            type="url"
            className="form-control"
            required
            disabled={isAssistantLockedItem}
            value={youtubeUrl}
            onChange={(e) => setYoutubeUrl(e.target.value)}
          />
        </div>

        <div className="form-grid-2">
          <div className="form-group">
            <label>Thời lượng (VD: 10:15)</label>
            <input
              type="text"
              className="form-control"
              disabled={isAssistantLockedItem}
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label>Tháng/Năm phát hành (VD: 12/2026)</label>
            <input
              type="text"
              className="form-control"
              disabled={isAssistantLockedItem}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>

        <div className="form-group">
          <label>Mô tả ngắn *</label>
          <textarea
            className="form-control"
            rows={2}
            required
            disabled={isAssistantLockedItem}
            value={descVi}
            onChange={(e) => setDescVi(e.target.value)}
          />
        </div>

        <div className="form-group">
          <label>Nội dung tóm tắt chi tiết (HTML)</label>
          <textarea
            className="form-control"
            rows={7}
            required
            disabled={isAssistantLockedItem}
            value={summaryHtmlVi}
            onChange={(e) => setSummaryHtmlVi(e.target.value)}
          />
        </div>

        <div>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={saving || isAssistantLockedItem}
          >
            {saving
              ? "Đang lưu..."
              : isAdmin
              ? "Lưu Video"
              : "Lưu Nháp / Gửi Chờ Duyệt"}
          </button>
        </div>
      </form>
    </div>
  );
}
