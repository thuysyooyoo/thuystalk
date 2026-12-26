"use client";

import { useEffect, useState } from "react";
import { safeHttpsUrl } from "@/lib/security/sanitize";
import type {
  ChannelResultSummary,
  CmsRole,
  InboxMessageDeliveryMode,
  InboxStatus,
  OmnichannelThreadWithSla,
  ThuysTalkChannelId,
} from "@/lib/content/types";

interface AdminOmnichannelTabProps {
  userRole: CmsRole;
  summaries: ChannelResultSummary[];
  threads: OmnichannelThreadWithSla[];
  onRefresh: () => Promise<void>;
  onNotice: (kind: "success" | "error", text: string) => void;
}

const CHANNEL_LABELS: Record<ThuysTalkChannelId, string> = {
  facebook: "Facebook",
  youtube: "YouTube",
  zalo: "Zalo",
  website: "Website",
};

const STATUS_LABELS: Record<InboxStatus, string> = {
  new: "Mới tiếp nhận",
  in_progress: "Đang xử lý",
  waiting_customer: "Chờ khách",
  resolved: "Đã hoàn thành",
};

const DELIVERY_LABELS: Record<InboxMessageDeliveryMode, string> = {
  website_lead: "Form Website",
  email_sent: "Đã gửi Email",
  zalo_bridge_sent: "Đã gửi qua Zalo Bridge",
  manual_logged: "Đã ghi nhận thủ công",
  internal_note: "Ghi chú nội bộ",
};

const QUICK_REPLY_TEMPLATES: Array<{ label: string; text: string }> = [
  {
    label: "Chào & hỏi thông tin hàng (BANT)",
    text: "Dạ em chào Anh/Chị, cảm ơn Anh/Chị đã liên hệ ThuysTalk. Để chị Thúy và đội ngũ hỗ trợ chính xác nhất, Anh/Chị cho em xin thông tin tên hàng cụ thể, số lượng/thể tích dự kiến và thời gian mình dự kiến xuất nhập khẩu ạ?",
  },
  {
    label: "Chuyển tư vấn 1-1 với chị Thúy",
    text: "Dạ với tình huống kiểm tra mã HS và quy trình xuất nhập khẩu quốc tế trọn gói A–Z này, chị Thúy (0767.648.862) sẽ trực tiếp rà soát hồ sơ giúp mình. Anh/Chị cho em xin SĐT/Zalo tiện liên hệ để bên em kết nối lịch trao đổi chi tiết nhé ạ.",
  },
  {
    label: "Hướng dẫn rà soát chứng từ & thuế",
    text: "Dạ Anh/Chị có thể gửi trước Invoice, Packing List hoặc mô tả kỹ thuật sản phẩm (để rà soát mã HS và C/O ưu đãi thuế quan đúng quy định hải quan). Bên em sẽ phản hồi hướng xử lý giảm thiểu tối đa rủi ro hậu kiểm cho doanh nghiệp mình ạ.",
  },
];

function formatShortTime(iso: string | undefined): string {
  if (!iso) return "—";
  return iso.replace("T", " ").slice(0, 16);
}

export function AdminOmnichannelTab({
  userRole,
  summaries,
  threads,
  onRefresh,
  onNotice,
}: AdminOmnichannelTabProps) {
  const isAdmin = userRole === "admin";
  const [channelFilter, setChannelFilter] = useState<"all" | ThuysTalkChannelId>("all");
  const [slaFilter, setSlaFilter] = useState<"all" | "awaiting" | "breached" | "resolved">(
    "all"
  );
  const [searchQ, setSearchQ] = useState("");
  const [selectedId, setSelectedId] = useState<string>(threads[0]?.id || "");

  // Log new interaction form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newChannel, setNewChannel] = useState<ThuysTalkChannelId>("facebook");
  const [newName, setNewName] = useState("");
  const [newContact, setNewContact] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newSubject, setNewSubject] = useState("");
  const [newUrl, setNewUrl] = useState("https://www.facebook.com/Th.xuatnhapkhau");
  const [newMessage, setNewMessage] = useState("");
  const [creating, setCreating] = useState(false);

  // Reply composer
  const [replyText, setReplyText] = useState("");
  const [composerMode, setComposerMode] = useState<"send" | "log_manual" | "internal_note">(
    "send"
  );
  const [sendingReply, setSendingReply] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const visibleThreads = threads.filter((t) => {
    if (channelFilter !== "all" && t.channel !== channelFilter) return false;
    if (slaFilter === "awaiting" && !t.sla.awaitingResponse) return false;
    if (slaFilter === "breached" && !t.sla.isSlaBreached) return false;
    if (slaFilter === "resolved" && t.status !== "resolved") return false;
    const q = searchQ.trim().toLowerCase();
    if (q) {
      const hay = `${t.customerName} ${t.customerContact} ${t.subject}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const selectedThread =
    visibleThreads.find((t) => t.id === selectedId) ||
    threads.find((t) => t.id === selectedId) ||
    visibleThreads[0] ||
    null;

  useEffect(() => {
    if (!selectedThread) return;
    const isSocialManual =
      selectedThread.channel === "facebook" ||
      selectedThread.channel === "youtube";
    setComposerMode((prev) => {
      if (prev === "internal_note") return prev;
      if (isSocialManual && prev === "send") return "log_manual";
      return prev;
    });
  }, [selectedThread?.id, selectedThread?.channel]);

  async function handleCreateInteraction(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/admin/inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: newChannel,
          customerName: newName,
          customerContact: newContact,
          customerEmail: newEmail,
          subject: newSubject,
          channelUrl: newUrl,
          message: newMessage,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        thread?: OmnichannelThreadWithSla;
      };
      if (!res.ok || !data.ok) {
        onNotice("error", data.error || "Không thể ghi nhận tương tác.");
        return;
      }
      onNotice("success", "Đã ghi nhận tương tác vào Hộp thư đa kênh.");
      setShowAddForm(false);
      setNewName("");
      setNewContact("");
      setNewEmail("");
      setNewSubject("");
      setNewMessage("");
      if (data.thread?.id) setSelectedId(data.thread.id);
      await onRefresh();
    } finally {
      setCreating(false);
    }
  }

  async function handlePatchThread(
    threadId: string,
    updates: { status?: InboxStatus; assignee?: CmsRole; internalNote?: string },
    successMsg: string
  ) {
    setBusyAction(true);
    try {
      const res = await fetch("/api/admin/inbox", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threadId, ...updates }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        onNotice("error", data.error || "Không thể cập nhật hội thoại.");
        return;
      }
      onNotice("success", successMsg);
      await onRefresh();
    } finally {
      setBusyAction(false);
    }
  }

  async function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedThread || !replyText.trim()) return;

    if (composerMode === "internal_note") {
      await handlePatchThread(
        selectedThread.id,
        { internalNote: replyText.trim() },
        "Đã lưu ghi chú nội bộ."
      );
      setReplyText("");
      return;
    }

    setSendingReply(true);
    try {
      const effectiveMode =
        selectedThread.channel === "facebook" || selectedThread.channel === "youtube"
          ? "log_manual"
          : composerMode;

      const res = await fetch("/api/admin/inbox/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          threadId: selectedThread.id,
          text: replyText.trim(),
          mode: effectiveMode,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        deliveryMode?: InboxMessageDeliveryMode;
      };
      if (!res.ok || !data.ok) {
        onNotice("error", data.error || "Không thể gửi/lưu phản hồi.");
        return;
      }
      onNotice(
        "success",
        `Đã xử lý phản hồi (${DELIVERY_LABELS[data.deliveryMode || "manual_logged"]}).`
      );
      setReplyText("");
      await onRefresh();
    } finally {
      setSendingReply(false);
    }
  }

  async function handleConvertToLead(threadId: string) {
    setBusyAction(true);
    try {
      const res = await fetch("/api/admin/inbox/convert-lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threadId }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        leadId?: string;
        alreadyLinked?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        onNotice("error", data.error || "Không thể chuyển đổi thành Lead.");
        return;
      }
      onNotice(
        "success",
        data.alreadyLinked
          ? `Luồng này đã liên kết sẵn với Lead ${data.leadId}.`
          : `Đã chuyển thành Khách tư vấn (${data.leadId}).`
      );
      await onRefresh();
    } finally {
      setBusyAction(false);
    }
  }

  async function handleDeleteThread(threadId: string) {
    if (!isAdmin) return;
    setBusyAction(true);
    try {
      const res = await fetch("/api/admin/inbox", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threadId }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as { error?: string } | null;
        onNotice("error", err?.error || "Không thể xóa luồng hội thoại.");
        return;
      }
      onNotice("success", "Đã xóa luồng hội thoại.");
      setSelectedId("");
      await onRefresh();
    } finally {
      setBusyAction(false);
    }
  }

  const safeOpenUrl = selectedThread ? safeHttpsUrl(selectedThread.channelUrl) : null;

  return (
    <div style={{ display: "grid", gap: 18 }}>
      {/* 4-Channel Results Summary Strip */}
      <div className="tt-admin-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
          <div>
            <h2 style={{ fontSize: "1.14rem", color: "var(--jade-900)" }}>
              Tổng hợp Kết quả 4 Kênh ThuysTalk &amp; SLA Phản hồi (&lt; 30 phút)
            </h2>
            <p style={{ fontSize: "0.82rem", color: "var(--ink-600)", marginTop: 2 }}>
              Theo dõi tập trung kết quả đăng bài/video tuần, tỷ lệ đạt SLA &lt; 30 phút và số lượng chuyển đổi Khách tư vấn trên cả 4 kênh.
            </p>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void onRefresh()}>
            Đồng bộ hộp thư
          </button>
        </div>

        <div className="tt-hub-kpi-grid">
          {summaries.map((s) => (
            <div key={s.channel} className="tt-hub-channel-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                <strong style={{ color: "var(--jade-900)", fontSize: "0.94rem" }}>
                  {s.channelName}
                </strong>
                {s.slaBreachedCount > 0 ? (
                  <span className="tt-tab-badge-danger">Quá SLA: {s.slaBreachedCount}</span>
                ) : (
                  <span className="tt-hub-pill status-approved">SLA {s.slaCompliantRate}%</span>
                )}
              </div>
              <div style={{ display: "flex", gap: 14, marginTop: 8, fontSize: "0.82rem", color: "var(--ink-700)", flexWrap: "wrap" }}>
                <span>
                  Đã đăng: <strong>{s.publishedCount}</strong> ({s.targetLabel})
                </span>
              </div>
              <div style={{ display: "flex", gap: 12, marginTop: 4, fontSize: "0.78rem", color: "var(--ink-600)", flexWrap: "wrap" }}>
                <span>Hội thoại mở: <strong>{s.openThreads}/{s.totalThreads}</strong></span>
                <span>TB phản hồi: <strong>{s.avgResponseMinutes}p</strong></span>
                <span>Lead: <strong>{s.leadsConverted}</strong></span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Pancake-Style 3-Pane Unified CSKH Inbox */}
      <div className="tt-inbox-grid">
        {/* LEFT PANE: Filters + Thread List */}
        <div className="tt-admin-card tt-inbox-pane" style={{ display: "grid", gap: 10, alignContent: "start" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <strong style={{ fontSize: "0.96rem", color: "var(--jade-900)" }}>
              Hộp thư ({visibleThreads.length})
            </strong>
            <button
              type="button"
              className="btn btn-jade btn-sm"
              onClick={() => setShowAddForm((v) => !v)}
            >
              {showAddForm ? "Đóng" : "+ Ghi nhận"}
            </button>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleCreateInteraction}
              style={{
                background: "#f8faf9",
                border: "1px solid var(--ink-200)",
                borderRadius: 10,
                padding: 10,
                display: "grid",
                gap: 8,
              }}
            >
              <select
                className="form-control"
                value={newChannel}
                onChange={(e) => {
                  const ch = e.target.value as ThuysTalkChannelId;
                  setNewChannel(ch);
                  const defaults: Record<ThuysTalkChannelId, string> = {
                    facebook: "https://www.facebook.com/Th.xuatnhapkhau",
                    youtube: "https://www.youtube.com/@thuystalk",
                    zalo: "https://zalo.me/84767648862",
                    website: "https://thuystalk.vn/#tu-van",
                  };
                  setNewUrl(defaults[ch]);
                }}
              >
                <option value="facebook">Facebook ThuysTalk</option>
                <option value="youtube">YouTube @thuystalk</option>
                <option value="zalo">Zalo 0767.648.862</option>
                <option value="website">Website ThuysTalk</option>
              </select>
              <input
                type="text"
                className="form-control"
                required
                placeholder="Tên khách hàng *"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <input
                type="text"
                className="form-control"
                required
                placeholder="SĐT / Nick FB / Zalo *"
                value={newContact}
                onChange={(e) => setNewContact(e.target.value)}
              />
              <input
                type="email"
                className="form-control"
                placeholder="Email (nếu có)"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
              />
              <input
                type="text"
                className="form-control"
                required
                placeholder="Chủ đề / Bài viết liên quan *"
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
              />
              <input
                type="url"
                className="form-control"
                required
                placeholder="Link hội thoại / bài viết (https://...)"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
              />
              <textarea
                className="form-control"
                rows={2}
                required
                placeholder="Nội dung khách hỏi *"
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
              />
              <button type="submit" className="btn btn-primary btn-sm" disabled={creating}>
                {creating ? "Đang lưu..." : "Lưu vào hộp thư"}
              </button>
            </form>
          )}

          <input
            type="search"
            className="form-control"
            placeholder="Tìm khách hàng, SĐT, chủ đề..."
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
          />

          <div className="filter-tabs" style={{ gap: 4 }}>
            {(["all", "facebook", "youtube", "zalo", "website"] as const).map((ch) => (
              <button
                key={ch}
                type="button"
                className={`filter-tab${channelFilter === ch ? " active" : ""}`}
                style={{ padding: "5px 9px", fontSize: "0.74rem" }}
                onClick={() => setChannelFilter(ch)}
              >
                {ch === "all" ? "Tất cả" : CHANNEL_LABELS[ch]}
              </button>
            ))}
          </div>

          <div className="filter-tabs" style={{ gap: 4 }}>
            {[
              { key: "all", label: "Mọi SLA" },
              { key: "awaiting", label: "Cần trả lời" },
              { key: "breached", label: "Quá SLA > 30p" },
              { key: "resolved", label: "Đã xong" },
            ].map((st) => (
              <button
                key={st.key}
                type="button"
                className={`filter-tab${slaFilter === st.key ? " active" : ""}`}
                style={{ padding: "4px 8px", fontSize: "0.72rem" }}
                onClick={() => setSlaFilter(st.key as typeof slaFilter)}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div className="tt-admin-list" style={{ maxHeight: 540 }}>
            {visibleThreads.length === 0 ? (
              <div style={{ padding: 18, textAlign: "center", color: "var(--ink-500)", fontSize: "0.84rem" }}>
                Chưa có hội thoại nào phù hợp.
              </div>
            ) : (
              visibleThreads.map((t) => {
                const isActive = selectedThread?.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`tt-admin-list-item${isActive ? " active" : ""}`}
                    style={{ textAlign: "left", cursor: "pointer" }}
                    onClick={() => setSelectedId(t.id)}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                      <span className="tt-hub-pill neutral" style={{ fontSize: "0.7rem" }}>
                        {CHANNEL_LABELS[t.channel]}
                      </span>
                      {t.sla.isSlaBreached ? (
                        <span className="tt-tab-badge-danger" style={{ fontSize: "0.68rem" }}>
                          Quá SLA ({t.sla.elapsedMinutes}p)
                        </span>
                      ) : t.sla.isSlaWarning ? (
                        <span className="tt-hub-pill status-revision_requested" style={{ fontSize: "0.68rem" }}>
                          Còn {t.sla.remainingMinutes}p
                        </span>
                      ) : t.sla.awaitingResponse ? (
                        <span className="tt-hub-pill status-pending_review" style={{ fontSize: "0.68rem" }}>
                          Chờ trả lời ({t.sla.remainingMinutes}p)
                        </span>
                      ) : (
                        <span className="tt-hub-pill status-approved" style={{ fontSize: "0.68rem" }}>
                          {t.status === "resolved" ? "Đã xong" : "Đã phản hồi"}
                        </span>
                      )}
                    </div>
                    <strong style={{ fontSize: "0.86rem", color: "var(--ink-900)" }}>
                      {t.customerName}
                    </strong>
                    <span style={{ fontSize: "0.78rem", color: "var(--ink-700)" }}>
                      {t.subject}
                    </span>
                    <span style={{ fontSize: "0.72rem", color: "var(--ink-500)" }}>
                      {formatShortTime(t.lastInboundAt)} ·{" "}
                      {t.assignee === "admin" ? "Admin" : "Trợ lý"}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* CENTER PANE: Timeline + Reply Composer */}
        <div className="tt-admin-card tt-inbox-pane" style={{ display: "grid", gap: 12, alignContent: "start" }}>
          {!selectedThread ? (
            <p style={{ color: "var(--ink-500)", textAlign: "center", padding: 40 }}>
              Chọn một luồng hội thoại bên trái để xem lịch sử tin nhắn và phản hồi.
            </p>
          ) : (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, paddingBottom: 10, borderBottom: "1px solid var(--ink-200)" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <strong style={{ fontSize: "1.02rem", color: "var(--jade-900)" }}>
                      {selectedThread.customerName}
                    </strong>
                    <span className="tt-hub-pill">{CHANNEL_LABELS[selectedThread.channel]}</span>
                    <span className="tt-hub-pill neutral">{STATUS_LABELS[selectedThread.status]}</span>
                  </div>
                  <div style={{ fontSize: "0.82rem", color: "var(--ink-600)", marginTop: 2 }}>
                    {selectedThread.subject}
                  </div>
                </div>
                {safeOpenUrl && (
                  <a
                    href={safeOpenUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-jade btn-sm"
                  >
                    Mở nhanh kênh gốc &rarr;
                  </a>
                )}
              </div>

              <div className="tt-inbox-timeline">
                {selectedThread.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`tt-inbox-msg ${m.direction}`}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: "0.72rem", color: "var(--ink-600)", marginBottom: 4 }}>
                      <strong>{m.senderName}</strong>
                      <span>
                        {DELIVERY_LABELS[m.deliveryMode]} · {formatShortTime(m.createdAt)}
                      </span>
                    </div>
                    <div style={{ fontSize: "0.86rem", whiteSpace: "pre-wrap", color: "var(--ink-900)" }}>
                      {m.text}
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick Reply Templates */}
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {QUICK_REPLY_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    className="tt-editor-btn"
                    onClick={() => setReplyText(tpl.text)}
                  >
                    + {tpl.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSendReply} style={{ display: "grid", gap: 8 }}>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <label style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--ink-700)" }}>
                    Chế độ:
                  </label>
                  <select
                    className="form-control"
                    style={{ maxWidth: 320 }}
                    value={composerMode}
                    onChange={(e) =>
                      setComposerMode(e.target.value as typeof composerMode)
                    }
                  >
                    {selectedThread.channel === "website" && (
                      <option value="send">Gửi Email / Phản hồi Website trực tiếp</option>
                    )}
                    {selectedThread.channel === "zalo" && (
                      <option value="send">Gửi trực tiếp qua Cầu nối Zalo cục bộ</option>
                    )}
                    <option value="log_manual">
                      Ghi nhận đã phản hồi trên {CHANNEL_LABELS[selectedThread.channel]}
                    </option>
                    <option value="internal_note">Thêm ghi chú nội bộ (không gửi khách)</option>
                  </select>
                </div>

                <textarea
                  className="form-control"
                  rows={3}
                  required
                  placeholder={
                    composerMode === "internal_note"
                      ? "Nhập ghi chú phối hợp giữa chị Thúy và Trợ lý..."
                      : "Nhập nội dung trả lời khách hàng..."
                  }
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                />

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="submit"
                    className="btn btn-primary btn-sm"
                    disabled={sendingReply || busyAction}
                  >
                    {sendingReply || busyAction
                      ? "Đang xử lý..."
                      : composerMode === "internal_note"
                      ? "Lưu ghi chú nội bộ"
                      : selectedThread.channel === "facebook" ||
                        selectedThread.channel === "youtube"
                      ? "Lưu phản hồi & Đối soát SLA"
                      : "Gửi phản hồi"}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>

        {/* RIGHT PANE: Customer Info, SLA & Lead Conversion */}
        <div className="tt-admin-card tt-inbox-pane" style={{ display: "grid", gap: 12, alignContent: "start" }}>
          {!selectedThread ? (
            <p style={{ color: "var(--ink-500)", fontSize: "0.84rem" }}>
              Chi tiết khách hàng &amp; SLA.
            </p>
          ) : (
            <>
              <h3 style={{ fontSize: "0.96rem", color: "var(--jade-900)" }}>
                Hồ sơ &amp; Điều phối SLA
              </h3>

              <div style={{ fontSize: "0.82rem", display: "grid", gap: 4 }}>
                <div>
                  <strong>Khách hàng:</strong> {selectedThread.customerName}
                </div>
                <div>
                  <strong>Liên hệ:</strong> {selectedThread.customerContact || "—"}
                </div>
                {selectedThread.customerEmail && (
                  <div>
                    <strong>Email:</strong> {selectedThread.customerEmail}
                  </div>
                )}
              </div>

              <div className="form-group">
                <label>Trạng thái xử lý</label>
                <select
                  className="form-control"
                  disabled={busyAction}
                  value={selectedThread.status}
                  onChange={(e) =>
                    void handlePatchThread(
                      selectedThread.id,
                      { status: e.target.value as InboxStatus },
                      "Đã cập nhật trạng thái hội thoại."
                    )
                  }
                >
                  {Object.entries(STATUS_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Người phụ trách</label>
                <select
                  className="form-control"
                  disabled={busyAction}
                  value={selectedThread.assignee}
                  onChange={(e) =>
                    void handlePatchThread(
                      selectedThread.id,
                      { assignee: e.target.value as CmsRole },
                      "Đã phân công người phụ trách."
                    )
                  }
                >
                  <option value="assistant">Trợ lý (Assistant)</option>
                  <option value="admin">Chị Thúy (Admin)</option>
                </select>
              </div>

              <div
                style={{
                  background: selectedThread.sla.isSlaBreached ? "#fef2f2" : "#f8faf9",
                  border: `1px solid ${
                    selectedThread.sla.isSlaBreached ? "#fecaca" : "var(--ink-200)"
                  }`,
                  borderRadius: 10,
                  padding: 10,
                  fontSize: "0.78rem",
                  display: "grid",
                  gap: 4,
                }}
              >
                <strong>Chỉ số SLA (&lt; 30 phút):</strong>
                <span>Khách nhắn lúc: {formatShortTime(selectedThread.lastInboundAt)}</span>
                <span>Phản hồi đầu: {formatShortTime(selectedThread.firstRespondedAt)}</span>
                <span>
                  Trạng thái:{" "}
                  {selectedThread.sla.isSlaBreached
                    ? `Quá hạn (${selectedThread.sla.elapsedMinutes} phút)`
                    : selectedThread.sla.awaitingResponse
                    ? `Còn ${selectedThread.sla.remainingMinutes} phút`
                    : "Đạt chuẩn"}
                </span>
              </div>

              <div style={{ display: "grid", gap: 8 }}>
                {selectedThread.linkedLeadId ? (
                  <div className="tt-inline-alert success" style={{ marginTop: 0, padding: "8px 10px", fontSize: "0.8rem" }}>
                    Đã liên kết Lead: <strong>{selectedThread.linkedLeadId}</strong>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn btn-jade btn-sm"
                    disabled={busyAction}
                    onClick={() => void handleConvertToLead(selectedThread.id)}
                  >
                    Chuyển thành Khách tư vấn (Lead)
                  </button>
                )}

                {isAdmin && !selectedThread.id.startsWith("lead-thread-") && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={busyAction}
                    onClick={() => void handleDeleteThread(selectedThread.id)}
                  >
                    Xóa luồng hội thoại
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
