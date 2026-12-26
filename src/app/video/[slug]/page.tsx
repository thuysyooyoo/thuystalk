import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import {
  extractHeadingToc,
  getAllContent,
  getVideoBySlug,
  injectHeadingIds,
} from "@/lib/content/repository";
import { MEDIA_SLOT_PATHS, PROFILE_META } from "@/lib/content/seed";
import { safeJsonLd } from "@/lib/security/sanitize";

export const revalidate = 300;

export async function generateStaticParams() {
  const { videos } = await getAllContent();
  return videos.map((v) => ({ slug: v.slug }));
}

export async function generateMetadata(props: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await props.params;
  const vid = await getVideoBySlug(slug);
  if (!vid) return { title: "Không tìm thấy video" };
  const cover =
    vid.customCover ||
    MEDIA_SLOT_PATHS[vid.thumbSlot] ||
    "/assets/images/about-speaker.webp";
  return {
    title: vid.seoTitle || vid.title.vi,
    description: vid.metaDescription || vid.desc.vi,
    alternates: { canonical: `/video/${vid.slug}` },
    openGraph: {
      type: "video.other",
      title: vid.seoTitle || vid.title.vi,
      description: vid.metaDescription || vid.desc.vi,
      images: [cover],
    },
  };
}

export default async function VideoDetailPage(props: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await props.params;
  const vid = await getVideoBySlug(slug);
  if (!vid) notFound();

  const { articles, videos } = await getAllContent();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://thuystalk.vn";
  const thumb =
    vid.customCover ||
    MEDIA_SLOT_PATHS[vid.thumbSlot] ||
    "/assets/images/about-speaker.webp";
  const summaryHtml = injectHeadingIds(vid.summaryHtml.vi);
  const toc = extractHeadingToc(vid.summaryHtml.vi);
  const relatedArticles = articles.slice(0, 2);
  const relatedOtherVideo = videos.find((v) => v.id !== vid.id);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: vid.title.vi,
    description: vid.metaDescription || vid.desc.vi,
    thumbnailUrl: `${siteUrl}${thumb}`,
    uploadDate: "2026-11-01T00:00:00+07:00",
    ...(vid.youtubeEmbedId
      ? {
          embedUrl: `https://www.youtube-nocookie.com/embed/${vid.youtubeEmbedId}`,
          contentUrl: vid.youtubeUrl,
        }
      : { url: vid.youtubeUrl }),
  };

  return (
    <div data-page="video-detail">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />
      <SiteHeader activePath="/video" />

      <main id="mainContent">
        <div className="seo-detail-page">
          <section className="subpage-hero seo-detail-hero">
            <div className="container">
              <div className="subpage-breadcrumb">
                <Link href="/">Trang chủ</Link>
                <span aria-hidden="true">/</span>
                <Link href="/video">Video</Link>
                <span aria-hidden="true">/</span>
                <span>{vid.cmLabel.vi}</span>
              </div>
              <div className="seo-detail-meta-bar">
                <span className="seo-detail-pillar-badge">{vid.cmLabel.vi}</span>
                <span>
                  {vid.youtubeEmbedId && vid.duration ? `${vid.duration} · ` : ""}
                  {vid.date}
                </span>
                <span>YouTube @thuystalk</span>
              </div>
              <h1>{vid.title.vi}</h1>
              <p className="editorial-lead">{vid.desc.vi}</p>
            </div>
          </section>

          <section className="seo-detail-main-section">
            <div className="container">
              <div className="seo-detail-layout">
                <div className="seo-detail-article-card">
                  <div className="seo-detail-video-stage">
                    <div className="video-player-stage">
                      {vid.youtubeEmbedId ? (
                        <div className="tt-video-frame">
                          <iframe
                            src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(
                              vid.youtubeEmbedId
                            )}?rel=0`}
                            title={vid.title.vi}
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        </div>
                      ) : (
                        <>
                          <img
                            src={thumb}
                            alt={vid.coverAlt.vi}
                            className="video-poster-img"
                          />
                          <div className="video-coming-soon-bar">
                            <span className="video-coming-soon-label">
                              {vid.cmLabel.vi} | Sắp phát hành trên YouTube @thuystalk (Nội dung chi tiết bên dưới)
                            </span>
                            <a
                              href={vid.youtubeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-primary btn-sm"
                            >
                              Xem kênh YouTube @thuystalk
                            </a>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <article
                    className="seo-detail-body"
                    dangerouslySetInnerHTML={{ __html: summaryHtml }}
                  />

                  <div className="seo-cta-banner">
                    <div>
                      <h3>Theo dõi kênh @thuystalk &amp; Tư vấn 1-1</h3>
                      <p>
                        Đặt câu hỏi tình huống thực tế của doanh nghiệp bạn với {PROFILE_META.fullName}.
                      </p>
                    </div>
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                      <a
                        href={vid.youtubeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-hero-outline btn-sm"
                      >
                        Xem kênh YouTube @thuystalk
                      </a>
                      <Link href="/#tu-van" className="btn btn-primary btn-sm">
                        Đặt lịch tư vấn 1-1
                      </Link>
                    </div>
                  </div>

                  <section className="seo-related-section" aria-label="Nội dung liên quan">
                    <h2>Bài viết &amp; Video liên quan</h2>
                    <div className="seo-related-grid">
                      {relatedArticles.map((art) => (
                        <Link
                          key={art.id}
                          href={`/bai-viet/${art.slug}`}
                          className="seo-related-card"
                        >
                          <div>
                            <span className="seo-related-kind">{art.pillarLabel.vi}</span>
                            <strong style={{ display: "block", marginTop: 6 }}>
                              {art.title.vi}
                            </strong>
                          </div>
                          <span className="seo-related-more">Đọc bài phân tích &rarr;</span>
                        </Link>
                      ))}
                      {relatedOtherVideo && (
                        <Link
                          href={`/video/${relatedOtherVideo.slug}`}
                          className="seo-related-card"
                        >
                          <div>
                            <span className="seo-related-kind">
                              {relatedOtherVideo.cmLabel.vi}
                            </span>
                            <strong style={{ display: "block", marginTop: 6 }}>
                              {relatedOtherVideo.title.vi}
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
                      <h3>Nội dung chính</h3>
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
                    <h3>Kênh &amp; Công cụ tra cứu</h3>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <Link
                        href="/video"
                        className="btn btn-jade btn-sm"
                        style={{ justifyContent: "center" }}
                      >
                        Toàn bộ Video @thuystalk
                      </Link>
                      <Link
                        href="/bai-viet"
                        className="btn btn-outline btn-sm"
                        style={{ justifyContent: "center" }}
                      >
                        Kho Bài viết &amp; Tình huống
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
