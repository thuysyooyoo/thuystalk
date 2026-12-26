import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export default function NotFoundPage() {
  return (
    <div data-page="not-found">
      <SiteHeader />
      <main id="mainContent" style={{ padding: "88px 16px", textAlign: "center", minHeight: "65vh" }}>
        <div className="container" style={{ maxWidth: 560 }}>
          <h1 style={{ fontSize: "2rem", color: "var(--jade-900)", marginBottom: 12 }}>
            Không tìm thấy trang yêu cầu
          </h1>
          <p style={{ color: "var(--ink-600)", marginBottom: 24 }}>
            Đường dẫn có thể đã được chuyển sang địa chỉ mới chuẩn SEO.
          </p>
          <Link href="/" className="btn btn-primary">
            Quay về trang chủ ThuysTalk
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
