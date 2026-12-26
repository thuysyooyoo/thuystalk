import type { MetadataRoute } from "next";

/**
 * SEC-22: Never disclose /admin paths inside public robots.txt;
 * protect /admin using middleware + X-Robots-Tag: noindex, nofollow instead.
 */
export default function robots(): MetadataRoute.Robots {
  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://thuystalk.vn").replace(/\/+$/, "");
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
