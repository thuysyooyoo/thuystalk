"use client";

import { useState } from "react";
import type { CmsRole, LeadRecord, LeadStatus } from "@/lib/content/types";

interface AdminLeadsTabProps {
  userRole: CmsRole;
  leads: LeadRecord[];
  onRefresh: () => Promise<void>;
  onNotice: (kind: "success" | "error", text: string) => void;
}

const STATUS_LABELS: Record<LeadStatus, string> = {
  new: "Mới tiếp nhận",
  contacted: "Đã liên hệ",
  done: "Hoàn thành",
};

export function AdminLeadsTab({
  userRole,
  leads,
  onRefresh,
  onNotice,
}: AdminLeadsTabProps) {
  const isAdmin = userRole === "admin";
  const [filter, setFilter] = useState<"all" | LeadStatus>("all");
  const [search, setSearch] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newTopic, setNewTopic] = useState("");
  const [newMessage, setNewMessage] = useState("");
  const [creating, setCreating] = useState(false);

  async function handleCreateLead(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/admin/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          phone: newPhone,
          email: newEmail,
          topic: newTopic,
          message: newMessage,
          status: "new",
          source: "admin-manual",
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        onNotice("error", data.error || "Không thể thêm khách tư vấn.");
        return;
      }
      onNotice("success", "Đã thêm khách hàng tư vấn mới.");
      setNewName("");
      setNewPhone("");
      setNewEmail("");
      setNewTopic("");
      setNewMessage("");
      setShowAddForm(false);
      await onRefresh();
    } catch {
      onNotice("error", "Lỗi kết nối khi thêm khách hàng.");
    } finally {
      setCreating(false);
    }
  }

  async function updateStatus(id: string, status: LeadStatus) {
    const res = await fetch("/api/admin/leads", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) {
      onNotice("success", "Đã cập nhật trạng thái khách hàng.");
      await onRefresh();
    } else {
      onNotice("error", "Không thể cập nhật trạng thái.");
    }
  }

  async function removeLead(id: string) {
    if (!isAdmin) return;
    const res = await fetch("/api/admin/leads", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      onNotice("success", "Đã xóa yêu cầu tư vấn.");
      await onRefresh();
    } else {
      const err = (await res.json().catch(() => null)) as { error?: string } | null;
      onNotice("error", err?.error || "Không thể xóa yêu cầu.");
    }
  }

  const q = search.trim().toLowerCase();
  const visible = leads.filter((l) => {
    const matchStatus = filter === "all" || l.status === filter;
    const matchQ =
      !q ||
      l.name.toLowerCase().includes(q) ||
      l.phone.toLowerCase().includes(q) ||
      l.email.toLowerCase().includes(q) ||
      l.topic.toLowerCase().includes(q);
    return matchStatus && matchQ;
  });

  function exportCsvFromServer() {
    if (!isAdmin) return;
    window.location.href = "/api/admin/leads/export";
  }

  return (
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
          Danh sách Khách hàng đăng ký tư vấn ({visible.length})
        </h2>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input
            type="search"
            className="form-control"
            style={{ width: 220 }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm tên, SĐT, email..."
          />
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setShowAddForm((v) => !v)}
          >
            {showAddForm ? "Đóng form" : "+ Thêm khách tư vấn"}
          </button>
          {isAdmin && (
            <button type="button" className="btn btn-jade btn-sm" onClick={exportCsvFromServer}>
              Xuất CSV an toàn
            </button>
          )}
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleCreateLead}
          style={{
            background: "#f8faf9",
            border: "1px solid var(--ink-200)",
            borderRadius: 12,
            padding: 14,
            marginBottom: 16,
            display: "grid",
            gap: 10,
          }}
        >
          <strong style={{ fontSize: "0.94rem", color: "var(--jade-900)" }}>
            Ghi nhận khách tư vấn mới từ kênh Facebook / YouTube / Zalo
          </strong>
          <div className="form-grid-2">
            <div className="form-group">
              <label>Họ tên khách hàng *</label>
              <input
                type="text"
                className="form-control"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Số điện thoại / Zalo *</label>
              <input
                type="text"
                className="form-control"
                required
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
              />
            </div>
          </div>
          <div className="form-grid-2">
            <div className="form-group">
              <label>Email (nếu có)</label>
              <input
                type="email"
                className="form-control"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Chủ đề tư vấn *</label>
              <input
                type="text"
                className="form-control"
                required
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                placeholder="VD: Mã HS & C/O Form E"
              />
            </div>
          </div>
          <div className="form-group">
            <label>Nội dung / Tình huống *</label>
            <textarea
              className="form-control"
              rows={2}
              required
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
            />
          </div>
          <div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={creating}>
              {creating ? "Đang lưu..." : "Lưu Khách tư vấn"}
            </button>
          </div>
        </form>
      )}

      <div className="filter-tabs" style={{ marginBottom: 14 }}>
        <button
          type="button"
          className={`filter-tab${filter === "all" ? " active" : ""}`}
          onClick={() => setFilter("all")}
        >
          Tất cả ({leads.length})
        </button>
        {Object.entries(STATUS_LABELS).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            className={`filter-tab${filter === k ? " active" : ""}`}
            onClick={() => setFilter(k as LeadStatus)}
          >
            {lbl}
          </button>
        ))}
      </div>

      <div className="tt-admin-table-wrap">
        <table className="tt-admin-table">
          <thead>
            <tr>
              <th>Khách hàng</th>
              <th>Chủ đề &amp; Nội dung</th>
              <th>Trạng thái</th>
              {isAdmin && <th>Thao tác</th>}
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 ? (
              <tr>
                <td colSpan={isAdmin ? 4 : 3} style={{ color: "var(--ink-500)", textAlign: "center", padding: 24 }}>
                  Chưa có yêu cầu tư vấn nào phù hợp.
                </td>
              </tr>
            ) : (
              visible.map((lead) => (
                <tr key={lead.id}>
                  <td>
                    <strong>{lead.name}</strong>
                    <div style={{ fontSize: "0.8rem", color: "var(--ink-600)" }}>{lead.phone}</div>
                    <div style={{ fontSize: "0.78rem", color: "var(--ink-500)" }}>{lead.email}</div>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600, color: "var(--jade-900)" }}>{lead.topic}</div>
                    <div style={{ fontSize: "0.82rem", color: "var(--ink-700)", marginTop: 4 }}>
                      {lead.message}
                    </div>
                  </td>
                  <td>
                    <select
                      className="form-control"
                      style={{ minWidth: 140 }}
                      value={lead.status}
                      onChange={(e) => updateStatus(lead.id, e.target.value as LeadStatus)}
                    >
                      {Object.entries(STATUS_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </td>
                  {isAdmin && (
                    <td>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => removeLead(lead.id)}
                      >
                        Xóa
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
