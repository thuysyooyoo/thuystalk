import type { Metadata } from "next";
import { headers } from "next/headers";
import { Inter, Lora, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { MotionProvider } from "@/components/MotionProvider";

const inter = Inter({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const lora = Lora({
  subsets: ["latin", "vietnamese"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-lora",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin", "vietnamese"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://thuystalk.vn";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Nguyễn Thị Ngọc Thúy | ThuysTalk — Chuyên Gia Tư Vấn XNK & Hải Quan",
    template: "%s | ThuysTalk",
  },
  description:
    "Trang nhân hiệu cá nhân của Nguyễn Thị Ngọc Thúy (ThuysTalk) — Kinh nghiệm thực tế Xuất nhập khẩu quốc tế trọn gói A–Z, Hải quan, Pháp luật Kinh doanh – Thuế, Tài liệu thực tế và Tư vấn chuyên sâu 1-1.",
  authors: [{ name: "Nguyễn Thị Ngọc Thúy" }],
  openGraph: {
    type: "website",
    locale: "vi_VN",
    siteName: "ThuysTalk",
    images: ["/assets/images/hero-portrait.webp"],
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  await headers();
  return (
    <html
      lang="vi"
      className={`${inter.variable} ${lora.variable} ${jakarta.variable}`}
    >
      <body>
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
