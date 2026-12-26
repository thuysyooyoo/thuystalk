import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { enforceRateLimit, getTrustedClientIp } from "@/lib/security/ratelimit";
import { safeApiError } from "@/lib/security/errors";
import { DEFAULT_KB_ITEMS, VAULT_DEFINITIONS } from "@/lib/content/seed";
import { verifyServerSession } from "@/lib/firebase/admin";

const LookupSchema = z.object({
  vaultKey: z.enum(["hs-code", "china-export", "specialized-inspection", "risk-icd"]).default("hs-code"),
  query: z.string().trim().min(2, "Vui lòng nhập từ khóa hoặc câu hỏi.").max(500),
});

function getServerNotebookId(vaultKey: string): string {
  // SEC-26: Internal Notebook UUIDs stay strictly on the server via env variables
  const envMap: Record<string, string | undefined> = {
    "hs-code": process.env.NOTEBOOK_UUID_HS_CODE,
    "china-export": process.env.NOTEBOOK_UUID_CHINA_EXPORT,
    "specialized-inspection": process.env.NOTEBOOK_UUID_INSPECTION,
    "risk-icd": process.env.NOTEBOOK_UUID_RISK_ICD,
  };
  return (envMap[vaultKey] || "").trim();
}

export async function POST(request: NextRequest) {
  try {
    const ip = getTrustedClientIp(request);
    const session = await verifyServerSession();
    const limit = session ? 20 : 8;
    const rl = await enforceRateLimit({
      bucket: "lookup-query",
      identifier: session ? `u:${session.uid}` : `ip:${ip}`,
      limit,
      windowSeconds: 3600,
    });

    if (!rl.allowed) {
      return safeApiError(
        429,
        session
          ? "Bạn đã hết lượt tra cứu trong giờ này. Vui lòng thử lại sau."
          : "Khách vãng lai đã hết lượt tra cứu nhanh. Vui lòng đăng nhập hoặc liên hệ Zalo 0767.648.862."
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = LookupSchema.safeParse(body);
    if (!parsed.success) {
      return safeApiError(400, "Câu hỏi tra cứu không hợp lệ.");
    }

    const { vaultKey, query } = parsed.data;
    const bridgeUrl = (process.env.LEGACY_PYTHON_BACKEND_URL || "").trim().replace(/\/+$/, "");
    const bridgeSecret = (process.env.THUYSTALK_BRIDGE_SECRET || "").trim();
    const notebookId = getServerNotebookId(vaultKey);

    if (bridgeUrl && bridgeSecret && notebookId) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      try {
        const upstream = await fetch(`${bridgeUrl}/api/notebook-query`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-ThuysTalk-Bridge-Secret": bridgeSecret,
          },
          body: JSON.stringify({
            notebookId,
            query,
          }),
          signal: controller.signal,
          cache: "no-store",
        });

        if (upstream.ok) {
          const data = (await upstream.json()) as {
            ok?: boolean;
            answer?: string;
            source?: string;
          };
          if (data?.answer) {
            return NextResponse.json({
              ok: true,
              mode: "live-proxy",
              vaultTitle: VAULT_DEFINITIONS.find((v) => v.key === vaultKey)?.titleVi || "",
              answer: data.answer,
              remaining: rl.remaining,
              disclaimer: "AI có thể có sai sót, hãy liên hệ với Thúy 0767.648.862 để được tư vấn cụ thể",
            });
          }
        }
      } catch (proxyErr) {
        console.warn("[LOOKUP_PROXY_FALLBACK]", proxyErr);
      } finally {
        clearTimeout(timer);
      }
    }

    // Server-side curated legal KB fallback (SEC-14: keeps ai_kb on server, no unrestricted client reads)
    const qLower = query.toLowerCase();
    const tokens = qLower.split(/\s+/).filter((t) => t.length >= 2);
    let bestMatch = DEFAULT_KB_ITEMS[0];
    let bestScore = -1;

    for (const item of DEFAULT_KB_ITEMS) {
      const haystack = `${item.topic} ${item.keywords} ${item.answer}`.toLowerCase();
      let score = 0;
      for (const tk of tokens) {
        if (haystack.includes(tk)) score += tk.length >= 4 ? 3 : 1;
      }
      if (score > bestScore) {
        bestScore = score;
        bestMatch = item;
      }
    }

    const answer =
      bestScore > 0
        ? bestMatch.answer
        : "Chưa tìm thấy văn bản khớp trực tiếp trong bộ dữ liệu mẫu ngoại tuyến. Khi kết nối dịch vụ tra cứu trực tuyến (hoặc liên hệ Zalo 0767.648.862), chuyên gia sẽ đối chiếu toàn bộ 186+ văn bản pháp quy theo mã HS cụ thể của bạn.";

    return NextResponse.json({
      ok: true,
      mode: "server-curated-kb",
      vaultTitle:
        bestScore > 0
          ? bestMatch.notebookBranch
          : VAULT_DEFINITIONS.find((v) => v.key === vaultKey)?.titleVi || "",
      matchedTopic: bestScore > 0 ? bestMatch.topic : "Gợi ý tra cứu pháp lý",
      answer,
      remaining: rl.remaining,
      disclaimer: "AI có thể có sai sót, hãy liên hệ với Thúy 0767.648.862 để được tư vấn cụ thể",
    });
  } catch (err) {
    return safeApiError(500, "Không thể thực hiện tra cứu lúc này.", err);
  }
}
