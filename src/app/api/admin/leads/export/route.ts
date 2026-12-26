import { NextResponse } from "next/server";
import { requireCmsSession } from "@/lib/firebase/admin";
import { getLeads } from "@/lib/content/repository";
import { csvSafeCell } from "@/lib/security/sanitize";
import type { LeadStatus } from "@/lib/content/types";

const STATUS_LABELS: Record<LeadStatus, string> = {
  new: "Mới tiếp nhận",
  contacted: "Đã liên hệ",
  done: "Hoàn thành",
};

export async function GET() {
  const auth = await requireCmsSession(["admin"]);
  if (!auth.ok) return auth.response;

  const leads = await getLeads();
  const headers = [
    "ID",
    "Ho ten",
    "Dien thoai / Zalo",
    "Email",
    "Chu de",
    "Noi dung",
    "Trang thai",
    "Nguon",
    "Ngay tao",
  ];

  const rows = leads.map((l) =>
    [
      csvSafeCell(l.id),
      csvSafeCell(l.name),
      csvSafeCell(l.phone),
      csvSafeCell(l.email),
      csvSafeCell(l.topic),
      csvSafeCell(l.message),
      csvSafeCell(STATUS_LABELS[l.status] || l.status),
      csvSafeCell(l.source),
      csvSafeCell(l.createdAt),
    ].join(",")
  );

  const csvBody = "\uFEFF" + [headers.map(csvSafeCell).join(","), ...rows].join("\n");
  const filename = `thuystalk-khach-hang-tu-van-${new Date().toISOString().slice(0, 10)}.csv`;

  return new NextResponse(csvBody, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
