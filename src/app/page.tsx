import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { SocialLinks } from "@/components/SocialLinks";
import { HomeWorkbench } from "@/components/HomeWorkbench";
import { ServicePillarsGrid } from "@/components/ServicePillarsGrid";
import { ResourceLibrary } from "@/components/ResourceLibrary";
import { VideoShowcase } from "@/components/VideoShowcase";
import { ArticlesGrid } from "@/components/ArticlesGrid";
import { ConsultationForm } from "@/components/ConsultationForm";
import { getAllContent, getHomepageConfig } from "@/lib/content/repository";
import { computeExperienceYears, CONSULT_TOPICS } from "@/lib/content/seed";
import { safeJsonLd } from "@/lib/security/sanitize";

export const revalidate = 300;

export default async function HomePage() {
  const [homepage, { articles, videos, courses }] = await Promise.all([
    getHomepageConfig(),
    getAllContent(),
  ]);

  const expYears = computeExperienceYears(homepage.careerStartYear);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://thuystalk.vn";
  const h = homepage.headings;
  const topics = Array.from(
    new Set([
      ...homepage.servicePillars.map((p) => p.consultTopic),
      ...CONSULT_TOPICS,
    ])
  );

  const personJsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: homepage.heroFullName,
    alternateName: "ThuysTalk",
    jobTitle:
      "Chuyên gia Tư vấn Xuất Nhập Khẩu Quốc Tế Trọn Gói A–Z, Hải Quan & Pháp Luật Kinh Doanh – Thuế",
    url: siteUrl,
    sameAs: [homepage.contact.youtubeChannelUrl, homepage.contact.facebookUrl],
    knowsAbout: [
      "Xuất nhập khẩu quốc tế trọn gói A-Z",
      "Thủ tục Hải quan Việt Nam",
      "Tra cứu mã HS Code & C/O FTA",
      "Tư vấn Pháp luật Xuất nhập khẩu & Pháp luật Kinh doanh - Thuế",
      "Tự động hóa đối chiếu chứng từ Logistics",
    ],
  };

  return (
    <div data-page="home">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(personJsonLd) }}
      />

      <SiteHeader activePath="/" />

      <main id="mainContent">
        <section className="hero-section" id="top">
          <div className="hero-editorial-watermark" aria-hidden="true">
            THUYSTALK
          </div>
          <div className="container hero-grid">
            <div className="hero-content">
              <div className="hero-kicker">
                <span className="dot" aria-hidden="true" />
                <span id="heroGreetingText">{homepage.heroEyebrow}</span>
              </div>

              <h1 className="hero-title">
                <span id="heroFirstName">{homepage.heroFullName}</span>
              </h1>

              <p className="hero-role editorial-lead" id="heroRole">
                {homepage.heroRole}
              </p>

              <p className="hero-bio" id="heroBio">
                Hơn {expYears}+ {homepage.heroBioSuffix}
              </p>

              <div className="hero-cta-group">
                <Link href="/tra-cuu" className="btn btn-primary" id="heroBtnPrimary">
                  Tra cứu Pháp lý &amp; Kiểm tra chứng từ
                </Link>
                <Link
                  href="/tai-lieu"
                  className="btn btn-hero-outline"
                  id="heroBtnSecondary"
                >
                  Mở Tài liệu &amp; Mini Test
                </Link>
              </div>

              <div className="hero-metrics-strip">
                <div className="hero-metric-item">
                  <strong className="tabular-nums" id="heroExpMetricVal">
                    {expYears}+ năm
                  </strong>
                  <span>Thực chiến cửa khẩu &amp; XNK A–Z</span>
                </div>
                <div className="hero-metric-item">
                  <strong className="tabular-nums">186+ văn bản</strong>
                  <span>Kho pháp lý Hải quan 2026</span>
                </div>
                <div className="hero-metric-item">
                  <strong className="tabular-nums">Giảm 70%</strong>
                  <span>Thời gian đối soát chứng từ</span>
                </div>
              </div>

              <SocialLinks contact={homepage.contact} />
            </div>

            <div className="hero-visual-stage hero-cutout-stage">
              <div className="hero-cutout-wrap">
                <div className="hero-cutout-glow" aria-hidden="true" />
                <img
                  src="/assets/images/hero-portrait-cutout.webp"
                  id="heroPortraitImg"
                  className="hero-cutout-img"
                  alt={`Chân dung ${homepage.heroFullName}`}
                />
              </div>
              <div className="hero-cutout-meta-pill">
                <div>
                  <strong id="heroFloatingTitle">
                    {expYears}+ Năm Kinh Nghiệm Thực Tế
                  </strong>
                  <span id="heroFloatingSub">
                    Xuất nhập khẩu quốc tế | Trọn gói A-Z | Số hóa
                  </span>
                </div>
                <span className="hero-vault-badge">5 Kho sẵn sàng</span>
              </div>
            </div>
          </div>
        </section>

        <HomeWorkbench />

        <section className="bento-authority-section" id="chuyen-mon">
          <div className="container">
            <div className="section-header-bar">
              <div>
                <span className="section-kicker" id="expEyebrow">
                  {h.expertiseEyebrow}
                </span>
                <h2 className="section-title" id="expTitle">
                  {h.expertiseTitle}
                </h2>
              </div>
              <a href="#tu-van" className="btn btn-outline btn-sm">
                Đặt lịch tư vấn doanh nghiệp
              </a>
            </div>

            <ServicePillarsGrid pillars={homepage.servicePillars} />
          </div>
        </section>

        <section className="elearning-section" id="hoc">
          <div className="container">
            <div className="section-header-bar">
              <div>
                <span className="section-kicker" id="elearnEyebrow">
                  {h.elearningEyebrow}
                </span>
                <h2 className="section-title" id="elearnTitle">
                  {h.elearningTitle}
                </h2>
                <p className="section-desc" id="elearnDesc">
                  {h.elearningDesc}
                </p>
              </div>
              <Link href="/tai-lieu" className="btn btn-jade btn-sm">
                Mở trang Tài liệu đầy đủ
              </Link>
            </div>

            <ResourceLibrary courses={courses} />
          </div>
        </section>

        <section className="video-section" id="video">
          <div className="container">
            <div className="section-header-bar">
              <div>
                <span className="section-kicker section-kicker-light" id="vidEyebrow">
                  {h.videoEyebrow}
                </span>
                <h2 className="section-title" id="vidTitle">
                  {h.videoTitle}
                </h2>
                <p className="section-desc" id="vidDesc">
                  {h.videoDesc}
                </p>
              </div>
              <Link href="/video" className="btn btn-hero-outline btn-sm">
                Xem toàn bộ Thư viện Video
              </Link>
            </div>

            <VideoShowcase videos={videos} />
          </div>
        </section>

        <section className="articles-section" id="bai-viet">
          <div className="container">
            <div className="section-header-bar">
              <div>
                <span className="section-kicker" id="artEyebrow">
                  {h.articlesEyebrow}
                </span>
                <h2 className="section-title" id="artTitle">
                  {h.articlesTitle}
                </h2>
                <p className="section-desc" id="artDesc">
                  {h.articlesDesc}
                </p>
              </div>
              <Link href="/bai-viet" className="btn btn-outline btn-sm">
                Xem toàn bộ bài viết
              </Link>
            </div>

            <ArticlesGrid articles={articles} maxItems={3} />
          </div>
        </section>

        <section className="consult-section" id="tu-van">
          <div className="container">
            <div className="consult-banner-box">
              <div className="consult-info-col">
                <span className="section-kicker section-kicker-light" id="consultEyebrow">
                  {h.consultEyebrow}
                </span>
                <h2 id="consultTitle">{h.consultTitle}</h2>
                <p id="consultDesc">{h.consultDesc}</p>

                <div className="consult-host-card">
                  <div className="consult-host-photo">
                    <img
                      src="/assets/images/portrait-lifestyle.webp"
                      alt={homepage.heroFullName}
                    />
                  </div>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: "1.02rem" }}>
                      {homepage.heroFullName}
                    </div>
                    <div style={{ fontSize: "0.84rem", color: "#D1FAE5" }}>
                      {expYears}+ Năm Kinh Nghiệm Thực Tế XNK, Hải Quan &amp; Số hóa Quy trình
                    </div>
                    <div
                      style={{
                        fontSize: "0.82rem",
                        color: "#FDBA74",
                        marginTop: 4,
                        fontWeight: 700,
                      }}
                    >
                      Zalo:{" "}
                      <a
                        href={homepage.contact.zaloHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: "#FDBA74", textDecoration: "underline" }}
                      >
                        {homepage.contact.zaloPhone}
                      </a>{" "}
                      | {homepage.contact.email}
                    </div>
                  </div>
                </div>

                <div className="consult-security-note" id="consultSecurityNote">
                  Bảo mật thông tin doanh nghiệp theo tiêu chuẩn Nghị định 13/2023/NĐ-CP
                </div>
              </div>

              <ConsultationForm
                formTitle={h.consultFormTitle}
                topics={topics}
                zaloPhone={homepage.contact.zaloPhone}
              />
            </div>
          </div>
        </section>
      </main>

      <SiteFooter contact={homepage.contact} />
    </div>
  );
}
