import { NextResponse } from "next/server";

/**
 * SEC-16: Never leak raw internal exception details or file paths to clients.
 */
export function safeApiError(
  status: number,
  publicMessage: string,
  internalError?: unknown
) {
  const requestId = crypto.randomUUID().slice(0, 12);
  if (internalError) {
    console.error(`[API_ERROR][${requestId}]`, internalError);
  }
  return NextResponse.json(
    {
      ok: false,
      error: publicMessage,
      requestId,
    },
    { status }
  );
}
