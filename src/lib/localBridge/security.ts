import fs from "node:fs/promises";
import path from "node:path";
import type { NextRequest } from "next/server";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export const BRANDING_ALLOWLISTED_SUBDIRS = [
  "Video_Clean",
  "youtube",
  "video content",
  "Voice",
  "Cảnh chám",
] as const;

export const BRANDING_SERIES_EXCEL_FILENAME =
  "Ke_Hoach_Phat_Song_YouTube_Series.xlsx";

export interface LocalBridgeRoots {
  reportsDir: string;
  productionOrdersDir: string;
  pendingDraftsDir: string;
  dailyNotesFile: string;
  brandingRoot: string;
}

export function getLocalBridgeRoots(): LocalBridgeRoots {
  return {
    reportsDir: (
      process.env.LOCAL_AI_REPORTS_DIR ||
      "d:\\AI AGENT THUY\\AI branding\\reports"
    ).trim(),
    productionOrdersDir: (
      process.env.LOCAL_AI_PO_DIR ||
      "d:\\AI AGENT THUY\\AI branding\\scratch\\production_orders"
    ).trim(),
    pendingDraftsDir: (
      process.env.LOCAL_AI_DRAFTS_DIR ||
      "d:\\AI AGENT THUY\\AI branding\\scratch\\drafts_pending_thuy_approval"
    ).trim(),
    dailyNotesFile: (
      process.env.LOCAL_AI_DAILY_NOTES_FILE ||
      "d:\\AI AGENT THUY\\AI branding\\scratch\\daily_notes.md"
    ).trim(),
    brandingRoot: (
      process.env.LOCAL_BRANDING_ONEDRIVE_ROOT ||
      "C:\\Users\\thuyn\\OneDrive - EUREKA TRADE AND IMPORT EXPORT COMPANY LIMITED\\BRANDING"
    ).trim(),
  };
}

export function extractHostnameFromHeader(rawHeader: string | null): string | null {
  const raw = String(rawHeader || "").trim().toLowerCase();
  if (!raw || raw.includes(",") || /\s/.test(raw)) return null;

  if (raw.startsWith("[")) {
    const closingIdx = raw.indexOf("]");
    if (closingIdx <= 1) return null;
    const bracketed = raw.slice(0, closingIdx + 1);
    const rest = raw.slice(closingIdx + 1);
    if (rest && !/^:\d+$/.test(rest)) return null;
    return bracketed;
  }

  const colonIdx = raw.indexOf(":");
  if (colonIdx !== -1) {
    const portPart = raw.slice(colonIdx + 1);
    if (!/^\d+$/.test(portPart)) return null;
    return raw.slice(0, colonIdx);
  }

  return raw;
}

export function isLocalBridgeEnabled(request: NextRequest): boolean {
  if (process.env.VERCEL) return false;
  if (request.headers.get("x-vercel-id")) return false;

  if (
    process.env.NODE_ENV === "production" &&
    process.env.ENABLE_LOCAL_BRIDGE !== "true"
  ) {
    return false;
  }

  const hostHeader = extractHostnameFromHeader(request.headers.get("host"));
  if (!hostHeader || !LOOPBACK_HOSTS.has(hostHeader)) {
    return false;
  }

  const nextHost = (request.nextUrl?.hostname || "").trim().toLowerCase();
  if (!nextHost || !LOOPBACK_HOSTS.has(nextHost)) {
    return false;
  }

  const forwardedHostRaw = request.headers.get("x-forwarded-host");
  if (forwardedHostRaw !== null && forwardedHostRaw.trim() !== "") {
    const xfh = extractHostnameFromHeader(forwardedHostRaw);
    if (!xfh || !LOOPBACK_HOSTS.has(xfh)) {
      return false;
    }
  }

  return true;
}

function normalizeForPlatformCompare(p: string): string {
  const normalized = path.normalize(p);
  return process.platform === "win32" ? normalized.toLowerCase() : normalized;
}

export async function resolveSafeLocalPath(
  allowedRootDir: string,
  relativePath: string,
  options?: { mustExist?: boolean }
): Promise<string> {
  if (typeof relativePath !== "string" || !relativePath.trim()) {
    throw new Error("UNSAFE_LOCAL_PATH: Empty path");
  }
  if (relativePath.includes("\0")) {
    throw new Error("UNSAFE_LOCAL_PATH: Null byte");
  }

  const trimmed = relativePath.trim();
  if (
    trimmed.startsWith("/") ||
    trimmed.startsWith("\\") ||
    trimmed.startsWith("//") ||
    trimmed.includes(":")
  ) {
    throw new Error("UNSAFE_LOCAL_PATH: Absolute, UNC, or drive path rejected");
  }

  const segments = trimmed.split(/[\\/]+/).filter(Boolean);
  if (segments.length === 0 || segments.some((s) => s === ".." || s === ".")) {
    throw new Error("UNSAFE_LOCAL_PATH: Traversal segment rejected");
  }

  const realRoot = await fs.realpath(allowedRootDir);
  const candidate = path.resolve(realRoot, ...segments);

  const mustExist = options?.mustExist !== false;
  const targetResolved = mustExist
    ? await fs.realpath(candidate)
    : candidate;

  const rel = path.relative(
    normalizeForPlatformCompare(realRoot),
    normalizeForPlatformCompare(targetResolved)
  );

  if (!rel || rel === "." || rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error("UNSAFE_LOCAL_PATH: Escapes allowlisted root");
  }

  return targetResolved;
}
