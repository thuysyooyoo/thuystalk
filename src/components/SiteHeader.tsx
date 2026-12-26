import Link from "next/link";

interface SiteHeaderProps {
  activePath?: "/" | "/tra-cuu" | "/tai-lieu" | "/video" | "/bai-viet" | "/admin";
}

export function SiteHeader({ activePath = "/" }: SiteHeaderProps) {
  const navItems: Array<{ href: string; label: string; key: NonNullable<SiteHeaderProps["activePath"]> }> = [
    { href: "/", label: "Trang chủ", key: "/" },
    { href: "/tra-cuu", label: "Tra cứu & Kho E", key: "/tra-cuu" },
    { href: "/tai-lieu", label: "Tài liệu & Mini Test", key: "/tai-lieu" },
    { href: "/video", label: "Video", key: "/video" },
    { href: "/bai-viet", label: "Bài viết", key: "/bai-viet" },
  ];

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link href="/" className="brand-logo">
          <div className="brand-monogram">
            T<span>T</span>
          </div>
          <div className="brand-text">
            <span className="brand-name">ThuysTalk</span>
          </div>
        </Link>

        <nav className="main-nav" aria-label="Main Navigation">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`nav-link${activePath === item.key ? " active" : ""}`}
            >
              {item.label}
            </Link>
          ))}
          <Link href="/#chuyen-mon" className="nav-link">
            Dịch vụ hỗ trợ
          </Link>
        </nav>

        <div className="header-actions">
          <Link href="/#tu-van" className="btn btn-primary btn-sm">
            Đặt lịch tư vấn 1-1
          </Link>
        </div>
      </div>
    </header>
  );
}
