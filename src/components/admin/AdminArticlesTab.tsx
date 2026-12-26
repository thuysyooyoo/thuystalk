"use client";

import { useState } from "react";
import Link from "next/link";
import type {
  ArticlePillarCode,
  CmsRole,
  ContentPublishStatus,
  LegalArticle,
  VideoEpisode,
} from "@/lib/content/types";

interface AdminArticlesTabProps {
  userRole: CmsRole;
  articles: LegalArticle[];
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

function slugifyVi(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

export function AdminArticlesTab({
  userRole,
  articles,
  videos,
  onRefresh,
  onNotice,
}: AdminArticlesTabProps) {
  const isAdmin = userRole === "admin";
  const [editingId, setEditingId] = useState("");
  const [editingOriginalStatus, setEditingOriginalStatus] =
    useState<ContentPublishStatus | null>(null);
  const [editingRevisionNote, setEditingRevisionNote] = useState("");
  const [titleVi, setTitleVi] = useState("");
  const [slug, setSlug] = useState("");
  const [pillar, setPillar] = useState<ArticlePillarCode>("TN");
  const [publishStatus, setPublishStatus] = useState<ContentPublishStatus>(
    isAdmin ? "published" : "draft"
  );
  const [scheduledAt, setScheduledAt] = useState("");
  const [photoSlot, setPhotoSlot] = useState("customsAward");
  const [customCover, setCustomCover] = useState("");
  const [coverAltVi, setCoverAltVi] = useState("");
  const [excerptVi, setExcerptVi] = useState("");
  const [bodyVi, setBodyVi] = useState("");
  const [seoTitle, setSeoTitle] = useState("");
  const [metaDescription, setMetaDescription] = useState("");
  const [focusKeyword, setFocusKeyword] = useState("");
  const [tagsRaw, setTagsRaw] = useState("");
  const [linkToInsert, setLinkToInsert] = useState("/tra-cuu");
  const [uploading, setUploading] = useState(false);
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
    setPillar("TN");
    setPublishStatus(isAdmin ? "published" : "draft");
    setScheduledAt("");
    setPhotoSlot("customsAward");
    setCustomCover("");
    setCoverAltVi("");
    setExcerptVi("");
    setBodyVi("<h2>1. Bối cảnh &amp; quy định áp dụng</h2>\n<p>Nội dung phân tích chi tiết...</p>");
    setSeoTitle("");
    setMetaDescription("");
    setFocusKeyword("");
    setTagsRaw("");
  }

  function startEdit(a: LegalArticle) {
    const effectiveStatus: ContentPublishStatus = a.publishStatus || "published";
    setEditingId(a.id);
    setEditingOriginalStatus(effectiveStatus);
    setEditingRevisionNote(a.revisionNote || "");
    setTitleVi(a.title.vi);
    setSlug(a.slug);
    setPillar(a.pillar);
    setPublishStatus(
      !isAdmin && LOCKED_LIVE_STATUSES.has(effectiveStatus)
        ? effectiveStatus
        : !isAdmin && effectiveStatus !== "pending_review"
        ? "draft"
        : effectiveStatus
    );
    setScheduledAt(a.scheduledAt || "");
    setPhotoSlot(a.photoSlot || "customsAward");
    setCustomCover(a.customCover || "");
    setCoverAltVi(a.coverAlt.vi);
    setExcerptVi(a.excerpt.vi);
    setBodyVi(a.body.vi);
    setSeoTitle(a.seoTitle || "");
    setMetaDescription(a.metaDescription || "");
    setFocusKeyword(a.focusKeyword || "");
    setTagsRaw((a.tags || []).join(", "));
  }

  async function handleUploadCover(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/admin/upload-image", { method: "POST", body: form });
      const data = (await res.json()) as { ok?: boolean; url?: string; error?: string };
      if (!res.ok || !data.ok || !data.url) {
        onNotice("error", data.error || "Tải ảnh thất bại.");
        return;
      }
      setCustomCover(data.url);
      onNotice("success", "Đã tải ảnh lên thành công.");
    } catch {
      onNotice("error", "Không thể tải ảnh lên máy chủ.");
    } finally {
      setUploading(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (isAssistantLockedItem) {
      onNotice("error", "Vai trò Trợ lý không được phép chỉnh sửa bài viết đã duyệt hoặc đang hiển thị.");
      return;
    }
    setSaving(true);
    try {
      const cleanSlug = slug.trim() || slugifyVi(titleVi) || `bai-viet-${Date.now()}`;
      const id = editingId || `art-${cleanSlug.slice(0, 48)}`;
      const res = await fetch("/api/admin/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "article",
          id,
          slug: cleanSlug,
          pillar,
          publishStatus,
          scheduledAt: publishStatus === "scheduled" ? scheduledAt : undefined,
          photoSlot,
          customCover,
          coverAltVi: coverAltVi || titleVi,
          titleVi,
          excerptVi,
          bodyVi,
          seoTitle: seoTitle || titleVi,
          metaDescription: metaDescription || excerptVi,
          focusKeyword,
          tags: tagsRaw
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        onNotice("error", data.error || "Không thể lưu bài viết.");
        return;
      }
      onNotice(
        "success",
        publishStatus === "published"
          ? "Đã xuất bản bài viết SEO & cập nhật sitemap."
          : `Đã lưu bài viết ở trạng thái "${PUBLISH_STATUS_LABELS[publishStatus]}".`
      );
      await onRefresh();
    } catch {
      onNotice("error", "Lỗi kết nối khi lưu bài viết.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!isAdmin) return;
    const res = await fetch("/api/admin/content", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "article", id }),
    });
    if (res.ok) {
      onNotice("success", "Đã xóa bài viết.");
      if (editingId === id) startNew();
      await onRefresh();
    } else {
      const err = (await res.json().catch(() => null)) as { error?: string } | null;
      onNotice("error", err?.error || "Không thể xóa bài viết.");
    }
  }

  function appendSnippet(snippet: string) {
    setBodyVi((prev) => `${prev}\n${snippet}`);
  }

  // 8-point live SEO checks
  const kwLower = focusKeyword.trim().toLowerCase();
  const bodyPlain = bodyVi.replace(/<[^>]+>/g, " ").trim();
  const seoChecks = [
    { label: "SEO Title (20–65 ký tự)", pass: seoTitle.length >= 20 && seoTitle.length <= 65 },
    {
      label: "Meta Description (70–160 ký tự)",
      pass: metaDescription.length >= 70 && metaDescription.length <= 160,
    },
    { label: "Có Focus Keyword", pass: Boolean(kwLower) },
    {
      label: "Từ khóa nằm trong tiêu đề",
      pass: Boolean(kwLower) && (seoTitle || titleVi).toLowerCase().includes(kwLower),
    },
    { label: "Slug chuẩn SEO (a-z0-9-)", pass: /^[a-z0-9-]{4,}$/.test(slug) },
    { label: "Có thẻ tiêu đề mục <h2>", pass: /<h2\b/i.test(bodyVi) },
    { label: "Có Internal Link (/...)", pass: /href="\/(bai-viet|video|tra-cuu|tai-lieu)/i.test(bodyVi) },
    { label: "Độ dài nội dung >= 250 ký tự", pass: bodyPlain.length >= 250 },
  ];

  const internalOptions = [
    { label: "Trang Tra cứu Pháp lý & Kho E (/tra-cuu)", url: "/tra-cuu" },
    { label: "Trang Tài liệu thực tế (/tai-lieu)", url: "/tai-lieu" },
    ...articles
      .filter((a) => !a.publishStatus || a.publishStatus === "published")
      .map((a) => ({ label: `Bài viết: ${a.title.vi}`, url: `/bai-viet/${a.slug}` })),
    ...videos
      .filter((v) => !v.publishStatus || v.publishStatus === "published")
      .map((v) => ({ label: `Video: ${v.title.vi}`, url: `/video/${v.slug}` })),
  ];

  return (
    <div className="tt-admin-split">
      <div className="tt-admin-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h2 style={{ fontSize: "1.05rem", color: "var(--jade-900)" }}>
            Bài viết ({articles.length})
          </h2>
          <button type="button" className="btn btn-jade btn-sm" onClick={startNew}>
            + Viết bài mới
          </button>
        </div>

        <div className="tt-admin-list">
          {articles.map((a) => {
            const st: ContentPublishStatus = a.publishStatus || "published";
            const isLocked = !isAdmin && LOCKED_LIVE_STATUSES.has(st);
            return (
              <div
                key={a.id}
                className={`tt-admin-list-item${editingId === a.id ? " active" : ""}`}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                  <span style={{ fontSize: "0.74rem", fontWeight: 700, color: "var(--jade-800)" }}>
                    {a.pillarLabel.vi} · {a.date}
                  </span>
                  <span className={`tt-hub-pill status-${st}`}>
                    {PUBLISH_STATUS_LABELS[st]}
                  </span>
                </div>
                <strong style={{ fontSize: "0.88rem" }}>{a.title.vi}</strong>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => startEdit(a)}
                  >
                    {isLocked ? "Xem chi tiết" : "Sửa"}
                  </button>
                  {st === "published" && (
                    <Link
                      href={`/bai-viet/${a.slug}`}
                      target="_blank"
                      className="btn btn-outline btn-sm"
                    >
                      Xem
                    </Link>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => handleDelete(a.id)}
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
          {editingId ? "Chỉnh sửa Bài viết SEO" : "Tạo Bài viết SEO mới"}
        </h2>

        {isAssistantLockedItem && (
          <div className="tt-inline-alert error" style={{ marginTop: 0 }}>
            Bài viết đang ở trạng thái <strong>{editingOriginalStatus ? PUBLISH_STATUS_LABELS[editingOriginalStatus] : ""}</strong>. Vai trò Trợ lý không được phép sửa đè nội dung đã duyệt hoặc đang hiển thị công khai — hãy bấm &ldquo;+ Viết bài mới&rdquo; để tạo bản nháp mới.
          </div>
        )}

        {editingRevisionNote && (
          <div className="tt-inline-alert success" style={{ marginTop: 0, background: "#fffbeb", borderColor: "#fcd34d", color: "#92400e" }}>
            <strong>Ghi chú yêu cầu sửa:</strong> {editingRevisionNote}
          </div>
        )}

        <div className="form-grid-2">
          <div className="form-group">
            <label>Tiêu đề bài viết *</label>
            <input
              type="text"
              className="form-control"
              required
              disabled={isAssistantLockedItem}
              value={titleVi}
              onChange={(e) => {
                setTitleVi(e.target.value);
                if (!editingId && !slug) setSlug(slugifyVi(e.target.value));
              }}
            />
          </div>
          <div className="form-group">
            <label>Đường dẫn SEO (Slug) *</label>
            <input
              type="text"
              className="form-control"
              required
              disabled={isAssistantLockedItem}
              value={slug}
              onChange={(e) => setSlug(slugifyVi(e.target.value))}
            />
          </div>
        </div>

        <div className="form-grid-2">
          <div className="form-group">
            <label>Chuyên mục</label>
            <select
              className="form-control"
              disabled={isAssistantLockedItem}
              value={pillar}
              onChange={(e) => setPillar(e.target.value as ArticlePillarCode)}
            >
              <option value="TN">Tin Ngành (TN)</option>
              <option value="CS">Case Study (CS)</option>
              <option value="HT">Hướng Dẫn Thực Hành (HT)</option>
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
            <label>Thời điểm hẹn giờ xuất bản (ISO +07:00, VD: 2026-12-26T09:00:00+07:00) *</label>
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
          <label>Ảnh bìa mặc định hoặc Tải ảnh từ máy</label>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <select
              className="form-control"
              style={{ flex: 1 }}
              disabled={isAssistantLockedItem}
              value={photoSlot}
              onChange={(e) => setPhotoSlot(e.target.value)}
            >
              <option value="customsAward">Ảnh Hội nghị Hải quan</option>
              <option value="aboutSpeaker">Ảnh Diễn giả</option>
              <option value="consultHost">Ảnh Chân dung</option>
            </select>
            <label className="btn btn-outline btn-sm" style={{ cursor: isAssistantLockedItem ? "not-allowed" : "pointer" }}>
              {uploading ? "Đang tải..." : "Tải ảnh (.webp/.png/.jpg)"}
              <input
                type="file"
                accept=".webp,.png,.jpg,.jpeg"
                disabled={isAssistantLockedItem}
                style={{ display: "none" }}
                onChange={handleUploadCover}
              />
            </label>
          </div>
          {customCover && (
            <div style={{ fontSize: "0.76rem", color: "var(--jade-800)", marginTop: 4 }}>
              Ảnh riêng: {customCover}
            </div>
          )}
        </div>

        <div className="form-group">
          <label>Tóm tắt ngắn (hiển thị ngoài thẻ bài viết) *</label>
          <textarea
            className="form-control"
            rows={2}
            required
            disabled={isAssistantLockedItem}
            value={excerptVi}
            onChange={(e) => setExcerptVi(e.target.value)}
          />
        </div>

        <div className="form-group">
          <label>Nội dung chi tiết (HTML sạch)</label>
          <div className="tt-editor-toolbar">
            <button
              type="button"
              className="tt-editor-btn"
              disabled={isAssistantLockedItem}
              onClick={() => appendSnippet("<h2>Tiêu đề mục mới</h2>")}
            >
              + H2
            </button>
            <button
              type="button"
              className="tt-editor-btn"
              disabled={isAssistantLockedItem}
              onClick={() => appendSnippet("<h3>Mục nhỏ</h3>")}
            >
              + H3
            </button>
            <button
              type="button"
              className="tt-editor-btn"
              disabled={isAssistantLockedItem}
              onClick={() => appendSnippet("<p><strong>Điểm nhấn:</strong> Nội dung...</p>")}
            >
              + Đoạn nhấn mạnh
            </button>
            <button
              type="button"
              className="tt-editor-btn"
              disabled={isAssistantLockedItem}
              onClick={() => appendSnippet("<ul><li>Ý 1</li><li>Ý 2</li></ul>")}
            >
              + Danh sách
            </button>
            <select
              className="tt-editor-btn"
              disabled={isAssistantLockedItem}
              value={linkToInsert}
              onChange={(e) => setLinkToInsert(e.target.value)}
              style={{ maxWidth: 230 }}
            >
              {internalOptions.map((o) => (
                <option key={o.url} value={o.url}>
                  {o.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="tt-editor-btn"
              disabled={isAssistantLockedItem}
              onClick={() =>
                appendSnippet(`<p>Xem thêm: <a href="${linkToInsert}">${linkToInsert}</a></p>`)
              }
            >
              + Chèn Internal Link
            </button>
          </div>
          <textarea
            className="form-control"
            rows={9}
            required
            disabled={isAssistantLockedItem}
            value={bodyVi}
            onChange={(e) => setBodyVi(e.target.value)}
          />
        </div>

        <div className="form-grid-2">
          <div className="form-group">
            <label>SEO Title</label>
            <input
              type="text"
              className="form-control"
              disabled={isAssistantLockedItem}
              value={seoTitle}
              onChange={(e) => setSeoTitle(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label>Từ khóa trọng tâm (Focus Keyword)</label>
            <input
              type="text"
              className="form-control"
              disabled={isAssistantLockedItem}
              value={focusKeyword}
              onChange={(e) => setFocusKeyword(e.target.value)}
            />
          </div>
        </div>

        <div className="form-grid-2">
          <div className="form-group">
            <label>Meta Description</label>
            <textarea
              className="form-control"
              rows={2}
              disabled={isAssistantLockedItem}
              value={metaDescription}
              onChange={(e) => setMetaDescription(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label>Thẻ Tags (cách nhau dấu phẩy)</label>
            <textarea
              className="form-control"
              rows={2}
              disabled={isAssistantLockedItem}
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
            />
          </div>
        </div>

        <div className="cms-seo-checklist">
          {seoChecks.map((chk) => (
            <div
              key={chk.label}
              className={`cms-seo-check-item${chk.pass ? " pass" : ""}`}
            >
              {chk.pass ? "Đạt" : "Cần bổ sung"} · {chk.label}
            </div>
          ))}
        </div>

        <div>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={saving || isAssistantLockedItem}
          >
            {saving
              ? "Đang lưu bài viết..."
              : isAdmin
              ? "Lưu Bài viết SEO"
              : "Lưu Nháp / Gửi Chờ Duyệt"}
          </button>
        </div>
      </form>
    </div>
  );
}
