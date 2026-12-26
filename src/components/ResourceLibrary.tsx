"use client";

import { useState } from "react";
import { MEDIA_SLOT_PATHS } from "@/lib/content/seed";
import type { ResourceCourse } from "@/lib/content/types";
import { sanitizeRichHtmlServer } from "@/lib/security/sanitize";

interface ResourceLibraryProps {
  courses: ResourceCourse[];
}

export function ResourceLibrary({ courses }: ResourceLibraryProps) {
  const [activeCourse, setActiveCourse] = useState<ResourceCourse | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);

  const activeLesson = activeCourse?.lessons[0] || null;

  function openCourse(course: ResourceCourse) {
    setActiveCourse(course);
    setAnswers({});
    setSubmitted(false);
  }

  return (
    <>
      <div className="courses-grid" id="coursesGrid">
        {courses.map((course) => {
          const imgSrc =
            MEDIA_SLOT_PATHS[course.photoSlot] || "/assets/images/about-speaker.webp";
          return (
            <article key={course.id} className="course-card">
              <div className="course-thumb">
                <img src={imgSrc} alt={course.title.vi} />
                <span className="course-badge-top">{course.badge.vi}</span>
              </div>
              <div className="course-body">
                <span className="course-meta">{course.meta.vi}</span>
                <h3 className="course-title">{course.title.vi}</h3>
                <p className="course-desc">{course.desc.vi}</p>
                <div className="course-actions">
                  <button
                    type="button"
                    className="btn btn-jade btn-sm"
                    onClick={() => openCourse(course)}
                  >
                    Xem tài liệu &amp; Rà soát nhanh
                  </button>
                  <a
                    href="/assets/templates/Mau_Import_Mini_Test_ThuysTalk.xlsx"
                    download
                    className="btn btn-outline btn-sm"
                  >
                    Tải biểu mẫu
                  </a>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {activeCourse && activeLesson && (
        <div
          className="modal-backdrop open"
          role="dialog"
          aria-modal="true"
          aria-labelledby="resourceModalTitle"
        >
          <div className="modal-window">
            <div className="modal-header">
              <h3 id="resourceModalTitle">{activeCourse.title.vi}</h3>
              <button
                type="button"
                className="modal-close"
                onClick={() => setActiveCourse(null)}
              >
                Đóng
              </button>
            </div>
            <div className="modal-body" style={{ display: "grid", gap: "18px" }}>
              <div>
                <h4 style={{ color: "var(--jade-900)", marginBottom: "8px" }}>
                  {activeLesson.title.vi}
                </h4>
                <div
                  className="seo-detail-body"
                  dangerouslySetInnerHTML={{
                    __html: sanitizeRichHtmlServer(activeLesson.content.vi),
                  }}
                />
              </div>

              <div
                style={{
                  background: "#f8faf9",
                  border: "1px solid var(--ink-200)",
                  borderRadius: "14px",
                  padding: "16px",
                }}
              >
                <strong style={{ display: "block", color: "var(--jade-900)", marginBottom: "10px" }}>
                  Tự rà soát tình huống doanh nghiệp (Mini Test)
                </strong>
                {activeLesson.miniTest.map((q, qIdx) => (
                  <div key={qIdx} style={{ marginBottom: "14px" }}>
                    <p style={{ fontWeight: 600, marginBottom: "8px" }}>{q.q.vi}</p>
                    <div style={{ display: "grid", gap: "6px" }}>
                      {q.options.vi.map((opt, oIdx) => (
                        <label
                          key={oIdx}
                          style={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: "8px",
                            padding: "8px 10px",
                            borderRadius: "8px",
                            background: "#fff",
                            border: "1px solid var(--ink-200)",
                            cursor: "pointer",
                          }}
                        >
                          <input
                            type="radio"
                            name={`quiz-${qIdx}`}
                            checked={answers[qIdx] === oIdx}
                            onChange={() =>
                              setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))
                            }
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                    {submitted && (
                      <div
                        className={`tt-inline-alert ${
                          answers[qIdx] === q.correctIndex ? "success" : "error"
                        }`}
                      >
                        {q.explanation.vi}
                      </div>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setSubmitted(true)}
                >
                  Kiểm tra đáp án
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
