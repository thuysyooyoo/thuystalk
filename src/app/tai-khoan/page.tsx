"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { applyActionCode, confirmPasswordReset, verifyPasswordResetCode } from "firebase/auth";
import { getFirebaseClientAuth } from "@/lib/firebase/client";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export default function AccountActionPage() {
  const [mode, setMode] = useState<"loading" | "reset" | "done" | "error">("loading");
  const [oobCode, setOobCode] = useState("");
  const [message, setMessage] = useState("Đang kiểm tra liên kết tài khoản...");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [formError, setFormError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reqMode = params.get("mode") || "";
    const code = params.get("oobCode") || "";

    // SEC-21: Strip sensitive oobCode from browser URL bar/history immediately
    if (window.location.search) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    if (!code) {
      setMode("error");
      setMessage("Liên kết không hợp lệ hoặc thiếu mã xác thực.");
      return;
    }

    setOobCode(code);

    (async () => {
      try {
        const auth = await getFirebaseClientAuth();
        if (reqMode === "verifyEmail") {
          await applyActionCode(auth, code);
          setMode("done");
          setMessage(
            "Xác thực địa chỉ email thành công. Bạn có thể sử dụng tài khoản trên hệ thống tài liệu & tra cứu ThuysTalk."
          );
        } else if (reqMode === "resetPassword") {
          await verifyPasswordResetCode(auth, code);
          setMode("reset");
          setMessage("Nhập mật khẩu mới cho tài khoản khách hàng ThuysTalk.");
        } else {
          setMode("error");
          setMessage("Thao tác tài khoản không được hỗ trợ.");
        }
      } catch {
        setMode("error");
        setMessage("Liên kết xác thực đã hết hạn hoặc không hợp lệ.");
      }
    })();
  }, []);

  async function handleResetSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    if (newPassword.length < 8) {
      setFormError("Mật khẩu mới cần tối thiểu 8 ký tự.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setFormError("Mật khẩu xác nhận không khớp.");
      return;
    }

    try {
      const auth = await getFirebaseClientAuth();
      await confirmPasswordReset(auth, oobCode, newPassword);
      setMode("done");
      setMessage(
        "Đặt lại mật khẩu thành công. Bạn có thể đăng nhập vào hệ thống tài liệu & tra cứu ThuysTalk."
      );
    } catch {
      setFormError("Không thể đặt lại mật khẩu. Liên kết có thể đã hết hạn.");
    }
  }

  return (
    <div data-page="account">
      <SiteHeader />
      <main id="mainContent" style={{ minHeight: "70vh", padding: "72px 16px", background: "#f3f6f5" }}>
        <div className="container" style={{ maxWidth: 500 }}>
          <div className="tt-admin-card">
            <h1 style={{ fontSize: "1.45rem", color: "var(--jade-900)", marginBottom: 10 }}>
              Quản lý tài khoản khách hàng
            </h1>
            <p style={{ color: "var(--ink-600)", marginBottom: 16 }}>{message}</p>

            {mode === "reset" && (
              <form onSubmit={handleResetSubmit} style={{ display: "grid", gap: 12 }}>
                <input
                  type="password"
                  className="form-control"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mật khẩu mới (tối thiểu 8 ký tự)"
                  required
                />
                <input
                  type="password"
                  className="form-control"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu mới"
                  required
                />
                {formError && <div className="tt-inline-alert error">{formError}</div>}
                <button type="submit" className="btn btn-primary">
                  Lưu mật khẩu mới
                </button>
              </form>
            )}

            <div style={{ marginTop: 20 }}>
              <Link href="/" className="btn btn-outline btn-sm">
                Quay lại trang chủ ThuysTalk
              </Link>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
