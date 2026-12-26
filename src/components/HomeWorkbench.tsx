"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

const QUICK_CHIPS = [
  {
    label: "HS Code máy giặt (84.50)",
    query: "HS code máy giặt gia đình và công nghiệp áp mã thế nào?",
  },
  {
    label: "QĐ 31/2026 cấm chuyển ICD",
    query: "Quyết định 31/2026 cấm chuyển cửa khẩu hàng nào về ICD?",
  },
  {
    label: "6 quy tắc GRI áp mã HS",
    query: "Hướng dẫn 6 quy tắc tổng quát GRI áp mã HS Code",
  },
  {
    label: "Công văn 23913/CHQ-GSQL DNCX",
    query: "Công văn 23913/CHQ-GSQL hóa chất DNCX và Luật Hóa chất",
  },
];

export function HomeWorkbench() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"lookup" | "doce">("lookup");
  const [query, setQuery] = useState("");

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) {
      router.push("/tra-cuu");
      return;
    }
    router.push(`/tra-cuu?q=${encodeURIComponent(q)}`);
  }

  return (
    <section
      className="home-workbench-section"
      id="homeWorkbench"
      aria-label="Bàn làm việc Tra cứu Pháp lý và Kiểm tra Chứng từ"
    >
      <div className="container">
        <div className="workbench-shell">
          <div className="workbench-tabs-bar" role="tablist" aria-label="Chọn chức năng tra cứu">
            <button
              type="button"
              className={`workbench-tab${activeTab === "lookup" ? " active" : ""}`}
              role="tab"
              aria-selected={activeTab === "lookup"}
              onClick={() => setActiveTab("lookup")}
            >
              Tab 1: Tra cứu Pháp lý &amp; Mã HS (Kho A – D)
            </button>
            <button
              type="button"
              className={`workbench-tab${activeTab === "doce" ? " active" : ""}`}
              role="tab"
              aria-selected={activeTab === "doce"}
              onClick={() => setActiveTab("doce")}
            >
              Tab 2: Kiểm tra Bộ chứng từ bằng Kho E
            </button>
          </div>

          <div className="workbench-grid">
            <div
              className={`workbench-pane workbench-pane-lookup${
                activeTab === "lookup" ? " is-focused" : ""
              }`}
            >
              <form className="home-lookup-form" onSubmit={handleSearch}>
                <input
                  type="text"
                  className="notebook-query-input"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Nhập mặt hàng, mã HS hoặc số công văn (VD: Máy giặt 84.50, QĐ 31/2026/QĐ-TTg)..."
                  autoComplete="off"
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  Tra cứu ngay
                </button>
              </form>

              <div className="quick-prompt-chips home-quick-chips">
                {QUICK_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    className="prompt-chip"
                    onClick={() =>
                      router.push(`/tra-cuu?q=${encodeURIComponent(chip.query)}`)
                    }
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            <div
              className={`workbench-pane workbench-pane-doce${
                activeTab === "doce" ? " is-focused" : ""
              }`}
            >
              <div className="workbench-doce-head">
                <h2 id="workbenchDocTitle">Kho E: Kiểm tra Bộ chứng từ nhanh</h2>
                <span className="workbench-doce-status">Không cần cài đặt</span>
              </div>
              <p className="workbench-doce-desc">
                Đối chiếu tự động 10 trường trọng yếu giữa Commercial Invoice, Packing List và Bill of Lading trước giờ cắt máng.
              </p>
              <div className="workbench-doce-drop">
                <span>Chọn tệp PDF / Ảnh / Excel (Invoice, PL...)</span>
                <Link href="/tra-cuu?tab=doc-check" className="btn btn-primary btn-sm">
                  Mở Kho E
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
