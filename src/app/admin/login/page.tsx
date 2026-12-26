"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  UserCredential,
} from "firebase/auth";
import { getFirebaseClientAuth } from "@/lib/firebase/client";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function finalizeServerSession(cred: UserCredential) {
    const idToken = await cred.user.getIdToken(true);
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    });

    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      user?: {
        role?: "admin" | "assistant" | null;
        isAdmin?: boolean;
        isAssistant?: boolean;
        canAccessAdmin?: boolean;
      };
    };
    if (!res.ok || !data.ok) {
      setError(data.error || "Đăng nhập thất bại.");
      return;
    }
    if (!data.user?.canAccessAdmin) {
      await fetch("/api/auth/logout", { method: "POST" });
      setError(
        "Tài khoản chưa được cấp quyền truy cập hệ thống quản trị (Admin: npm run set-admin -- <email> | Trợ lý: npm run set-admin -- --role assistant <email>)."
      );
      return;
    }

    router.replace("/admin");
    router.refresh();
  }

  async function handleGoogleLogin() {
    setError("");
    setLoading(true);
    try {
      const auth = await getFirebaseClientAuth();
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const cred = await signInWithPopup(auth, provider);
      await finalizeServerSession(cred);
    } catch (err) {
      const code = (err as { code?: string })?.code || "";
      if (code === "auth/popup-closed-by-user") {
        setError("Bạn đã đóng cửa sổ đăng nhập Google.");
      } else if (code === "auth/unauthorized-domain") {
        setError(
          "Tên miền hiện tại chưa được thêm vào Authorized Domains trong Firebase Authentication."
        );
      } else {
        setError("Không thể đăng nhập bằng Google lúc này. Vui lòng kiểm tra cấu hình Firebase.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleEmailLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const auth = await getFirebaseClientAuth();
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await finalizeServerSession(cred);
    } catch {
      setError("Sai thông tin đăng nhập hoặc chưa kích hoạt cấu hình Firebase.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
        background: "linear-gradient(155deg, #042820 0%, #095846 100%)",
      }}
    >
      <div className="tt-admin-card" style={{ width: "100%", maxWidth: 440 }}>
        <div style={{ marginBottom: 18, textAlign: "center" }}>
          <div
            className="brand-monogram"
            style={{ margin: "0 auto 12px", width: 46, height: 46 }}
          >
            T<span>T</span>
          </div>
          <h1 style={{ fontSize: "1.35rem", color: "var(--jade-900)", marginBottom: 6 }}>
            Cổng Quản Trị Nội Bộ ThuysTalk
          </h1>
          <p style={{ fontSize: "0.86rem", color: "var(--ink-600)" }}>
            Xác thực phía máy chủ bằng HttpOnly Session Cookie &amp; Custom Claims.
          </p>
        </div>

        <button
          type="button"
          id="adminGoogleLoginBtn"
          onClick={handleGoogleLogin}
          disabled={loading}
          style={{
            width: "100%",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            padding: "11px 16px",
            borderRadius: 10,
            border: "1px solid var(--ink-300)",
            background: "#ffffff",
            color: "var(--ink-900)",
            fontWeight: 700,
            fontSize: "0.94rem",
            cursor: loading ? "not-allowed" : "pointer",
            marginBottom: 16,
            boxShadow: "var(--shadow-xs)",
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M12 10.2v3.9h5.5c-.24 1.26-.96 2.33-2.04 3.04l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.41-.18-2.08H12z"
            />
            <path
              fill="#4285F4"
              d="M12 22c2.7 0 4.96-.9 6.62-2.44l-3.3-2.56c-.91.61-2.08.97-3.32.97-2.55 0-4.71-1.72-5.48-4.04H3.1v2.64A9.99 9.99 0 0 0 12 22z"
            />
            <path
              fill="#FBBC05"
              d="M6.52 13.93A5.98 5.98 0 0 1 6.2 12c0-.67.12-1.32.32-1.93V7.43H3.1A9.99 9.99 0 0 0 2 12c0 1.61.39 3.13 1.1 4.57l3.42-2.64z"
            />
            <path
              fill="#34A853"
              d="M12 6.03c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.95 3.04 14.7 2 12 2A9.99 9.99 0 0 0 3.1 7.43l3.42 2.64C7.29 7.75 9.45 6.03 12 6.03z"
            />
          </svg>
          <span>Đăng nhập bằng Google</span>
        </button>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginBottom: 14,
            fontSize: "0.78rem",
            color: "var(--ink-500)",
          }}
        >
          <span style={{ flex: 1, height: 1, background: "var(--ink-200)" }} />
          <span>hoặc dùng email &amp; mật khẩu</span>
          <span style={{ flex: 1, height: 1, background: "var(--ink-200)" }} />
        </div>

        <form onSubmit={handleEmailLogin} style={{ display: "grid", gap: 12 }}>
          <div className="form-group">
            <label htmlFor="adminEmail">Email Quản trị viên</label>
            <input
              id="adminEmail"
              type="email"
              className="form-control"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label htmlFor="adminPassword">Mật khẩu</label>
            <input
              id="adminPassword"
              type="password"
              className="form-control"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && <div className="tt-inline-alert error">{error}</div>}

          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? "Đang xác thực..." : "Đăng nhập quản trị"}
          </button>
        </form>

        <div style={{ textAlign: "center", marginTop: 18 }}>
          <Link href="/" style={{ fontSize: "0.86rem", color: "var(--jade-800)", fontWeight: 700 }}>
            &larr; Quay lại trang chủ ThuysTalk
          </Link>
        </div>
      </div>
    </main>
  );
}
