import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  serverExternalPackages: ["isomorphic-dompurify", "jsdom", "firebase-admin"],
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      { protocol: "https", hostname: "i.ytimg.com" },
      { protocol: "https", hostname: "*.public.blob.vercel-storage.com" },
      { protocol: "https", hostname: "firebasestorage.googleapis.com" },
    ],
  },
  async redirects() {
    return [
      { source: "/index.html", destination: "/", permanent: true },
      { source: "/elearning.html", destination: "/tai-lieu", permanent: true },
      { source: "/videos.html", destination: "/video", permanent: true },
      { source: "/bai-viet.html", destination: "/bai-viet", permanent: true },
      { source: "/tra-cuu.html", destination: "/tra-cuu", permanent: true },
      { source: "/kiem-tra-chung-tu.html", destination: "/tra-cuu?tab=doc-check", permanent: true },
      { source: "/tai-khoan.html", destination: "/tai-khoan", permanent: true },
      { source: "/admin.html", destination: "/admin", permanent: true },
    ];
  },
};

export default nextConfig;
