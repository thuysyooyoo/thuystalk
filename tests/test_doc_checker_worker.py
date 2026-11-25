# -*- coding: utf-8 -*-
"""Test đơn vị cho doc_checker_worker.py (D-06, D-11, R3-08, R4-15)."""

from __future__ import annotations

import io
import os
import struct
import sys
import tempfile
import unittest
import zlib
import zipfile
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

import doc_checker_worker as worker  # noqa: E402
from tests._nlm_guard import install_nlm_subprocess_guard, uninstall_nlm_subprocess_guard  # noqa: E402


def setUpModule():
    install_nlm_subprocess_guard()


def tearDownModule():
    uninstall_nlm_subprocess_guard()


def _make_minimal_pdf(text: str) -> bytes:
    """Tạo PDF hợp lệ tối giản chỉ gồm 1 trang chứa text ASCII."""
    safe_text = text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    stream = f"BT /F1 12 Tf 72 720 Td ({safe_text}) Tj ET".encode("latin-1")
    objs = [
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
        b"3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
        f"4 0 obj << /Length {len(stream)} >> stream\n".encode("ascii") + stream + b"\nendstream\nendobj\n",
        b"5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for obj in objs:
        offsets.append(len(out))
        out.extend(obj)
    xref_pos = len(out)
    out.extend(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode("ascii"))
    for off in offsets:
        out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    out.extend(f"trailer << /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii"))
    return bytes(out)


def _make_minimal_png_header(width: int, height: int) -> bytes:
    """Tạo PNG IHDR hợp lệ tối giản (không cần pixel lớn trên RAM)."""
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)

    def _chunk(ctype: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(ctype + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + ctype + data + struct.pack(">I", crc)

    raw_row = b"\x00" + (b"\xff\x00\x00" * min(width, 2))
    return b"\x89PNG\r\n\x1a\n" + _chunk(b"IHDR", ihdr) + _chunk(b"IDAT", zlib.compress(raw_row)) + _chunk(b"IEND", b"")


def _make_docx_bytes(lines: list[str], rows: list[list[str]] | None = None) -> bytes:
    import docx  # type: ignore

    d = docx.Document()
    for line in lines:
        d.add_paragraph(line)
    if rows:
        tbl = d.add_table(rows=len(rows), cols=len(rows[0]))
        for r_i, row in enumerate(rows):
            for c_i, val in enumerate(row):
                tbl.cell(r_i, c_i).text = val
    buf = io.BytesIO()
    d.save(buf)
    return buf.getvalue()


def _make_xlsx_bytes(sheet_rows: list[list[str]]) -> bytes:
    import openpyxl  # type: ignore

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "TEST_Invoice"
    for row in sheet_rows:
        ws.append(row)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


class TestDocCheckerWorker(unittest.TestCase):
    def test_valid_documents_and_tables_machine_mode(self):
        pdf_bytes = _make_minimal_pdf("TEST COMMERCIAL INVOICE INV-2026-001 GROSS WEIGHT 1200 KGS")
        docx_bytes = _make_docx_bytes(
            ["TEST PACKING LIST"],
            [["Invoice No", "INV-2026-001"], ["Gross Weight", "1200 KGS"]],
        )
        xlsx_bytes = _make_xlsx_bytes([["Item", "HS Code"], ["LED Driver", "85044090"]])
        csv_bytes = "Invoice No,Amount\nINV-2026-001,10000\n".encode("utf-8")

        results = worker.run_worker_extract(
            [
                {"filename": "TEST_inv.pdf", "bytes": pdf_bytes},
                {"filename": "TEST_pl.docx", "bytes": docx_bytes},
                {"filename": "TEST_list.xlsx", "bytes": xlsx_bytes},
                {"filename": "TEST_summary.csv", "bytes": csv_bytes},
            ],
            mode="machine",
        )
        self.assertEqual([r["status"] for r in results], ["đọc được"] * 4)
        self.assertIn("INV-2026-001", results[0]["text"])
        self.assertEqual(len(results[1]["tables"]), 1)
        self.assertIn("LED Driver", results[2]["text"])
        self.assertEqual(results[3]["tables"][0][1][0], "INV-2026-001")

    def test_fake_extensions_rejected(self):
        zip_without_docx = io.BytesIO()
        with zipfile.ZipFile(zip_without_docx, "w") as zf:
            zf.writestr("hello.txt", "TEST")

        results = worker.run_worker_extract(
            [
                {"filename": "TEST_fake.pdf", "bytes": b"NOT A PDF"},
                {"filename": "TEST_fake.docx", "bytes": zip_without_docx.getvalue()},
                {"filename": "TEST_nul.txt", "bytes": b"ABC\x00DEF"},
                {"filename": "TEST_old.xls", "bytes": b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"},
            ],
            mode="machine",
        )
        for res in results:
            self.assertEqual(res["status"], "không đọc được")
            self.assertEqual(res["reason"], "loại tệp không khớp nội dung")

    def test_zip_bomb_rejected(self):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("xl/workbook.xml", "<workbook/>")
            # Tạo 11 MB toàn số 0 nén lại vài KB -> tỷ lệ > 100x
            zf.writestr("xl/huge.xml", b"0" * (11 * 1024 * 1024))
        results = worker.run_worker_extract([{"filename": "TEST_bomb.xlsx", "bytes": buf.getvalue()}], mode="machine")
        self.assertEqual(results[0]["status"], "không đọc được")
        self.assertEqual(results[0]["reason"], "tệp quá phức tạp")

    def test_giant_image_rejected_without_decode(self):
        giant_png = _make_minimal_png_header(20000, 20000)  # 400 MP > 40 MP
        results = worker.run_worker_extract([{"filename": "TEST_400mp.png", "bytes": giant_png}], mode="ai")
        self.assertEqual(results[0]["status"], "không đọc được")
        self.assertEqual(results[0]["reason"], "ảnh quá lớn")

    def test_pdf_scan_and_image_exif_stripped_and_transposed(self):
        from PIL import Image, TiffImagePlugin  # type: ignore

        scan_pdf = _make_minimal_pdf("HI")  # < 40 chars -> coi là scan

        # Ảnh 10x4 nằm ngang gắn EXIF Orientation=6 (xoay 90 -> thành 4x10) + GPS Fake
        img = Image.new("RGB", (10, 4), color=(12, 34, 56))
        exif = img.getexif()
        exif[0x0112] = 6  # Orientation: Rotate 90 CW
        exif[0x010F] = "TEST_CAMERA_MAKER"
        gps_ifd = exif.get_ifd(0x8825)
        gps_ifd[1] = "N"
        gps_ifd[2] = (
            TiffImagePlugin.IFDRational(10, 1),
            TiffImagePlugin.IFDRational(0, 1),
            TiffImagePlugin.IFDRational(0, 1),
        )
        jpg_buf = io.BytesIO()
        img.save(jpg_buf, format="JPEG", exif=exif.tobytes())
        raw_jpg = jpg_buf.getvalue()

        res_machine = worker.run_worker_extract(
            [
                {"filename": "TEST_scan.pdf", "bytes": scan_pdf},
                {"filename": "TEST_photo.jpg", "bytes": raw_jpg},
            ],
            mode="machine",
        )
        self.assertEqual(res_machine[0]["status"], "cần đăng nhập để AI đọc")
        self.assertEqual(res_machine[1]["status"], "cần đăng nhập để AI đọc")
        self.assertEqual(res_machine[1]["cleanBytes"], b"")

        res_ai = worker.run_worker_extract(
            [
                {"filename": "TEST_scan.pdf", "bytes": scan_pdf},
                {"filename": "TEST_photo.jpg", "bytes": raw_jpg},
            ],
            mode="ai",
        )
        self.assertEqual(res_ai[0]["status"], "AI đọc")
        self.assertEqual(res_ai[1]["status"], "AI đọc")
        self.assertTrue(len(res_ai[1]["cleanBytes"]) > 0)

        with Image.open(io.BytesIO(res_ai[1]["cleanBytes"])) as cleaned:
            self.assertEqual(cleaned.size, (4, 10))
            cleaned_exif = cleaned.getexif()
            self.assertEqual(len(cleaned_exif), 0)
            self.assertNotIn(b"TEST_CAMERA_MAKER", res_ai[1]["cleanBytes"])

    def test_minimal_env_hides_secrets(self):
        old_val = os.environ.get("THUYSTALK_SMTP_APP_PASSWORD")
        os.environ["THUYSTALK_SMTP_APP_PASSWORD"] = "TEST_SECRET_VALUE"
        try:
            env = worker._build_minimal_worker_env()
            self.assertNotIn("THUYSTALK_SMTP_APP_PASSWORD", env)
            self.assertNotIn("GEMINI_API_KEY", env)
        finally:
            if old_val is None:
                os.environ.pop("THUYSTALK_SMTP_APP_PASSWORD", None)
            else:
                os.environ["THUYSTALK_SMTP_APP_PASSWORD"] = old_val

    def test_worker_killed_on_timeout_and_continues_remaining_files(self):
        # Script worker giả lập: file 0 treo 5s, file 1 trả về bình thường
        stub_code = (
            "import json, sys, time\n"
            "for line in sys.stdin:\n"
            "    item = json.loads(line)\n"
            "    if item.get('eof'): break\n"
            "    idx = item['index']\n"
            "    if idx == 0:\n"
            "        time.sleep(5)\n"
            "    sys.stdout.write(json.dumps({'index': idx, 'filename': item['filename'], 'ext': '.txt', "
            "'status': 'đọc được', 'reason': '', 'text': 'OK_NEXT', 'tables': [], 'isScan': False}) + '\\n')\n"
            "    sys.stdout.flush()\n"
        )
        with tempfile.TemporaryDirectory(prefix="c04_wtest_") as tmp:
            stub_path = Path(tmp) / "stub_worker.py"
            stub_path.write_text(stub_code, encoding="utf-8")
            results = worker.run_worker_extract(
                [
                    {"filename": "TEST_slow.txt", "bytes": b"HELLO WORLD"},
                    {"filename": "TEST_good.txt", "bytes": b"NEXT FILE CONTENT"},
                ],
                mode="machine",
                file_timeout_seconds=0.6,
                turn_timeout_seconds=10.0,
                worker_script=stub_path,
            )
        self.assertEqual(results[0]["status"], "không đọc được")
        self.assertEqual(results[0]["reason"], "tệp quá phức tạp")
        self.assertEqual(results[1]["status"], "đọc được")
        self.assertEqual(results[1]["text"], "OK_NEXT")

    def test_worker_killed_on_ram_limit(self):
        stub_code = (
            "import json, sys, time\n"
            "for line in sys.stdin:\n"
            "    item = json.loads(line)\n"
            "    if item.get('eof'): break\n"
            "    idx = item['index']\n"
            "    if idx == 0:\n"
            "        hog = bytearray(180 * 1024 * 1024)\n"
            "        hog[::4096] = b'\\x01' * (len(hog) // 4096)\n"
            "        time.sleep(2)\n"
            "    sys.stdout.write(json.dumps({'index': idx, 'filename': item['filename'], 'ext': '.txt', "
            "'status': 'đọc được', 'reason': '', 'text': 'AFTER_RAM', 'tables': [], 'isScan': False}) + '\\n')\n"
            "    sys.stdout.flush()\n"
        )
        with tempfile.TemporaryDirectory(prefix="c04_rtest_") as tmp:
            stub_path = Path(tmp) / "ram_stub.py"
            stub_path.write_text(stub_code, encoding="utf-8")
            results = worker.run_worker_extract(
                [
                    {"filename": "TEST_ram_hog.txt", "bytes": b"HOG"},
                    {"filename": "TEST_after_ram.txt", "bytes": b"OK"},
                ],
                mode="machine",
                file_timeout_seconds=10.0,
                mem_limit_bytes=80 * 1024 * 1024,
                worker_script=stub_path,
            )
        self.assertEqual(results[0]["status"], "không đọc được")
        self.assertEqual(results[0]["reason"], "tệp quá phức tạp")
        self.assertEqual(results[1]["status"], "đọc được")
        self.assertEqual(results[1]["text"], "AFTER_RAM")

    def test_pdf_bomb_resource_error_classified_as_too_complex(self):
        """A9: lỗi cấp phát bộ nhớ của pdfminer / bom FlateDecode PDF phải ghi 'tệp quá phức tạp'."""
        self.assertEqual(worker._classify_extract_exception(MemoryError()), "tệp quá phức tạp")
        self.assertEqual(worker._classify_extract_exception(RuntimeError("Unable to allocate output buffer.")), "tệp quá phức tạp")

        # Tạo PDF nhỏ nén FlateDecode 320 MB số 0 (chạm Job Object 512 MiB hoặc PdfminerException)
        raw_zeros = b"0" * (260 * 1024 * 1024)
        comp = zlib.compress(raw_zeros, level=9)
        objs = [
            b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
            b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
            b"3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >> endobj\n",
            f"4 0 obj << /Length {len(comp)} /Filter /FlateDecode >> stream\n".encode("ascii") + comp + b"\nendstream\nendobj\n",
        ]
        out = bytearray(b"%PDF-1.4\n")
        offsets = []
        for obj in objs:
            offsets.append(len(out))
            out.extend(obj)
        xref_pos = len(out)
        out.extend(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode("ascii"))
        for off in offsets:
            out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
        out.extend(f"trailer << /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii"))

        results = worker.run_worker_extract([{"filename": "TEST_pdf_bomb.pdf", "bytes": bytes(out)}], mode="machine")
        self.assertEqual(results[0]["status"], "không đọc được")
        self.assertEqual(results[0]["reason"], "tệp quá phức tạp")


if __name__ == "__main__":
    unittest.main()
