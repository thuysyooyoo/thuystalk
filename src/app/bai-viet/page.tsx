import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { ArticlesGrid } from "@/components/ArticlesGrid";
import { getAllContent } from "@/lib/content/repository";
import { HOME_HEADINGS } from "@/lib/content/seed";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Bài viết và tình huống",
  description:
    "Kho bài viết chuyên sâu, phân tích công văn hải quan, tình huống thực tế và hướng dẫn nghiệp vụ xuất nhập khẩu quốc tế trọn gói A–Z.",
  alternates: { canonical: "/bai-viet" },
};

export default async function ArticlesIndexPage() {
  const { articles } = await getAllContent();

  return (
    <div data-page="articles">
      <SiteHeader activePath="/bai-viet" />
      <main id="mainContent">
        <section className="subpage-hero">
          <div className="container">
            <div className="subpage-breadcrumb">
              <Link href="/">Trang chủ ThuysTalk</Link>
              <span aria-hidden="true">/</span>
              <span>Bài viết và tình huống</span>
            </div>
            <h1>{HOME_HEADINGS.articlesTitle}</h1>
            <p className="editorial-lead">{HOME_HEADINGS.articlesDesc}</p>
          </div>
        </section>

        <section className="articles-section">
          <div className="container">
            <ArticlesGrid articles={articles} />
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
