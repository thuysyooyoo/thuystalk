"use client";

import { useState } from "react";
import { computeExperienceYears } from "@/lib/content/seed";
import type { HomepageConfig } from "@/lib/content/types";

interface AdminHomepageTabProps {
  initialConfig: HomepageConfig;
  onRefresh: () => Promise<void>;
  onNotice: (kind: "success" | "error", text: string) => void;
}

export function AdminHomepageTab({
  initialConfig,
  onRefresh,
  onNotice,
}: AdminHomepageTabProps) {
  const [config, setConfig] = useState<HomepageConfig>(initialConfig);
  const [saving, setSaving] = useState(false);

  const previewExp = computeExperienceYears(config.careerStartYear);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/homepage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        onNotice("error", data.error || "Không thể lưu cấu hình trang chủ.");
        return;
      }
      onNotice("success", "Đã lưu và cập nhật trực tiếp lên Trang chủ.");
      await onRefresh();
    } catch {
      onNotice("error", "Lỗi kết nối khi lưu trang chủ.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} style={{ display: "grid", gap: 18 }}>
      <div className="tt-admin-card">
        <h2 style={{ fontSize: "1.1rem", color: "var(--jade-900)", marginBottom: 12 }}>
          1. Đầu trang (Hero) &amp; Số năm kinh nghiệm tự động
        </h2>
        <div className="form-grid-2">
          <div className="form-group">
            <label htmlFor="hpStartYear">
              Năm bắt đầu làm nghề (hiện tại tự tính: <strong>{previewExp}+ năm</strong>)
            </label>
            <input
              id="hpStartYear"
              type="number"
              className="form-control"
              min={1990}
              max={2035}
              value={config.careerStartYear}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  careerStartYear: Number(e.target.value) || 2017,
                }))
              }
            />
          </div>
          <div className="form-group">
            <label htmlFor="hpName">Tên hiển thị chính (H1)</label>
            <input
              id="hpName"
              type="text"
              className="form-control"
              value={config.heroFullName}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, heroFullName: e.target.value }))
              }
            />
          </div>
        </div>

        <div className="form-group" style={{ marginTop: 10 }}>
          <label htmlFor="hpEyebrow">Dòng định vị đầu trang (Kicker)</label>
          <input
            id="hpEyebrow"
            type="text"
            className="form-control"
            value={config.heroEyebrow}
            onChange={(e) =>
              setConfig((prev) => ({ ...prev, heroEyebrow: e.target.value }))
            }
          />
        </div>
        <div className="form-group" style={{ marginTop: 10 }}>
          <label htmlFor="hpRole">Thông điệp giá trị chính</label>
          <input
            id="hpRole"
            type="text"
            className="form-control"
            value={config.heroRole}
            onChange={(e) =>
              setConfig((prev) => ({ ...prev, heroRole: e.target.value }))
            }
          />
        </div>
        <div className="form-group" style={{ marginTop: 10 }}>
          <label htmlFor="hpBio">Đoạn giới thiệu (sau chữ &quot;Hơn {previewExp}+&quot;)</label>
          <textarea
            id="hpBio"
            className="form-control"
            rows={2}
            value={config.heroBioSuffix}
            onChange={(e) =>
              setConfig((prev) => ({ ...prev, heroBioSuffix: e.target.value }))
            }
          />
        </div>
      </div>

      <div className="tt-admin-card">
        <h2 style={{ fontSize: "1.1rem", color: "var(--jade-900)", marginBottom: 12 }}>
          2. Tiêu đề 5 khu vực trên Trang chủ
        </h2>
        <div className="form-grid-2">
          <div className="form-group">
            <label>Heading 1 (Dịch vụ hỗ trợ)</label>
            <input
              type="text"
              className="form-control"
              value={config.headings.expertiseTitle}
              onChange={(e) =>
                setConfig((p) => ({
                  ...p,
                  headings: { ...p.headings, expertiseTitle: e.target.value },
                }))
              }
            />
          </div>
          <div className="form-group">
            <label>Heading 2 (Tài liệu thực tế)</label>
            <input
              type="text"
              className="form-control"
              value={config.headings.elearningTitle}
              onChange={(e) =>
                setConfig((p) => ({
                  ...p,
                  headings: { ...p.headings, elearningTitle: e.target.value },
                }))
              }
            />
          </div>
          <div className="form-group">
            <label>Heading 3 (Video chia sẻ)</label>
            <input
              type="text"
              className="form-control"
              value={config.headings.videoTitle}
              onChange={(e) =>
                setConfig((p) => ({
                  ...p,
                  headings: { ...p.headings, videoTitle: e.target.value },
                }))
              }
            />
          </div>
          <div className="form-group">
            <label>Heading 4 (Bài viết)</label>
            <input
              type="text"
              className="form-control"
              value={config.headings.articlesTitle}
              onChange={(e) =>
                setConfig((p) => ({
                  ...p,
                  headings: { ...p.headings, articlesTitle: e.target.value },
                }))
              }
            />
          </div>
          <div className="form-group">
            <label>Heading 5 (Kết nối tư vấn)</label>
            <input
              type="text"
              className="form-control"
              value={config.headings.consultTitle}
              onChange={(e) =>
                setConfig((p) => ({
                  ...p,
                  headings: { ...p.headings, consultTitle: e.target.value },
                }))
              }
            />
          </div>
          <div className="form-group">
            <label>Tiêu đề form bên phải</label>
            <input
              type="text"
              className="form-control"
              value={config.headings.consultFormTitle}
              onChange={(e) =>
                setConfig((p) => ({
                  ...p,
                  headings: { ...p.headings, consultFormTitle: e.target.value },
                }))
              }
            />
          </div>
        </div>
      </div>

      <div className="tt-admin-card">
        <h2 style={{ fontSize: "1.1rem", color: "var(--jade-900)", marginBottom: 12 }}>
          3. 4 Nhóm dịch vụ hỗ trợ (bấm vào để mở Form tư vấn)
        </h2>
        <div style={{ display: "grid", gap: 12 }}>
          {config.servicePillars.map((pillar, idx) => (
            <div
              key={pillar.code}
              style={{
                border: "1px solid var(--ink-200)",
                borderRadius: 12,
                padding: 12,
                display: "grid",
                gap: 8,
              }}
            >
              <strong style={{ fontSize: "0.86rem", color: "var(--jade-800)" }}>
                Nhóm {pillar.code}
              </strong>
              <div className="form-grid-2">
                <input
                  type="text"
                  className="form-control"
                  value={pillar.title}
                  onChange={(e) =>
                    setConfig((p) => {
                      const next = [...p.servicePillars];
                      next[idx] = { ...next[idx], title: e.target.value };
                      return { ...p, servicePillars: next };
                    })
                  }
                />
                <input
                  type="text"
                  className="form-control"
                  value={pillar.tag}
                  onChange={(e) =>
                    setConfig((p) => {
                      const next = [...p.servicePillars];
                      next[idx] = { ...next[idx], tag: e.target.value };
                      return { ...p, servicePillars: next };
                    })
                  }
                />
              </div>
              <textarea
                className="form-control"
                rows={2}
                value={pillar.desc}
                onChange={(e) =>
                  setConfig((p) => {
                    const next = [...p.servicePillars];
                    next[idx] = { ...next[idx], desc: e.target.value };
                    return { ...p, servicePillars: next };
                  })
                }
              />
            </div>
          ))}
        </div>
      </div>

      <div className="tt-admin-card">
        <h2 style={{ fontSize: "1.1rem", color: "var(--jade-900)", marginBottom: 12 }}>
          4. Kênh liên hệ &amp; Mạng xã hội
        </h2>
        <div className="form-grid-2">
          <div className="form-group">
            <label>Số Zalo hiển thị</label>
            <input
              type="text"
              className="form-control"
              value={config.contact.zaloPhone}
              onChange={(e) =>
                setConfig((p) => ({
                  ...p,
                  contact: { ...p.contact, zaloPhone: e.target.value },
                }))
              }
            />
          </div>
          <div className="form-group">
            <label>Link Zalo (https://zalo.me/...)</label>
            <input
              type="url"
              className="form-control"
              value={config.contact.zaloHref}
              onChange={(e) =>
                setConfig((p) => ({
                  ...p,
                  contact: { ...p.contact, zaloHref: e.target.value },
                }))
              }
            />
          </div>
          <div className="form-group">
            <label>Email liên hệ</label>
            <input
              type="email"
              className="form-control"
              value={config.contact.email}
              onChange={(e) =>
                setConfig((p) => ({
                  ...p,
                  contact: { ...p.contact, email: e.target.value },
                }))
              }
            />
          </div>
          <div className="form-group">
            <label>Link YouTube</label>
            <input
              type="url"
              className="form-control"
              value={config.contact.youtubeChannelUrl}
              onChange={(e) =>
                setConfig((p) => ({
                  ...p,
                  contact: { ...p.contact, youtubeChannelUrl: e.target.value },
                }))
              }
            />
          </div>
          <div className="form-group">
            <label>Link Facebook</label>
            <input
              type="url"
              className="form-control"
              value={config.contact.facebookUrl}
              onChange={(e) =>
                setConfig((p) => ({
                  ...p,
                  contact: { ...p.contact, facebookUrl: e.target.value },
                }))
              }
            />
          </div>
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? "Đang lưu cấu hình..." : "Lưu thay đổi Trang chủ"}
        </button>
      </div>
    </form>
  );
}
