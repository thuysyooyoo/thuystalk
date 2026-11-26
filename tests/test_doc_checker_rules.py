# -*- coding: utf-8 -*-
"""Test đơn vị cho doc_checker_rules.py và kho_e (D-02, D-03, R3-04, R3-11, R5-05)."""

from __future__ import annotations

import os
import sys
import tempfile
import time
import unittest
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

import openpyxl  # type: ignore

import doc_checker_rules as rules  # noqa: E402
from tests._nlm_guard import install_nlm_subprocess_guard, uninstall_nlm_subprocess_guard  # noqa: E402


def setUpModule():
    install_nlm_subprocess_guard()


def tearDownModule():
    uninstall_nlm_subprocess_guard()


def _criteria_map(res: dict) -> dict[str, dict]:
    return {row["maTruong"]: row for row in res["criteria"]}


class TestDocCheckerRules(unittest.TestCase):
    def setUp(self):
        # Reset cache kho_e giữa các test
        with rules._KHO_E_LOCK:
            rules._KHO_E_CACHE.update({"path": "", "mtime": None, "size": None, "rules": None})

    def test_12_criteria_clean_match_with_5kg_gw_tolerance_and_locale_numbers(self):
        contract_txt = (
            "SALES CONTRACT\n"
            "Contract No: TEST-SC-01\n"
            "Seller: TEST ALPHA EXPORT CO., LTD.\n"
            "Buyer: TEST BETA IMPORT JSC\n"
            "Port of Loading: Shanghai Port\n"
            "Port of Discharge: Hai Phong Port\n"
            "HS Code: 8504.40.90\n"
            "Incoterms: CIF Hai Phong\n"
            "Total Amount: USD 12,500.50\n"
        )
        invoice_txt = (
            "COMMERCIAL INVOICE\n"
            "Invoice No: TEST-INV-01\n"
            "Invoice Date: 15/10/2026\n"
            "Contract No: TEST-SC-01\n"
            "Seller: TEST ALPHA EXPORT COMPANY LIMITED\n"
            "Buyer: TEST BETA IMPORT\n"
            "POL: Shanghai\n"
            "POD: Hai Phong\n"
            "Total Packages: 20 CTNS\n"
            "Gross Weight: 1.250 MT\n"  # 1250 kg
            "Net Weight: 1.200,00 KGS\n"  # 1200 kg
            "HS Code: 85044090\n"
            "Incoterms: CIF\n"
            "Total Amount: USD 12.500,50\n"
        )
        pl_tables = [[
            ["Invoice No", "TEST-INV-01"],
            ["Invoice Date", "2026-10-15"],
            ["Total Packages", "20 CTNS"],
            ["Gross Weight", "1,254.00 KGS"],  # lệch 4 kg <= 5 kg
            ["Net Weight", "1,200.00 KGS"],
            ["CBM", "2.500 CBM"],
            ["Container / Seal", "MSCU1234567 / SL998877"],
        ]]
        bl_txt = (
            "BILL OF LADING\n"
            "B/L No: TEST-BL-01\n"
            "Shipper: TEST ALPHA EXPORT CO., LTD\n"
            "Consignee: TEST BETA IMPORT JSC\n"
            "Port of Loading: Shanghai\n"
            "Port of Discharge: Hai Phong\n"
            "No. of Packages: 20 CTNS\n"
            "Gross Weight: 1,250.00 KGS\n"
            "Net Weight: 1,200.00 KGS\n"
            "Measurement: 2.50 CBM\n"
            "Container No: MSCU1234567 Seal No: SL998877\n"
        )
        co_txt = (
            "CERTIFICATE OF ORIGIN FORM E\n"
            "1. Goods consigned from: TEST ALPHA EXPORT CO., LTD\n"
            "2. Goods consigned to: TEST BETA IMPORT JSC\n"
            "10. Number and date of invoices: TEST-INV-01 dated 15/10/2026\n"
            "HS Code: 85044090\n"
        )
        res = rules.evaluate_session_rules([
            {"filename": "TEST_sc.txt", "status": "đọc được", "reason": "", "text": contract_txt, "tables": []},
            {"filename": "TEST_inv.txt", "status": "đọc được", "reason": "", "text": invoice_txt, "tables": []},
            {"filename": "TEST_pl.docx", "status": "đọc được", "reason": "", "text": "PACKING LIST", "tables": pl_tables},
            {"filename": "TEST_bl.txt", "status": "đọc được", "reason": "", "text": bl_txt, "tables": []},
            {"filename": "TEST_co.txt", "status": "đọc được", "reason": "", "text": co_txt, "tables": []},
        ], mode="machine")

        self.assertTrue(res["preliminary"])
        cmap = _criteria_map(res)
        self.assertEqual(cmap["invoice_no"]["trangThai"], "khớp")
        self.assertEqual(cmap["invoice_date"]["trangThai"], "khớp")
        self.assertEqual(cmap["seller"]["trangThai"], "khớp")
        self.assertEqual(cmap["buyer"]["trangThai"], "khớp")
        self.assertEqual(cmap["gross_weight"]["trangThai"], "khớp")  # 4 kg <= 5 kg
        self.assertEqual(cmap["net_weight"]["trangThai"], "khớp")
        self.assertEqual(cmap["cbm"]["trangThai"], "khớp")
        self.assertEqual(cmap["container_seal"]["trangThai"], "khớp")
        self.assertEqual(cmap["goods_hs"]["trangThai"], "khớp")
        self.assertEqual(cmap["total_value_incoterms"]["trangThai"], "khớp")
        self.assertEqual(cmap["co_invoice_link"]["trangThai"], "khớp")
        self.assertEqual(cmap["gw_ge_nw"]["trangThai"], "khớp")
        self.assertTrue(any("chưa đối chiếu tự động" in x for x in res["manualReviewItems"]))

    def test_mismatches_gw_over_5kg_container_seal_hs_and_partial_entity(self):
        inv = (
            "COMMERCIAL INVOICE\n"
            "Invoice No: TEST-INV-99\n"
            "Seller: TEST ACME\n"
            "Buyer: TEST GLOBAL IMPORT\n"
            "Gross Weight: 1000 KGS\n"
            "Net Weight: 1100 KGS\n"  # lỗi GW < NW!
            "HS Code: 85044010\n"
            "Incoterms: FOB\n"
            "Total Amount: USD 5000\n"
        )
        pl = (
            "PACKING LIST\n"
            "Invoice No: TEST-INV-99\n"
            "Seller: TEST ACME MANUFACTURING VIETNAM CO LTD\n"  # bao hàm -> cần xem (không báo khớp)
            "Gross Weight: 1006 KGS\n"  # lệch 6 kg > 5 kg -> lệch
            "Net Weight: 900 KGS\n"
            "Container No: MSCU1111111 Seal No: SEAL-A1\n"
            "HS Code: 85044090\n"  # trùng 6 số đầu khác 2 số cuối -> cần xem
        )
        bl = (
            "BILL OF LADING\n"
            "B/L No: TEST-BL-99\n"
            "Container No: MSCU1111111 Seal No: SEAL-B1\n"  # lệch seal -> lệch
        )
        co = (
            "CERTIFICATE OF ORIGIN\n"
            "Number and date of invoices: TEST-INV-WRONG\n"
        )
        res = rules.evaluate_session_rules([
            {"filename": "TEST_inv.txt", "status": "đọc được", "reason": "", "text": inv, "tables": []},
            {"filename": "TEST_pl.txt", "status": "đọc được", "reason": "", "text": pl, "tables": []},
            {"filename": "TEST_bl.txt", "status": "đọc được", "reason": "", "text": bl, "tables": []},
            {"filename": "TEST_co.txt", "status": "đọc được", "reason": "", "text": co, "tables": []},
        ], mode="machine")

        cmap = _criteria_map(res)
        self.assertEqual(cmap["gross_weight"]["trangThai"], "lệch")
        self.assertEqual(cmap["gw_ge_nw"]["trangThai"], "lệch")
        self.assertEqual(cmap["container_seal"]["trangThai"], "lệch")
        self.assertEqual(cmap["goods_hs"]["trangThai"], "cần xem")
        self.assertEqual(cmap["seller"]["trangThai"], "cần xem")  # Không báo khớp khi chỉ bao hàm
        self.assertEqual(cmap["co_invoice_link"]["trangThai"], "lệch")

    def test_stop_labels_prevent_bleeding_across_labels(self):
        txt = (
            "COMMERCIAL INVOICE\n"
            "Invoice No: INV-2026-88 Port of Loading: Ningbo Port Port of Discharge: Cat Lai\n"
        )
        fields = rules.extract_fields_from_document({"filename": "TEST_inv.txt", "text": txt, "tables": []})
        self.assertEqual(fields.get("invoice_no"), "INV-2026-88")
        self.assertEqual(fields.get("pol"), "Ningbo Port")
        self.assertEqual(fields.get("pod"), "Cat Lai")

    def test_kho_e_hot_reload_corrupt_and_oversized_fallback(self):
        with tempfile.TemporaryDirectory(prefix="c04_khoe_test_") as tmp:
            xlsx = Path(tmp) / "quy_tac.xlsx"

            def _write_test_xlsx(gw_tol: float, extra_unknown_row: bool = False):
                wb = openpyxl.Workbook()
                ws1 = wb.active
                ws1.title = "CHUNG_TU_BAT_BUOC"
                ws1.append(["ma_quy_tac", "loai_hinh", "loai_chung_tu", "muc_do_bat_buoc", "ghi_chu_goi_y", "can_cu", "kich_hoat"])
                ws1.append(["REQ_INV", "Chung", "INVOICE", "Bắt buộc", "TEST bắt buộc invoice", "TEST", 1])

                ws2 = wb.create_sheet("DOI_CHIEU_TRUONG")
                ws2.append(["ma_truong", "ten_hien_thi", "dung_sai", "muc_do", "goi_y_khi_lech", "goi_y_khi_can_xem", "goi_y_khi_thieu", "can_cu", "kich_hoat"])
                ws2.append(["gross_weight", "8. TEST GW Custom", gw_tol, "cao", "TEST lệch GW", "", "", "TEST", 1])
                if extra_unknown_row:
                    ws2.append(["ma_la_khong_ton_tai", "La", 1, "cao", "", "", "", "", 1])
                wb.save(xlsx)

            _write_test_xlsx(2.0, extra_unknown_row=True)
            b1 = rules.load_kho_e_rules(xlsx)
            self.assertEqual(b1["field_rules"]["gross_weight"]["dung_sai"], 2.0)
            self.assertEqual(b1["field_rules"]["gross_weight"]["ten_hien_thi"], "8. TEST GW Custom")
            self.assertNotIn("ma_la_khong_ton_tai", b1["field_rules"])

            # Sửa tolerance sang 10 kg với mtime mới -> tự reload không cần restart
            time.sleep(0.05)
            _write_test_xlsx(10.0)
            os.utime(xlsx, (time.time() + 2, time.time() + 2))
            b2 = rules.load_kho_e_rules(xlsx)
            self.assertEqual(b2["field_rules"]["gross_weight"]["dung_sai"], 10.0)

            # Tệp hỏng -> giữ bản tốt gần nhất (10.0), không crash
            time.sleep(0.05)
            xlsx.write_bytes(b"CORRUPTED_NOT_XLSX")
            os.utime(xlsx, (time.time() + 5, time.time() + 5))
            b3 = rules.load_kho_e_rules(xlsx)
            self.assertEqual(b3["field_rules"]["gross_weight"]["dung_sai"], 10.0)

            # Tệp > 2 MB -> giữ bản tốt gần nhất, không đọc file quá cỡ
            xlsx.write_bytes(b"PK\x03\x04" + (b"0" * (2 * 1024 * 1024 + 100)))
            os.utime(xlsx, (time.time() + 8, time.time() + 8))
            b4 = rules.load_kho_e_rules(xlsx)
            self.assertEqual(b4["field_rules"]["gross_weight"]["dung_sai"], 10.0)

    def test_bl_two_column_pdf_extraction_and_hs_precision(self):
        """A5: đọc đúng B/L PDF 2 cột TEST_VAN_DON_CO_CHU.pdf và mã HS đơn lẻ 0304.62."""
        import doc_checker_worker as worker  # noqa: E402

        pdf_path = ROOT_DIR / ".review" / "claude_tests" / "c04_nlm_test" / "TEST_VAN_DON_CO_CHU.pdf"
        self.assertTrue(pdf_path.is_file())
        extracted = worker.run_worker_extract([{"filename": "TEST_VAN_DON_CO_CHU.pdf", "bytes": pdf_path.read_bytes()}], mode="machine")
        self.assertEqual(len(extracted), 1)
        doc = extracted[0]
        self.assertEqual(doc["status"], "đọc được")

        fields = rules.extract_fields_from_document(doc)
        self.assertEqual(fields.get("seller"), "TEST_SELLER SEAFOOD CO., LTD")
        self.assertEqual(fields.get("buyer"), "TO ORDER OF TEST KOREA BANK")
        self.assertEqual(fields.get("pol"), "Cat Lai, Ho Chi Minh City, Vietnam")
        self.assertEqual(fields.get("pod"), "Busan, Korea")
        self.assertEqual(fields.get("bl_no"), "TESTBL2611-0089")
        self.assertEqual(fields.get("_gw_kg"), 19530.0)
        self.assertEqual(fields.get("_cbm_num"), 45.7)
        self.assertEqual(fields.get("_seals"), ["TS998877"])
        self.assertNotIn("TOTAL", fields.get("container_seal", ""))
        self.assertEqual(fields.get("_hs_codes"), ["030462"])
        self.assertIn("0304.62", fields.get("goods_hs", ""))
        self.assertNotIn("0304620304", fields.get("goods_hs", ""))

        # Giả lập PDF không kẻ khung (bỏ tables có viền từ extract_tables, chỉ giữ column tables từ extract_words hoặc text nhãn kề nhau)
        plain_two_col = {
            "filename": "TEST_nolines_bl.pdf",
            "status": "đọc được",
            "text": "BILL OF LADING\nSHIPPER B/L NO.\nCONSIGNEE CARRIER\nPORT OF DISCHARGE PLACE OF DELIVERY\n",
            "tables": [],
        }
        plain_fields = rules.extract_fields_from_document(plain_two_col)
        self.assertNotIn("seller", plain_fields)
        self.assertNotIn("buyer", plain_fields)
        self.assertNotIn("pod", plain_fields)

        # Kiểm tra không báo lệch giả khi ghép với Invoice TEST
        res = rules.evaluate_session_rules(
            [
                {
                    "filename": "TEST_inv.txt",
                    "status": "đọc được",
                    "reason": "",
                    "text": (
                        "COMMERCIAL INVOICE\nInvoice No: INV-TEST-1\n"
                        "Seller: TEST_SELLER SEAFOOD CO., LTD\n"
                        "Port of Discharge: Busan, Korea\nHS Code: 030462\n"
                    ),
                    "tables": [],
                },
                doc,
            ],
            mode="machine",
        )
        cmap = _criteria_map(res)
        self.assertEqual(cmap["seller"]["trangThai"], "khớp")
        self.assertEqual(cmap["pod"]["trangThai"], "khớp")
        self.assertEqual(cmap["goods_hs"]["trangThai"], "khớp")

    def test_table_seal_no_used_in_container_seal_comparison(self):
        """A12: Seal No. trong bảng DOCX/XLSX (TSTU1234576 + TS998877 vs TS998878) phải báo lệch thay vì thiếu seal."""
        res = rules.evaluate_session_rules(
            [
                {
                    "filename": "TEST_INVOICE_SEAL.docx",
                    "status": "đọc được",
                    "reason": "",
                    "text": "COMMERCIAL INVOICE",
                    "tables": [[["Container No.", "TSTU1234576"], ["Seal No.", "TS998877"]]],
                },
                {
                    "filename": "TEST_PL_SEAL.xlsx",
                    "status": "đọc được",
                    "reason": "",
                    "text": "PACKING LIST",
                    "tables": [[["Container No.", "TSTU1234576"], ["Seal No.", "TS998878"]]],
                },
            ],
            mode="machine",
        )
        cmap = _criteria_map(res)
        self.assertEqual(cmap["container_seal"]["trangThai"], "lệch")
        self.assertIn("TS998877", cmap["container_seal"]["giaTriTheoChungTu"]["TEST_INVOICE_SEAL.docx"])
        self.assertIn("TS998878", cmap["container_seal"]["giaTriTheoChungTu"]["TEST_PL_SEAL.xlsx"])

    def test_no_internal_s36_code_in_customer_outputs(self):
        """PB7: Bộ quy tắc mặc định, kho_e/quy_tac.xlsx và kết quả bảng máy không chứa mã nội bộ '/s36'."""
        for key, rule in rules.DEFAULT_FIELD_RULES.items():
            for field, val in rule.items():
                if isinstance(val, str):
                    self.assertNotIn("/s36", val.lower(), f"DEFAULT_FIELD_RULES[{key}][{field}] leaked /s36")
        for m_rule in rules.DEFAULT_MANDATORY_DOCS:
            for field, val in m_rule.items():
                if isinstance(val, str):
                    self.assertNotIn("/s36", val.lower(), f"DEFAULT_MANDATORY_DOCS[{field}] leaked /s36")

        kho_e_xlsx = ROOT / "kho_e" / "quy_tac.xlsx"
        if kho_e_xlsx.exists():
            import openpyxl
            wb = openpyxl.load_workbook(kho_e_xlsx, read_only=True, data_only=True)
            try:
                for sname in wb.sheetnames:
                    for row in wb[sname].iter_rows(values_only=True):
                        for cell in row:
                            if cell is not None:
                                self.assertNotIn("/s36", str(cell).lower(), f"kho_e/quy_tac.xlsx ({sname}) contains /s36")
            finally:
                wb.close()

        res = rules.evaluate_session_rules(
            [
                {
                    "filename": "TEST_INV.txt",
                    "status": "đọc được",
                    "reason": "",
                    "text": "COMMERCIAL INVOICE\nInvoice No: INV-01\nGross Weight: 100 kg\n",
                    "tables": [],
                }
            ],
            mode="machine",
        )
        self.assertNotIn("/s36", str(res).lower())


if __name__ == "__main__":
    unittest.main()
