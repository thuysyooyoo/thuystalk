import { NextResponse } from "next/server";
import { verifyServerSession } from "@/lib/firebase/admin";

export async function GET() {
  const session = await verifyServerSession();
  if (!session) {
    return NextResponse.json({ ok: true, authenticated: false, user: null });
  }
  return NextResponse.json({
    ok: true,
    authenticated: true,
    user: session,
  });
}
