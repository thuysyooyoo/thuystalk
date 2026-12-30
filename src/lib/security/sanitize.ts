import sanitizeHtml from "sanitize-html";

const DEFAULT_ALLOWED_TAGS = [
  "p",
  "br",
  "h2",
  "h3",
  "h4",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "ul",
  "ol",
  "li",
  "blockquote",
  "a",
  "img",
  "figure",
  "figcaption",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "hr",
];

const DEFAULT_ALLOWED_ATTR = [
  "href",
  "target",
  "rel",
  "src",
  "alt",
  "width",
  "height",
  "id",
];

const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "youtu.be"]);
const IMAGE_HOSTS = new Set([
  "i.ytimg.com",
  "firebasestorage.googleapis.com",
]);

export function safeHttpsUrl(
  raw: string | undefined | null,
  options?: { allowRelative?: boolean; allowedHosts?: Set<string> }
): string | null {
  const value = String(raw || "").trim();
  if (!value) return null;

  if (options?.allowRelative && value.startsWith("/") && !value.startsWith("//")) {
    return value;
  }

  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") {
      return null;
    }
    if (options?.allowedHosts && options.allowedHosts.size > 0) {
      const host = parsed.hostname.toLowerCase();
      const matched =
        options.allowedHosts.has(host) ||
        Array.from(options.allowedHosts).some(
          (allowed) => allowed.startsWith("*.") && host.endsWith(allowed.slice(1))
        );
      if (!matched) return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function safeYoutubeUrl(raw: string | undefined | null): string {
  return (
    safeHttpsUrl(raw, { allowedHosts: YOUTUBE_HOSTS }) ||
    "https://www.youtube.com/@thuystalk"
  );
}

export function safeMediaUrl(raw: string | undefined | null, fallback = "/assets/images/about-speaker.webp"): string {
  const value = String(raw || "").trim();
  if (!value) return fallback;
  if (value.startsWith("assets/")) return `/${value}`;
  const validRelOrHttps = safeHttpsUrl(value, {
    allowRelative: true,
    allowedHosts: new Set([...IMAGE_HOSTS, "*.public.blob.vercel-storage.com"]),
  });
  return validRelOrHttps || fallback;
}

export function extractYoutubeVideoId(raw: string | undefined | null): string {
  const value = String(raw || "").trim();
  if (!value) return "";
  if (/^[a-zA-Z0-9_-]{11}$/.test(value)) return value;
  try {
    const u = new URL(value);
    if (!YOUTUBE_HOSTS.has(u.hostname.toLowerCase())) return "";
    if (u.hostname.toLowerCase() === "youtu.be") {
      const candidate = u.pathname.replace(/^\/+/, "").split("/")[0] || "";
      return /^[a-zA-Z0-9_-]{11}$/.test(candidate) ? candidate : "";
    }
    const vParam = u.searchParams.get("v") || "";
    if (/^[a-zA-Z0-9_-]{11}$/.test(vParam)) return vParam;
    const parts = u.pathname.split("/").filter(Boolean);
    if ((parts[0] === "embed" || parts[0] === "shorts") && parts[1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[1])) {
      return parts[1];
    }
  } catch {
    return "";
  }
  return "";
}

function isSafeLinkHref(href: string): boolean {
  const trimmed = href.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  if (trimmed.startsWith("#")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:" || parsed.protocol === "mailto:";
  } catch {
    return false;
  }
}

export function sanitizeRichHtmlServer(dirtyHtml: string | undefined | null): string {
  const raw = String(dirtyHtml || "").trim();
  if (!raw) return "";

  return sanitizeHtml(raw, {
    allowedTags: DEFAULT_ALLOWED_TAGS,
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt", "width", "height"],
      "*": ["id"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
    disallowedTagsMode: "discard",
    transformTags: {
      a: (_tagName, attribs) => {
        const href = attribs.href || "";
        const nextAttribs: Record<string, string> = {};
        nextAttribs.href = isSafeLinkHref(href) ? href.trim() : "#";
        if (attribs.id) nextAttribs.id = attribs.id;
        if (attribs.target === "_blank") {
          nextAttribs.target = "_blank";
          nextAttribs.rel = "noopener noreferrer";
        }
        return { tagName: "a", attribs: nextAttribs };
      },
      img: (_tagName, attribs) => {
        const safeSrc = safeMediaUrl(attribs.src || "", "");
        const nextAttribs: Record<string, string> = { src: safeSrc };
        if (attribs.alt) nextAttribs.alt = attribs.alt;
        if (attribs.width) nextAttribs.width = attribs.width;
        if (attribs.height) nextAttribs.height = attribs.height;
        if (attribs.id) nextAttribs.id = attribs.id;
        return { tagName: "img", attribs: nextAttribs };
      },
    },
    exclusiveFilter: (frame) => {
      if (frame.tag === "img" && !frame.attribs.src) {
        return true;
      }
      return false;
    },
  });
}

export function safeJsonLd(payload: unknown): string {
  return JSON.stringify(payload).replace(/</g, "\\u003c");
}

const AUTHORIZED_DISCLAIMER_TOKEN = "__THUYSTALK_AUTHORIZED_DISCLAIMER__";
const AUTHORIZED_DISCLAIMER_REGEX =
  /AI có thể có sai sót[^.]*0767\.648\.862[^.]*cụ thể\.?/gi;

export function sanitizePublicDisplayText(text: string | undefined | null): string {
  const input = String(text || "");
  if (!input) return "";
  const preserved: string[] = [];
  const masked = input.replace(AUTHORIZED_DISCLAIMER_REGEX, (match) => {
    preserved.push(match);
    return `${AUTHORIZED_DISCLAIMER_TOKEN}${preserved.length - 1}__`;
  });

  const cleaned = masked
    .replace(/\b(?:trợ lý\s+AI|hệ thống\s+AI|AI\s+Agent)\b/gi, "hệ thống")
    .replace(/\bAI\b/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  return cleaned.replace(
    new RegExp(`${AUTHORIZED_DISCLAIMER_TOKEN}(\\d+)__`, "g"),
    (_m, idx) => preserved[Number(idx)] || ""
  );
}

/**
 * Neutralize Excel/CSV spreadsheet formula injection (=, +, -, @, tab, CR).
 */
export function csvSafeCell(value: unknown): string {
  const raw = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}
