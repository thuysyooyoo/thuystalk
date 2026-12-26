"use client";

import { useEffect, useState } from "react";
import { CONSULT_TOPICS } from "@/lib/content/seed";

interface ConsultationFormProps {
  formTitle?: string;
  topics?: string[];
  zaloPhone?: string;
}

export function ConsultationForm({
  formTitle = "Gửi thông tin tư vấn",
  topics = CONSULT_TOPICS,
  zaloPhone = "0767.648.862",
}: ConsultationFormProps) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState(topics[0] || CONSULT_TOPICS[0]);
  const [message, setMessage] = useState("");
  const [consent, setConsent] = useState(false);
  const [hpWebsite, setHpWebsite] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ kind: "success" | "error"; text: string } | null>(
    null
  );

  useEffect(() => {
    function onSelectTopic(e: Event) {
      const detail = (e as CustomEvent<{ topic?: string }>).detail;
      if (detail?.topic && topics.includes(detail.topic)) {
        setTopic(detail.topic);
      }
    }
    window.addEventListener("thuystalk:select-topic", onSelectTopic);
    return () => window.removeEventListener("thuystalk:select-topic", onSelectTopic);
  }, [topics]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus(null);

    if (!consent) {
      setStatus({
        kind: "error",
        text: "Vui lòng đánh dấu đồng ý chính sách bảo mật (Nghị định 13/2023/NĐ-CP).",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          email,
          topic,
          message,
          consent_nd13: true,
          consentVersion: 2,
          hpWebsite,
          source: "nextjs-consult-form",
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || !data.ok) {
        setStatus({
          kind: "error",
          text: data.error || "Không thể gửi đăng ký. Vui lòng kiểm tra thông tin.",
        });
        return;
      }

      setStatus({
        kind: "success",
        text:
          data.message ||
          "Đã tiếp nhận yêu cầu tư vấn thành công. Nguyễn Thị Ngọc Thúy sẽ phản hồi trong 24h.",
      });
      setName("");
      setPhone("");
      setEmail("");
      setMessage("");
      setConsent(false);
    } catch {
      setStatus({
        kind: "error",
        text: `Kết nối gián đoạn. Vui lòng liên hệ trực tiếp Zalo ${zaloPhone}.`,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="consult-form-card">
      <h3 id="consultFormTitle">{formTitle}</h3>
      <p className="form-sub" id="consultFormSub">
        Thông tin của bạn được bảo mật phía máy chủ và phản hồi qua Email hoặc Zalo trong 24h.
      </p>

      <form id="consultLeadForm" onSubmit={handleSubmit}>
        <div className="hp-field" aria-hidden="true">
          <label>
            Website{" "}
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={hpWebsite}
              onChange={(e) => setHpWebsite(e.target.value)}
            />
          </label>
        </div>

        <div className="form-grid-2">
          <div className="form-group">
            <label htmlFor="consultNameInput">Họ và tên của bạn *</label>
            <input
              id="consultNameInput"
              type="text"
              className="form-control"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Trần Minh Anh"
            />
          </div>
          <div className="form-group">
            <label htmlFor="consultPhoneInput">Số điện thoại / Zalo *</label>
            <input
              id="consultPhoneInput"
              type="tel"
              className="form-control"
              required
              maxLength={40}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="VD: 09xx.xxx.xxx"
            />
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="consultEmailInput">Địa chỉ Email của bạn *</label>
          <input
            id="consultEmailInput"
            type="email"
            className="form-control"
            required
            maxLength={160}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="VD: anh.tran@company.com"
          />
        </div>

        <div className="form-group">
          <label htmlFor="consultTopicSelect">Chủ đề bạn cần tư vấn chuyên sâu *</label>
          <select
            id="consultTopicSelect"
            className="form-control"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          >
            {topics.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label htmlFor="consultMsgInput">Mô tả ngắn tình huống hoặc câu hỏi của bạn *</label>
          <textarea
            id="consultMsgInput"
            className="form-control"
            rows={3}
            required
            maxLength={1200}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="VD: Mình đang chuẩn bị nhập khẩu lô hàng máy móc / hóa chất về cảng Hải Phòng và cần tư vấn mã HS, thủ tục giấy phép..."
          />
        </div>

        <label className="consent-label" id="consultConsentLabel">
          <input
            type="checkbox"
            id="consultConsentCheck"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />
          <span id="consultConsentText">
            Tôi đồng ý cho phép ThuysTalk lưu trữ thông tin liên hệ để gửi tài liệu tham khảo và phản hồi tư vấn theo Chính sách bảo mật (Nghị định 13/2023/NĐ-CP).
          </span>
        </label>

        <button
          type="submit"
          className="btn btn-primary"
          style={{ width: "100%" }}
          disabled={submitting}
        >
          {submitting ? "Đang gửi thông tin..." : "Gửi đăng ký tư vấn"}
        </button>

        {status && (
          <div className={`tt-inline-alert ${status.kind}`} role="status">
            {status.text}
          </div>
        )}
      </form>
    </div>
  );
}
