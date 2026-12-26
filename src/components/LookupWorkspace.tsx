"use client";

import { useState } from "react";
import Link from "next/link";
import { VAULT_DEFINITIONS } from "@/lib/content/seed";
import type { VaultDefinition } from "@/lib/content/types";

interface LookupWorkspaceProps {
  initialQuery?: string;
  initialTab?: string;
}

export function LookupWorkspace({
  initialQuery = "",
  initialTab = "lookup",
}: LookupWorkspaceProps) {
  const [tab, setTab] = useState<"lookup" | "doc-check">(
    initialTab === "doc-check" ? "doc-check" : "lookup"
  );
  const [vaultKey, setVaultKey] = useState<VaultDefinition["key"]>("hs-code");
  const [query, setQuery] = useState(initialQuery);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    vaultTitle?: string;
    matchedTopic?: string;
    answer?: string;
    disclaimer?: string;
    error?: string;
  } | null>(null);

  const [docFiles, setDocFiles] = useState<File[]>([]);
  const [docNote, setDocNote] = useState("");
  const [docStatus, setDocStatus] = useState<string | null>(null);

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setResult(null);

    try {
      const res = await fetch("/api/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vaultKey, query }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        vaultTitle?: string;
        matchedTopic?: string;
        answer?: string;
        disclaimer?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setResult({ error: data.error || "Không thể tra cứu lúc này." });
        return;
      }
      setResult(data);
    } catch {
      setResult({ error: "Lỗi kết nối tới máy chủ tra cứu." });
    } finally {
      setLoading(false);
    }
  }

  async function handleDocCheckCheck(e: React.FormEvent) {
    e.preventDefault();
    setDocStatus(null);
    if (docFiles.length === 0) {
      setDocStatus("Vui lòng chọn ít nhất 1 tệp chứng từ (PDF, PNG, JPG, WEBP, XLSX, DOCX).");
      return;
    }

    const totalSize = docFiles.reduce((sum, f) => sum + f.size, 0);
    if (totalSize > 14 * 1024 * 1024) {
      setDocStatus("Tổng dung lượng bộ chứng từ vượt quá 14 MB.");
      return;
    }

    try {
      const form = new FormData();
      docFiles.forEach((f) => form.append("files", f));
      form.append("note", docNote);

      const res = await fetch("/api/doc-check/analyze", {
        method: "POST",
        body: form,
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; message?: string };
      if (!res.ok || !data.ok) {
        setDocStatus(
          data.error ||
            "Cụm kiểm tra chứng từ Kho E hiện chưa nối backend. Vui lòng gửi bộ chứng từ qua Zalo 0767.648.862 để được hỗ trợ."
        );
        return;
      }
      setDocStatus(data.message || "Đã tiếp nhận bộ chứng từ để phân tích.");
    } catch {
      setDocStatus("Không thể kết nối cụm kiểm tra chứng từ Kho E.");
    }
  }

  return (
    <div style={{ display: "grid", gap: "20px" }}>
      <div className="workbench-tabs-bar" style={{ background: "#063D31", borderRadius: 14 }}>
        <button
          type="button"
          className={`workbench-tab${tab === "lookup" ? " active" : ""}`}
          onClick={() => setTab("lookup")}
        >
          Tab 1: Tra cứu Pháp lý &amp; Mã HS (Kho A – D)
        </button>
        <button
          type="button"
          className={`workbench-tab${tab === "doc-check" ? " active" : ""}`}
          onClick={() => setTab("doc-check")}
        >
          Tab 2: Kiểm tra Bộ chứng từ (Kho E)
        </button>
      </div>

      {tab === "lookup" ? (
        <div className="tt-admin-card">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, marginBottom: 18 }}>
            {VAULT_DEFINITIONS.map((v) => (
              <button
                key={v.key}
                type="button"
                onClick={() => setVaultKey(v.key)}
                style={{
                  textAlign: "left",
                  padding: "14px",
                  borderRadius: 12,
                  border:
                    vaultKey === v.key
                      ? "2px solid var(--jade-700)"
                      : "1px solid var(--ink-200)",
                  background: vaultKey === v.key ? "#F0FAF6" : "#fff",
                  cursor: "pointer",
                }}
              >
                <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--orange-700)" }}>
                  {v.branch}
                </div>
                <strong style={{ display: "block", marginTop: 4, fontSize: "0.92rem", color: "var(--jade-900)" }}>
                  {v.titleVi}
                </strong>
                <span style={{ display: "block", marginTop: 4, fontSize: "0.8rem", color: "var(--ink-600)" }}>
                  {v.descVi}
                </span>
              </button>
            ))}
          </div>

          <form onSubmit={handleLookup} style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <input
              type="text"
              className="form-control"
              style={{ flex: "1 1 320px" }}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nhập câu hỏi tra cứu (VD: HS code máy giặt 84.50, QĐ 31/2026 ICD, Công văn 23913)..."
            />
            <button type="submit" className="btn btn-primary btn-sm" disabled={loading}>
              {loading ? "Đang tra cứu..." : "Tra cứu ngay"}
            </button>
          </form>

          {result && (
            <div style={{ marginTop: 18 }}>
              {result.error ? (
                <div className="tt-inline-alert error">{result.error}</div>
              ) : (
                <div
                  style={{
                    background: "#f8faf9",
                    border: "1px solid var(--ink-200)",
                    borderRadius: 12,
                    padding: 18,
                  }}
                >
                  {result.vaultTitle && (
                    <div style={{ fontSize: "0.78rem", color: "var(--jade-800)", fontWeight: 700 }}>
                      {result.vaultTitle}
                    </div>
                  )}
                  {result.matchedTopic && (
                    <h3 style={{ margin: "6px 0 10px", fontSize: "1.02rem", color: "var(--jade-900)" }}>
                      {result.matchedTopic}
                    </h3>
                  )}
                  <p style={{ whiteSpace: "pre-line", lineHeight: 1.65, color: "var(--ink-800)" }}>
                    {result.answer}
                  </p>
                  <p style={{ marginTop: 12, fontSize: "0.82rem", color: "var(--ink-500)" }}>
                    {result.disclaimer ||
                      "AI có thể có sai sót, hãy liên hệ với Thúy 0767.648.862 để được tư vấn cụ thể"}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="tt-admin-card">
          <h2 style={{ fontSize: "1.2rem", color: "var(--jade-900)", marginBottom: 8 }}>
            Kho E: Kiểm tra Bộ chứng từ (Invoice / Packing List / B/L)
          </h2>
          <p style={{ fontSize: "0.92rem", color: "var(--ink-600)", marginBottom: 16 }}>
            Chọn tối đa 8 tệp chứng từ (PDF, DOCX, XLSX, PNG, JPG, WEBP · mỗi tệp &le; 8 MB, tổng &le; 14 MB). Mọi yêu cầu đi qua Server Proxy kiểm soát giới hạn truy cập và bảo vệ quyền riêng tư.
          </p>

          <form onSubmit={handleDocCheckCheck} style={{ display: "grid", gap: 14 }}>
            <input
              type="file"
              multiple
              accept=".pdf,.docx,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.webp"
              onChange={(e) => setDocFiles(Array.from(e.target.files || []).slice(0, 8))}
            />
            <textarea
              className="form-control"
              rows={2}
              maxLength={500}
              value={docNote}
              onChange={(e) => setDocNote(e.target.value)}
              placeholder="Ghi chú thêm về lô hàng (VD: kiểm tra luồng nhập khẩu DNCX, cảng Hải Phòng)..."
            />
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <button type="submit" className="btn btn-primary btn-sm">
                Kiểm tra bộ chứng từ
              </button>
              <Link href="/#tu-van" className="btn btn-outline btn-sm">
                Gửi Thúy rà soát trực tiếp 1-1
              </Link>
            </div>
          </form>

          {docStatus && <div className="tt-inline-alert error">{docStatus}</div>}

          <p style={{ marginTop: 14, fontSize: "0.82rem", color: "var(--ink-500)" }}>
            AI có thể có sai sót, hãy liên hệ với Thúy 0767.648.862 để được tư vấn cụ thể
          </p>
        </div>
      )}
    </div>
  );
}
