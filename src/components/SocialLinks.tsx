import { PROFILE_META } from "@/lib/content/seed";
import type { ContactConfig } from "@/lib/content/types";

interface SocialLinksProps {
  contact?: ContactConfig;
}

export function SocialLinks({ contact }: SocialLinksProps) {
  const youtubeUrl = contact?.youtubeChannelUrl || PROFILE_META.youtubeChannelUrl;
  const facebookUrl = contact?.facebookUrl || PROFILE_META.facebookUrl;
  const zaloHref = contact?.zaloHref || PROFILE_META.zaloHref;
  const zaloPhone = contact?.zaloPhone || PROFILE_META.zaloPhone;

  return (
    <div className="hero-socials">
      <a
        href={youtubeUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="social-pill"
        data-platform="youtube"
        aria-label="YouTube @thuystalk"
        title="YouTube @thuystalk"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.2 31.2 0 0 0 0 12a31.2 31.2 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.2 31.2 0 0 0 24 12a31.2 31.2 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.3 3.6-6.3 3.6Z" />
        </svg>
      </a>

      <a
        href={facebookUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="social-pill"
        data-platform="facebook"
        aria-label="Facebook Nguyễn Thị Ngọc Thúy"
        title="Facebook Nguyễn Thị Ngọc Thúy"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M22.675 0H1.325C.593 0 0 .593 0 1.325v21.351C0 23.407.593 24 1.325 24H12.82v-9.294H9.692v-3.622h3.128V8.413c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.463.099 2.795.143v3.24l-1.918.001c-1.504 0-1.795.715-1.795 1.763v2.313h3.587l-.467 3.622h-3.12V24h6.116c.73 0 1.323-.593 1.323-1.325V1.325C24 .593 23.407 0 22.675 0Z" />
        </svg>
      </a>

      <a
        href={zaloHref}
        target="_blank"
        rel="noopener noreferrer"
        className="social-pill"
        data-platform="zalo"
        aria-label={`Zalo ${zaloPhone}`}
        title={`Zalo ${zaloPhone}`}
      >
        <span style={{ fontWeight: 800, fontSize: "0.72rem", letterSpacing: "-0.02em" }}>
          Zalo
        </span>
      </a>
    </div>
  );
}
