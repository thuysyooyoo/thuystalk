import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { ResourceLibrary } from "@/components/ResourceLibrary";
import { getAllContent } from "@/lib/content/repository";
import { HOME_HEADINGS } from "@/lib/content/seed";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Tài liệu thực tế miễn phí",
  description:
    "Kho tài liệu chuyên đề, biểu mẫu gốc và câu hỏi tự rà soát nhanh nghiệp vụ Xuất nhập khẩu quốc tế trọn gói A–Z, Hải quan và Pháp luật Kinh doanh – Thuế.",
  alternates: { canonical: "/tai-lieu" },
};

export default async function ResourcesPage() {
  const { courses } = await getAllContent();

  return (
    <div data-page="elearning">
      <SiteHeader activePath="/tai-lieu" />
      <main id="mainContent">
        <section className="subpage-hero">
          <div className="container">
            <div className="subpage-breadcrumb">
              <Link href="/">Trang chủ ThuysTalk</Link>
              <span aria-hidden="true">/</span>
              <span>Tài liệu thực tế miễn phí</span>
            </div>
            <h1>{HOME_HEADINGS.elearningTitle}</h1>
            <p className="editorial-lead">{HOME_HEADINGS.elearningDesc}</p>
          </div>
        </section>

        <section className="elearning-section">
          <div className="container">
            <ResourceLibrary courses={courses} />
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
