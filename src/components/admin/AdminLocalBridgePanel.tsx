"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { safeHttpsUrl } from "@/lib/security/sanitize";
import type {
  CmsRole,
  LocalAiItem,
  LocalAiItemSummary,
  LocalBridgeScanResult,
  LocalSourceAvailability,
  PublishQueueItem,
  PublishQueueWebsiteSyncStatus,
  ThuysTalkChannelId,
} from "@/lib/content/types";

interface AdminLocalBridgePanelProps {
  mode: "sources" | "queue";
  userRole: CmsRole;
  publishQueue: PublishQueueItem[];
  onRefresh: () => Promise<void>;
  onNotice: (kind: "success" | "error", text: string) => void;
}

const SOURCE_AVAIL_LABELS: Record<LocalSourceAvailability, string> = {
  local: "Sẵn sàng (Local)",
  cloud_placeholder: "Đám mây OneDrive",
  missing: "Chưa tìm thấy",
  error: "Lỗi đọc tệp",
};

const CHANNEL_LABELS: Record<ThuysTalkChannelId, string> = {
  facebook: "Facebook",
  youtube: "YouTube",
  website: "Website",
  zalo: "Zalo",
};

const WEBSITE_SYNC_LABELS: Record<PublishQueueWebsiteSyncStatus, string> = {
  not_synced: "Không đồng bộ Website",
  draft: "Nháp trên Website",
  scheduled: "Hẹn giờ trên Website",
  published: "Đã đăng công khai Website",
};

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function AdminLocalBridgePanel({
  mode,
  userRole,
  publishQueue,
  onRefresh,
  onNotice,
}: AdminLocalBridgePanelProps) {
  const isAdmin = userRole === "admin";
  const onNoticeRef = useRef(onNotice);
  onNoticeRef.current = onNotice;

  // Source scanner state
  const [scanData, setScanData] = useState<LocalBridgeScanResult | null>(null);
  const [bridgeUnavailableMsg, setBridgeUnavailableMsg] = useState("");
  const [loadingScan, setLoadingScan] = useState(false);
  const [sourceFilter, setSourceFilter] = useState("all");
  const [searchQ, setSearchQ] = useState("");
  const [page, setPage] = useState(1);

  // Selected preview item
  const [selectedId, setSelectedId] = useState("");
  const [previewItem, setPreviewItem] = useState<LocalAiItem | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  // Approve & Queue form state
  const [targetChannels, setTargetChannels] = useState<ThuysTalkChannelId[]>([
    "facebook",
    "website",
  ]);
  const [websiteSyncStatus, setWebsiteSyncStatus] =
    useState<PublishQueueWebsiteSyncStatus>("draft");
  const [scheduledAt, setScheduledAt] = useState("");
  const [selectedMediaRef, setSelectedMediaRef] = useState("");
  const [revisionNote, setRevisionNote] = useState("");
  const [submittingAction, setSubmittingAction] = useState(false);

  // Queue paste-back URL inputs keyed by `${queueId}:${channelId}`
  const [urlInputs, setUrlInputs] = useState<Record<string, string>>({});
  const [savingQueueKey, setSavingQueueKey] = useState("");

  const fetchScan = useCallback(async () => {
    setLoadingScan(true);
    setBridgeUnavailableMsg("");
    try {
      const params = new URLSearchParams();
      if (sourceFilter !== "all") params.set("source", sourceFilter);
      if (searchQ.trim()) params.set("q", searchQ.trim());
      params.set("page", String(page));
      params.set("limit", "25");

      const res = await fetch(`/api/admin/local-bridge?${params.toString()}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as LocalBridgeScanResult & {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        if (res.status === 403) {
          setBridgeUnavailableMsg(
            data.error ||
              "Cầu nối nguồn cục bộ chỉ khả dụng khi chạy trực tiếp tại http://localhost:3015."
          );
          setScanData(null);
          return;
        }
        onNoticeRef.current("error", data.error || "Không thể quét nguồn AI cục bộ.");
        return;
      }
      setScanData(data);
    } catch {
      setBridgeUnavailableMsg("Không thể kết nối cầu nối cục bộ.");
    } finally {
      setLoadingScan(false);
    }
  }, [page, searchQ, sourceFilter]);

  useEffect(() => {
    if (mode === "sources") {
      void fetchScan();
    }
  }, [mode, fetchScan]);

  async function loadItemPreview(summary: LocalAiItemSummary) {
    setSelectedId(summary.id);
    setLoadingPreview(true);
    setRevisionNote(summary.revisionNote || "");
    try {
      const res = await fetch(
        `/api/admin/local-bridge?itemId=${encodeURIComponent(summary.id)}`,
        { cache: "no-store" }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        item?: LocalAiItem;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.item) {
        onNotice("error", data.error || "Không thể tải chi tiết mục đã chọn.");
        return;
      }
      setPreviewItem(data.item);
      setTargetChannels(
        Array.from(new Set<ThuysTalkChannelId>([data.item.channel, "website"]))
      );
      setSelectedMediaRef(data.item.linkedMediaFiles[0]?.relativePath || "");
    } catch {
      onNotice("error", "Lỗi kết nối khi tải xem trước nội dung.");
    } finally {
      setLoadingPreview(false);
    }
  }

  async function copyText(label: string, text: string) {
    if (!text) {
      onNotice("error", `Không có dữ liệu ${label} để sao chép.`);
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      onNotice("success", `Đã sao chép ${label} vào bộ nhớ tạm.`);
    } catch {
      onNotice("error", "Trình duyệt không hỗ trợ sao chép tự động.");
    }
  }

  async function handleApproveAndQueue() {
    if (!previewItem || !isAdmin) return;
    setSubmittingAction(true);
    try {
      const res = await fetch("/api/admin/local-bridge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "approve_and_queue",
          itemId: previewItem.id,
          targetChannels,
          websiteSyncStatus,
          scheduledAt: websiteSyncStatus === "scheduled" ? scheduledAt : undefined,
          localMediaRef: selectedMediaRef || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        websiteSync?: { slug?: string; publishStatus?: string } | null;
      };
      if (!res.ok || !data.ok) {
        onNotice("error", data.error || "Không thể duyệt và đẩy vào hàng đợi.");
        return;
      }
      const syncMsg = data.websiteSync
        ? ` Đã đồng bộ lên Website (${data.websiteSync.publishStatus}: ${data.websiteSync.slug}).`
        : "";
      onNotice(
        "success",
        `Đã duyệt "${previewItem.title}" & đẩy vào Hàng đợi xuất bản.${syncMsg}`
      );
      await Promise.all([fetchScan(), onRefresh()]);
    } catch {
      onNotice("error", "Lỗi kết nối khi duyệt bài từ nguồn cục bộ.");
    } finally {
      setSubmittingAction(false);
    }
  }

  async function handleRequestRevision() {
    if (!previewItem || !isAdmin) return;
    if (!revisionNote.trim()) {
      onNotice("error", "Vui lòng nhập ghi chú yêu cầu chỉnh sửa.");
      return;
    }
    setSubmittingAction(true);
    try {
      const res = await fetch("/api/admin/local-bridge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "request_revision",
          itemId: previewItem.id,
          revisionNote: revisionNote.trim(),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        onNotice("error", data.error || "Không thể gửi yêu cầu sửa.");
        return;
      }
      onNotice("success", "Đã ghi nhận yêu cầu chỉnh sửa cho mục này.");
      await Promise.all([fetchScan(), onRefresh()]);
    } finally {
      setSubmittingAction(false);
    }
  }

  async function handleAttachQueueUrl(queueId: string, channelId: ThuysTalkChannelId) {
    const key = `${queueId}:${channelId}`;
    const publishedUrl = (urlInputs[key] || "").trim();
    if (!publishedUrl) {
      onNotice("error", "Vui lòng dán đường dẫn https:// đã đăng.");
      return;
    }
    setSavingQueueKey(key);
    try {
      const res = await fetch("/api/admin/publish-queue", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: queueId,
          channelId,
          publishedUrl,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        onNotice("error", data.error || "Không thể cập nhật link đã đăng.");
        return;
      }
      onNotice(
        "success",
        `Đã gắn link ${CHANNEL_LABELS[channelId]} & cập nhật tự động KPI tuần.`
      );
      await onRefresh();
    } finally {
      setSavingQueueKey("");
    }
  }

  if (mode === "queue") {
    return (
      <div className="tt-admin-card" style={{ display: "grid", gap: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div>
            <h3 style={{ fontSize: "1.08rem", color: "var(--jade-900)" }}>
              Hàng đợi Xuất bản &amp; Gắn Link Kết quả ({publishQueue.length})
            </h3>
            <p style={{ fontSize: "0.82rem", color: "var(--ink-600)", marginTop: 2 }}>
              Gói nội dung đã duyệt sẵn sàng để Trợ lý sao chép đăng lên Facebook / YouTube / Zalo và dán lại link đã đăng (tự động cộng vào KPI tuần).
            </p>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void onRefresh()}>
            Làm mới hàng đợi
          </button>
        </div>

        {publishQueue.length === 0 ? (
          <div style={{ padding: 24, textAlign: "center", background: "#f8faf9", borderRadius: 12, color: "var(--ink-500)" }}>
            Chưa có bài viết/video nào trong Hàng đợi xuất bản. Hãy chuyển sang mục &ldquo;Nguồn AI Cục Bộ&rdquo; để duyệt nhanh.
          </div>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            {publishQueue.map((qItem) => (
              <div key={qItem.id} className="tt-hub-item-card" style={{ display: "grid", gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    <span className="tt-hub-pill">{CHANNEL_LABELS[qItem.primaryChannel]}</span>
                    <span className="tt-hub-pill neutral">{qItem.sourceCode}</span>
                    {qItem.weekCode && <span className="tt-hub-pill neutral">{qItem.weekCode}</span>}
                    <span className={`tt-hub-pill status-${qItem.websiteSyncStatus === "not_synced" ? "draft" : qItem.websiteSyncStatus}`}>
                      {WEBSITE_SYNC_LABELS[qItem.websiteSyncStatus]}
                    </span>
                  </div>
                  <span style={{ fontSize: "0.76rem", color: "var(--ink-500)" }}>
                    Duyệt lúc: {qItem.approvedAt.replace("T", " ").slice(0, 16)}
                  </span>
                </div>

                <strong style={{ fontSize: "0.98rem", color: "var(--jade-900)" }}>
                  {qItem.title}
                </strong>

                <div style={{ fontSize: "0.8rem", color: "var(--ink-700)", background: "#f8faf9", padding: 10, borderRadius: 10, whiteSpace: "pre-wrap", maxHeight: 160, overflowY: "auto" }}>
                  {qItem.copyReadyPostText}
                </div>

                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn btn-jade btn-sm"
                    onClick={() => void copyText("nội dung bài đăng", qItem.copyReadyPostText)}
                  >
                    Copy nội dung bài đăng
                  </button>
                  {qItem.hashtags.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => void copyText("Hashtags", qItem.hashtags.join(" "))}
                    >
                      Copy Hashtags ({qItem.hashtags.length})
                    </button>
                  )}
                  {qItem.firstComment && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => void copyText("Bình luận đầu", qItem.firstComment)}
                    >
                      Copy Bình luận đầu
                    </button>
                  )}
                  {qItem.localMediaRef && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => void copyText("tham chiếu media cục bộ", qItem.localMediaRef || "")}
                    >
                      Copy file Media: {qItem.localMediaRef}
                    </button>
                  )}
                </div>

                {qItem.websiteSlug && (
                  <div style={{ fontSize: "0.8rem", color: "var(--jade-800)" }}>
                    Slug Website ThuysTalk: <code>/{qItem.websiteContentKind === "video" ? "video" : "bai-viet"}/{qItem.websiteSlug}</code>
                  </div>
                )}

                <div style={{ display: "grid", gap: 8, paddingTop: 8, borderTop: "1px solid var(--ink-100)" }}>
                  {qItem.targetChannels.map((ch) => {
                    const key = `${qItem.id}:${ch}`;
                    const existingUrl = qItem.publishedUrls?.[ch];
                    const safeExistingUrl = safeHttpsUrl(existingUrl);
                    const canAttach = isAdmin || ch !== "website";
                    return (
                      <div key={ch} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                        <span style={{ minWidth: 85, fontSize: "0.8rem", fontWeight: 700, color: "var(--ink-800)" }}>
                          {CHANNEL_LABELS[ch]}:
                        </span>
                        {safeExistingUrl ? (
                          <a
                            href={safeExistingUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ fontSize: "0.8rem", color: "var(--jade-800)", fontWeight: 600 }}
                          >
                            {safeExistingUrl}
                          </a>
                        ) : existingUrl ? (
                          <span style={{ fontSize: "0.8rem", color: "var(--ink-600)" }}>
                            {existingUrl}
                          </span>
                        ) : null}
                        {canAttach && (
                          <>
                            <input
                              type="url"
                              className="form-control"
                              style={{ flex: 1, minWidth: 220 }}
                              placeholder={`Dán link ${CHANNEL_LABELS[ch]} đã đăng (https://...)`}
                              value={urlInputs[key] ?? existingUrl ?? ""}
                              onChange={(e) =>
                                setUrlInputs((prev) => ({ ...prev, [key]: e.target.value }))
                              }
                            />
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              disabled={savingQueueKey === key}
                              onClick={() => void handleAttachQueueUrl(qItem.id, ch)}
                            >
                              {savingQueueKey === key ? "Đang lưu..." : "Lưu link đã đăng"}
                            </button>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // mode === "sources"
  const totalPages = scanData
    ? Math.max(1, Math.ceil(scanData.total / scanData.limit))
    : 1;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div className="tt-admin-card" style={{ display: "grid", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div>
            <h3 style={{ fontSize: "1.08rem", color: "var(--jade-900)" }}>
              Cầu nối Nguồn AI Cục Bộ &amp; OneDrive BRANDING (localhost:3015)
            </h3>
            <p style={{ fontSize: "0.82rem", color: "var(--ink-600)", marginTop: 2 }}>
              Đọc trực tiếp từ <code>Weekly_Content_Calendar.xlsx</code>, <code>scratch/production_orders/</code>, <code>drafts_pending_thuy_approval/</code>, <code>daily_notes.md</code> và thư mục media <code>BRANDING/</code>.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-jade btn-sm"
            disabled={loadingScan}
            onClick={() => void fetchScan()}
          >
            {loadingScan ? "Đang quét..." : "Quét lại nguồn cục bộ"}
          </button>
        </div>

        {bridgeUnavailableMsg && (
          <div className="tt-inline-alert error" style={{ marginTop: 0 }}>
            {bridgeUnavailableMsg}
          </div>
        )}

        {scanData && (
          <>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {scanData.sources.map((src) => (
                <span
                  key={src.key}
                  title={src.message || ""}
                  className={`tt-hub-pill ${
                    src.availability === "local"
                      ? "status-approved"
                      : src.availability === "cloud_placeholder"
                      ? "status-revision_requested"
                      : "neutral"
                  }`}
                >
                  {src.label}: {src.itemCount} ({SOURCE_AVAIL_LABELS[src.availability]})
                </span>
              ))}
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <select
                className="form-control"
                style={{ width: 240 }}
                value={sourceFilter}
                onChange={(e) => {
                  setPage(1);
                  setSourceFilter(e.target.value);
                }}
              >
                <option value="all">Tất cả nguồn ({scanData.total})</option>
                <option value="weekly_calendar">Weekly Calendar Sheet</option>
                <option value="facebook_sheet">Facebook Sheet (Excel)</option>
                <option value="youtube_sheet">YouTube Sheet (Excel)</option>
                <option value="production_order">Production Orders (.md)</option>
                <option value="pending_draft">Drafts Chờ Thúy Duyệt (.md)</option>
                <option value="daily_note">Daily Notes</option>
                <option value="youtube_series_excel">YouTube Series Excel</option>
                <option value="reports_excel">Ideas Bank &amp; SEO Excel</option>
              </select>

              <input
                type="search"
                className="form-control"
                style={{ flex: 1, minWidth: 220 }}
                placeholder="Tìm theo mã PO, tiêu đề, từ khóa..."
                value={searchQ}
                onChange={(e) => {
                  setPage(1);
                  setSearchQ(e.target.value);
                }}
              />
            </div>
          </>
        )}
      </div>

      {scanData && (
        <div className="tt-admin-split">
          <div className="tt-admin-card" style={{ display: "grid", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong style={{ fontSize: "0.94rem", color: "var(--jade-900)" }}>
                Danh sách ({scanData.total}) — Trang {scanData.page}/{totalPages}
              </strong>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  &larr;
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  &rarr;
                </button>
              </div>
            </div>

            <div className="tt-admin-list">
              {scanData.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`tt-admin-list-item${selectedId === item.id ? " active" : ""}`}
                  style={{ textAlign: "left", cursor: "pointer" }}
                  onClick={() => void loadItemPreview(item)}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    <span style={{ fontSize: "0.73rem", fontWeight: 700, color: "var(--jade-800)" }}>
                      {CHANNEL_LABELS[item.channel]} · {item.code}
                      {item.repurposeTag ? ` (${item.repurposeTag})` : ""}
                    </span>
                    <span
                      className={`tt-hub-pill status-${
                        item.reviewStatus === "approved"
                          ? "approved"
                          : item.reviewStatus === "revision_requested"
                          ? "revision_requested"
                          : "draft"
                      }`}
                    >
                      {item.reviewStatus === "approved"
                        ? "Đã duyệt"
                        : item.reviewStatus === "revision_requested"
                        ? "Cần sửa"
                        : "Chưa duyệt"}
                    </span>
                  </div>
                  <strong style={{ fontSize: "0.86rem", color: "var(--ink-900)" }}>
                    {item.title}
                  </strong>
                  <span style={{ fontSize: "0.75rem", color: "var(--ink-500)" }}>
                    {item.sourceFileRef}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="tt-admin-card" style={{ display: "grid", gap: 12 }}>
            {loadingPreview ? (
              <p style={{ color: "var(--ink-600)" }}>Đang tải nội dung chi tiết...</p>
            ) : !previewItem ? (
              <p style={{ color: "var(--ink-500)", padding: 20, textAlign: "center" }}>
                Chọn một bài viết hoặc kịch bản bên trái để xem nhanh nội dung, media đính kèm và duyệt đẩy vào hàng đợi xuất bản.
              </p>
            ) : (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <span className="tt-hub-pill">{CHANNEL_LABELS[previewItem.channel]}</span>
                    <span className="tt-hub-pill neutral">{previewItem.code}</span>
                    <span className="tt-hub-pill neutral">{previewItem.pillarOrCm}</span>
                    {previewItem.factCheckStatus && (
                      <span className="tt-hub-pill status-approved">
                        {previewItem.factCheckStatus}
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: "0.76rem", color: "var(--ink-500)" }}>
                    {previewItem.sourceFileRef}
                  </span>
                </div>

                <h3 style={{ fontSize: "1.08rem", color: "var(--jade-900)" }}>
                  {previewItem.title}
                </h3>

                {previewItem.revisionNote && (
                  <div className="tt-inline-alert success" style={{ marginTop: 0, background: "#fffbeb", borderColor: "#fcd34d", color: "#92400e" }}>
                    <strong>Ghi chú chỉnh sửa:</strong> {previewItem.revisionNote}
                  </div>
                )}

                <div
                  style={{
                    background: "#f8faf9",
                    border: "1px solid var(--ink-200)",
                    borderRadius: 12,
                    padding: 14,
                    maxHeight: 320,
                    overflowY: "auto",
                    whiteSpace: "pre-wrap",
                    fontSize: "0.84rem",
                    lineHeight: 1.55,
                  }}
                >
                  {previewItem.fullContentMarkdown}
                </div>

                {previewItem.visualBrief && (
                  <div style={{ fontSize: "0.82rem", color: "var(--ink-700)" }}>
                    <strong>Chỉ dẫn Visual / Media:</strong> {previewItem.visualBrief}
                  </div>
                )}

                {previewItem.linkedMediaFiles.length > 0 && (
                  <div style={{ fontSize: "0.82rem", color: "var(--ink-700)" }}>
                    <strong>Media liên quan trong OneDrive BRANDING:</strong>
                    <ul style={{ margin: "6px 0 0 18px" }}>
                      {previewItem.linkedMediaFiles.map((m) => (
                        <li key={m.refId}>
                          <code>{m.relativePath}</code> ({formatBytes(m.sizeBytes)} ·{" "}
                          {m.availability === "local" ? "Sẵn sàng" : "Cloud placeholder"})
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() =>
                      void copyText("nội dung xem trước", previewItem.fullContentMarkdown)
                    }
                  >
                    Copy toàn văn
                  </button>
                  {previewItem.hashtags.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() =>
                        void copyText("Hashtags", previewItem.hashtags.join(" "))
                      }
                    >
                      Copy Hashtags
                    </button>
                  )}
                </div>

                {isAdmin && (
                  <div
                    style={{
                      borderTop: "1px solid var(--ink-200)",
                      paddingTop: 12,
                      display: "grid",
                      gap: 10,
                    }}
                  >
                    <strong style={{ fontSize: "0.92rem", color: "var(--jade-900)" }}>
                      Phê duyệt &amp; Đẩy vào Hàng đợi Xuất bản (Chỉ Admin)
                    </strong>

                    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                      <span style={{ fontSize: "0.82rem", fontWeight: 600 }}>Kênh đích:</span>
                      {(["facebook", "youtube", "website", "zalo"] as ThuysTalkChannelId[]).map(
                        (ch) => (
                          <label key={ch} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: "0.82rem" }}>
                            <input
                              type="checkbox"
                              checked={targetChannels.includes(ch)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setTargetChannels((prev) => Array.from(new Set([...prev, ch])));
                                } else {
                                  setTargetChannels((prev) => {
                                    const next = prev.filter((x) => x !== ch);
                                    return next.length > 0 ? next : [previewItem.channel];
                                  });
                                }
                              }}
                            />
                            {CHANNEL_LABELS[ch]}
                          </label>
                        )
                      )}
                    </div>

                    <div className="form-grid-2">
                      <div className="form-group">
                        <label>Chế độ đồng bộ lên Website ThuysTalk</label>
                        <select
                          className="form-control"
                          value={websiteSyncStatus}
                          onChange={(e) =>
                            setWebsiteSyncStatus(
                              e.target.value as PublishQueueWebsiteSyncStatus
                            )
                          }
                        >
                          <option value="draft">Lưu Nháp trên Website (draft)</option>
                          <option value="scheduled">Hẹn giờ xuất bản (scheduled)</option>
                          <option value="published">Xuất bản ngay lên Website (published)</option>
                          <option value="not_synced">Chỉ đẩy Hàng đợi MXH (không lên Website)</option>
                        </select>
                      </div>

                      <div className="form-group">
                        <label>File Media tham chiếu (giữ cục bộ, không lên public web)</label>
                        <select
                          className="form-control"
                          value={selectedMediaRef}
                          onChange={(e) => setSelectedMediaRef(e.target.value)}
                        >
                          <option value="">-- Không gắn file media cụ thể --</option>
                          {previewItem.linkedMediaFiles.map((m) => (
                            <option key={m.refId} value={m.relativePath}>
                              [Khớp] {m.relativePath}
                            </option>
                          ))}
                          {scanData.mediaFiles.slice(0, 25).map((m) => (
                            <option key={`all-${m.refId}`} value={m.relativePath}>
                              {m.relativePath} ({formatBytes(m.sizeBytes)})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {websiteSyncStatus === "scheduled" && (
                      <div className="form-group">
                        <label>Thời điểm hẹn giờ (ISO +07:00, VD: 2026-12-26T09:00:00+07:00)</label>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="2026-12-26T09:00:00+07:00"
                          value={scheduledAt}
                          onChange={(e) => setScheduledAt(e.target.value)}
                        />
                      </div>
                    )}

                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={submittingAction}
                        onClick={() => void handleApproveAndQueue()}
                      >
                        {submittingAction
                          ? "Đang xử lý..."
                          : "Duyệt nhanh & Đẩy vào Hàng đợi"}
                      </button>
                      <input
                        type="text"
                        className="form-control"
                        style={{ flex: 1, minWidth: 200 }}
                        placeholder="Ghi chú nếu yêu cầu AI/team sửa lại..."
                        value={revisionNote}
                        onChange={(e) => setRevisionNote(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={submittingAction}
                        onClick={() => void handleRequestRevision()}
                      >
                        Yêu cầu sửa
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
