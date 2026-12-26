"use client";

import { useState } from "react";
import type { ResourceCourse } from "@/lib/content/types";

interface AdminCoursesTabProps {
  courses: ResourceCourse[];
  onRefresh: () => Promise<void>;
  onNotice: (kind: "success" | "error", text: string) => void;
}

interface EditableQuestion {
  q: string;
  options: [string, string, string];
  correctIndex: number;
  explanation: string;
}

export function AdminCoursesTab({
  courses,
  onRefresh,
  onNotice,
}: AdminCoursesTabProps) {
  const [editingId, setEditingId] = useState("");
  const [titleVi, setTitleVi] = useState("");
  const [badgeVi, setBadgeVi] = useState("MIỄN PHÍ | KÈM BIỂU MẪU");
  const [metaVi, setMetaVi] = useState("Tài liệu chuyên đề · Mini Test · Thực hành");
  const [descVi, setDescVi] = useState("");
  const [deliverableVi, setDeliverableVi] = useState("");
  const [lessonTitleVi, setLessonTitleVi] = useState("");
  const [lessonContentVi, setLessonContentVi] = useState("<p>Nội dung hướng dẫn...</p>");
  const [questions, setQuestions] = useState<EditableQuestion[]>([
    {
      q: "Câu 1: Tình huống kiểm tra nhanh?",
      options: ["A. Phương án 1", "B. Phương án 2", "C. Phương án 3"],
      correctIndex: 1,
      explanation: "Giải thích đáp án đúng...",
    },
  ]);
  const [saving, setSaving] = useState(false);

  function startNew() {
    setEditingId("");
    setTitleVi("");
    setBadgeVi("MIỄN PHÍ | KÈM BIỂU MẪU");
    setMetaVi("Tài liệu chuyên đề · Mini Test · Thực hành");
    setDescVi("");
    setDeliverableVi("");
    setLessonTitleVi("");
    setLessonContentVi("<p>Nội dung hướng dẫn...</p>");
    setQuestions([
      {
        q: "Câu 1: Tình huống kiểm tra nhanh?",
        options: ["A. Phương án 1", "B. Phương án 2", "C. Phương án 3"],
        correctIndex: 1,
        explanation: "Giải thích đáp án đúng...",
      },
    ]);
  }

  function startEdit(c: ResourceCourse) {
    const l = c.lessons[0];
    setEditingId(c.id);
    setTitleVi(c.title.vi);
    setBadgeVi(c.badge.vi);
    setMetaVi(c.meta.vi);
    setDescVi(c.desc.vi);
    setDeliverableVi(c.deliverable.vi);
    setLessonTitleVi(l?.title.vi || c.title.vi);
    setLessonContentVi(l?.content.vi || "<p>Nội dung hướng dẫn...</p>");
    setQuestions(
      (l?.miniTest || []).map((m) => ({
        q: m.q.vi,
        options: [
          m.options.vi[0] || "A.",
          m.options.vi[1] || "B.",
          m.options.vi[2] || "C.",
        ],
        correctIndex: m.correctIndex,
        explanation: m.explanation.vi,
      }))
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const id = editingId || `course-${Date.now()}`;
      const res = await fetch("/api/admin/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "course",
          id,
          badgeVi,
          metaVi,
          titleVi,
          descVi,
          deliverableVi,
          lessonTitleVi: lessonTitleVi || titleVi,
          lessonContentVi,
          miniTest: questions,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        onNotice("error", data.error || "Không thể lưu chuyên đề tài liệu.");
        return;
      }
      onNotice("success", "Đã lưu chuyên đề Tài liệu & Mini Test.");
      await onRefresh();
    } catch {
      onNotice("error", "Lỗi kết nối khi lưu tài liệu.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="tt-admin-split">
      <div className="tt-admin-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h2 style={{ fontSize: "1.05rem", color: "var(--jade-900)" }}>
            Tài liệu thực tế ({courses.length})
          </h2>
          <button type="button" className="btn btn-jade btn-sm" onClick={startNew}>
            + Thêm chuyên đề
          </button>
        </div>
        <div className="tt-admin-list">
          {courses.map((c) => (
            <div
              key={c.id}
              className={`tt-admin-list-item${editingId === c.id ? " active" : ""}`}
            >
              <span style={{ fontSize: "0.74rem", fontWeight: 700, color: "var(--jade-800)" }}>
                {c.badge.vi}
              </span>
              <strong style={{ fontSize: "0.88rem" }}>{c.title.vi}</strong>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => startEdit(c)}
              >
                Sửa tài liệu &amp; Mini Test
              </button>
            </div>
          ))}
        </div>
      </div>

      <form onSubmit={handleSave} className="tt-admin-card" style={{ display: "grid", gap: 12 }}>
        <h2 style={{ fontSize: "1.08rem", color: "var(--jade-900)" }}>
          {editingId ? "Chỉnh sửa Chuyên đề & Mini Test" : "Thêm Chuyên đề Tài liệu"}
        </h2>

        <div className="form-group">
          <label>Tên chuyên đề *</label>
          <input
            type="text"
            className="form-control"
            required
            value={titleVi}
            onChange={(e) => setTitleVi(e.target.value)}
          />
        </div>
        <div className="form-grid-2">
          <div className="form-group">
            <label>Nhãn Badge</label>
            <input
              type="text"
              className="form-control"
              value={badgeVi}
              onChange={(e) => setBadgeVi(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label>Dòng Meta</label>
            <input
              type="text"
              className="form-control"
              value={metaVi}
              onChange={(e) => setMetaVi(e.target.value)}
            />
          </div>
        </div>
        <div className="form-group">
          <label>Mô tả ngắn *</label>
          <textarea
            className="form-control"
            rows={2}
            required
            value={descVi}
            onChange={(e) => setDescVi(e.target.value)}
          />
        </div>
        <div className="form-group">
          <label>Tài liệu đính kèm</label>
          <input
            type="text"
            className="form-control"
            required
            value={deliverableVi}
            onChange={(e) => setDeliverableVi(e.target.value)}
          />
        </div>
        <div className="form-group">
          <label>Nội dung hướng dẫn (HTML)</label>
          <textarea
            className="form-control"
            rows={5}
            required
            value={lessonContentVi}
            onChange={(e) => setLessonContentVi(e.target.value)}
          />
        </div>

        <div style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong style={{ color: "var(--jade-900)" }}>
              Bộ câu hỏi Mini Test ({questions.length} câu)
            </strong>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() =>
                setQuestions((prev) => [
                  ...prev,
                  {
                    q: `Câu ${prev.length + 1}: ...`,
                    options: ["A.", "B.", "C."],
                    correctIndex: 0,
                    explanation: "Giải thích...",
                  },
                ])
              }
            >
              + Thêm câu hỏi
            </button>
          </div>
          {questions.map((qItem, idx) => (
            <div
              key={idx}
              style={{
                border: "1px solid var(--ink-200)",
                borderRadius: 12,
                padding: 12,
                display: "grid",
                gap: 8,
              }}
            >
              <input
                type="text"
                className="form-control"
                value={qItem.q}
                onChange={(e) =>
                  setQuestions((prev) => {
                    const next = [...prev];
                    next[idx] = { ...next[idx], q: e.target.value };
                    return next;
                  })
                }
              />
              {qItem.options.map((opt, oIdx) => (
                <input
                  key={oIdx}
                  type="text"
                  className="form-control"
                  value={opt}
                  onChange={(e) =>
                    setQuestions((prev) => {
                      const next = [...prev];
                      const opts = [...next[idx].options] as [string, string, string];
                      opts[oIdx] = e.target.value;
                      next[idx] = { ...next[idx], options: opts };
                      return next;
                    })
                  }
                />
              ))}
              <div className="form-grid-2">
                <select
                  className="form-control"
                  value={qItem.correctIndex}
                  onChange={(e) =>
                    setQuestions((prev) => {
                      const next = [...prev];
                      next[idx] = { ...next[idx], correctIndex: Number(e.target.value) };
                      return next;
                    })
                  }
                >
                  <option value={0}>Đáp án đúng: A</option>
                  <option value={1}>Đáp án đúng: B</option>
                  <option value={2}>Đáp án đúng: C</option>
                </select>
                <input
                  type="text"
                  className="form-control"
                  value={qItem.explanation}
                  placeholder="Lời giải thích"
                  onChange={(e) =>
                    setQuestions((prev) => {
                      const next = [...prev];
                      next[idx] = { ...next[idx], explanation: e.target.value };
                      return next;
                    })
                  }
                />
              </div>
            </div>
          ))}
        </div>

        <div>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Đang lưu..." : "Lưu Chuyên đề & Mini Test"}
          </button>
        </div>
      </form>
    </div>
  );
}
