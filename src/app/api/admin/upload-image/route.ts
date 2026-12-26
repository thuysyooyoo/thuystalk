import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { requireCmsSession } from "@/lib/firebase/admin";
import { safeApiError } from "@/lib/security/errors";

const MAX_BYTES = 4 * 1024 * 1024; // 4 MB

function detectImageExtension(buf: Uint8Array): "webp" | "png" | "jpg" | null {
  if (buf.length < 12) return null;
  // WEBP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return "webp";
  }
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return "png";
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "jpg";
  }
  return null;
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireCmsSession(["admin", "assistant"]);
    if (!auth.ok) return auth.response;

    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!file || !(file instanceof File)) {
      return safeApiError(400, "Vui lòng chọn tệp ảnh hợp lệ.");
    }
    if (file.size === 0 || file.size > MAX_BYTES) {
      return safeApiError(400, "Dung lượng ảnh không vượt quá 4 MB.");
    }

    const buf = new Uint8Array(await file.arrayBuffer());
    const ext = detectImageExtension(buf);
    if (!ext) {
      return safeApiError(400, "Định dạng ảnh không hợp lệ (chỉ hỗ trợ WEBP, PNG, JPEG thực tế).");
    }

    const rawStem = path
      .basename(file.name, path.extname(file.name))
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "thuystalk-img";
    const filename = `${Date.now()}-${rawStem}.${ext}`;

    // Cloud storage when running on Vercel with Blob token configured
    const blobToken = (process.env.BLOB_READ_WRITE_TOKEN || "").trim();
    if (blobToken) {
      const contentType =
        ext === "webp" ? "image/webp" : ext === "png" ? "image/png" : "image/jpeg";
      const blobRes = await fetch(`https://blob.vercel-storage.com/thuystalk/${filename}`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${blobToken}`,
          "Content-Type": contentType,
          "x-api-version": "7",
        },
        body: buf,
      });
      if (!blobRes.ok) {
        return safeApiError(502, "Không thể tải ảnh lên Vercel Blob.");
      }
      const blobJson = (await blobRes.json()) as { url?: string };
      return NextResponse.json({ ok: true, url: blobJson.url || "" });
    }

    // Local filesystem fallback (dev / local Node server)
    if (process.env.VERCEL) {
      return safeApiError(
        503,
        "Trên Vercel cần cấu hình BLOB_READ_WRITE_TOKEN để lưu ảnh tải lên."
      );
    }

    const uploadDir = path.resolve(process.cwd(), "public", "assets", "uploads");
    await fs.mkdir(uploadDir, { recursive: true });
    await fs.writeFile(path.join(uploadDir, filename), buf);

    return NextResponse.json({
      ok: true,
      url: `/assets/uploads/${filename}`,
    });
  } catch (err) {
    return safeApiError(500, "Không thể xử lý tệp ảnh tải lên.", err);
  }
}
