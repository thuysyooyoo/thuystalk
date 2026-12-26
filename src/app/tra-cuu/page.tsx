import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { LookupWorkspace } from "@/components/LookupWorkspace";

export const metadata: Metadata = {
  title: "Tra cứu Pháp lý & Kiểm tra Chứng từ Kho E",
  description:
    "Tra cứu mã HS Code, 6 quy tắc GRI, Quyết định 31/2026/QĐ-TTg, kiểm tra chuyên ngành và rà soát bộ chứng từ XNK trực tuyến.",
  alternates: { canonical: "/tra-cuu" },
};

export default async function LookupPage(props: {
  searchParams: Promise<{ q?: string; tab?: string }>;
}) {
  const sp = await props.searchParams;

  return (
    <div data-page="lookup">
      <SiteHeader activePath="/tra-cuu" />
      <main id="mainContent">
        <section className="subpage-hero">
          <div className="container">
            <div className="subpage-breadcrumb">
              <Link href="/">Trang chủ ThuysTalk</Link>
              <span aria-hidden="true">/</span>
              <span>Tra cứu &amp; Kho E</span>
            </div>
            <h1>Tra cứu Pháp lý, Mã HS &amp; Kiểm tra Bộ chứng từ</h1>
            <p className="editorial-lead">
              Mọi truy vấn đều được kiểm soát giới hạn tốc độ và bảo vệ qua tầng máy chủ Next.js (ẩn toàn bộ định danh kho nội bộ khỏi trình duyệt).
            </p>
          </div>
        </section>

        <section style={{ padding: "40px 0 72px", background: "#f3f6f5" }}>
          <div className="container">
            <LookupWorkspace initialQuery={sp.q || ""} initialTab={sp.tab || "lookup"} />
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
