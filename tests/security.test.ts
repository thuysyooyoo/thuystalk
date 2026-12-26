import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { middleware } from "../src/middleware";
import {
  csvSafeCell,
  extractYoutubeVideoId,
  safeHttpsUrl,
  safeJsonLd,
  sanitizePublicDisplayText,
  sanitizeRichHtmlServer,
} from "../src/lib/security/sanitize";
import {
  getSessionCookieConfig,
  isLoopbackHost,
} from "../src/lib/security/sessionCookie";

describe("Security sanitization utilities (SEC-01, SEC-02, SEC-03, SEC-21, SEC-22)", () => {
  it("strips dangerous script tags, inline event handlers, style attributes, and data-* attributes", () => {
    const dirty =
      '<h2 id="a" onclick="alert(1)" data-evil="1">Tiêu đề</h2><p style="color:red">Nội dung</p><script>alert(1)</script><a href="javascript:alert(1)">Bad Link</a><a href="https://example.com" target="_blank">Safe Link</a>';
    const clean = sanitizeRichHtmlServer(dirty);

    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("data-evil");
    expect(clean).not.toContain("style=");
    expect(clean).not.toContain("javascript:");
    expect(clean).toContain('rel="noopener noreferrer"');
    expect(clean).toContain("Tiêu đề");
  });

  it("enforces https:// URLs and validates YouTube hosts and IDs", () => {
    expect(safeHttpsUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpsUrl("http://youtube.com/watch?v=89D3QY2Cjs8")).toBeNull();
    expect(
      safeHttpsUrl("https://www.youtube.com/watch?v=89D3QY2Cjs8", {
        allowedHosts: new Set(["youtube.com", "www.youtube.com", "youtu.be"]),
      })
    ).toBe("https://www.youtube.com/watch?v=89D3QY2Cjs8");
    expect(extractYoutubeVideoId("https://www.youtube.com/watch?v=89D3QY2Cjs8")).toBe(
      "89D3QY2Cjs8"
    );
    expect(extractYoutubeVideoId("https://evil.example/watch?v=89D3QY2Cjs8")).toBe("");
  });

  it("escapes angle brackets in JSON-LD strings", () => {
    const raw = safeJsonLd({ title: "</script><script>alert(1)</script>" });
    expect(raw).not.toContain("</script>");
    expect(raw).toContain("\\u003c/script>");
  });

  it("removes standalone AI copy while preserving authorized disclaimer", () => {
    const disclaimer =
      "AI có thể có sai sót, hãy liên hệ với Thúy 0767.648.862 để được tư vấn cụ thể";
    expect(sanitizePublicDisplayText(`Công cụ AI tra cứu — ${disclaimer}`)).toBe(
      `Công cụ tra cứu — ${disclaimer}`
    );
  });

  it("neutralizes spreadsheet formula injection in CSV exports", () => {
    expect(csvSafeCell("=CMD('calc')")).toBe('"\'=CMD(\'calc\')"');
    expect(csvSafeCell("+123")).toBe('"\'+123"');
    expect(csvSafeCell("Bình thường")).toBe('"Bình thường"');
  });

  it("uses tt_session (insecure) only on plain HTTP loopback and __Host-session (secure) on HTTPS/Vercel/prod", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL", "");

    expect(isLoopbackHost("localhost:3015")).toBe(true);
    expect(isLoopbackHost("127.0.0.1:3015")).toBe(true);
    expect(isLoopbackHost("[::1]:3015")).toBe(true);
    expect(isLoopbackHost("thuystalk.com")).toBe(false);

    // Plain HTTP loopback under next start (NODE_ENV=production)
    expect(
      getSessionCookieConfig({
        host: "localhost:3015",
        protocol: "http:",
      })
    ).toEqual({ name: "tt_session", secure: false });

    // HTTPS / reverse-proxy https / non-loopback prod / Vercel -> __Host-session secure
    expect(
      getSessionCookieConfig({
        host: "localhost:3015",
        forwardedProto: "https",
        protocol: "http:",
      })
    ).toEqual({ name: "__Host-session", secure: true });

    expect(
      getSessionCookieConfig({
        host: "thuystalk.com",
        protocol: "http:",
      })
    ).toEqual({ name: "__Host-session", secure: true });

    vi.stubEnv("VERCEL", "1");
    expect(
      getSessionCookieConfig({
        host: "localhost:3015",
        protocol: "http:",
      })
    ).toEqual({ name: "__Host-session", secure: true });

    vi.unstubAllEnvs();
  });

  it("allows same-origin mutating API behind a reverse proxy and rejects cross-origin", () => {
    const allowedReq = new NextRequest("http://localhost:3015/api/leads", {
      method: "POST",
      headers: {
        host: "demo.trycloudflare.com",
        "x-forwarded-host": "demo.trycloudflare.com",
        "x-forwarded-proto": "https",
        origin: "https://demo.trycloudflare.com",
        "sec-fetch-site": "same-origin",
      },
    });
    const allowedRes = middleware(allowedReq);
    expect(allowedRes.status).not.toBe(403);

    const blockedReq = new NextRequest("http://localhost:3015/api/leads", {
      method: "POST",
      headers: {
        host: "demo.trycloudflare.com",
        "x-forwarded-host": "demo.trycloudflare.com",
        "x-forwarded-proto": "https",
        origin: "https://evil.example",
        "sec-fetch-site": "same-origin",
      },
    });
    const blockedRes = middleware(blockedReq);
    expect(blockedRes.status).toBe(403);
  });
});
