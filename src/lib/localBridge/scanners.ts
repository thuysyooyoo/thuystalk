import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import ExcelJS from "exceljs";
import {
  sanitizePublicDisplayText,
  sanitizeRichHtmlServer,
} from "@/lib/security/sanitize";
import type {
  ArticlePillarCode,
  LocalAiItem,
  LocalAiItemSummary,
  LocalAiSourceKind,
  LocalBridgeScanResult,
  LocalMediaFile,
  LocalSourceAvailability,
  LocalSourceStatus,
  ThuysTalkChannelId,
  VideoCategoryCode,
} from "@/lib/content/types";
import {
  BRANDING_ALLOWLISTED_SUBDIRS,
  BRANDING_SERIES_EXCEL_FILENAME,
  getLocalBridgeRoots,
  resolveSafeLocalPath,
} from "./security";

const MEDIA_EXTENSIONS = new Set([
  ".mp4",
  ".mov",
  ".webm",
  ".mkv",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".mp3",
  ".wav",
]);

function stableItemId(prefix: string, seed: string): string {
  const hash = crypto.createHash("sha1").update(seed).digest("hex").slice(0, 12);
  return `${prefix}-${hash}`;
}

export function cellToString(cellValue: unknown): string {
  if (cellValue === null || cellValue === undefined) return "";
  if (typeof cellValue === "string") return cellValue.trim();
  if (typeof cellValue === "number" || typeof cellValue === "boolean") {
    return String(cellValue);
  }
  if (cellValue instanceof Date) {
    if (Number.isNaN(cellValue.getTime())) return "";
    return cellValue.toISOString().slice(0, 10);
  }
  if (typeof cellValue === "object") {
    const obj = cellValue as Record<string, unknown>;
    if (Array.isArray(obj.richText)) {
      return obj.richText
        .map((part) =>
          part && typeof part === "object" && "text" in part
            ? String((part as { text?: unknown }).text ?? "")
            : ""
        )
        .join("")
        .trim();
    }
    if ("result" in obj && obj.result !== undefined) {
      return cellToString(obj.result);
    }
    if ("text" in obj && obj.text !== undefined) {
      return cellToString(obj.text);
    }
    if ("error" in obj) {
      return "";
    }
    return "";
  }
  return "";
}

export function extractCellHyperlink(cell: ExcelJS.Cell): string {
  if (cell.hyperlink && typeof cell.hyperlink === "string") {
    return cell.hyperlink.trim();
  }
  if (
    cell.value &&
    typeof cell.value === "object" &&
    "hyperlink" in (cell.value as unknown as Record<string, unknown>)
  ) {
    const hl = (cell.value as unknown as { hyperlink?: unknown }).hyperlink;
    return typeof hl === "string" ? hl.trim() : "";
  }
  return "";
}

export function normalizeCalendarPlatform(rawPlatform: string): {
  channel: ThuysTalkChannelId;
  repurposeTag?: string;
} {
  const lower = rawPlatform.toLowerCase();
  if (lower.includes("linkedin")) {
    return { channel: "website", repurposeTag: "LinkedIn" };
  }
  if (lower.includes("tiktok") || lower.includes("short")) {
    return { channel: "youtube", repurposeTag: "Shorts" };
  }
  if (lower.includes("youtube")) {
    return { channel: "youtube" };
  }
  if (lower.includes("zalo")) {
    return { channel: "zalo" };
  }
  if (lower.includes("website") || lower.includes("blog") || lower.includes("seo")) {
    return { channel: "website" };
  }
  return { channel: "facebook" };
}

export function mapPillarToArticle(
  pillarOrCm: string,
  titleOrTopic = ""
): ArticlePillarCode {
  const upper = pillarOrCm.trim().toUpperCase();
  if (upper.startsWith("CS") || upper === "CM4") return "CS";
  if (upper.startsWith("HT") || upper === "CM2") return "HT";
  if (upper.startsWith("FF") || upper === "CM3") {
    if (/h[oọ]c\s*th[uự]c\s*chi[eế]n|h[uư][oớ]ng\s*d[aẫ]n/i.test(titleOrTopic)) {
      return "HT";
    }
    return "CS";
  }
  return "TN";
}

export function mapPillarToVideoCm(pillarOrCm: string): VideoCategoryCode {
  const upper = pillarOrCm.trim().toUpperCase();
  if (upper.startsWith("CM1")) return "CM1";
  if (upper.startsWith("CM2")) return "CM2";
  if (upper.startsWith("CM3")) return "CM3";
  if (upper.startsWith("CM4")) return "CM4";
  if (upper.startsWith("TN")) return "CM1";
  if (upper.startsWith("HT")) return "CM2";
  if (upper.startsWith("FF")) return "CM3";
  if (upper.startsWith("CS")) return "CM4";
  return "CM1";
}

function escapeHtmlBasic(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function formatInlineMarkdown(text: string): string {
  let out = escapeHtmlBasic(text);
  out = out.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank">$1</a>');
  return out;
}

export function markdownToCleanPublicHtml(rawMarkdown: string): string {
  const lines = String(rawMarkdown || "").split(/\r?\n/);
  const filteredLines: string[] = [];
  let skipSection = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (/^##+\s*(Báo cáo|Thẩm định|Self-Audit|Kiểm duyệt|First Comment|Bình luận đầu tiên)/i.test(trimmed)) {
      skipSection = true;
      continue;
    }
    if (skipSection && /^#{1,3}\s+/.test(trimmed)) {
      skipSection = false;
    }
    if (skipSection) continue;

    if (
      /^\*\*(Nền tảng mục tiêu|Mã sản xuất|Content Pillar|Góc nhìn|Trạng thái kiểm duyệt|Tên chương trình|Thời lượng dự kiến|Nhân vật|Bối cảnh quay|Hashtags|Bình luận đầu tiên)/i.test(
        trimmed
      ) ||
      /^\*\[Câu dẫn chuyển tiếp/i.test(trimmed) ||
      /PASSED\s*[—-]\s*AGENT/i.test(trimmed)
    ) {
      continue;
    }

    filteredLines.push(rawLine);
  }

  const htmlParts: string[] = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      htmlParts.push("</ul>");
      inList = false;
    }
  };

  for (const rawLine of filteredLines) {
    const line = rawLine.trim();
    if (!line || line === "---") {
      closeList();
      continue;
    }
    if (/^#\s+/.test(line)) {
      closeList();
      const heading = line.replace(/^#\s+/, "");
      // Skip internal bracketed document banner headers like #[BẢN THẢO...]
      if (heading.startsWith("[") && heading.endsWith("]")) continue;
      htmlParts.push(`<h2>${formatInlineMarkdown(heading)}</h2>`);
      continue;
    }
    if (/^##\s+/.test(line)) {
      closeList();
      htmlParts.push(`<h2>${formatInlineMarkdown(line.replace(/^##\s+/, ""))}</h2>`);
      continue;
    }
    if (/^###\s+/.test(line)) {
      closeList();
      htmlParts.push(`<h3>${formatInlineMarkdown(line.replace(/^###\s+/, ""))}</h3>`);
      continue;
    }
    if (/^[-*•]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
      if (!inList) {
        htmlParts.push("<ul>");
        inList = true;
      }
      const itemText = line.replace(/^([-*•]|\d+\.)\s+/, "");
      htmlParts.push(`<li>${formatInlineMarkdown(itemText)}</li>`);
      continue;
    }

    closeList();
    htmlParts.push(`<p>${formatInlineMarkdown(line)}</p>`);
  }
  closeList();

  const rawHtml = htmlParts.join("\n") || "<p>Nội dung đang được cập nhật.</p>";
  const sanitizedHtml = sanitizeRichHtmlServer(rawHtml);
  return sanitizePublicDisplayText(sanitizedHtml);
}

function classifyFsError(err: unknown): LocalSourceAvailability {
  const code = (err as { code?: string })?.code || "";
  const msg = String((err as { message?: string })?.message || "");
  if (code === "ENOENT") return "missing";
  if (
    code === "EIO" ||
    code === "EUNKNOWN" ||
    code === "EACCES" ||
    code === "EBUSY" ||
    /cloud|placeholder|onedrive|recall|offline|362|433/i.test(msg)
  ) {
    return "cloud_placeholder";
  }
  return "error";
}

function extractTagsFromText(text: string): string[] {
  const matches = text.match(/#[a-zA-Z0-9_\u00C0-\u024F]+/g) || [];
  return Array.from(new Set(matches)).slice(0, 10);
}

function extractCodeFromFilename(fileName: string): string {
  const m = fileName.match(/\b((?:PO|DRAFT-FB|DRAFT-YT|YS-PO|CM\d+-[A-Z0-9]+)-[A-Za-z0-9-]+|HOT\d+)\b/i);
  return m ? m[1].toUpperCase() : path.basename(fileName, path.extname(fileName));
}

function extractWeekCode(text: string): string | undefined {
  const m = text.match(/\[?(W\d{2})\]?/i);
  if (!m) return undefined;
  const yearMatch = text.match(/(20\d{2})/);
  const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
  return `${year}-${m[1].toUpperCase()}`;
}

function extractMarkdownSection(md: string, headingRegex: RegExp): string {
  const lines = md.split(/\r?\n/);
  let capturing = false;
  const buf: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!capturing && headingRegex.test(trimmed)) {
      capturing = true;
      continue;
    }
    if (capturing && /^#{1,3}\s+/.test(trimmed)) {
      break;
    }
    if (capturing) buf.push(line);
  }
  return buf.join("\n").trim();
}

function extractMetaField(md: string, labelRegex: RegExp): string {
  const lines = md.split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(labelRegex);
    if (m && m[1]) {
      return m[1].replace(/[`*]/g, "").trim();
    }
  }
  return "";
}

async function scanBrandingMedia(brandingRoot: string): Promise<{
  status: LocalSourceStatus;
  files: LocalMediaFile[];
}> {
  const files: LocalMediaFile[] = [];
  try {
    await fs.access(brandingRoot);
  } catch (err) {
    const avail = classifyFsError(err);
    return {
      status: {
        key: "branding_media",
        label: "OneDrive BRANDING (Media)",
        availability: avail,
        itemCount: 0,
        message: "Không tìm thấy thư mục OneDrive BRANDING trên máy hiện tại.",
      },
      files: [],
    };
  }

  // Depth-1 master .mp4 files
  try {
    const rootEntries = await fs.readdir(brandingRoot, { withFileTypes: true });
    for (const entry of rootEntries) {
      if (!entry.isFile()) continue;
      if (!/\.mp4$/i.test(entry.name)) continue;
      try {
        const safePath = await resolveSafeLocalPath(brandingRoot, entry.name);
        const st = await fs.stat(safePath);
        files.push({
          refId: stableItemId("med", entry.name),
          folder: "BRANDING (Root)",
          fileName: entry.name,
          relativePath: entry.name,
          sizeBytes: st.size,
          availability: st.size > 0 ? "local" : "cloud_placeholder",
          matchedCode: extractCodeFromFilename(entry.name),
        });
      } catch {
        // Skip unreadable entry
      }
    }
  } catch {
    // Skip root scan errors
  }

  // Allowlisted subdirectories
  for (const subdir of BRANDING_ALLOWLISTED_SUBDIRS) {
    let subdirPath: string;
    try {
      subdirPath = await resolveSafeLocalPath(brandingRoot, subdir);
    } catch {
      continue;
    }

    const walk = async (currentDir: string, relPrefix: string, depth: number) => {
      if (depth > 2) return;
      try {
        const entries = await fs.readdir(currentDir, { withFileTypes: true });
        for (const entry of entries) {
          const relPath = path.posix.join(relPrefix, entry.name);
          if (entry.isDirectory()) {
            await walk(path.join(currentDir, entry.name), relPath, depth + 1);
          } else if (entry.isFile()) {
            const ext = path.extname(entry.name).toLowerCase();
            if (!MEDIA_EXTENSIONS.has(ext) && ext !== ".md") continue;
            if (ext === ".md") continue; // Media index tracks audio/video/image assets
            try {
              const safePath = await resolveSafeLocalPath(brandingRoot, relPath);
              const st = await fs.stat(safePath);
              files.push({
                refId: stableItemId("med", relPath),
                folder: subdir,
                fileName: entry.name,
                relativePath: relPath,
                sizeBytes: st.size,
                availability: st.size > 0 ? "local" : "cloud_placeholder",
                matchedCode: extractCodeFromFilename(entry.name),
              });
            } catch {
              // Skip inaccessible file
            }
          }
        }
      } catch {
        // Ignore directory read error
      }
    };

    await walk(subdirPath, subdir, 0);
  }

  return {
    status: {
      key: "branding_media",
      label: "OneDrive BRANDING (Media)",
      availability: "local",
      itemCount: files.length,
    },
    files,
  };
}

async function scanWeeklyCalendarWorkbook(
  reportsDir: string
): Promise<{
  statuses: LocalSourceStatus[];
  items: LocalAiItem[];
}> {
  const items: LocalAiItem[] = [];
  let workbookPath: string;
  try {
    workbookPath = await resolveSafeLocalPath(
      reportsDir,
      "plan1/Weekly_Content_Calendar.xlsx"
    );
  } catch (err) {
    const avail = classifyFsError(err);
    return {
      statuses: [
        {
          key: "weekly_calendar",
          label: "Weekly_Content_Calendar.xlsx",
          availability: avail,
          itemCount: 0,
          message: "Không tìm thấy Weekly_Content_Calendar.xlsx.",
        },
      ],
      items: [],
    };
  }

  try {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(workbookPath);

    let wcCount = 0;
    const wcSheet = wb.getWorksheet("Weekly Calendar");
    if (wcSheet) {
      for (let r = 5; r <= wcSheet.rowCount; r += 1) {
        const row = wcSheet.getRow(r);
        const stt = cellToString(row.getCell(1).value);
        const weekOrDate = cellToString(row.getCell(2).value);
        const platformRaw = cellToString(row.getCell(3).value);
        const pillar = cellToString(row.getCell(4).value) || "TN";
        const storytelling = cellToString(row.getCell(5).value);
        const format = cellToString(row.getCell(6).value);
        const optA = cellToString(row.getCell(7).value);
        const optB = cellToString(row.getCell(8).value);
        const optC = cellToString(row.getCell(9).value);
        const ssot = cellToString(row.getCell(10).value);
        const approvalStatus = cellToString(row.getCell(11).value);
        if (!optA && !weekOrDate) continue;

        const { channel, repurposeTag } = normalizeCalendarPlatform(platformRaw);
        const code = `WC-${stt || r}`;
        const fullMd = [
          `# ${optA || weekOrDate}`,
          "",
          `- **Tuần / Ngày đăng:** ${weekOrDate}`,
          `- **Nền tảng:** ${platformRaw}`,
          `- **Chuyên mục:** ${pillar}`,
          `- **Kỹ thuật Storytelling:** ${storytelling}`,
          `- **Định dạng:** ${format}`,
          `- **Trạng thái duyệt:** ${approvalStatus}`,
          "",
          "## Option A (Chính)",
          optA,
          optB ? `\n## Option B (Dự phòng 1)\n${optB}` : "",
          optC ? `\n## Option C (Dự phòng 2)\n${optC}` : "",
          ssot ? `\n## Nguồn SSoT / Pháp lý\n${ssot}` : "",
        ]
          .filter(Boolean)
          .join("\n");

        items.push({
          id: stableItemId("wc", `${code}-${optA}`),
          source: "weekly_calendar",
          code,
          channel,
          ...(repurposeTag ? { repurposeTag } : {}),
          weekCode: extractWeekCode(weekOrDate),
          scheduledDate: weekOrDate,
          title: optA || `Lịch tuần ${weekOrDate}`,
          pillarOrCm: pillar,
          seoKeywords: ssot ? [ssot.slice(0, 60)] : [],
          hashtags: [],
          excerpt: (optA || storytelling || "").slice(0, 220),
          factCheckStatus: approvalStatus || undefined,
          sourceFileRef: "reports/plan1/Weekly_Content_Calendar.xlsx#Weekly Calendar",
          linkedMediaFiles: [],
          reviewStatus: "unreviewed",
          fullContentMarkdown: fullMd,
          visualBrief: format,
        });
        wcCount += 1;
      }
    }

    let fbCount = 0;
    const fbSheet = wb.getWorksheet("Facebook");
    if (fbSheet) {
      for (let r = 5; r <= fbSheet.rowCount; r += 1) {
        const row = fbSheet.getRow(r);
        const poCode = cellToString(row.getCell(2).value);
        const publishDate = cellToString(row.getCell(3).value);
        const title = cellToString(row.getCell(4).value);
        const seoRaw = cellToString(row.getCell(5).value);
        const mdLink =
          extractCellHyperlink(row.getCell(6)) || cellToString(row.getCell(6));
        const postDraft = cellToString(row.getCell(7).value);
        const visualBrief = cellToString(row.getCell(8).value);
        const factCheck = cellToString(row.getCell(9).value);
        const ssotReport = cellToString(row.getCell(10).value);
        const pubStatus = cellToString(row.getCell(11).value);
        if (!title && !postDraft) continue;

        const hashtags = extractTagsFromText(`${seoRaw} ${postDraft}`);
        const seoKeywords = seoRaw
          .replace(/#[a-zA-Z0-9_\u00C0-\u024F]+/g, "")
          .split(/[;,]/)
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 8);

        items.push({
          id: stableItemId("fbx", `${poCode}-${title}`),
          source: "facebook_sheet",
          code: poCode || `FB-${r}`,
          channel: "facebook",
          weekCode: extractWeekCode(`${poCode} ${publishDate}`),
          scheduledDate: publishDate,
          title: title || poCode,
          pillarOrCm: "CS",
          seoKeywords,
          hashtags,
          excerpt: (postDraft || title).slice(0, 220),
          factCheckStatus: factCheck || pubStatus || undefined,
          sourceFileRef: mdLink
            ? `reports/plan1/Weekly_Content_Calendar.xlsx#Facebook (${path.basename(mdLink)})`
            : "reports/plan1/Weekly_Content_Calendar.xlsx#Facebook",
          linkedMediaFiles: [],
          reviewStatus: "unreviewed",
          fullContentMarkdown: postDraft || `# ${title}\n\n${ssotReport}`,
          visualBrief,
        });
        fbCount += 1;
      }
    }

    let ytCount = 0;
    const ytSheet = wb.getWorksheet("YouTube");
    if (ytSheet) {
      for (let r = 5; r <= ytSheet.rowCount; r += 1) {
        const row = ytSheet.getRow(r);
        const poCode = cellToString(row.getCell(2).value);
        const seriesTitle = cellToString(row.getCell(3).value);
        const cmRaw = cellToString(row.getCell(4).value) || "CM1";
        const seoRaw = cellToString(row.getCell(5).value);
        const mdLink =
          extractCellHyperlink(row.getCell(6)) || cellToString(row.getCell(6));
        const scriptDraft = cellToString(row.getCell(7).value);
        const visualBrief = cellToString(row.getCell(8).value);
        const factCheck = cellToString(row.getCell(9).value);
        const ssotReport = cellToString(row.getCell(10).value);
        if (!seriesTitle && !scriptDraft) continue;

        items.push({
          id: stableItemId("ytx", `${poCode}-${seriesTitle}`),
          source: "youtube_sheet",
          code: poCode || `YT-${r}`,
          channel: "youtube",
          weekCode: extractWeekCode(poCode),
          title: seriesTitle || poCode,
          pillarOrCm: cmRaw,
          seoKeywords: seoRaw
            .split(/[;,]/)
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 8),
          hashtags: extractTagsFromText(seoRaw),
          excerpt: (scriptDraft || seriesTitle).slice(0, 220),
          factCheckStatus: factCheck || undefined,
          sourceFileRef: mdLink
            ? `reports/plan1/Weekly_Content_Calendar.xlsx#YouTube (${path.basename(mdLink)})`
            : "reports/plan1/Weekly_Content_Calendar.xlsx#YouTube",
          linkedMediaFiles: [],
          reviewStatus: "unreviewed",
          fullContentMarkdown: scriptDraft || `# ${seriesTitle}\n\n${ssotReport}`,
          visualBrief,
        });
        ytCount += 1;
      }
    }

    return {
      statuses: [
        {
          key: "weekly_calendar",
          label: "Weekly_Content_Calendar.xlsx (3 sheets)",
          availability: "local",
          itemCount: wcCount + fbCount + ytCount,
        },
      ],
      items,
    };
  } catch (err) {
    const avail = classifyFsError(err);
    return {
      statuses: [
        {
          key: "weekly_calendar",
          label: "Weekly_Content_Calendar.xlsx",
          availability: avail,
          itemCount: 0,
          message:
            avail === "cloud_placeholder"
              ? "Tệp đang ở trạng thái đám mây OneDrive."
              : "Không thể đọc Weekly_Content_Calendar.xlsx.",
        },
      ],
      items: [],
    };
  }
}

async function scanYoutubeSeriesWorkbook(
  brandingRoot: string
): Promise<{
  status: LocalSourceStatus;
  items: LocalAiItem[];
}> {
  let targetPath: string;
  try {
    targetPath = await resolveSafeLocalPath(
      brandingRoot,
      BRANDING_SERIES_EXCEL_FILENAME
    );
  } catch (err) {
    const avail = classifyFsError(err);
    return {
      status: {
        key: "youtube_series_excel",
        label: BRANDING_SERIES_EXCEL_FILENAME,
        availability: avail,
        itemCount: 0,
        message: "Chưa thấy tệp kế hoạch YouTube Series trong BRANDING.",
      },
      items: [],
    };
  }

  try {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(targetPath);
    const items: LocalAiItem[] = [];
    const sheet = wb.worksheets[0];
    if (sheet) {
      for (let r = 2; r <= Math.min(sheet.rowCount, 120); r += 1) {
        const row = sheet.getRow(r);
        const cols = [1, 2, 3, 4, 5, 6].map((c) => cellToString(row.getCell(c).value));
        const nonEmpty = cols.filter(Boolean);
        if (nonEmpty.length < 2) continue;
        const code = cols[0] || `YS-${r}`;
        const title = cols[2] || cols[1] || code;
        items.push({
          id: stableItemId("yts", `${code}-${title}`),
          source: "youtube_series_excel",
          code,
          channel: "youtube",
          title,
          pillarOrCm: cols[1] || "CM1",
          seoKeywords: [],
          hashtags: [],
          excerpt: nonEmpty.join(" · ").slice(0, 220),
          sourceFileRef: `BRANDING/${BRANDING_SERIES_EXCEL_FILENAME}#row-${r}`,
          linkedMediaFiles: [],
          reviewStatus: "unreviewed",
          fullContentMarkdown: `# ${title}\n\n${nonEmpty.join("\n\n")}`,
        });
      }
    }
    return {
      status: {
        key: "youtube_series_excel",
        label: BRANDING_SERIES_EXCEL_FILENAME,
        availability: "local",
        itemCount: items.length,
      },
      items,
    };
  } catch (err) {
    const avail = classifyFsError(err);
    return {
      status: {
        key: "youtube_series_excel",
        label: BRANDING_SERIES_EXCEL_FILENAME,
        availability: avail === "missing" ? "missing" : "cloud_placeholder",
        itemCount: 0,
        message:
          "File đang ở chế độ chỉ lưu trên đám mây OneDrive (cloud placeholder) — hãy mở file trên máy để đồng bộ nội dung.",
      },
      items: [],
    };
  }
}

async function scanMarkdownDirectory(options: {
  rootDir: string;
  sourceKind: LocalAiSourceKind;
  label: string;
  statusKey: string;
  defaultChannel: ThuysTalkChannelId;
  relPrefix: string;
  maxFiles?: number;
}): Promise<{ status: LocalSourceStatus; items: LocalAiItem[] }> {
  const items: LocalAiItem[] = [];
  try {
    await fs.access(options.rootDir);
  } catch (err) {
    return {
      status: {
        key: options.statusKey,
        label: options.label,
        availability: classifyFsError(err),
        itemCount: 0,
      },
      items: [],
    };
  }

  try {
    const entries = await fs.readdir(options.rootDir, { withFileTypes: true });
    const mdFiles = entries
      .filter((e) => e.isFile() && /\.md$/i.test(e.name))
      .slice(0, options.maxFiles || 80);

    for (const file of mdFiles) {
      try {
        const safePath = await resolveSafeLocalPath(options.rootDir, file.name);
        const content = await fs.readFile(safePath, "utf8");
        const isYt =
          /youtube|cm\d|DRAFT-YT|YS-PO/i.test(file.name) ||
          /kịch bản youtube/i.test(content.slice(0, 300));
        const channel: ThuysTalkChannelId = isYt
          ? "youtube"
          : options.defaultChannel;

        const code =
          extractMetaField(content, /^\*\*Mã sản xuất:\*\*\s*(.+)$/i) ||
          extractCodeFromFilename(file.name);
        const pillarRaw =
          extractMetaField(content, /^\*\*Content Pillar:\*\*\s*(.+)$/i) ||
          (file.name.match(/^(CM\d)/i)?.[1] || (isYt ? "CM1" : "CS"));
        const seoTitle = extractMetaField(
          content,
          /^\*\*Tiêu đề Video \(SEO Title\):\*\*\s*(.+)$/i
        );
        const firstHeading =
          content
            .split(/\r?\n/)
            .find((l) => /^#\s+/.test(l.trim()) && !l.includes("[BẢN THẢO") && !l.includes("[KỊCH BẢN"))
            ?.replace(/^#\s+/, "")
            .trim() || "";
        const postDraftSection = extractMarkdownSection(
          content,
          /^##\s+Nội dung Bài viết/i
        );
        const firstLineOfDraft = postDraftSection
          .split(/\r?\n/)
          .find((l) => l.trim().length > 12)
          ?.trim();
        const title =
          seoTitle ||
          firstHeading ||
          firstLineOfDraft?.slice(0, 120) ||
          path.basename(file.name, ".md");

        const firstComment = extractMarkdownSection(
          content,
          /^\*\*Bình luận đầu tiên|^##.*Bình luận đầu tiên/i
        );
        const factCheck = extractMetaField(
          content,
          /^\*\*Trạng thái kiểm duyệt:\*\*\s*(.+)$/i
        );

        items.push({
          id: stableItemId(options.statusKey, `${options.relPrefix}/${file.name}`),
          source: options.sourceKind,
          code,
          channel,
          weekCode: extractWeekCode(`${code} ${file.name}`),
          title,
          pillarOrCm: pillarRaw.split(/[—-]/)[0].trim() || "CS",
          seoKeywords: [],
          hashtags: extractTagsFromText(content),
          excerpt: (postDraftSection || content)
            .replace(/^#.*$/gm, "")
            .replace(/\*\*/g, "")
            .trim()
            .slice(0, 220),
          factCheckStatus: factCheck || undefined,
          sourceFileRef: `${options.relPrefix}/${file.name}`,
          linkedMediaFiles: [],
          reviewStatus: "unreviewed",
          fullContentMarkdown: postDraftSection || content,
          firstComment: firstComment || undefined,
        });
      } catch {
        // Skip unreadable or cloud-placeholder file
      }
    }

    return {
      status: {
        key: options.statusKey,
        label: options.label,
        availability: "local",
        itemCount: items.length,
      },
      items,
    };
  } catch (err) {
    return {
      status: {
        key: options.statusKey,
        label: options.label,
        availability: classifyFsError(err),
        itemCount: 0,
      },
      items: [],
    };
  }
}

async function scanDailyNotesFile(dailyNotesFile: string): Promise<{
  status: LocalSourceStatus;
  items: LocalAiItem[];
}> {
  try {
    const content = await fs.readFile(dailyNotesFile, "utf8");
    const items: LocalAiItem[] = [];
    const lines = content.split(/\r?\n/);

    let currentDate = "";
    let currentTitle = "";
    let currentLines: string[] = [];

    const flushEntry = () => {
      if (!currentTitle || currentTitle.includes("[Tiêu đề câu chuyện")) return;
      const body = currentLines.join("\n").trim();
      items.push({
        id: stableItemId("dn", `${currentDate}-${currentTitle}`),
        source: "daily_note",
        code: `DN-${currentDate.replace(/\//g, "") || "NOTE"}`,
        channel: "facebook",
        scheduledDate: currentDate,
        title: currentTitle,
        pillarOrCm: "CS",
        seoKeywords: [],
        hashtags: extractTagsFromText(body),
        excerpt: body.replace(/[-*]/g, "").trim().slice(0, 220),
        sourceFileRef: "scratch/daily_notes.md",
        linkedMediaFiles: [],
        reviewStatus: "unreviewed",
        fullContentMarkdown: `## ${currentTitle}\n\n${body}`,
      });
    };

    for (const line of lines) {
      const dateMatch = line.match(/^##\s+Ngày\s+(.+)$/i);
      if (dateMatch) {
        flushEntry();
        currentDate = dateMatch[1].trim();
        currentTitle = "";
        currentLines = [];
        continue;
      }
      const entryMatch = line.match(/^###\s+(?:Case Study:|Câu chuyện[^:]*:)?\s*(.+)$/i);
      if (entryMatch) {
        flushEntry();
        currentTitle = entryMatch[1].trim();
        currentLines = [];
        continue;
      }
      if (currentTitle) {
        currentLines.push(line);
      }
    }
    flushEntry();

    return {
      status: {
        key: "daily_notes",
        label: "scratch/daily_notes.md",
        availability: "local",
        itemCount: items.slice(0, 40).length,
      },
      items: items.slice(0, 40),
    };
  } catch (err) {
    return {
      status: {
        key: "daily_notes",
        label: "scratch/daily_notes.md",
        availability: classifyFsError(err),
        itemCount: 0,
      },
      items: [],
    };
  }
}

async function scanReportsExtras(reportsDir: string): Promise<{
  status: LocalSourceStatus;
  items: LocalAiItem[];
}> {
  const items: LocalAiItem[] = [];
  const targetExcels = [
    "Case_Study_Ideas_Bank_Eureka.xlsx",
    "Tin_Nganh_Ideas_Bank_Eureka.xlsx",
    "Funfact_Ideas_Bank_Eureka.xlsx",
    "Hoc_Thuc_Chien_Ideas_Bank_Eureka.xlsx",
    "SEO_Keyword_Trends_Eureka.xlsx",
    "Danh_sach_Van_ban_Phap_luat_XNK.xlsx",
  ];

  let foundAny = false;
  for (const filename of targetExcels) {
    try {
      const safePath = await resolveSafeLocalPath(reportsDir, filename);
      foundAny = true;
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.readFile(safePath);
      const sheet = wb.worksheets[0];
      if (!sheet) continue;

      const maxRow = Math.min(sheet.rowCount, 30);
      for (let r = 2; r <= maxRow; r += 1) {
        const row = sheet.getRow(r);
        const vals = [1, 2, 3, 4, 5].map((c) => cellToString(row.getCell(c).value));
        const nonEmpty = vals.filter(Boolean);
        if (nonEmpty.length < 2) continue;

        const title = vals[1] || vals[0];
        if (!title || /^(STT|Tiêu đề|Chủ đề|Tên)$/i.test(title)) continue;

        const pillarGuess = filename.includes("Tin_Nganh")
          ? "TN"
          : filename.includes("Hoc_Thuc_Chien")
          ? "HT"
          : filename.includes("Funfact")
          ? "FF"
          : "CS";

        items.push({
          id: stableItemId("rep", `${filename}-${r}-${title}`),
          source: "reports_excel",
          code: `REP-${r}`,
          channel: "website",
          title: title.slice(0, 160),
          pillarOrCm: pillarGuess,
          seoKeywords: vals[2] ? [vals[2].slice(0, 60)] : [],
          hashtags: [],
          excerpt: nonEmpty.join(" · ").slice(0, 220),
          sourceFileRef: `reports/${filename}#row-${r}`,
          linkedMediaFiles: [],
          reviewStatus: "unreviewed",
          fullContentMarkdown: `# ${title}\n\n${nonEmpty.join("\n\n")}`,
        });
      }
    } catch {
      // Skip missing or unreadable file
    }
  }

  return {
    status: {
      key: "reports_excel",
      label: "Reports Ideas Bank & SEO Excel",
      availability: foundAny ? "local" : "missing",
      itemCount: items.length,
    },
    items,
  };
}

function attachMediaMatches(
  items: LocalAiItem[],
  mediaFiles: LocalMediaFile[]
): void {
  for (const item of items) {
    const codeLower = item.code.toLowerCase();
    const titleTokens = item.title
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 4)
      .slice(0, 4);

    const matched = mediaFiles
      .filter((m) => {
        const fname = m.fileName.toLowerCase();
        if (codeLower && codeLower.length >= 4 && fname.includes(codeLower)) {
          return true;
        }
        return titleTokens.some((tok) => fname.includes(tok));
      })
      .slice(0, 4);

    item.linkedMediaFiles = matched;
  }
}

async function collectAllLocalItems(): Promise<{
  sources: LocalSourceStatus[];
  items: LocalAiItem[];
  mediaFiles: LocalMediaFile[];
}> {
  const roots = getLocalBridgeRoots();

  const [
    calendarRes,
    seriesRes,
    poRes,
    draftsRes,
    plan1FbRes,
    dailyNotesRes,
    reportsExtrasRes,
    mediaRes,
  ] = await Promise.all([
    scanWeeklyCalendarWorkbook(roots.reportsDir),
    scanYoutubeSeriesWorkbook(roots.brandingRoot),
    scanMarkdownDirectory({
      rootDir: roots.productionOrdersDir,
      sourceKind: "production_order",
      label: "scratch/production_orders/",
      statusKey: "production_orders",
      defaultChannel: "facebook",
      relPrefix: "scratch/production_orders",
      maxFiles: 80,
    }),
    scanMarkdownDirectory({
      rootDir: roots.pendingDraftsDir,
      sourceKind: "pending_draft",
      label: "scratch/drafts_pending_thuy_approval/",
      statusKey: "pending_drafts",
      defaultChannel: "youtube",
      relPrefix: "scratch/drafts_pending_thuy_approval",
      maxFiles: 50,
    }),
    scanMarkdownDirectory({
      rootDir: path.join(roots.reportsDir, "plan1", "facebook"),
      sourceKind: "reports_markdown",
      label: "reports/plan1/facebook/",
      statusKey: "reports_plan1_fb",
      defaultChannel: "facebook",
      relPrefix: "reports/plan1/facebook",
      maxFiles: 40,
    }),
    scanDailyNotesFile(roots.dailyNotesFile),
    scanReportsExtras(roots.reportsDir),
    scanBrandingMedia(roots.brandingRoot),
  ]);

  const items: LocalAiItem[] = [
    ...calendarRes.items,
    ...poRes.items,
    ...draftsRes.items,
    ...plan1FbRes.items,
    ...dailyNotesRes.items,
    ...seriesRes.items,
    ...reportsExtrasRes.items,
  ];

  attachMediaMatches(items, mediaRes.files);

  const sources: LocalSourceStatus[] = [
    ...calendarRes.statuses,
    seriesRes.status,
    poRes.status,
    draftsRes.status,
    plan1FbRes.status,
    dailyNotesRes.status,
    reportsExtrasRes.status,
    mediaRes.status,
  ];

  return {
    sources,
    items,
    mediaFiles: mediaRes.files,
  };
}

export function toLocalAiItemSummary(item: LocalAiItem): LocalAiItemSummary {
  const { fullContentMarkdown: _omit1, firstComment: _omit2, visualBrief: _omit3, ...summary } = item;
  return summary;
}

export async function scanLocalAiOutputs(filters?: {
  source?: string;
  week?: string;
  q?: string;
  page?: number;
  limit?: number;
}): Promise<LocalBridgeScanResult> {
  const { sources, items, mediaFiles } = await collectAllLocalItems();

  const sourceFilter = (filters?.source || "").trim();
  const weekFilter = (filters?.week || "").trim().toUpperCase();
  const qFilter = (filters?.q || "").trim().toLowerCase();

  const filtered = items.filter((item) => {
    if (sourceFilter && sourceFilter !== "all" && item.source !== sourceFilter) {
      return false;
    }
    if (weekFilter && weekFilter !== "ALL" && item.weekCode !== weekFilter) {
      return false;
    }
    if (qFilter) {
      const hay = `${item.code} ${item.title} ${item.excerpt} ${item.pillarOrCm} ${item.sourceFileRef}`.toLowerCase();
      if (!hay.includes(qFilter)) return false;
    }
    return true;
  });

  const page = Math.max(1, Number(filters?.page || 1) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters?.limit || 25) || 25));
  const start = (page - 1) * limit;
  const pagedSummaries = filtered.slice(start, start + limit).map(toLocalAiItemSummary);

  return {
    available: true,
    scannedAt: new Date().toISOString(),
    total: filtered.length,
    page,
    limit,
    sources,
    items: pagedSummaries,
    mediaFiles: mediaFiles.slice(0, 60),
  };
}

export async function getLocalAiItemPreview(
  itemId: string
): Promise<LocalAiItem | null> {
  const { items } = await collectAllLocalItems();
  return items.find((item) => item.id === itemId) || null;
}
