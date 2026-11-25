# -*- coding: utf-8 -*-
"""
Tiến trình con đọc, kiểm tra an toàn chữ ký, trích văn bản/bảng và làm sạch EXIF ảnh cho Card 04.
Chạy tách biệt khỏi tiến trình server chính để cô lập ZIP bomb, PDF bomb và ảnh kích thước lớn.
"""

from __future__ import annotations

import base64
import csv
import ctypes
from ctypes import wintypes
import io
import json
import os
import queue
import subprocess
import sys
import threading
import time
import warnings
import zipfile
from pathlib import Path

DOC_CHECK_ALLOWED_EXTENSIONS = {
    ".pdf", ".docx", ".xlsx", ".csv", ".txt", ".md", ".jpg", ".jpeg", ".png", ".webp",
}
DOC_CHECK_MAX_SINGLE_FILE_BYTES = 8 * 1024 * 1024
DOC_CHECK_ZIP_MAX_UNCOMPRESSED_BYTES = 30 * 1024 * 1024
DOC_CHECK_ZIP_MAX_ENTRIES = 1000
DOC_CHECK_ZIP_MAX_RATIO = 100.0
DOC_CHECK_MAX_IMAGE_PIXELS = 40_000_000
DOC_CHECK_PDF_MAX_PAGES = 10
DOC_CHECK_PDF_TIMEOUT_SECONDS = 20.0
DOC_CHECK_DEFAULT_FILE_TIMEOUT_SECONDS = 20.0
DOC_CHECK_TURN_TIMEOUT_SECONDS = 90.0
DOC_CHECK_WORKER_RAM_LIMIT_BYTES = 512 * 1024 * 1024
DOC_CHECK_PDF_SCAN_MIN_CHARS = 40
DOC_CHECK_XLSX_MAX_SHEETS = 6
DOC_CHECK_XLSX_MAX_ROWS = 120
DOC_CHECK_XLSX_MAX_COLS = 15
DOC_CHECK_DOCX_MAX_TABLES = 15
DOC_CHECK_DOCX_MAX_ROWS = 60
DOC_CHECK_MAX_TEXT_CHARS = 12000

_REASON_FAKE_TYPE = "loại tệp không khớp nội dung"
_REASON_ZIP_BOMB = "tệp quá phức tạp"
_REASON_COMPLEX = "tệp quá phức tạp"
_REASON_IMAGE_TOO_LARGE = "ảnh quá lớn"
_REASON_PASSWORD = "tệp có mật khẩu"
_REASON_CORRUPT = "tệp hỏng"


def _detect_zip_kind_error(raw_bytes: bytes, ext: str) -> str | None:
    """Kiểm tra ZIP bomb (ZipInfo + đọc chunk <= 30 MB) và file XML bắt buộc cho DOCX/XLSX."""
    if not (raw_bytes.startswith(b"PK\x03\x04") or raw_bytes.startswith(b"PK\x05\x06")):
        return _REASON_FAKE_TYPE
    required_entry = "word/document.xml" if ext == ".docx" else "xl/workbook.xml"
    try:
        with zipfile.ZipFile(io.BytesIO(raw_bytes), "r") as zf:
            infos = zf.infolist()
            if len(infos) > DOC_CHECK_ZIP_MAX_ENTRIES:
                return _REASON_ZIP_BOMB
            names = set()
            declared_total = 0
            for info in infos:
                names.add(info.filename)
                if info.flag_bits & 0x1:
                    return _REASON_PASSWORD
                if info.file_size < 0 or info.compress_size < 0:
                    return _REASON_CORRUPT
                if info.file_size > DOC_CHECK_ZIP_MAX_UNCOMPRESSED_BYTES:
                    return _REASON_ZIP_BOMB
                declared_total += info.file_size
                if declared_total > DOC_CHECK_ZIP_MAX_UNCOMPRESSED_BYTES:
                    return _REASON_ZIP_BOMB
                if info.compress_size == 0 and info.file_size > 0:
                    return _REASON_ZIP_BOMB
                if info.compress_size > 0 and (info.file_size / info.compress_size) > DOC_CHECK_ZIP_MAX_RATIO:
                    return _REASON_ZIP_BOMB

            if required_entry not in names:
                return _REASON_FAKE_TYPE

            # Giải nén thực tế theo từng chunk để chặn ZipInfo khai gian kích thước
            actual_total = 0
            for info in infos:
                if info.is_dir():
                    continue
                with zf.open(info, "r") as member:
                    while True:
                        chunk = member.read(65536)
                        if not chunk:
                            break
                        actual_total += len(chunk)
                        if actual_total > DOC_CHECK_ZIP_MAX_UNCOMPRESSED_BYTES:
                            return _REASON_ZIP_BOMB
    except zipfile.BadZipFile:
        return _REASON_FAKE_TYPE
    except RuntimeError as exc:
        if "encrypted" in str(exc).lower() or "password" in str(exc).lower():
            return _REASON_PASSWORD
        return _REASON_CORRUPT
    except Exception:
        return _REASON_CORRUPT
    return None


def _inspect_image_header_error(raw_bytes: bytes) -> str | None:
    """Đọc kích thước ảnh từ header (không giải mã pixel), chặn ảnh > 40 MP."""
    try:
        from PIL import Image  # type: ignore

        Image.MAX_IMAGE_PIXELS = DOC_CHECK_MAX_IMAGE_PIXELS
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(raw_bytes)) as img:
                width, height = img.size
                if width <= 0 or height <= 0 or (width * height) > DOC_CHECK_MAX_IMAGE_PIXELS:
                    return _REASON_IMAGE_TOO_LARGE
    except Exception as exc:
        msg = str(exc).lower()
        name = type(exc).__name__.lower()
        if "decompressionbomb" in name or "pixels" in msg:
            return _REASON_IMAGE_TOO_LARGE
        return _REASON_CORRUPT
    return None


def validate_file_security(filename: str, raw_bytes: bytes) -> str | None:
    """
    Kiểm tra D-06 nhẹ (không trích text/table hay giải mã pixel ảnh):
    - Trả None nếu hợp lệ; trả chuỗi lý do nếu không hợp lệ.
    """
    ext = Path(str(filename or "")).suffix.lower()
    if ext not in DOC_CHECK_ALLOWED_EXTENSIONS:
        return _REASON_FAKE_TYPE
    if not raw_bytes or len(raw_bytes) > DOC_CHECK_MAX_SINGLE_FILE_BYTES:
        return _REASON_CORRUPT

    if ext == ".pdf":
        if not raw_bytes.startswith(b"%PDF-"):
            return _REASON_FAKE_TYPE
        return None

    if ext in (".docx", ".xlsx"):
        return _detect_zip_kind_error(raw_bytes, ext)

    if ext in (".txt", ".csv", ".md"):
        if b"\x00" in raw_bytes:
            return _REASON_FAKE_TYPE
        try:
            raw_bytes.decode("utf-8-sig", errors="strict")
        except UnicodeDecodeError:
            return _REASON_FAKE_TYPE
        return None

    if ext in (".jpg", ".jpeg"):
        if not raw_bytes.startswith(b"\xff\xd8\xff"):
            return _REASON_FAKE_TYPE
        return _inspect_image_header_error(raw_bytes)

    if ext == ".png":
        if not raw_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
            return _REASON_FAKE_TYPE
        return _inspect_image_header_error(raw_bytes)

    if ext == ".webp":
        if len(raw_bytes) < 12 or raw_bytes[:4] != b"RIFF" or raw_bytes[8:12] != b"WEBP":
            return _REASON_FAKE_TYPE
        return _inspect_image_header_error(raw_bytes)

    return _REASON_FAKE_TYPE


def _strip_image_exif(raw_bytes: bytes, ext: str) -> tuple[bytes, str]:
    """Xoay ảnh theo cờ EXIF và ghi lại bản mới không còn EXIF/GPS (R4-15)."""
    from PIL import Image, ImageOps  # type: ignore

    Image.MAX_IMAGE_PIXELS = DOC_CHECK_MAX_IMAGE_PIXELS
    with warnings.catch_warnings():
        warnings.simplefilter("error", Image.DecompressionBombWarning)
        with Image.open(io.BytesIO(raw_bytes)) as opened:
            width, height = opened.size
            if width <= 0 or height <= 0 or (width * height) > DOC_CHECK_MAX_IMAGE_PIXELS:
                raise ValueError(_REASON_IMAGE_TOO_LARGE)
            opened.load()
            transposed = ImageOps.exif_transpose(opened)
            buf = io.BytesIO()
            if ext in (".jpg", ".jpeg"):
                if transposed.mode not in ("RGB", "L"):
                    transposed = transposed.convert("RGB")
                transposed.save(buf, format="JPEG", quality=90)
                return buf.getvalue(), ".jpg"
            if ext == ".png":
                if transposed.mode == "P" and "transparency" in transposed.info:
                    transposed = transposed.convert("RGBA")
                transposed.save(buf, format="PNG")
                return buf.getvalue(), ".png"
            # .webp
            if transposed.mode not in ("RGB", "RGBA"):
                transposed = transposed.convert("RGBA" if "A" in transposed.getbands() else "RGB")
            transposed.save(buf, format="WEBP", quality=90)
            return buf.getvalue(), ".webp"


_RESOURCE_ERROR_KEYWORDS = (
    "memory",
    "allocate",
    "output buffer",
    "enomem",
    "insufficient",
    "overflow",
    "recursion",
    "too complex",
)


def _classify_extract_exception(exc: BaseException) -> str:
    """Phân loại ngoại lệ giải nén/đọc tệp thành mật khẩu, quá phức tạp (OOM/tài nguyên) hoặc tệp hỏng."""
    seen: set[int] = set()
    cur: BaseException | None = exc
    while cur is not None and id(cur) not in seen:
        seen.add(id(cur))
        msg = str(cur).lower()
        name = type(cur).__name__.lower()
        if "password" in msg or "password" in name or "encrypt" in msg:
            return _REASON_PASSWORD
        if isinstance(cur, (MemoryError, OverflowError, RecursionError)) or any(
            kw in name or kw in msg for kw in _RESOURCE_ERROR_KEYWORDS
        ):
            return _REASON_COMPLEX
        cur = cur.__cause__ or cur.__context__
    return _REASON_CORRUPT


def _extract_pdf_column_tables(page) -> list[list[list[str]]]:
    """
    Tái dựng bảng 2 cột từ tọa độ chữ `page.extract_words()` cho PDF chia cột (có hoặc không có viền bảng).
    Mỗi khối 2 cột liên tiếp được gom thành 1 hàng [cột_trái, cột_phải] giữ đúng thứ tự nhãn -> giá trị cùng cột.
    """
    try:
        words = page.extract_words(keep_blank_chars=False, use_text_flow=False) or []
    except Exception:
        return []
    if not words:
        return []

    page_w = float(getattr(page, "width", 595.0) or 595.0)
    mid_x = page_w * 0.48

    sorted_words = sorted(words, key=lambda w: (round(float(w.get("top", 0.0)), 1), float(w.get("x0", 0.0))))
    y_rows: list[list[dict]] = []
    for w in sorted_words:
        w_top = float(w.get("top", 0.0))
        if not y_rows or abs(w_top - float(y_rows[-1][0].get("top", 0.0))) > 4.0:
            y_rows.append([w])
        else:
            y_rows[-1].append(w)

    left_lines: list[str] = []
    right_lines: list[str] = []
    col_tables: list[list[list[str]]] = []

    def _flush_band():
        if left_lines or right_lines:
            col_tables.append([["\n".join(left_lines), "\n".join(right_lines)]])
            left_lines.clear()
            right_lines.clear()

    for row in y_rows:
        row.sort(key=lambda w: float(w.get("x0", 0.0)))
        segs: list[tuple[float, float, str]] = []
        cur_words: list[dict] = []
        for w in row:
            if cur_words and (float(w.get("x0", 0.0)) - float(cur_words[-1].get("x1", 0.0))) >= 24.0:
                segs.append((float(cur_words[0]["x0"]), float(cur_words[-1]["x1"]), " ".join(x["text"] for x in cur_words)))
                cur_words = [w]
            else:
                cur_words.append(w)
        if cur_words:
            segs.append((float(cur_words[0]["x0"]), float(cur_words[-1]["x1"]), " ".join(x["text"] for x in cur_words)))

        if len(segs) == 2 and segs[0][1] < page_w * 0.58 and segs[1][0] >= page_w * 0.42:
            left_lines.append(segs[0][2])
            right_lines.append(segs[1][2])
        elif len(segs) == 1 and left_lines and right_lines:
            sx0, sx1, stxt = segs[0]
            if sx1 < mid_x:
                left_lines.append(stxt)
            elif sx0 >= mid_x * 0.92:
                right_lines.append(stxt)
            else:
                _flush_band()
        else:
            _flush_band()

    _flush_band()
    return col_tables


def _extract_single_file_in_process(filename: str, raw_bytes: bytes, mode: str) -> dict:
    """Thực thi kiểm tra + trích văn bản/bảng hoặc làm sạch ảnh cho 1 tệp trong worker."""
    ext = Path(str(filename or "")).suffix.lower()
    sec_err = validate_file_security(filename, raw_bytes)
    if sec_err:
        return {
            "filename": filename,
            "ext": ext,
            "status": "không đọc được",
            "reason": sec_err,
            "text": "",
            "tables": [],
            "isScan": False,
            "cleanBase64": "",
            "cleanExt": "",
        }

    if ext in (".jpg", ".jpeg", ".png", ".webp"):
        if mode != "ai":
            return {
                "filename": filename,
                "ext": ext,
                "status": "cần đăng nhập để AI đọc",
                "reason": "",
                "text": "",
                "tables": [],
                "isScan": False,
                "cleanBase64": "",
                "cleanExt": "",
            }
        try:
            stripped_bytes, clean_ext = _strip_image_exif(raw_bytes, ext)
            return {
                "filename": filename,
                "ext": ext,
                "status": "AI đọc",
                "reason": "",
                "text": "",
                "tables": [],
                "isScan": False,
                "cleanBase64": base64.b64encode(stripped_bytes).decode("ascii"),
                "cleanExt": clean_ext,
            }
        except Exception as exc:
            msg = str(exc).lower()
            name = type(exc).__name__.lower()
            reason = _REASON_IMAGE_TOO_LARGE if ("decompressionbomb" in name or "ảnh quá lớn" in msg or "pixels" in msg) else _REASON_CORRUPT
            return {
                "filename": filename,
                "ext": ext,
                "status": "không đọc được",
                "reason": reason,
                "text": "",
                "tables": [],
                "isScan": False,
                "cleanBase64": "",
                "cleanExt": "",
            }

    if ext in (".txt", ".md", ".csv"):
        text_out = raw_bytes.decode("utf-8-sig", errors="strict").strip()
        tables = []
        if ext == ".csv" and text_out:
            try:
                rows = [
                    [str(cell or "").strip() for cell in r[:DOC_CHECK_XLSX_MAX_COLS]]
                    for r in csv.reader(io.StringIO(text_out))
                    if any(str(c or "").strip() for c in r)
                ]
                if rows:
                    tables.append(rows[:DOC_CHECK_XLSX_MAX_ROWS])
            except Exception:
                pass
        return {
            "filename": filename,
            "ext": ext,
            "status": "đọc được",
            "reason": "",
            "text": text_out[:DOC_CHECK_MAX_TEXT_CHARS],
            "tables": tables,
            "isScan": False,
            "cleanBase64": "",
            "cleanExt": "",
        }

    if ext == ".docx":
        try:
            import docx  # type: ignore

            document = docx.Document(io.BytesIO(raw_bytes))
            chunks = [p.text.strip() for p in document.paragraphs if p.text and p.text.strip()]
            tables = []
            for table in document.tables[:DOC_CHECK_DOCX_MAX_TABLES]:
                t_rows = []
                for row in table.rows[:DOC_CHECK_DOCX_MAX_ROWS]:
                    cells = [str(c.text or "").strip() for c in row.cells]
                    if any(cells):
                        t_rows.append(cells)
                        chunks.append(" | ".join(cells))
                if t_rows:
                    tables.append(t_rows)
            text_out = "\n".join(chunks).strip()
            return {
                "filename": filename,
                "ext": ext,
                "status": "đọc được",
                "reason": "",
                "text": text_out[:DOC_CHECK_MAX_TEXT_CHARS],
                "tables": tables,
                "isScan": False,
                "cleanBase64": "",
                "cleanExt": "",
            }
        except Exception as exc:
            return {
                "filename": filename,
                "ext": ext,
                "status": "không đọc được",
                "reason": _classify_extract_exception(exc),
                "text": "",
                "tables": [],
                "isScan": False,
                "cleanBase64": "",
                "cleanExt": "",
            }

    if ext == ".xlsx":
        try:
            import openpyxl  # type: ignore

            wb = openpyxl.load_workbook(io.BytesIO(raw_bytes), data_only=True, read_only=True)
            sheet_chunks = []
            tables = []
            try:
                for sheet_name in wb.sheetnames[:DOC_CHECK_XLSX_MAX_SHEETS]:
                    ws = wb[sheet_name]
                    rows_txt = []
                    t_rows = []
                    for r_idx, row in enumerate(ws.iter_rows(values_only=True), start=1):
                        if r_idx > DOC_CHECK_XLSX_MAX_ROWS:
                            break
                        vals = [str(c).strip() if c is not None else "" for c in row[:DOC_CHECK_XLSX_MAX_COLS]]
                        if any(vals):
                            rows_txt.append(" | ".join(vals))
                            t_rows.append(vals)
                    if rows_txt:
                        sheet_chunks.append(f"[Sheet: {sheet_name}]\n" + "\n".join(rows_txt))
                        tables.append(t_rows)
            finally:
                wb.close()
            text_out = "\n\n".join(sheet_chunks).strip()
            return {
                "filename": filename,
                "ext": ext,
                "status": "đọc được",
                "reason": "",
                "text": text_out[:DOC_CHECK_MAX_TEXT_CHARS],
                "tables": tables,
                "isScan": False,
                "cleanBase64": "",
                "cleanExt": "",
            }
        except Exception as exc:
            return {
                "filename": filename,
                "ext": ext,
                "status": "không đọc được",
                "reason": _classify_extract_exception(exc),
                "text": "",
                "tables": [],
                "isScan": False,
                "cleanBase64": "",
                "cleanExt": "",
            }

    if ext == ".pdf":
        try:
            import pdfplumber  # type: ignore

            pages_txt = []
            tables = []
            with pdfplumber.open(io.BytesIO(raw_bytes)) as pdf:
                for p_idx, page in enumerate(pdf.pages[:DOC_CHECK_PDF_MAX_PAGES], start=1):
                    txt = (page.extract_text() or "").strip()
                    if txt:
                        pages_txt.append(f"[Trang {p_idx}]\n{txt}")
                    try:
                        extracted_tables = page.extract_tables() or []
                    except Exception:
                        extracted_tables = []
                    for tbl in extracted_tables:
                        clean_rows = []
                        for row in tbl or []:
                            cells = [str(c or "").strip() for c in (row or [])]
                            if any(cells):
                                clean_rows.append(cells)
                        if clean_rows:
                            tables.append(clean_rows)
                    # Bổ sung cặp cột tái dựng từ tọa độ extract_words cho PDF chia cột (kể cả khi không có kẻ khung)
                    for col_tbl in _extract_pdf_column_tables(page):
                        tables.append(col_tbl)
            text_out = "\n\n".join(pages_txt).strip()
            if len(text_out) < DOC_CHECK_PDF_SCAN_MIN_CHARS:
                return {
                    "filename": filename,
                    "ext": ext,
                    "status": "AI đọc" if mode == "ai" else "cần đăng nhập để AI đọc",
                    "reason": "",
                    "text": "",
                    "tables": [],
                    "isScan": True,
                    "cleanBase64": "",
                    "cleanExt": "",
                }
            return {
                "filename": filename,
                "ext": ext,
                "status": "đọc được",
                "reason": "",
                "text": text_out[:DOC_CHECK_MAX_TEXT_CHARS],
                "tables": tables,
                "isScan": False,
                "cleanBase64": "",
                "cleanExt": "",
            }
        except Exception as exc:
            return {
                "filename": filename,
                "ext": ext,
                "status": "không đọc được",
                "reason": _classify_extract_exception(exc),
                "text": "",
                "tables": [],
                "isScan": False,
                "cleanBase64": "",
                "cleanExt": "",
            }

    return {
        "filename": filename,
        "ext": ext,
        "status": "không đọc được",
        "reason": _REASON_FAKE_TYPE,
        "text": "",
        "tables": [],
        "isScan": False,
        "cleanBase64": "",
        "cleanExt": "",
    }


def _worker_main() -> int:
    """Vòng lặp worker đọc từng dòng JSON từ stdin và ghi kết quả từng tệp ra stdout."""
    mode = sys.argv[1] if len(sys.argv) > 1 else "machine"
    while True:
        line = sys.stdin.readline()
        if not line:
            break
        line = line.strip()
        if not line:
            continue
        try:
            item = json.loads(line)
        except Exception:
            continue
        if not isinstance(item, dict) or item.get("eof"):
            break
        idx = int(item.get("index", 0))
        filename = str(item.get("filename") or f"tep-{idx + 1}.bin")
        b64 = str(item.get("contentBase64") or "")
        try:
            raw_bytes = base64.b64decode(b64)
            res = _extract_single_file_in_process(filename, raw_bytes, mode)
        except Exception:
            res = {
                "filename": filename,
                "ext": Path(filename).suffix.lower(),
                "status": "không đọc được",
                "reason": _REASON_CORRUPT,
                "text": "",
                "tables": [],
                "isScan": False,
                "cleanBase64": "",
                "cleanExt": "",
            }
        res["index"] = idx
        sys.stdout.write(json.dumps(res, ensure_ascii=False) + "\n")
        sys.stdout.flush()
    return 0


# ---------------------------------------------------------------------------
# Phần điều phối trên tiến trình chính (Windows Job Object + psutil <= 50 ms)
# ---------------------------------------------------------------------------

class _JOBOBJECT_BASIC_LIMIT_INFORMATION(ctypes.Structure):
    _fields_ = [
        ("PerProcessUserTimeLimit", ctypes.c_int64),
        ("PerJobUserTimeLimit", ctypes.c_int64),
        ("LimitFlags", wintypes.DWORD),
        ("MinimumWorkingSetSize", ctypes.c_size_t),
        ("MaximumWorkingSetSize", ctypes.c_size_t),
        ("ActiveProcessLimit", wintypes.DWORD),
        ("Affinity", ctypes.c_size_t),
        ("PriorityClass", wintypes.DWORD),
        ("SchedulingClass", wintypes.DWORD),
    ]


class _IO_COUNTERS(ctypes.Structure):
    _fields_ = [
        ("ReadOperationCount", ctypes.c_uint64),
        ("WriteOperationCount", ctypes.c_uint64),
        ("OtherOperationCount", ctypes.c_uint64),
        ("ReadTransferCount", ctypes.c_uint64),
        ("WriteTransferCount", ctypes.c_uint64),
        ("OtherTransferCount", ctypes.c_uint64),
    ]


class _JOBOBJECT_EXTENDED_LIMIT_INFORMATION(ctypes.Structure):
    _fields_ = [
        ("BasicLimitInformation", _JOBOBJECT_BASIC_LIMIT_INFORMATION),
        ("IoInfo", _IO_COUNTERS),
        ("ProcessMemoryLimit", ctypes.c_size_t),
        ("JobMemoryLimit", ctypes.c_size_t),
        ("PeakProcessMemoryUsed", ctypes.c_size_t),
        ("PeakJobMemoryUsed", ctypes.c_size_t),
    ]


_JOB_OBJECT_LIMIT_JOB_MEMORY = 0x00000200
_JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE = 0x00002000
_JobObjectExtendedLimitInformation = 9


def _create_memory_job_object(memory_limit_bytes: int):
    """Tạo Windows Job Object giới hạn RAM toàn cây tiến trình và tự hủy khi đóng handle."""
    if os.name != "nt":
        return None
    kernel32 = ctypes.windll.kernel32
    kernel32.CreateJobObjectW.restype = wintypes.HANDLE
    kernel32.OpenProcess.restype = wintypes.HANDLE
    job_handle = kernel32.CreateJobObjectW(None, None)
    if not job_handle:
        return None
    info = _JOBOBJECT_EXTENDED_LIMIT_INFORMATION()
    info.BasicLimitInformation.LimitFlags = (
        _JOB_OBJECT_LIMIT_JOB_MEMORY | _JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
    )
    info.JobMemoryLimit = int(memory_limit_bytes)
    ok = kernel32.SetInformationJobObject(
        job_handle,
        _JobObjectExtendedLimitInformation,
        ctypes.byref(info),
        ctypes.sizeof(info),
    )
    if not ok:
        kernel32.CloseHandle(job_handle)
        return None
    return job_handle


def _assign_pid_to_job(job_handle, pid: int) -> bool:
    if os.name != "nt" or not job_handle:
        return False
    kernel32 = ctypes.windll.kernel32
    PROCESS_ALL_ACCESS = 0x001F0FFF
    proc_handle = kernel32.OpenProcess(PROCESS_ALL_ACCESS, False, int(pid))
    if not proc_handle:
        return False
    try:
        return bool(kernel32.AssignProcessToJobObject(job_handle, proc_handle))
    finally:
        kernel32.CloseHandle(proc_handle)


def _terminate_and_close_job(job_handle, proc: subprocess.Popen | None = None):
    if proc is not None and proc.poll() is None:
        try:
            proc.kill()
        except Exception:
            pass
    if os.name == "nt" and job_handle:
        kernel32 = ctypes.windll.kernel32
        try:
            kernel32.TerminateJobObject(job_handle, 1)
        except Exception:
            pass
        try:
            kernel32.CloseHandle(job_handle)
        except Exception:
            pass
    if proc is not None:
        for stream in (proc.stdin, proc.stdout, proc.stderr):
            try:
                if stream:
                    stream.close()
            except Exception:
                pass
        try:
            proc.wait(timeout=2)
        except Exception:
            pass


def _build_minimal_worker_env() -> dict[str, str]:
    """Môi trường tối giản cho worker, tuyệt đối không mang biến bí mật (.env)."""
    env = {
        "PYTHONIOENCODING": "utf-8",
        "PYTHONUTF8": "1",
        # Giữ OpenBLAS/OMP dùng 1 luồng để không vượt trần commit 512 MiB của Job Object
        "OPENBLAS_NUM_THREADS": "1",
        "OMP_NUM_THREADS": "1",
        "MKL_NUM_THREADS": "1",
        "NUMEXPR_NUM_THREADS": "1",
    }
    for key in ("SYSTEMROOT", "WINDIR", "COMSPEC", "TEMP", "TMP"):
        val = os.environ.get(key)
        if val:
            env[key] = val
    py_dir = str(Path(sys.executable).resolve().parent)
    sys_root = os.environ.get("SYSTEMROOT", r"C:\Windows")
    env["PATH"] = os.pathsep.join([py_dir, str(Path(sys_root) / "System32"), sys_root])
    return env


def _measure_tree_rss_bytes(pid: int) -> int:
    """Đo tổng RSS của tiến trình worker và mọi tiến trình con bằng psutil."""
    import psutil  # type: ignore

    total = 0
    try:
        root = psutil.Process(pid)
        total += root.memory_info().rss
        for child in root.children(recursive=True):
            try:
                total += child.memory_info().rss
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                pass
    except (psutil.NoSuchProcess, psutil.AccessDenied):
        return 0
    return total


def _make_failed_result(filename: str, reason: str) -> dict:
    return {
        "filename": filename,
        "ext": Path(str(filename or "")).suffix.lower(),
        "status": "không đọc được",
        "reason": reason,
        "text": "",
        "tables": [],
        "isScan": False,
        "cleanBytes": b"",
        "cleanExt": "",
    }


def _spawn_worker_process(mode: str, worker_script: Path, mem_limit_bytes: int):
    creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    job_handle = _create_memory_job_object(mem_limit_bytes)
    proc = subprocess.Popen(
        [sys.executable, "-I", str(worker_script), mode],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=_build_minimal_worker_env(),
        creationflags=creationflags,
    )
    if job_handle:
        _assign_pid_to_job(job_handle, proc.pid)

    out_q: queue.Queue = queue.Queue()

    def _reader():
        try:
            assert proc.stdout is not None
            for raw_line in proc.stdout:
                out_q.put(raw_line)
        except Exception:
            pass
        finally:
            out_q.put(None)

    t = threading.Thread(target=_reader, daemon=True)
    t.start()
    return proc, job_handle, out_q


def run_worker_extract(
    files: list[dict],
    mode: str = "machine",
    pdf_timeout_seconds: float = DOC_CHECK_PDF_TIMEOUT_SECONDS,
    file_timeout_seconds: float = DOC_CHECK_DEFAULT_FILE_TIMEOUT_SECONDS,
    turn_timeout_seconds: float = DOC_CHECK_TURN_TIMEOUT_SECONDS,
    mem_limit_bytes: int = DOC_CHECK_WORKER_RAM_LIMIT_BYTES,
    worker_script: Path | None = None,
) -> list[dict]:
    """
    Điều phối đọc danh sách tệp `[{"filename": str, "bytes": bytes}]` qua tiến trình con cô lập.
    Nếu 1 tệp vượt trần RAM (512 MB) hoặc quá giờ (20s PDF / 90s lượt), hủy worker, đánh dấu tệp đó
    'không đọc được (tệp quá phức tạp)' và chạy tiếp các tệp còn lại trong tiến trình mới nếu còn giờ.
    """
    if not files:
        return []

    script_path = Path(worker_script or __file__).resolve()
    turn_deadline = time.monotonic() + float(turn_timeout_seconds)
    results: list[dict | None] = [None] * len(files)

    proc = None
    job_handle = None
    out_q = None

    try:
        for idx, item in enumerate(files):
            fname = str(item.get("filename") or f"tep-{idx + 1}.bin")
            raw_bytes = item.get("bytes") or b""
            ext = Path(fname).suffix.lower()

            # Chặn sớm các tệp sai chữ ký hoặc ảnh > 40 MP trước khi đẩy base64 qua pipe
            pre_err = validate_file_security(fname, raw_bytes)
            if pre_err:
                results[idx] = _make_failed_result(fname, pre_err)
                continue

            now = time.monotonic()
            remaining_turn = turn_deadline - now
            if remaining_turn <= 0.2:
                for rem_idx in range(idx, len(files)):
                    rem_name = str(files[rem_idx].get("filename") or f"tep-{rem_idx + 1}.bin")
                    results[rem_idx] = _make_failed_result(rem_name, _REASON_COMPLEX)
                break

            if proc is None or proc.poll() is not None:
                _terminate_and_close_job(job_handle, proc)
                proc, job_handle, out_q = _spawn_worker_process(mode, script_path, mem_limit_bytes)

            per_file_budget = float(pdf_timeout_seconds if ext == ".pdf" else file_timeout_seconds)
            file_deadline = min(turn_deadline, time.monotonic() + per_file_budget)

            payload_line = json.dumps(
                {
                    "index": idx,
                    "filename": fname,
                    "contentBase64": base64.b64encode(raw_bytes).decode("ascii"),
                },
                ensure_ascii=False,
            ) + "\n"

            write_err: list[Exception] = []

            def _write_line():
                try:
                    assert proc is not None and proc.stdin is not None
                    proc.stdin.write(payload_line)
                    proc.stdin.flush()
                except Exception as exc:
                    write_err.append(exc)

            wt = threading.Thread(target=_write_line, daemon=True)
            wt.start()

            parsed_result = None
            aborted_reason = None

            while True:
                now_loop = time.monotonic()
                if now_loop >= file_deadline:
                    aborted_reason = _REASON_COMPLEX
                    break
                rss_bytes = _measure_tree_rss_bytes(proc.pid)
                if rss_bytes > mem_limit_bytes:
                    aborted_reason = _REASON_COMPLEX
                    break
                if write_err and proc.poll() is not None:
                    aborted_reason = _REASON_COMPLEX
                    break
                try:
                    assert out_q is not None
                    line = out_q.get(timeout=0.04)
                except queue.Empty:
                    if proc.poll() is not None and out_q.empty():
                        aborted_reason = _REASON_COMPLEX
                        break
                    continue

                if line is None:
                    aborted_reason = _REASON_COMPLEX
                    break
                try:
                    candidate = json.loads(line)
                except Exception:
                    continue
                if isinstance(candidate, dict) and int(candidate.get("index", -1)) == idx:
                    parsed_result = candidate
                    break

            wt.join(timeout=0.2)
            if aborted_reason or not parsed_result:
                _terminate_and_close_job(job_handle, proc)
                proc = None
                job_handle = None
                out_q = None
                results[idx] = _make_failed_result(fname, aborted_reason or _REASON_COMPLEX)
            else:
                clean_b64 = parsed_result.pop("cleanBase64", "") or ""
                clean_bytes = b""
                if clean_b64:
                    try:
                        clean_bytes = base64.b64decode(clean_b64)
                    except Exception:
                        clean_bytes = b""
                parsed_result["cleanBytes"] = clean_bytes
                results[idx] = parsed_result

        if proc is not None and proc.poll() is None:
            try:
                if proc.stdin:
                    proc.stdin.write(json.dumps({"eof": True}) + "\n")
                    proc.stdin.flush()
                    proc.stdin.close()
                proc.wait(timeout=2)
            except Exception:
                pass
    finally:
        _terminate_and_close_job(job_handle, proc)

    return [r if r is not None else _make_failed_result("", _REASON_CORRUPT) for r in results]


if __name__ == "__main__":
    raise SystemExit(_worker_main())
