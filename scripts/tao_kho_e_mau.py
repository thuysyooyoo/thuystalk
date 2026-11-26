# -*- coding: utf-8 -*-
"""
Tạo kho_e/quy_tac.xlsx và kho_e/HUONG_DAN.md từ bộ quy tắc mặc định khi chưa có (R3-04, R3-11).
Thư mục kho_e/ không đưa lên git; chạy lại script này để khôi phục bản mẫu khi cần.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

import openpyxl  # type: ignore
from openpyxl.styles import Alignment, Font, PatternFill  # type: ignore

import doc_checker_rules as rules_mod


HUONG_DAN_MD = """# Hướng dẫn chỉnh sửa Kho E (`kho_e/quy_tac.xlsx`)

Thư mục `kho_e/` nằm trên máy chủ của ThuysTalk (không tải lên git hay Firestore) để bộ kiểm tra máy đối chiếu bộ chứng từ XNK khi khách chưa đăng nhập hoặc làm bước sơ bộ trước AI.

## 1. Cấu trúc tệp `quy_tac.xlsx` (tối đa 2 MB)

### Sheet `CHUNG_TU_BAT_BUOC`
- `ma_quy_tac`: mã quy tắc duy nhất (`REQ_INVOICE`, `REQ_PL`...).
- `loai_hinh`: `Chung`, `Nhập khẩu`, hoặc `Xuất khẩu`.
- `loai_chung_tu`: mã loại chuẩn (`CONTRACT`, `INVOICE`, `PACKING_LIST`, `BL`, `CO`).
- `muc_do_bat_buoc`: `Bắt buộc`, `Khuyến nghị`, `Nếu hưởng ưu đãi FTA`...
- `ghi_chu_goi_y`: câu giải thích hiển thị khi bộ hồ sơ thiếu chứng từ đó.
- `can_cu`: văn bản / cơ sở nghiệp vụ.
- `kich_hoat`: `1` (bật) hoặc `0` (tắt).

### Sheet `DOI_CHIEU_TRUONG`
- `ma_truong`: **khóa cố định khớp code** (`invoice_no`, `invoice_date`, `seller`, `buyer`, `pol`, `pod`, `total_packages`, `gross_weight`, `net_weight`, `cbm`, `container_seal`, `goods_hs`, `total_value_incoterms`, `contract_no`, `bl_no`, `co_invoice_link`, `gw_ge_nw`). Khóa lạ sẽ bị server bỏ qua an toàn.
- `ten_hien_thi`: tên hiển thị trên bảng kết quả.
- `dung_sai`: số dung sai cho các trường số (mặc định `gross_weight` là `5.0` kg; các số khác `0.01`).
- `muc_do`: `cao`, `trung bình`, hoặc `thấp`.
- `goi_y_khi_lech`, `goi_y_khi_can_xem`, `goi_y_khi_thieu`: câu gợi ý sửa gửi tới khách.
- `can_cu`: căn cứ pháp lý / tiêu chuẩn nghiệp vụ (hiển thị cho khách xem, không ghi mã nội bộ).
- `kich_hoat`: `1` (bật) hoặc `0` (tắt).

## 2. Tự động cập nhật (hot-reload)
- Khi bạn lưu `quy_tac.xlsx`, server tự đọc lại ở lượt kiểm tra kế tiếp (không cần khởi động lại server).
- Nếu tệp đang bị Excel khóa, bị hỏng hoặc vượt quá 2 MB, server giữ nguyên bản tốt gần nhất hoặc quay về bộ mặc định để không làm gián đoạn khách.
"""


def create_default_kho_e(kho_e_dir: Path, force: bool = False) -> tuple[bool, bool]:
    """Tạo quy_tac.xlsx và HUONG_DAN.md; trả (da_tao_xlsx, da_tao_md)."""
    kho_e_dir.mkdir(parents=True, exist_ok=True)
    xlsx_path = kho_e_dir / "quy_tac.xlsx"
    md_path = kho_e_dir / "HUONG_DAN.md"

    created_xlsx = False
    created_md = False

    if force or not xlsx_path.exists():
        wb = openpyxl.Workbook()
        header_fill = PatternFill(start_color="0D4738", end_color="0D4738", fill_type="solid")
        header_font = Font(name="Arial", size=10, bold=True, color="FFFFFF")
        body_font = Font(name="Arial", size=10)

        # Sheet 1: CHUNG_TU_BAT_BUOC
        ws1 = wb.active
        ws1.title = "CHUNG_TU_BAT_BUOC"
        headers1 = [
            "ma_quy_tac",
            "loai_hinh",
            "loai_chung_tu",
            "muc_do_bat_buoc",
            "ghi_chu_goi_y",
            "can_cu",
            "kich_hoat",
        ]
        ws1.append(headers1)
        for col_idx in range(1, len(headers1) + 1):
            cell = ws1.cell(row=1, column=col_idx)
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="center", vertical="center")
        for row_data in rules_mod.DEFAULT_MANDATORY_DOCS:
            ws1.append([
                row_data["ma_quy_tac"],
                row_data["loai_hinh"],
                row_data["loai_chung_tu"],
                row_data["muc_do_bat_buoc"],
                row_data["ghi_chu_goi_y"],
                row_data["can_cu"],
                1 if row_data.get("kich_hoat", True) else 0,
            ])
        for row in ws1.iter_rows(min_row=2):
            for cell in row:
                cell.font = body_font
                cell.alignment = Alignment(vertical="top", wrap_text=True)

        # Sheet 2: DOI_CHIEU_TRUONG
        ws2 = wb.create_sheet("DOI_CHIEU_TRUONG")
        headers2 = [
            "ma_truong",
            "ten_hien_thi",
            "dung_sai",
            "muc_do",
            "goi_y_khi_lech",
            "goi_y_khi_can_xem",
            "goi_y_khi_thieu",
            "can_cu",
            "kich_hoat",
        ]
        ws2.append(headers2)
        for col_idx in range(1, len(headers2) + 1):
            cell = ws2.cell(row=1, column=col_idx)
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="center", vertical="center")
        for key in rules_mod.FIELD_ORDER:
            r = rules_mod.DEFAULT_FIELD_RULES[key]
            ws2.append([
                r["ma_truong"],
                r["ten_hien_thi"],
                r["dung_sai"],
                r["muc_do"],
                r["goi_y_khi_lech"],
                r["goi_y_khi_can_xem"],
                r["goi_y_khi_thieu"],
                r["can_cu"],
                1 if r.get("kich_hoat", True) else 0,
            ])
        for row in ws2.iter_rows(min_row=2):
            for cell in row:
                cell.font = body_font
                cell.alignment = Alignment(vertical="top", wrap_text=True)

        for ws, widths in (
            (ws1, [18, 14, 18, 22, 52, 32, 10]),
            (ws2, [24, 34, 12, 14, 48, 42, 42, 32, 10]),
        ):
            for idx, w in enumerate(widths, start=1):
                col_letter = openpyxl.utils.get_column_letter(idx)
                ws.column_dimensions[col_letter].width = w

        wb.save(xlsx_path)
        created_xlsx = True

    if force or not md_path.exists():
        md_path.write_text(HUONG_DAN_MD, encoding="utf-8")
        created_md = True

    return created_xlsx, created_md


def main() -> int:
    parser = argparse.ArgumentParser(description="Tạo bộ quy tắc mẫu cho Kho E tại kho_e/")
    parser.add_argument("--force", action="store_true", help="Ghi đè nếu tệp đã tồn tại")
    args = parser.parse_args()

    target_dir = ROOT_DIR / "kho_e"
    created_xlsx, created_md = create_default_kho_e(target_dir, force=args.force)
    print(
        f"[KHO_E] Thu muc: {target_dir} | quy_tac.xlsx: {'created' if created_xlsx else 'exists'} | "
        f"HUONG_DAN.md: {'created' if created_md else 'exists'}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
