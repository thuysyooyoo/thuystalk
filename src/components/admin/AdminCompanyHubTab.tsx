"use client";

import { useState } from "react";
import type { CompanyLinkCategory, CompanyReportLink } from "@/lib/content/types";

interface AdminCompanyHubTabProps {
  links: CompanyReportLink[];
  onRefresh: () => Promise<void>;
  onNotice: (kind: "success" | "error", text: string) => void;
}

const CATEGORY_LABELS: Record<CompanyLinkCategory, string> = {
  BaoCaoKinhDoanh: "Báo cáo Kinh doanh & Điều hành",
  KenhTruyenThong: "Kênh Truyền thông & Thương hiệu",
  CongCuNoiBo: "Công cụ Nội bộ (ERP / CMS / Kho)",
  TaiLieuChienLuoc: "Tài liệu & Chiến lược",
};

export function AdminCompanyHubTab({
  links,
  onRefresh,
  onNotice,
}: AdminCompanyHubTabProps) {
  const [filterCat, setFilterCat] = useState<"all" | CompanyLinkCategory>("all");
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<CompanyLinkCategory>("BaoCaoKinhDoanh");
  const [url, setUrl] = useState("");
  const [owner, setOwner] = useState("");
  const [description, setDescription] = useState("");
  const [pinned, setPinned] = useState(true);
  const [saving, setSaving] = useState(false);

  function resetForm() {
    setEditingId("");
    setTitle("");
    setCategory("BaoCaoKinhDoanh");
    setUrl("");
    setOwner("");
    setDescription("");
    setPinned(true);
  }

  function startEdit(item: CompanyReportLink) {
    setEditingId(item.id);
    setTitle(item.title);
    setCategory(item.category);
    setUrl(item.url);
    setOwner(item.owner);
    setDescription(item.description);
    setPinned(item.pinned);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const id = editingId || `link-${Date.now()}`;
      const res = await fetch("/api/admin/company-links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          title,
          category,
          url,
          owner,
          description,
          pinned,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        onNotice("error", data.error || "Không thể lưu liên kết.");
        return;
      }
      onNotice("success", "Đã lưu liên kết báo cáo / kênh công ty.");
      resetForm();
      await onRefresh();
    } catch {
      onNotice("error", "Lỗi kết nối khi lưu liên kết.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch("/api/admin/company-links", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      onNotice("success", "Đã xóa liên kết.");
      if (editingId === id) resetForm();
      await onRefresh();
    } else {
      onNotice("error", "Không thể xóa liên kết này.");
    }
  }

  const q = search.trim().toLowerCase();
  const visible = links.filter((item) => {
    const matchCat = filterCat === "all" || item.category === filterCat;
    const matchQ =
      !q ||
      item.title.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.owner.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  return (
    <div className="tt-admin-split">
      <div className="tt-admin-card">
        <h2 style={{ fontSize: "1.08rem", color: "var(--jade-900)", marginBottom: 12 }}>
          {editingId ? "Cập nhật liên kết công ty" : "Thêm báo cáo / kênh công ty"}
        </h2>
        <form onSubmit={handleSave} style={{ display: "grid", gap: 10 }}>
          <div className="form-group">
            <label htmlFor="clTitle">Tên báo cáo / Kênh *</label>
            <input
              id="clTitle"
              type="text"
              className="form-control"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Báo cáo Doanh thu Tuần (Google Sheets)"
            />
          </div>
          <div className="form-group">
            <label htmlFor="clCat">Nhóm phân loại</label>
            <select
              id="clCat"
              className="form-control"
              value={category}
              onChange={(e) => setCategory(e.target.value as CompanyLinkCategory)}
            >
              {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="clUrl">Đường dẫn (bắt buộc https://) *</label>
            <input
              id="clUrl"
              type="url"
              className="form-control"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/..."
            />
          </div>
          <div className="form-group">
            <label htmlFor="clOwner">Bộ phận / Người phụ trách</label>
            <input
              id="clOwner"
              type="text"
              className="form-control"
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
              placeholder="VD: Phòng Kinh Doanh / Marketing"
            />
          </div>
          <div className="form-group">
            <label htmlFor="clDesc">Ghi chú ngắn</label>
            <textarea
              id="clDesc"
              className="form-control"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mô tả mục đích hoặc lịch cập nhật báo cáo..."
            />
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.86rem" }}>
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
            />
            <span>Ghim nổi bật lên đầu bảng điều hành</span>
          </label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
              {saving ? "Đang lưu..." : editingId ? "Lưu cập nhật" : "Thêm liên kết"}
            </button>
            {editingId && (
              <button type="button" className="btn btn-outline btn-sm" onClick={resetForm}>
                Hủy sửa
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="tt-admin-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 14,
          }}
        >
          <h2 style={{ fontSize: "1.12rem", color: "var(--jade-900)" }}>
            Trung tâm Liên kết Báo cáo &amp; Kênh Công ty ({visible.length})
          </h2>
          <input
            type="search"
            className="form-control"
            style={{ maxWidth: 260 }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm báo cáo, kênh, bộ phận..."
          />
        </div>

        <div className="filter-tabs" style={{ marginBottom: 16 }}>
          <button
            type="button"
            className={`filter-tab${filterCat === "all" ? " active" : ""}`}
            onClick={() => setFilterCat("all")}
          >
            Tất cả
          </button>
          {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              className={`filter-tab${filterCat === k ? " active" : ""}`}
              onClick={() => setFilterCat(k as CompanyLinkCategory)}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="tt-company-grid">
          {visible.map((item) => (
            <div
              key={item.id}
              className={`tt-company-card${item.pinned ? " pinned" : ""}`}
            >
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <span style={{ fontSize: "0.74rem", fontWeight: 700, color: "var(--jade-800)" }}>
                  {CATEGORY_LABELS[item.category]}
                </span>
                {item.pinned && (
                  <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "#C85609" }}>
                    Đã ghim
                  </span>
                )}
              </div>
              <strong style={{ fontSize: "0.96rem", color: "var(--ink-900)" }}>
                {item.title}
              </strong>
              {item.description && (
                <p style={{ fontSize: "0.82rem", color: "var(--ink-600)", margin: 0 }}>
                  {item.description}
                </p>
              )}
              {item.owner && (
                <span style={{ fontSize: "0.76rem", color: "var(--ink-500)" }}>
                  Phụ trách: {item.owner}
                </span>
              )}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: "auto", paddingTop: 6 }}>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-jade btn-sm"
                >
                  Mở liên kết &rarr;
                </a>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => startEdit(item)}
                >
                  Sửa
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => handleDelete(item.id)}
                >
                  Xóa
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
