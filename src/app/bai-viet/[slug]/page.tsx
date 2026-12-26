import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import {
  extractHeadingToc,
  getAllContent,
  getArticleBySlug,
  injectHeadingIds,
} from "@/lib/content/repository";
import { MEDIA_SLOT_PATHS, PROFILE_META } from "@/lib/content/seed";
import { safeJsonLd } from "@/lib/security/sanitize";

export const revalidate = 300;

export async function generateStaticParams() {
  const { articles } = await getAllContent();
  return articles.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata(props: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await props.params;
  const art = await getArticleBySlug(slug);
  if (!art) return { title: "Không tìm thấy bài viết" };
  const cover =
    art.customCover ||
    MEDIA_SLOT_PATHS[art.photoSlot] ||
    "/assets/images/customs-conference.webp";
  return {
    title: art.seoTitle || art.title.vi,
    description: art.metaDescription || art.excerpt.vi,
    alternates: { canonical: `/bai-viet/${art.slug}` },
    openGraph: {
      type: "article",
      title: art.seoTitle || art.title.vi,
      description: art.metaDescription || art.excerpt.vi,
      images: [cover],
    },
  };
}

export default async function ArticleDetailPage(props: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await props.params;
  const art = await getArticleBySlug(slug);
  if (!art) notFound();

  const { articles, videos } = await getAllContent();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://thuystalk.vn";
  const cover =
    art.customCover ||
    MEDIA_SLOT_PATHS[art.photoSlot] ||
    "/assets/images/customs-conference.webp";
  const bodyHtml = injectHeadingIds(art.body.vi);
  const toc = extractHeadingToc(art.body.vi);
  const relatedArticles = articles.filter((a) => a.id !== art.id).slice(0, 2);
  const relatedVideo = videos[0];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: art.title.vi,
    description: art.metaDescription || art.excerpt.vi,
    image: `${siteUrl}${cover}`,
    author: { "@type": "Person", name: PROFILE_META.fullName },
    publisher: { "@type": "Organization", name: "ThuysTalk" },
    mainEntityOfPage: `${siteUrl}/bai-viet/${art.slug}`,
  };

  return (
    <div data-page="article-detail">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />
      <SiteHeader activePath="/bai-viet" />

      <main id="mainContent">
        <div className="seo-detail-page">
          <section className="subpage-hero seo-detail-hero">
            <div className="container">
              <div className="subpage-breadcrumb">
                <Link href="/">Trang chủ</Link>
                <span aria-hidden="true">/</span>
                <Link href="/bai-viet">Bài viết</Link>
                <span aria-hidden="true">/</span>
                <span>{art.pillarLabel.vi}</span>
              </div>
              <div className="seo-detail-meta-bar">
                <span className="seo-detail-pillar-badge">{art.pillarLabel.vi}</span>
                <span>{art.date}</span>
                <span>{art.readTime.vi}</span>
                <span>Tác giả: {PROFILE_META.fullName}</span>
              </div>
              <h1>{art.title.vi}</h1>
              <p className="editorial-lead">{art.excerpt.vi}</p>
            </div>
          </section>

          <section className="seo-detail-main-section">
            <div className="container">
              <div className="seo-detail-layout">
                <div className="seo-detail-article-card">
                  <figure className="seo-detail-cover">
                    <img src={cover} alt={art.coverAlt.vi} />
                  </figure>

                  <article
                    className="seo-detail-body"
                    dangerouslySetInnerHTML={{ __html: bodyHtml }}
                  />

                  {art.tags.length > 0 && (
                    <div className="seo-detail-tags">
                      {art.tags.map((tag) => (
                        <span key={tag} className="seo-tag-pill">
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="seo-cta-banner">
                    <div>
                      <h3>Cần rà soát hồ sơ hoặc tình huống tương tự?</h3>
                      <p>Tra cứu thêm văn bản pháp quy hoặc đặt lịch trao đổi 1-1 với {PROFILE_META.fullName}.</p>
                    </div>
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                      <Link href="/tra-cuu" className="btn btn-jade btn-sm">
                        Tra cứu Pháp lý &amp; Kho E
                      </Link>
                      <Link href="/#tu-van" className="btn btn-primary btn-sm">
                        Đặt lịch tư vấn 1-1
                      </Link>
                    </div>
                  </div>

                  <section className="seo-related-section" aria-label="Nội dung liên quan">
                    <h2>Bài viết &amp; Video liên quan</h2>
                    <div className="seo-related-grid">
                      {relatedArticles.map((rel) => (
                        <Link
                          key={rel.id}
                          href={`/bai-viet/${rel.slug}`}
                          className="seo-related-card"
                        >
                          <div>
                            <span className="seo-related-kind">{rel.pillarLabel.vi}</span>
                            <strong style={{ display: "block", marginTop: 6 }}>
                              {rel.title.vi}
                            </strong>
                          </div>
                          <span className="seo-related-more">Đọc bài phân tích &rarr;</span>
                        </Link>
                      ))}
                      {relatedVideo && (
                        <Link
                          href={`/video/${relatedVideo.slug}`}
                          className="seo-related-card"
                        >
                          <div>
                            <span className="seo-related-kind">
                              {relatedVideo.cmLabel.vi}
                            </span>
                            <strong style={{ display: "block", marginTop: 6 }}>
                              {relatedVideo.title.vi}
                            </strong>
                          </div>
                          <span className="seo-related-more">
                            Xem video &amp; nội dung &rarr;
                          </span>
                        </Link>
                      )}
                    </div>
                  </section>
                </div>

                <aside className="seo-detail-sidebar">
                  {toc.length > 0 && (
                    <div className="seo-sidebar-card">
                      <h3>Mục lục bài viết</h3>
                      <ul className="seo-detail-toc">
                        {toc.map((item) => (
                          <li key={item.id}>
                            <a href={`#${item.id}`}>{item.text}</a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="seo-sidebar-card">
                    <h3>Công cụ tra cứu &amp; dịch vụ</h3>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <Link
                        href="/tra-cuu"
                        className="btn btn-jade btn-sm"
                        style={{ justifyContent: "center" }}
                      >
                        Mở Kho tra cứu A–E
                      </Link>
                      <Link
                        href="/bai-viet"
                        className="btn btn-outline btn-sm"
                        style={{ justifyContent: "center" }}
                      >
                        Toàn bộ bài viết
                      </Link>
                    </div>
                  </div>
                </aside>
              </div>
            </div>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
