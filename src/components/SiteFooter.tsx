import Link from "next/link";
import { SocialLinks } from "./SocialLinks";
import { PROFILE_META } from "@/lib/content/seed";
import type { ContactConfig } from "@/lib/content/types";

interface SiteFooterProps {
  contact?: ContactConfig;
}

export function SiteFooter({ contact }: SiteFooterProps) {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-top">
          <Link href="/" className="brand-logo">
            <div className="brand-monogram">
              T<span>T</span>
            </div>
            <div className="brand-text">
              <span className="brand-name">ThuysTalk</span>
            </div>
          </Link>

          <nav className="footer-links-row" aria-label="Footer Navigation">
            <Link href="/">Trang chủ</Link>
            <Link href="/#chuyen-mon">Dịch vụ hỗ trợ</Link>
            <Link href="/tai-lieu">Tài liệu &amp; Mini Test</Link>
            <Link href="/video">Video</Link>
            <Link href="/bai-viet">Bài viết</Link>
            <Link href="/tra-cuu">Tra cứu Pháp lý &amp; Mã HS</Link>
            <Link href="/#tu-van">Tư vấn 1-1</Link>
          </nav>

          <SocialLinks contact={contact} />
        </div>

        <div className="footer-bottom">
          <span>Bản quyền {new Date().getFullYear()} {PROFILE_META.fullName} (ThuysTalk).</span>
          <div className="footer-legal-row">
            <span>Bảo vệ dữ liệu cá nhân theo Nghị định 13/2023/NĐ-CP</span>
            <span aria-hidden="true">|</span>
            <Link href="/tai-khoan">Tài khoản</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
