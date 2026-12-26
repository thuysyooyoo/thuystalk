import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { VideoShowcase } from "@/components/VideoShowcase";
import { getAllContent } from "@/lib/content/repository";
import { HOME_HEADINGS } from "@/lib/content/seed";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Video chia sẻ kinh nghiệm",
  description:
    "Thư viện video kênh YouTube @thuystalk theo 4 chuyên mục: CM1 Văn bản nóng, CM2 XNK easy, CM3 Câu chuyện thương mại quốc tế và CM4 Chuyện nghề.",
  alternates: { canonical: "/video" },
};

export default async function VideoIndexPage() {
  const { videos } = await getAllContent();

  return (
    <div data-page="videos">
      <SiteHeader activePath="/video" />
      <main id="mainContent">
        <section className="subpage-hero">
          <div className="container">
            <div className="subpage-breadcrumb">
              <Link href="/">Trang chủ ThuysTalk</Link>
              <span aria-hidden="true">/</span>
              <span>Video chia sẻ kinh nghiệm</span>
            </div>
            <h1>Video chia sẻ kinh nghiệm (@thuystalk)</h1>
            <p className="editorial-lead">
              Xem trực tiếp các tập video trên kênh YouTube @thuystalk theo 4 chuyên mục: CM1 Văn bản nóng, CM2 XNK easy, CM3 Câu chuyện thương mại quốc tế và CM4 Chuyện nghề, kèm nội dung tóm tắt chi tiết.
            </p>
          </div>
        </section>

        <section className="video-section">
          <div className="container">
            <div className="section-header-bar">
              <div>
                <span className="section-kicker section-kicker-light">
                  {HOME_HEADINGS.videoEyebrow}
                </span>
                <h2 className="section-title">{HOME_HEADINGS.videoTitle}</h2>
                <p className="section-desc">{HOME_HEADINGS.videoDesc}</p>
              </div>
            </div>
            <VideoShowcase videos={videos} />
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
