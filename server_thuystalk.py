# -*- coding: utf-8 -*-
"""
ThuysTalk Local Web Server & Private AI Knowledge Bridge
Chạy tại: http://localhost:8099
Hỗ trợ:
  - Phục vụ toàn bộ giao diện Website ThuysTalk (index.html, elearning.html, videos.html, bai-viet.html, tra-cuu.html, admin.html)
  - Endpoint GET  /api/notebook-status : Kiểm tra trạng thái kết nối ngầm
  - Endpoint POST /api/notebook-query  : Kết nối ngầm tới kho dữ liệu chuyên sâu (ẩn hoàn toàn tên NotebookLM ở phía người dùng)
  - Endpoint POST /api/parse-excel     : Đọc file Excel (.xlsx) bộ câu hỏi Mini Test tải lên từ trang Quản trị
"""

import base64
import csv
import datetime
import hashlib
import hmac
import html
import http.server
import io
import json
import math
import os
import re
import secrets
import shutil
import smtplib
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
import uuid
import webbrowser
from email import encoders
from email.header import Header
from email.mime.base import MIMEBase
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from pathlib import Path

from google.auth.transport import requests as google_auth_requests
from google.oauth2 import id_token as google_id_token

import doc_checker_nlm
import doc_checker_rules
import doc_checker_worker

build_doc_check_prompt = doc_checker_nlm.build_doc_check_prompt

PORT = 8099
WEB_DIR = Path(__file__).resolve().parent
STATIC_DIR = WEB_DIR / "public"

FIREBASE_PROJECT_ID = "thuystalk"
FIREBASE_ISSUER = f"https://securetoken.google.com/{FIREBASE_PROJECT_ID}"
ADMIN_EMAILS = {
    "thuystalk.official@gmail.com",
    "thuyn.bic@gmail.com",
}
ALLOWED_ORIGINS = {
    "https://thuystalk.web.app",
    "https://thuystalk.firebaseapp.com",
    "https://thuysyooyoo.github.io",
    "http://localhost:8099",
    "http://127.0.0.1:8099",
}
MAX_POST_BODY_BYTES = 5 * 1024 * 1024  # 5 MB
DOC_CHECK_MAX_FILES = 8
DOC_CHECK_MAX_SINGLE_FILE_BYTES = 8 * 1024 * 1024
DOC_CHECK_MAX_TOTAL_FILE_BYTES = 14 * 1024 * 1024
MAX_DOC_CHECK_BODY_BYTES = math.ceil(DOC_CHECK_MAX_TOTAL_FILE_BYTES * 4 / 3) + 256 * 1024
DOC_CHECK_END_MAX_BODY_BYTES = 4 * 1024
CURRENT_PRIVACY_CONSENT_VERSION = 2
DOC_AUDIT_RECEIVER = "thuystalk.official@gmail.com"
DOC_CHECK_DISCLAIMER = "Kết quả sơ bộ; AI có thể có sai sót, liên hệ Thúy 0767.648.862 để được tư vấn cụ thể."
DOC_CHECK_ALLOWED_EXTENSIONS = {
    ".pdf", ".docx", ".xlsx", ".csv", ".txt", ".md", ".jpg", ".jpeg", ".png", ".webp",
}
DOC_TRAINING_ALLOWED_EXTENSIONS = {".txt", ".md", ".csv", ".xlsx", ".docx", ".pdf"}
DOC_CHECK_IP_HOURLY_LIMIT = 15
DOC_CHECK_SESSION_TTL_SECONDS = 12 * 3600
DOC_CHECK_JOB_TTL_SECONDS = 30 * 60
DOC_CHECK_MAX_JOBS = 200
_DOC_CHECK_LOCK = threading.Lock()
_DOC_CHECK_WORKER_SEMAPHORE = threading.Semaphore(2)
_DOC_CHECK_IP_HITS = {}
_DOC_CHECK_HOURLY_HITS = {}
_DOC_CHECK_GUEST_DAILY = {}
_DOC_CHECK_USER_DAILY = {}
_DOC_CHECK_AI_SITE_DAILY = {}
_DOC_CHECK_SEND_UID_HOURLY = {}
_DOC_CHECK_SEND_GLOBAL_DAILY = {}
_DOC_CHECK_SEND_MIME_MAP = {
    ".pdf": ("application", "pdf"),
    ".docx": ("application", "vnd.openxmlformats-officedocument.wordprocessingml.document"),
    ".xlsx": ("application", "vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
    ".csv": ("text", "csv"),
    ".txt": ("text", "plain"),
    ".md": ("text", "markdown"),
    ".jpg": ("image", "jpeg"),
    ".jpeg": ("image", "jpeg"),
    ".png": ("image", "png"),
    ".webp": ("image", "webp"),
}
_SAFE_EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+\-]{1,64}@[A-Za-z0-9.\-]{1,190}\.[A-Za-z]{2,24}$")
_DOC_CHECK_SESSIONS = {}
_DOC_CHECK_JOBS = {}
_ACTIVE_SESSION_SOURCE_IDS = set()
_IN_FLIGHT_SOURCE_IDS = set()
_DOC_CHECK_AI_STAGE_RUNNER = None
_DOC_RULES_CACHE = {"fetched_at": 0.0, "text": ""}
GOOGLE_AUTH_REQUEST = google_auth_requests.Request()
DEVICE_CODE_TTL_SECONDS = 600
DEVICE_CODE_MAX_ATTEMPTS = 5
DEVICE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{8,128}$")
DEVICE_SECRET_FILE = WEB_DIR / ".device_code_secret"

_DEVICE_LOCK = threading.Lock()
_DEVICE_CHALLENGES = {}
_DEVICE_USER_SENDS = {}
_DEVICE_GLOBAL_SENDS = []

AI_JOB_TTL_SECONDS = 1800
AI_MAX_JOBS = 100
AI_CACHE_TTL_SECONDS = 86400
AI_SOURCE_CACHE_TTL_SECONDS = 86400
AI_MAX_CACHE_ENTRIES = 200
AI_QUERY_TIMEOUT_SECONDS = 300
VN_TZ = datetime.timezone(datetime.timedelta(hours=7))
AI_QUOTA_ERROR_PATTERNS = (
    re.compile(r"\busage\s+limit\b", re.IGNORECASE),
    re.compile(r"\blimit\s+reached\b", re.IGNORECASE),
    re.compile(r"\bquota\b", re.IGNORECASE),
    re.compile(r"\brate\s*limit\b", re.IGNORECASE),
    re.compile(r"\bresource\s+exhausted\b", re.IGNORECASE),
    re.compile(r"\bresource_exhausted\b", re.IGNORECASE),
    re.compile(r"\bquery_resource_exhausted\b", re.IGNORECASE),
    re.compile(r"\berror\s+code\s*8\b", re.IGNORECASE),
    re.compile(r"\bcode\s*8\s*:", re.IGNORECASE),
    re.compile(r"\b429\b"),
)
AI_ANSWER_QUOTA_REJECTION_PATTERNS = (
    re.compile(r"temporarily\s+rejected\s+the\s+query", re.IGNORECASE),
    re.compile(r"\busage\s+limit\s+(?:was\s+|has\s+been\s+)?reached\b", re.IGNORECASE),
    re.compile(r"\bquery_resource_exhausted\b", re.IGNORECASE),
    re.compile(r"\brate\s+limit\s+exceeded\b", re.IGNORECASE),
)

_AI_LOCK = threading.Lock()
_AI_SEMAPHORE = threading.Semaphore(2)
_AI_JOBS = {}
_AI_RESPONSE_CACHE = {}
_NOTEBOOK_SOURCES_CACHE = {}
_AI_USER_SENDS = {}
_AI_IP_SENDS = {}
_AI_GLOBAL_HOURLY_SENDS = []
_AI_GLOBAL_DAILY_SENDS = []
_AI_PAUSED_UNTIL = 0.0


def _load_dotenv(dotenv_path: Path):
    """Nạp biến môi trường từ file .env cục bộ (không ghi đè biến đã có)."""
    if not dotenv_path.exists():
        return
    try:
        lines = dotenv_path.read_text(encoding="utf-8").splitlines()
    except Exception as exc:
        print(f"[ENV] Khong the doc file .env: {exc}", flush=True)
        return
    for raw_line in lines:
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        if line.startswith("export "):
            line = line[7:].strip()
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip()
        if len(val) >= 2 and ((val[0] == '"' and val[-1] == '"') or (val[0] == "'" and val[-1] == "'")):
            val = val[1:-1]
        if key and not os.environ.get(key):
            os.environ[key] = val


_load_dotenv(WEB_DIR / ".env")


def _get_smtp_config() -> dict:
    """Trả về cấu hình SMTP tập trung duy nhất đọc từ biến môi trường / .env."""
    port_raw = os.environ.get("THUYSTALK_SMTP_PORT", "465").strip()
    try:
        port = int(port_raw) if port_raw else 465
    except ValueError:
        port = 465
    return {
        "host": os.environ.get("THUYSTALK_SMTP_HOST", "smtp.gmail.com").strip() or "smtp.gmail.com",
        "port": port,
        "sender": os.environ.get("THUYSTALK_SMTP_SENDER", "thuystalk.official@gmail.com").strip() or "thuystalk.official@gmail.com",
        "app_password": os.environ.get("THUYSTALK_SMTP_APP_PASSWORD", "").strip(),
    }


def _open_smtp_connection(timeout: int = 12):
    """Mở kết nối SMTP_SSL từ cấu hình .env; ném RuntimeError rõ ràng nếu chưa cấu hình."""
    cfg = _get_smtp_config()
    if not cfg["app_password"]:
        raise RuntimeError(
            "Tính năng gửi email đang tắt (chưa cấu hình THUYSTALK_SMTP_APP_PASSWORD trong .env)."
        )
    server = smtplib.SMTP_SSL(cfg["host"], cfg["port"], timeout=timeout)
    server.login(cfg["sender"], cfg["app_password"])
    return server, cfg["sender"]


def _get_positive_int_env(name: str, default: int) -> int:
    """Đọc số nguyên dương từ biến môi trường, fallback về default nếu thiếu hoặc sai định dạng."""
    raw = os.environ.get(name, "").strip()
    if not raw:
        return default
    try:
        val = int(raw)
        return val if val > 0 else default
    except ValueError:
        return default


def _get_device_code_secret() -> bytes:
    """Trả về khóa HMAC dùng cho mã xác nhận thiết bị; tự tạo và lưu cục bộ (gitignored) nếu chưa cấu hình."""
    env_secret = os.environ.get("THUYSTALK_DEVICE_CODE_SECRET", "").strip()
    if env_secret:
        return env_secret.encode("utf-8")
    with _DEVICE_LOCK:
        if DEVICE_SECRET_FILE.exists():
            try:
                saved = DEVICE_SECRET_FILE.read_text(encoding="utf-8").strip()
                if saved:
                    return saved.encode("utf-8")
            except OSError:
                pass
        generated = secrets.token_hex(32)
        try:
            DEVICE_SECRET_FILE.write_text(generated, encoding="utf-8")
        except OSError:
            pass
        return generated.encode("utf-8")


def _compute_device_hmac(secret: bytes, message: str) -> str:
    """Tính chữ ký HMAC-SHA256 dạng hex cho challenge/trust thiết bị."""
    return hmac.new(secret, message.encode("utf-8"), hashlib.sha256).hexdigest()


def _prune_device_state(now: float):
    """Dọn mốc thời gian gửi mã quá 1 giờ và challenge hết hạn (yêu cầu đang giữ _DEVICE_LOCK)."""
    cutoff = now - 3600.0
    _DEVICE_GLOBAL_SENDS[:] = [ts for ts in _DEVICE_GLOBAL_SENDS if ts >= cutoff]
    for uid_key in list(_DEVICE_USER_SENDS.keys()):
        recent = [ts for ts in _DEVICE_USER_SENDS[uid_key] if ts >= cutoff]
        if recent:
            _DEVICE_USER_SENDS[uid_key] = recent
        else:
            del _DEVICE_USER_SENDS[uid_key]
    expired_keys = [k for k, v in _DEVICE_CHALLENGES.items() if now > float(v.get("expires_at", 0))]
    for k in expired_keys:
        del _DEVICE_CHALLENGES[k]


def _normalize_ai_query(query: str) -> str:
    """Chuẩn hóa câu hỏi làm khóa cache tra cứu AI."""
    collapsed = re.sub(r"\s+", " ", str(query or "").strip().lower())
    return collapsed.strip(" ?!.,;:")


def _format_vn_hh_mm(epoch_ts: float) -> str:
    """Định dạng mốc giờ HH:MM theo múi giờ Việt Nam (UTC+7)."""
    dt = datetime.datetime.fromtimestamp(float(epoch_ts), tz=VN_TZ)
    return dt.strftime("%H:%M")


def _format_wait_duration_vi(seconds: int) -> str:
    """Chuyển số giây chờ thành chuỗi Tiếng Việt dễ hiểu."""
    sec = max(1, int(seconds))
    if sec < 60:
        return f"{sec} giây"
    mins = math.ceil(sec / 60.0)
    if mins < 60:
        return f"{mins} phút"
    hours = mins // 60
    rem_mins = mins % 60
    if rem_mins == 0:
        return f"{hours} giờ"
    return f"{hours} giờ {rem_mins} phút"


def _prune_ai_state(now: float):
    """Dọn lịch sử quota AI, cache quá hạn và giới hạn tối đa 100 job / 30 phút (yêu cầu đang giữ _AI_LOCK)."""
    global _AI_PAUSED_UNTIL
    if _AI_PAUSED_UNTIL and now >= _AI_PAUSED_UNTIL:
        _AI_PAUSED_UNTIL = 0.0

    hour_cutoff = now - 3600.0
    day_cutoff = now - 86400.0
    _AI_GLOBAL_HOURLY_SENDS[:] = [ts for ts in _AI_GLOBAL_HOURLY_SENDS if ts >= hour_cutoff]
    _AI_GLOBAL_DAILY_SENDS[:] = [ts for ts in _AI_GLOBAL_DAILY_SENDS if ts >= day_cutoff]

    for store in (_AI_USER_SENDS, _AI_IP_SENDS):
        for key in list(store.keys()):
            recent = [ts for ts in store[key] if ts >= hour_cutoff]
            if recent:
                store[key] = recent
            else:
                del store[key]

    cache_cutoff = now - AI_CACHE_TTL_SECONDS
    for ckey in list(_AI_RESPONSE_CACHE.keys()):
        if float(_AI_RESPONSE_CACHE[ckey].get("cached_at", 0)) < cache_cutoff:
            del _AI_RESPONSE_CACHE[ckey]
    if len(_AI_RESPONSE_CACHE) > AI_MAX_CACHE_ENTRIES:
        oldest_first = sorted(
            _AI_RESPONSE_CACHE.items(),
            key=lambda kv: float(kv[1].get("cached_at", 0)),
        )
        for ckey, _ in oldest_first[: len(_AI_RESPONSE_CACHE) - AI_MAX_CACHE_ENTRIES]:
            _AI_RESPONSE_CACHE.pop(ckey, None)

    job_cutoff = now - AI_JOB_TTL_SECONDS
    for jid in list(_AI_JOBS.keys()):
        if float(_AI_JOBS[jid].get("created_at", 0)) < job_cutoff:
            del _AI_JOBS[jid]
    if len(_AI_JOBS) > AI_MAX_JOBS:
        evict_order = sorted(
            _AI_JOBS.items(),
            key=lambda kv: (
                0 if kv[1].get("status") in ("done", "error") else 1,
                float(kv[1].get("created_at", 0)),
            ),
        )
        for jid, _ in evict_order[: len(_AI_JOBS) - AI_MAX_JOBS]:
            _AI_JOBS.pop(jid, None)


def _has_quota_keyword(text: str) -> bool:
    raw = str(text or "")
    return any(pat.search(raw) for pat in AI_QUOTA_ERROR_PATTERNS)


def _extract_nlm_output(stdout_str: str):
    """Bóc tách câu trả lời và JSON gốc từ stdout của CLI nlm."""
    text = (stdout_str or "").strip()
    if not text:
        return "", None
    try:
        parsed = json.loads(text)
    except Exception:
        return text, None
    if isinstance(parsed, dict):
        val = parsed.get("value") if isinstance(parsed.get("value"), dict) else parsed
        ans = val.get("answer") or val.get("response") or val.get("text") or ""
        return str(ans or "").strip(), parsed
    return text, None


def _get_notebook_source_map(notebook_id: str) -> dict:
    """Lấy ánh xạ source_id -> tiêu đề nguồn của kho từ `nlm source list <id> --json`, cache theo ngày."""
    if not notebook_id or notebook_id not in ALLOWED_NOTEBOOK_IDS:
        return {}
    now = time.time()
    with _AI_LOCK:
        cached_entry = _NOTEBOOK_SOURCES_CACHE.get(notebook_id)
        if cached_entry and (now - float(cached_entry.get("fetched_at", 0))) <= AI_SOURCE_CACHE_TTL_SECONDS:
            return dict(cached_entry.get("sources") or {})
    try:
        proc = subprocess.run(
            ["nlm", "source", "list", notebook_id, "--json"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            stdin=subprocess.DEVNULL,
            timeout=25,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        if proc.returncode != 0:
            return {}
        parsed = json.loads((proc.stdout or "").strip() or "[]")
        items = parsed if isinstance(parsed, list) else (parsed.get("sources") or parsed.get("value") or []) if isinstance(parsed, dict) else []
        source_map = {}
        for item in items:
            if not isinstance(item, dict):
                continue
            sid = str(item.get("id") or "").strip()
            title = str(item.get("title") or "").strip()
            if sid and title:
                source_map[sid] = title
        with _AI_LOCK:
            _NOTEBOOK_SOURCES_CACHE[notebook_id] = {
                "fetched_at": time.time(),
                "sources": dict(source_map),
            }
        return source_map
    except Exception:
        return {}


def _normalize_citation_sources(parsed_json, source_map: dict) -> list:
    """Ánh xạ references[{source_id, citation_number}] với tiêu đề tài liệu, giữ đúng số trích dẫn [n]."""
    if not isinstance(parsed_json, dict) or not source_map:
        return []
    val = parsed_json.get("value") if isinstance(parsed_json.get("value"), dict) else parsed_json
    refs = val.get("references")
    if not isinstance(refs, list) or not refs:
        return []
    out = []
    seen = set()
    for ref in refs:
        if not isinstance(ref, dict):
            continue
        sid = str(ref.get("source_id") or "").strip()
        raw_num = ref.get("citation_number")
        try:
            cit_num = int(raw_num)
        except (TypeError, ValueError):
            continue
        if cit_num < 1 or not sid:
            continue
        title = str(source_map.get(sid) or "").strip()
        if not title:
            continue
        key = (cit_num, sid)
        if key in seen:
            continue
        seen.add(key)
        out.append({
            "number": cit_num,
            "source_id": sid,
            "title": title,
        })
    out.sort(key=lambda item: item["number"])
    return out


def _extract_nlm_sources_for_answer(parsed_json, notebook_id: str) -> list:
    """Tra cứu tên tài liệu cho các trích dẫn của câu trả lời; nếu lỗi trả [] để không làm hỏng câu trả lời."""
    try:
        if not isinstance(parsed_json, dict):
            return []
        val = parsed_json.get("value") if isinstance(parsed_json.get("value"), dict) else parsed_json
        refs = val.get("references")
        if not isinstance(refs, list) or not refs:
            return []
        source_map = _get_notebook_source_map(notebook_id)
        return _normalize_citation_sources(parsed_json, source_map)
    except Exception:
        return []


def _is_nlm_quota_error(stdout_str: str, stderr_str: str, parsed_json, returncode: int, answer_text: str) -> bool:
    """Nhận diện hết hạn mức NotebookLM/Gemini Notebook chỉ trên lỗi thật hoặc thông báo từ chối dịch vụ."""
    has_json_error = False
    if isinstance(parsed_json, dict):
        err_bits = []
        for container in (parsed_json, parsed_json.get("value") if isinstance(parsed_json.get("value"), dict) else {}):
            if container.get("error") is not None or str(container.get("status") or "").lower() == "error":
                has_json_error = True
            for field in ("error", "message", "detail", "details", "debug_code", "status"):
                if container.get(field) is not None:
                    err_bits.append(str(container.get(field)))
        if err_bits and _has_quota_keyword(" ".join(err_bits)):
            return True

    if returncode != 0 or not answer_text or has_json_error:
        return _has_quota_keyword(stderr_str) or _has_quota_keyword(stdout_str)

    if len(answer_text) < 400 and any(pat.search(answer_text) for pat in AI_ANSWER_QUOTA_REJECTION_PATTERNS):
        return True
    return False


def _parse_nlm_usage_reset_ts(stdout_str: str, now: float) -> float:
    """Đọc windows[].resets_at (ISO 8601 UTC) từ JSON của `nlm usage --json`; fallback 60 phút."""
    default_ts = now + 3600.0
    text = (stdout_str or "").strip()
    if not text:
        return default_ts
    try:
        data = json.loads(text)
    except Exception:
        return default_ts
    windows = data.get("windows") if isinstance(data, dict) else None
    if not isinstance(windows, list):
        return default_ts
    candidates = []
    for win in windows:
        if not isinstance(win, dict):
            continue
        raw_reset = str(win.get("resets_at") or "").strip()
        if not raw_reset:
            continue
        try:
            iso = raw_reset[:-1] + "+00:00" if raw_reset.endswith("Z") else raw_reset
            dt = datetime.datetime.fromisoformat(iso)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=datetime.timezone.utc)
            ts = dt.timestamp()
            if ts > now:
                candidates.append(ts)
        except Exception:
            continue
    return min(candidates) if candidates else default_ts


def _fetch_nlm_reset_timestamp(now: float) -> float:
    """Chạy `nlm usage --json` để lấy giờ hồi hạn mức; fallback sau 60 phút nếu không đọc được."""
    env = os.environ.copy()
    env["PYTHONIOENCODING"] = "utf-8"
    env["PYTHONUTF8"] = "1"
    env["NO_COLOR"] = "1"
    env["TERM"] = "dumb"
    env["NOTEBOOKLM_RATE_LIMIT_MAX_RETRIES"] = "0"
    try:
        proc = subprocess.run(
            ["nlm", "usage", "--json"],
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            env=env,
            timeout=15,
        )
        return _parse_nlm_usage_reset_ts(proc.stdout or "", now)
    except Exception:
        return now + 3600.0


def _invoke_nlm_query(notebook_id: str, query: str) -> tuple:
    """Gọi `nlm query notebook --json --new-conversation --timeout 300` với retry=0."""
    env = os.environ.copy()
    env["PYTHONIOENCODING"] = "utf-8"
    env["PYTHONUTF8"] = "1"
    env["NO_COLOR"] = "1"
    env["TERM"] = "dumb"
    env["NOTEBOOKLM_RATE_LIMIT_MAX_RETRIES"] = "0"
    proc = subprocess.run(
        [
            "nlm",
            "query",
            "notebook",
            "--json",
            "--new-conversation",
            "--timeout",
            str(AI_QUERY_TIMEOUT_SECONDS),
            "--",
            notebook_id,
            query,
        ],
        stdin=subprocess.DEVNULL,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
        timeout=AI_QUERY_TIMEOUT_SECONDS + 10,
    )
    return proc.returncode, proc.stdout or "", proc.stderr or ""


def postprocess_ai_answer(answer_text: str) -> str:
    """Hậu xử lý câu trả lời AI (R4-14 phần 1): ẩn NotebookLM/Gemini Notebook/sổ tay và bỏ lời mời tìm web."""
    text = str(answer_text or "").strip()
    if not text:
        return ""

    # 1. Loại bỏ dòng hoặc câu mời tìm kiếm trên web
    cleaned_lines = []
    web_prompt_re = re.compile(
        r"(?:(?:nếu\s+(?:bạn|quý\s+vị)\s+muốn[^.\n!?]*[,:]\s*)?"
        r"(?:bạn\s+có\s+muốn|quý\s+vị\s+có\s+muốn|tôi\s+có\s+thể|mình\s+có\s+thể|nếu\s+cần|hãy\s+cho\s+tôi\s+biết|"
        r"would\s+you\s+like|do\s+you\s+want|i\s+can)[^.\n!?]*)?"
        r"(?:tìm(?:\s+kiếm)?(?:\s+thêm)?(?:\s+thông\s+tin)?\s+trên\s+(?:web|internet)\b|search\s+(?:the\s+)?web\b)[^.\n!?]*[.?]*",
        flags=re.IGNORECASE,
    )
    for line in text.splitlines():
        line_clean = web_prompt_re.sub("", line).strip()
        if line and not line_clean:
            continue
        # Bỏ dòng chỉ còn dấu * hoặc khoảng trắng sau khi cắt câu mời
        if re.fullmatch(r"[\s*_~\-]+", line_clean) and not re.match(r"^(-{3,}|\*{3,}|_{3,})$", line.strip()):
            continue
        cleaned_lines.append(line_clean)

    text = "\n".join(cleaned_lines)

    # 2. Thay thế các cụm tên kỹ thuật / sổ tay bằng "kho tri thức ThuysTalk"
    replacements = [
        (r"\bgoogle\s+notebook\s*lm\b", "kho tri thức ThuysTalk"),
        (r"\bnotebook\s*lm\b", "kho tri thức ThuysTalk"),
        (r"\bgoogle\s+gemini\s+notebook\b", "kho tri thức ThuysTalk"),
        (r"\bgemini\s+notebook\b", "kho tri thức ThuysTalk"),
        (r"\bcác\s+sổ\s+tay(?:\s+(?:này|hiện\s+có|được\s+cung\s+cấp))?\b", "kho tri thức ThuysTalk"),
        (r"\bsổ\s+tay(?:\s+(?:này|nói\s+trên|hiện\s+có|được\s+cung\s+cấp))?\b", "kho tri thức ThuysTalk"),
    ]
    for pattern, repl in replacements:
        text = re.sub(pattern, repl, text, flags=re.IGNORECASE)

    # Khử lặp cụm thương hiệu và dòng trống dư thừa
    text = re.sub(r"(?:kho tri thức ThuysTalk\s*){2,}", "kho tri thức ThuysTalk ", text, flags=re.IGNORECASE)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _release_ai_quota_slot(actor_type: str, actor_key: str, reserved_ts: float):
    """Hoàn trả lượt quota vừa giữ chỗ nếu quá trình gọi `nlm` lỗi hoặc chạm hạn mức."""
    if not reserved_ts:
        return
    with _AI_LOCK:
        if reserved_ts in _AI_GLOBAL_HOURLY_SENDS:
            _AI_GLOBAL_HOURLY_SENDS.remove(reserved_ts)
        if reserved_ts in _AI_GLOBAL_DAILY_SENDS:
            _AI_GLOBAL_DAILY_SENDS.remove(reserved_ts)
        store = _AI_USER_SENDS if actor_type == "user" else _AI_IP_SENDS
        recent = store.get(actor_key)
        if recent and reserved_ts in recent:
            recent.remove(reserved_ts)
            if not recent:
                store.pop(actor_key, None)


def _reserve_ai_quota_slot(actor_type: str, actor_key: str, now: float):
    """Kiểm tra trạng thái tạm nghỉ, các trần quota (uid/IP, giờ, ngày) và giữ chỗ trước khi gọi `nlm`."""
    per_user_hourly = _get_positive_int_env("THUYSTALK_AI_PER_USER_HOURLY", 10)
    per_ip_hourly = _get_positive_int_env("THUYSTALK_AI_PER_GUEST_IP_HOURLY", 20)
    global_hourly = _get_positive_int_env("THUYSTALK_AI_GLOBAL_HOURLY_LIMIT", 20)
    global_daily = _get_positive_int_env("THUYSTALK_AI_GLOBAL_DAILY_LIMIT", 120)
    actor_limit = per_user_hourly if actor_type == "user" else per_ip_hourly

    with _AI_LOCK:
        _prune_ai_state(now)
        if _AI_PAUSED_UNTIL > now:
            hh_mm = _format_vn_hh_mm(_AI_PAUSED_UNTIL)
            return (
                False,
                429,
                {
                    "ok": False,
                    "error_code": "ai_quota",
                    "paused_until": _AI_PAUSED_UNTIL,
                    "reset_time_str": hh_mm,
                    "error": f"Tra cứu AI đang tạm nghỉ đến {hh_mm}. Câu hỏi phổ biến vẫn trả lời ngay",
                },
                None,
            )

        store = _AI_USER_SENDS if actor_type == "user" else _AI_IP_SENDS
        actor_recent = store.setdefault(actor_key, [])

        if len(_AI_GLOBAL_DAILY_SENDS) >= global_daily:
            if not actor_recent:
                store.pop(actor_key, None)
            oldest = min(_AI_GLOBAL_DAILY_SENDS)
            wait_sec = max(1, math.ceil(oldest + 86400.0 - now))
            hh_mm = _format_vn_hh_mm(now + wait_sec)
            wait_vi = _format_wait_duration_vi(wait_sec)
            return (
                False,
                429,
                {
                    "ok": False,
                    "error_code": "rate_limit",
                    "rateLimited": True,
                    "scope": "global_daily",
                    "retry_after_seconds": wait_sec,
                    "reset_time_str": hh_mm,
                    "error": f"Hệ thống tra cứu AI đã đạt giới hạn lượt hỏi trong ngày. Bạn có thể hỏi lại sau {wait_vi} (khoảng {hh_mm}).",
                },
                None,
            )

        if len(_AI_GLOBAL_HOURLY_SENDS) >= global_hourly:
            if not actor_recent:
                store.pop(actor_key, None)
            oldest = min(_AI_GLOBAL_HOURLY_SENDS)
            wait_sec = max(1, math.ceil(oldest + 3600.0 - now))
            hh_mm = _format_vn_hh_mm(now + wait_sec)
            wait_vi = _format_wait_duration_vi(wait_sec)
            return (
                False,
                429,
                {
                    "ok": False,
                    "error_code": "rate_limit",
                    "rateLimited": True,
                    "scope": "global_hourly",
                    "retry_after_seconds": wait_sec,
                    "reset_time_str": hh_mm,
                    "error": f"Hệ thống tra cứu AI đang phục vụ tối đa lượt hỏi trong giờ. Vui lòng thử lại sau {wait_vi} (lúc {hh_mm}).",
                },
                None,
            )

        if len(actor_recent) >= actor_limit:
            oldest = min(actor_recent)
            wait_sec = max(1, math.ceil(oldest + 3600.0 - now))
            hh_mm = _format_vn_hh_mm(now + wait_sec)
            wait_vi = _format_wait_duration_vi(wait_sec)
            scope = "user_hourly" if actor_type == "user" else "ip_hourly"
            subject = "tài khoản của bạn" if actor_type == "user" else "địa chỉ mạng này"
            return (
                False,
                429,
                {
                    "ok": False,
                    "error_code": "rate_limit",
                    "rateLimited": True,
                    "scope": scope,
                    "retry_after_seconds": wait_sec,
                    "reset_time_str": hh_mm,
                    "error": f"Lượt tra cứu AI chuyên sâu của {subject} đã đạt {actor_limit} câu/giờ. Bạn có thể hỏi lại sau {wait_vi} (lúc {hh_mm}).",
                },
                None,
            )

        reserved_ts = now
        _AI_GLOBAL_HOURLY_SENDS.append(reserved_ts)
        _AI_GLOBAL_DAILY_SENDS.append(reserved_ts)
        actor_recent.append(reserved_ts)
        return True, 200, None, reserved_ts


def _execute_notebook_job_worker(
    job_id: str,
    notebook_id: str,
    query: str,
    norm_query: str,
    actor_type: str,
    actor_key: str,
    reserved_ts: float,
):
    """Luồng nền chạy `nlm` có Semaphore(2), tự nhận diện ai_quota và hoàn trả slot nếu lỗi."""
    global _AI_PAUSED_UNTIL
    branch_name = ALLOWED_NOTEBOOK_IDS.get(notebook_id, "Kho Tri Thức Pháp Lý ThuysTalk")
    with _AI_SEMAPHORE:
        with _AI_LOCK:
            job = _AI_JOBS.get(job_id)
            if not job:
                _release_ai_quota_slot_unlocked = True
            else:
                job["status"] = "running"
                job["started_at"] = time.time()
                _release_ai_quota_slot_unlocked = False
        if _release_ai_quota_slot_unlocked:
            _release_ai_quota_slot(actor_type, actor_key, reserved_ts)
            return

        try:
            returncode, stdout_str, stderr_str = _invoke_nlm_query(notebook_id, query)
            raw_answer, parsed_json = _extract_nlm_output(stdout_str)
            now = time.time()

            if _is_nlm_quota_error(stdout_str, stderr_str, parsed_json, returncode, raw_answer):
                _release_ai_quota_slot(actor_type, actor_key, reserved_ts)
                reset_ts = _fetch_nlm_reset_timestamp(now)
                hh_mm = _format_vn_hh_mm(reset_ts)
                with _AI_LOCK:
                    _AI_PAUSED_UNTIL = max(_AI_PAUSED_UNTIL, reset_ts)
                    job = _AI_JOBS.get(job_id)
                    if job:
                        job.update(
                            {
                                "status": "error",
                                "finished_at": time.time(),
                                "error_code": "ai_quota",
                                "paused_until": _AI_PAUSED_UNTIL,
                                "reset_time_str": hh_mm,
                                "error": f"Tra cứu AI đang tạm nghỉ đến {hh_mm}. Câu hỏi phổ biến vẫn trả lời ngay",
                            }
                        )
                return

            if returncode != 0 or not raw_answer:
                _release_ai_quota_slot(actor_type, actor_key, reserved_ts)
                print(
                    f"[AI JOB ERROR] job={job_id[:8]} rc={returncode} stderr={stderr_str[:240]!r} stdout={stdout_str[:240]!r}",
                    flush=True,
                )
                with _AI_LOCK:
                    job = _AI_JOBS.get(job_id)
                    if job:
                        job.update(
                            {
                                "status": "error",
                                "finished_at": time.time(),
                                "error_code": "ai_error",
                                "error": "Hệ thống tra cứu chuyên sâu hiện chưa thể xử lý câu hỏi này. Vui lòng thử lại hoặc gửi câu hỏi cho Thúy.",
                            }
                        )
                return

            final_answer = postprocess_ai_answer(raw_answer)
            if not final_answer:
                _release_ai_quota_slot(actor_type, actor_key, reserved_ts)
                with _AI_LOCK:
                    job = _AI_JOBS.get(job_id)
                    if job:
                        job.update(
                            {
                                "status": "error",
                                "finished_at": time.time(),
                                "error_code": "ai_error",
                                "error": "Chưa nhận được nội dung trả lời phù hợp từ kho dữ liệu. Vui lòng thử lại hoặc gửi câu hỏi cho Thúy.",
                            }
                        )
                return

            sources_list = _extract_nlm_sources_for_answer(parsed_json, notebook_id)
            done_ts = time.time()
            with _AI_LOCK:
                _AI_RESPONSE_CACHE[(notebook_id, norm_query)] = {
                    "answer": final_answer,
                    "branch_name": branch_name,
                    "sources": sources_list,
                    "cached_at": done_ts,
                }
                _prune_ai_state(done_ts)
                job = _AI_JOBS.get(job_id)
                if job:
                    job.update(
                        {
                            "status": "done",
                            "finished_at": done_ts,
                            "branch_name": branch_name,
                            "answer": final_answer,
                            "sources": sources_list,
                            "cached": False,
                        }
                    )
        except Exception as exc:
            _release_ai_quota_slot(actor_type, actor_key, reserved_ts)
            with _AI_LOCK:
                job = _AI_JOBS.get(job_id)
                if job:
                    job.update(
                        {
                            "status": "error",
                            "finished_at": time.time(),
                            "error_code": "ai_error",
                            "error": f"Quá trình tra cứu gặp gián đoạn ({type(exc).__name__}). Vui lòng thử lại sau giây lát.",
                        }
                    )


ALLOWED_NOTEBOOK_IDS = {
    "c3b76775-2095-4866-b634-139c71e0df40": "Chuyên đề A · Phân loại & Tra cứu Mã HS Code",
    "e6f63d82-c00f-4876-9e45-1673a45408b1": "Chuyên đề B · Chính sách Kiểm soát Xuất khẩu Trung Quốc",
    "430a7e0e-6c27-4384-a86e-9486f9bfba37": "Chuyên đề C · Thủ tục Hồ sơ Kiểm tra Chuyên ngành",
    "b3954c5b-d6c1-46b6-9192-2c2c30d72419": "Chuyên đề D · Quản trị Hàng rủi ro & Thủ tục Cửa khẩu",
}


def parse_minitest_rows(rows):
    """Chuyển danh sách dòng (từ Excel hoặc CSV) thành cấu trúc câu hỏi Mini Test."""
    questions = []
    for row in rows:
        if not row or all(str(c or "").strip() == "" for c in row):
            continue
        first_cell = str(row[0] or "").strip().lower()
        second_cell = str(row[1] if len(row) > 1 else "").strip().lower()
        # Bỏ qua dòng tiêu đề (Header)
        if first_cell in ("stt", "no", "#", "câu hỏi", "cau hoi", "question") or "câu hỏi" in second_cell or "question" in second_cell:
            continue

        # Hỗ trợ cả bảng 6 cột (Không có cột STT) hoặc 7 cột (Có cột STT ở đầu)
        if len(row) >= 6 and (first_cell.isdigit() or len(first_cell) <= 3):
            q_text = str(row[1] or "").strip()
            opt_a = str(row[2] or "").strip()
            opt_b = str(row[3] or "").strip()
            opt_c = str(row[4] or "").strip()
            correct_raw = str(row[5] or "A").strip().upper()
            explanation = str(row[6] if len(row) > 6 else "").strip()
        elif len(row) >= 5:
            q_text = str(row[0] or "").strip()
            opt_a = str(row[1] or "").strip()
            opt_b = str(row[2] or "").strip()
            opt_c = str(row[3] or "").strip()
            correct_raw = str(row[4] or "A").strip().upper()
            explanation = str(row[5] if len(row) > 5 else "").strip()
        else:
            continue

        if not q_text:
            continue

        if not opt_a.upper().startswith("A."):
            opt_a = f"A. {opt_a}"
        if not opt_b.upper().startswith("B."):
            opt_b = f"B. {opt_b}"
        if not opt_c.upper().startswith("C."):
            opt_c = f"C. {opt_c}"

        correct_map = {"A": 0, "B": 1, "C": 2, "1": 0, "2": 1, "3": 2}
        norm_ans = re.sub(r"\.0+$", "", str(correct_raw or "").strip().upper())
        norm_ans = norm_ans.rstrip(".)").strip()
        if norm_ans in correct_map:
            correct_idx = correct_map[norm_ans]
        else:
            m_ans = re.search(r"(?:^|\b)([ABC123])(?:\b|$)", norm_ans)
            correct_idx = correct_map[m_ans.group(1)] if m_ans else 0

        if not explanation:
            explanation = "Căn cứ theo nội dung bài giảng và quy định pháp lý hải quan hiện hành."

        questions.append(
            {
                "q": {"vi": q_text, "en": q_text},
                "options": {
                    "vi": [opt_a, opt_b, opt_c],
                    "en": [opt_a, opt_b, opt_c],
                },
                "correctIndex": correct_idx,
                "explanation": {"vi": explanation, "en": explanation},
            }
        )
    return questions


DEFAULT_DOC_CHECK_RULES = (
    "- Đối chiếu chéo tên người bán/mua (Shipper/Consignee), địa chỉ, mã số thuế giữa Sales Contract, Commercial Invoice, Packing List, B/L và C/O.\n"
    "- Đối chiếu tổng số kiện, trọng lượng tịnh (Net Weight), trọng lượng cả bì (Gross Weight), CBM giữa Invoice, Packing List và B/L.\n"
    "- Kiểm tra đồng nhất đơn giá, thành tiền, điều kiện Incoterms, đồng tiền thanh toán và điều khoản thanh toán trên Hợp đồng và Invoice.\n"
    "- Kiểm tra tên hàng, mô tả hàng hóa, mã HS (6-8 số) giữa các chứng từ và cảnh báo nếu HS thuộc diện kiểm tra chuyên ngành hoặc rủi ro thuế."
)


def _sanitize_doc_filename(raw_name: str, fallback: str = "tai-lieu.bin") -> str:
    """Làm sạch tên tệp người dùng tải lên, loại bỏ ký tự điều khiển và path traversal."""
    cleaned = os.path.basename(str(raw_name or "").replace("\\", "/")).strip()
    cleaned = re.sub(r"[\x00-\x1f\r\n]+", "_", cleaned)
    if not cleaned or cleaned in (".", ".."):
        return fallback
    return cleaned[:160]


def _decode_uploaded_base64(raw_b64: str, max_bytes: int) -> bytes:
    """Giải mã base64 an toàn và kiểm tra kích thước nhị phân tối đa."""
    text = str(raw_b64 or "").strip()
    if "," in text and text[:64].lower().startswith("data:"):
        text = text.split(",", 1)[1].strip()
    if not text:
        raise ValueError("Nội dung tệp rỗng.")
    raw = base64.b64decode(text, validate=True)
    if not raw:
        raise ValueError("Tệp không có dữ liệu.")
    if len(raw) > max_bytes:
        raise ValueError(f"Kích thước tệp vượt quá giới hạn {max_bytes // (1024 * 1024)} MB.")
    return raw


def _fetch_doc_checker_training_rules(force_refresh: bool = False) -> str:
    """Lấy quy tắc và tài liệu huấn luyện AI kiểm tra chứng từ từ Firestore site_settings/doc_checker_rules (cache 60s)."""
    now = time.time()
    with _DOC_CHECK_LOCK:
        if not force_refresh and _DOC_RULES_CACHE["text"] and (now - float(_DOC_RULES_CACHE["fetched_at"]) < 60.0):
            return _DOC_RULES_CACHE["text"]

    url = (
        f"https://firestore.googleapis.com/v1/projects/{FIREBASE_PROJECT_ID}"
        "/databases/(default)/documents/site_settings/doc_checker_rules"
    )
    sections = []
    try:
        req = urllib.request.Request(url, headers={"Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=5) as resp:
            doc = json.loads(resp.read().decode("utf-8"))
        fields = doc.get("fields") or {}
        rules_text = str((fields.get("rulesText") or {}).get("stringValue") or "").strip()
        if rules_text:
            sections.append(f"[QUY TẮC KIỂM TRA TỪ QUẢN TRỊ VIÊN]\n{rules_text[:6000]}")
        docs_arr = ((fields.get("trainingDocs") or {}).get("arrayValue") or {}).get("values") or []
        for idx, item in enumerate(docs_arr[:12], start=1):
            map_fields = (item.get("mapValue") or {}).get("fields") or {}
            t_name = str((map_fields.get("title") or {}).get("stringValue") or f"Tài liệu {idx}").strip()
            t_body = str((map_fields.get("content") or {}).get("stringValue") or "").strip()
            if t_body:
                sections.append(f"[TÀI LIỆU HUẤN LUYỆN #{idx}: {t_name}]\n{t_body[:4000]}")
    except Exception as exc:
        print(f"[DOC_CHECK] Khong doc duoc rule tu Firestore (dung rule mac dinh): {exc}", flush=True)

    combined = "\n\n".join(sections).strip() or DEFAULT_DOC_CHECK_RULES
    combined = combined[:18000]
    with _DOC_CHECK_LOCK:
        _DOC_RULES_CACHE["fetched_at"] = now
        _DOC_RULES_CACHE["text"] = combined
    return combined


def _render_pdf_pages_for_vision(raw_bytes: bytes, max_pages: int = 3) -> list:
    """Chuyển tối đa 3 trang PDF scan thành ảnh PNG để AI đọc trực quan."""
    rendered = []
    try:
        import pypdfium2 as pdfium  # type: ignore
        pdf = pdfium.PdfDocument(raw_bytes)
        try:
            for page_idx in range(min(len(pdf), max_pages)):
                page = pdf[page_idx]
                bitmap = page.render(scale=1.6)
                pil_img = bitmap.to_pil()
                buf = io.BytesIO()
                pil_img.save(buf, format="PNG")
                rendered.append(("image/png", buf.getvalue(), f"trang {page_idx + 1}"))
        finally:
            pdf.close()
    except Exception as exc:
        print(f"[DOC_CHECK] Khong render duoc anh PDF scan: {exc}", flush=True)
    return rendered


def _extract_document_payload(filename: str, raw_bytes: bytes) -> dict:
    """Trích xuất văn bản (PDF/DOCX/XLSX/TXT) hoặc dữ liệu ảnh trực quan từ tệp tải lên."""
    ext = Path(filename).suffix.lower()
    text_out = ""
    visual_parts = []
    note = ""

    try:
        if ext in (".txt", ".md", ".csv"):
            text_out = raw_bytes.decode("utf-8", errors="replace")
        elif ext == ".docx":
            import docx  # type: ignore
            document = docx.Document(io.BytesIO(raw_bytes))
            chunks = [p.text.strip() for p in document.paragraphs if p.text and p.text.strip()]
            for table in document.tables[:15]:
                for row in table.rows[:60]:
                    cells = [c.text.strip() for c in row.cells]
                    if any(cells):
                        chunks.append(" | ".join(cells))
            text_out = "\n".join(chunks)
        elif ext == ".xlsx":
            import openpyxl  # type: ignore
            wb = openpyxl.load_workbook(io.BytesIO(raw_bytes), data_only=True, read_only=True)
            sheet_chunks = []
            try:
                for sheet_name in wb.sheetnames[:6]:
                    ws = wb[sheet_name]
                    rows_txt = []
                    for r_idx, row in enumerate(ws.iter_rows(values_only=True), start=1):
                        if r_idx > 120:
                            break
                        vals = [str(c).strip() if c is not None else "" for c in row[:15]]
                        if any(vals):
                            rows_txt.append(" | ".join(vals))
                    if rows_txt:
                        sheet_chunks.append(f"[Sheet: {sheet_name}]\n" + "\n".join(rows_txt))
            finally:
                wb.close()
            text_out = "\n\n".join(sheet_chunks)
        elif ext == ".xls":
            note = "Định dạng Excel cũ (.xls): AI đọc giới hạn sơ bộ, Thúy sẽ kiểm tra file gốc qua email."
        elif ext == ".pdf":
            import pdfplumber  # type: ignore
            pages_txt = []
            with pdfplumber.open(io.BytesIO(raw_bytes)) as pdf:
                for p_idx, page in enumerate(pdf.pages[:10], start=1):
                    txt = (page.extract_text() or "").strip()
                    if txt:
                        pages_txt.append(f"[Trang {p_idx}]\n{txt}")
            text_out = "\n\n".join(pages_txt)
            if len(text_out.strip()) < 40:
                rendered = _render_pdf_pages_for_vision(raw_bytes, max_pages=3)
                for mime_t, img_bytes, page_tag in rendered:
                    visual_parts.append((f"{filename} ({page_tag})", mime_t, img_bytes))
                if rendered:
                    note = f"PDF dạng ảnh scan ({len(rendered)} trang đầu được phân tích bằng thị giác AI)."
                else:
                    note = "PDF dạng ảnh scan chưa đọc được OCR cục bộ; file gốc đã được chuyển bảo mật cho chuyên gia."
        elif ext in (".jpg", ".jpeg", ".png", ".webp"):
            mime_map = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}
            visual_parts.append((filename, mime_map.get(ext, "image/png"), raw_bytes))
            note = "Ảnh chứng từ được gửi trực tiếp cho AI đọc và chuyển chuyên gia kiểm tra."
    except Exception as exc:
        note = f"Không đọc hết nội dung tự động ({exc}); file gốc vẫn được gửi bảo mật qua email cho Thúy kiểm tra."

    return {
        "filename": filename,
        "text": text_out.strip()[:12000],
        "visual_parts": visual_parts,
        "note": note,
    }


def _evaluate_dossier_with_gemini(customer_meta: dict, extracted_docs: list, training_rules: str) -> tuple[str, str]:
    """Đánh giá sơ bộ tính đồng nhất bộ chứng từ bằng Gemini multimodal kết hợp tài liệu huấn luyện của Admin."""
    api_key = (os.environ.get("THUYSTALK_GEMINI_API_KEY") or os.environ.get("GEMINI_API_KEY") or "").strip()

    doc_summary_lines = []
    visual_attachments = []
    for idx, doc in enumerate(extracted_docs, start=1):
        line = f"### Chứng từ #{idx}: {doc['filename']}"
        if doc["note"]:
            line += f"\n(Ghi chú kỹ thuật: {doc['note']})"
        if doc["text"]:
            line += f"\nNội dung trích xuất:\n{doc['text'][:8000]}"
        doc_summary_lines.append(line)
        for v_label, v_mime, v_bytes in doc["visual_parts"]:
            if len(visual_attachments) < 6:
                visual_attachments.append((v_label, v_mime, v_bytes))

    trade_type = customer_meta.get("tradeType") or "Xuất nhập khẩu"
    cust_note = customer_meta.get("notes") or "(Không có ghi chú thêm)"

    prompt_text = (
        "Bạn là Chuyên gia Kiểm tra Bộ Chứng Từ Xuất Nhập Khẩu & Hải Quan của ThuysTalk (15 năm kinh nghiệm thực chiến).\n"
        "NHIỆM VỤ: Kiểm tra sơ bộ tính ĐỒNG NHẤT, phát hiện SAI SÓT / MÂU THUẪN / RỦI RO HẢI QUAN & THUẾ, "
        "và tư vấn HƯỚNG ĐIỀU CHỈNH cho bộ chứng từ mà khách hàng vừa tải lên.\n\n"
        f"NGHIỆP VỤ / LOẠI HÌNH: {trade_type}\n"
        f"GHI CHÚ CỦA KHÁCH HÀNG: {cust_note}\n\n"
        f"TÀI LIỆU & QUY TẮC HUẤN LUYỆN TỪ CHUYÊN GIA THUYTALK:\n{training_rules}\n\n"
        "DANH SÁCH CHỨNG TỪ KHÁCH HÀNG TẢI LÊN:\n"
        + "\n\n".join(doc_summary_lines)
        + "\n\nYÊU CẦU TRÌNH BÀY KẾT QUẢ (Tiếng Việt, rõ ràng, chuyên nghiệp, KHÔNG dùng emoji/ký tự trang trí, đánh số rõ ràng):\n"
        "1. **Tóm tắt bộ chứng từ đã nhận**: Liệt kê nhanh từng file và vai trò chứng từ nhận diện được.\n"
        "2. **Đánh giá sơ bộ sự đồng nhất giữa các chứng từ**: So sánh Shipper/Consignee, Mô tả hàng hóa, Mã HS, Số lượng/Trọng lượng (NW/GW/Số kiện), Trị giá/Đơn giá, Incoterms, B/L - Invoice - Packing List - Hợp đồng - C/O.\n"
        "3. **Cảnh báo sai sót & điểm rủi ro cần lưu ý**: Nêu cụ thể điểm lệch hoặc thông tin còn thiếu có nguy cơ bị hải quan/ngân hàng bác hồ sơ hoặc ấn định thuế.\n"
        "4. **Hướng đề xuất điều chỉnh cụ thể**: Khuyến nghị sửa chứng từ nào, sửa mục nào trước khi truyền tờ khai hoặc xuất/nhập hàng.\n"
        f"5. Cuối cùng nhắc rõ: {DOC_CHECK_DISCLAIMER}"
    )

    if api_key:
        try:
            from google import genai  # type: ignore
            from google.genai import types  # type: ignore

            client = genai.Client(api_key=api_key)
            contents = [prompt_text]
            for v_label, v_mime, v_bytes in visual_attachments:
                contents.append(f"[Ảnh chứng từ kèm theo: {v_label}]")
                contents.append(types.Part.from_bytes(data=v_bytes, mime_type=v_mime))

            resp = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=contents,
                config=types.GenerateContentConfig(temperature=0.2, max_output_tokens=2048),
            )
            answer_text = str(getattr(resp, "text", "") or "").strip()
            if answer_text:
                if "0767.648.862" not in answer_text:
                    answer_text += f"\n\n**Lưu ý quan trọng:** {DOC_CHECK_DISCLAIMER}"
                return answer_text, "gemini-2.5-flash"
        except Exception as exc:
            print(f"[DOC_CHECK] Gemini loi, chuyen sang phan tich du phong: {exc}", flush=True)

    fallback_lines = [
        "1. **Tóm tắt bộ chứng từ đã nhận**:",
    ]
    for doc in extracted_docs:
        fallback_lines.append(f"- {doc['filename']}" + (f" ({doc['note']})" if doc["note"] else ""))
    fallback_lines.extend([
        "",
        "2. **Trạng thái kiểm tra tự động sơ bộ**:",
        "- Hệ thống AI phân tích sâu tạm thời quá tải hoặc đang chờ xác nhận OCR thủ công cho tệp scan.",
        "- Toàn bộ bộ chứng từ gốc của bạn đã được đóng gói gửi **bảo mật** về email chuyên gia Nguyễn Thị Ngọc Thúy để đối chiếu chi tiết từng chỉ tiêu (Hợp đồng, Invoice, Packing List, B/L, C/O, mã HS & quy định kiểm tra chuyên ngành).",
        "",
        f"3. **Lưu ý quan trọng**: {DOC_CHECK_DISCLAIMER}",
    ])
    return "\n".join(fallback_lines), "fallback"


def _send_confidential_dossier_email(customer_meta: dict, decoded_files: list, ai_analysis: str) -> tuple[bool, str]:
    """Gửi bảo mật toàn bộ bộ chứng từ gốc kèm phân tích sơ bộ về DUY NHẤT email thuystalk.official@gmail.com."""
    smtp_cfg = _get_smtp_config()
    if not smtp_cfg["app_password"]:
        return False, "Chưa cấu hình THUYSTALK_SMTP_APP_PASSWORD trong .env để chuyển email bảo mật."

    now_vn = datetime.datetime.now(VN_TZ).strftime("%d/%m/%Y %H:%M:%S")
    c_name = str(customer_meta.get("name") or "Khách hàng chưa ghi tên").strip()
    c_phone = str(customer_meta.get("phone") or "").strip()
    c_email = str(customer_meta.get("email") or "(Chưa cung cấp)").strip()
    c_trade = str(customer_meta.get("tradeType") or "Xuất nhập khẩu").strip()
    c_notes = str(customer_meta.get("notes") or "(Không có)").strip()

    safe_name_subj = re.sub(r"[\r\n]+", " ", c_name)[:60]
    safe_phone_subj = re.sub(r"[\r\n]+", " ", c_phone)[:30]
    subject = f"[THUYSTALK · BẢO MẬT CHỨNG TỪ] {safe_name_subj} ({safe_phone_subj}) - {len(decoded_files)} tệp"

    msg = MIMEMultipart("mixed")
    msg["From"] = f"ThuysTalk Doc Auditor <{smtp_cfg['sender']}>"
    msg["To"] = DOC_AUDIT_RECEIVER
    msg["Subject"] = str(Header(subject, "utf-8"))

    file_rows = "".join(
        f"<li><strong>{html.escape(f['filename'])}</strong> ({len(f['bytes']):,} bytes)</li>"
        for f in decoded_files
    )
    analysis_html = html.escape(ai_analysis).replace("\n", "<br>")
    html_body = (
        "<div style='font-family:Arial,Helvetica,sans-serif;max-width:740px;margin:0 auto;color:#111827;line-height:1.55;'>"
        "<div style='background:#0D4738;color:#FFFFFF;padding:18px 22px;border-radius:12px 12px 0 0;'>"
        "<div style='font-size:12px;letter-spacing:0.06em;color:#FDBA74;font-weight:700;'>HỒ SƠ BẢO MẬT TỪ CÔNG CỤ KIỂM TRA BỘ CHỨNG TỪ</div>"
        f"<h2 style='margin:6px 0 0;font-size:18px;'>Khách hàng: {html.escape(c_name)}</h2>"
        "</div>"
        "<div style='border:1px solid #D1D5DB;border-top:none;padding:20px 22px;border-radius:0 0 12px 12px;background:#FFFFFF;'>"
        "<table style='width:100%;border-collapse:collapse;margin-bottom:16px;font-size:14px;'>"
        f"<tr><td style='padding:6px 0;width:150px;color:#4B5563;'><strong>Điện thoại / Zalo:</strong></td><td><strong>{html.escape(c_phone)}</strong></td></tr>"
        f"<tr><td style='padding:6px 0;color:#4B5563;'><strong>Email khách:</strong></td><td>{html.escape(c_email)}</td></tr>"
        f"<tr><td style='padding:6px 0;color:#4B5563;'><strong>Loại hình:</strong></td><td>{html.escape(c_trade)}</td></tr>"
        f"<tr><td style='padding:6px 0;color:#4B5563;'><strong>Thời gian gửi:</strong></td><td>{html.escape(now_vn)} (UTC+7)</td></tr>"
        f"<tr><td style='padding:6px 0;color:#4B5563;vertical-align:top;'><strong>Ghi chú khách hàng:</strong></td><td>{html.escape(c_notes)}</td></tr>"
        "</table>"
        f"<h3 style='color:#0D4738;margin:14px 0 6px;'>Danh sách {len(decoded_files)} chứng từ đính kèm bảo mật:</h3>"
        f"<ul style='margin:0 0 16px 18px;padding:0;font-size:13px;'>{file_rows}</ul>"
        "<h3 style='color:#0D4738;margin:14px 0 8px;'>Bản đánh giá sơ bộ AI vừa trả cho khách hàng:</h3>"
        f"<div style='background:#F9FAFB;border:1px solid #E5E7EB;border-left:4px solid #F47A20;padding:14px;border-radius:8px;font-size:13px;'>{analysis_html}</div>"
        "</div></div>"
    )
    msg.attach(MIMEText(html_body, "html", "utf-8"))

    for f in decoded_files:
        part = MIMEBase("application", "octet-stream")
        part.set_payload(f["bytes"])
        encoders.encode_base64(part)
        part.add_header("Content-Disposition", "attachment", filename=("utf-8", "", f["filename"]))
        msg.attach(part)

    server = None
    try:
        server, sender = _open_smtp_connection(timeout=18)
        server.sendmail(sender, [DOC_AUDIT_RECEIVER], msg.as_string())
        return True, ""
    except Exception as exc:
        print(f"[DOC_CHECK] Loi gui email bao mat toi {DOC_AUDIT_RECEIVER}: {exc}", flush=True)
        return False, f"Lỗi gửi email bảo mật: {exc}"
    finally:
        if server is not None:
            try:
                server.quit()
            except Exception:
                pass


def _vn_day_key(now: float) -> str:
    return datetime.datetime.fromtimestamp(now, tz=VN_TZ).strftime("%Y-%m-%d")


def _next_vn_midnight_ts(now: float) -> float:
    dt = datetime.datetime.fromtimestamp(now, tz=VN_TZ)
    tomorrow = (dt + datetime.timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    return tomorrow.timestamp()


def _rebuild_active_session_source_ids_locked():
    _ACTIVE_SESSION_SOURCE_IDS.clear()
    for sess in _DOC_CHECK_SESSIONS.values():
        for sid in sess.get("source_ids") or []:
            if sid:
                _ACTIVE_SESSION_SOURCE_IDS.add(sid)
    for sid in _IN_FLIGHT_SOURCE_IDS:
        if sid:
            _ACTIVE_SESSION_SOURCE_IDS.add(sid)


def _prune_doc_check_state_locked(now: float):
    hour_cutoff = now - 3600.0
    for hourly_map in (_DOC_CHECK_HOURLY_HITS, _DOC_CHECK_SEND_UID_HOURLY):
        for key in list(hourly_map.keys()):
            kept = [ts for ts in hourly_map[key] if ts >= hour_cutoff]
            if kept:
                hourly_map[key] = kept
            else:
                hourly_map.pop(key, None)

    today_vn = _vn_day_key(now)
    for daily_map in (_DOC_CHECK_GUEST_DAILY, _DOC_CHECK_USER_DAILY, _DOC_CHECK_AI_SITE_DAILY, _DOC_CHECK_SEND_GLOBAL_DAILY):
        for dk in list(daily_map.keys()):
            if dk != today_vn:
                daily_map.pop(dk, None)

    sess_cutoff = now - DOC_CHECK_SESSION_TTL_SECONDS
    for sid in list(_DOC_CHECK_SESSIONS.keys()):
        if float(_DOC_CHECK_SESSIONS[sid].get("last_used_at", 0)) < sess_cutoff:
            _DOC_CHECK_SESSIONS.pop(sid, None)
    _rebuild_active_session_source_ids_locked()

    job_cutoff = now - DOC_CHECK_JOB_TTL_SECONDS
    for jid in list(_DOC_CHECK_JOBS.keys()):
        if float(_DOC_CHECK_JOBS[jid].get("created_at", 0)) < job_cutoff:
            _DOC_CHECK_JOBS.pop(jid, None)
    if len(_DOC_CHECK_JOBS) > DOC_CHECK_MAX_JOBS:
        evict_order = sorted(
            _DOC_CHECK_JOBS.items(),
            key=lambda kv: (
                0 if kv[1].get("status") in ("done", "error") else 1,
                float(kv[1].get("created_at", 0)),
            ),
        )
        for jid, _ in evict_order[: len(_DOC_CHECK_JOBS) - DOC_CHECK_MAX_JOBS]:
            _DOC_CHECK_JOBS.pop(jid, None)


def _fetch_learner_consent_version(uid: str, bearer_token: str) -> tuple[bool, int]:
    """Đọc learners/{uid}.consentVersion từ Firestore REST bằng chính ID token của khách (timeout 5s)."""
    if not uid or not bearer_token:
        return False, 0
    url = (
        f"https://firestore.googleapis.com/v1/projects/{FIREBASE_PROJECT_ID}"
        f"/databases/(default)/documents/learners/{urllib.parse.quote(uid, safe='')}"
    )
    req = urllib.request.Request(
        url,
        headers={
            "Accept": "application/json",
            "Authorization": f"Bearer {bearer_token}",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            doc = json.loads(resp.read().decode("utf-8"))
        if not isinstance(doc, dict):
            return False, 0
        fields = doc.get("fields") or {}
        if not isinstance(fields, dict):
            return False, 0
        cv_field = fields.get("consentVersion")
        if not isinstance(cv_field, dict) or not cv_field:
            return True, 1
        raw_v = cv_field.get("integerValue") or cv_field.get("doubleValue") or cv_field.get("stringValue")
        if raw_v is None or str(raw_v).strip() == "":
            return True, 1
        return True, int(float(str(raw_v).strip()))
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            # Chưa có hồ sơ learners/{uid} -> coi như bản 1 (cần đồng ý bản mới)
            return True, 1
        return False, 0
    except Exception:
        return False, 0


def _check_doc_check_ai_availability(now: float) -> tuple[bool, str, float]:
    """Kiểm tra cấu hình sổ Card 04, tệp tạm dừng và hạn mức NLM (Commit 4 mở rộng đầy đủ)."""
    nb_id = (os.environ.get("THUYSTALK_DOCCHECK_NOTEBOOK_ID") or "").strip()
    if not nb_id:
        return False, "ai_off", 0.0
    pause_file = WEB_DIR / "runtime" / "c04_ai_paused.json"
    if pause_file.exists():
        return False, "ai_paused", now + 3600.0
    if _DOC_CHECK_AI_STAGE_RUNNER is None:
        return False, "ai_off", 0.0
    if callable(_DOC_CHECK_AI_QUOTA_CHECKER):
        return _DOC_CHECK_AI_QUOTA_CHECKER(nb_id, now)
    return True, "", 0.0


def _default_doc_check_ai_quota_checker(_nb_id: str, now: float) -> tuple[bool, str, float]:
    return doc_checker_nlm.check_nlm_usage_status(now=now, runtime_dir=WEB_DIR / "runtime")


_DOC_CHECK_AI_QUOTA_CHECKER = _default_doc_check_ai_quota_checker


def _default_doc_check_ai_stage_runner(
    *,
    job_id: str,
    session_id: str,
    actor_type: str,
    actor_key: str,
    identity: dict | None,
    mode: str,
    notes: str,
    upload_items: list[tuple[str, str, bytes]],
    rule_result: dict,
    refund_fn,
) -> dict:
    with _DOC_CHECK_LOCK:
        job = _DOC_CHECK_JOBS.get(job_id) or {}
        reserved_ai_ts = job.get("reserved_follow_ai_ts")

    own_reserved = False
    if reserved_ai_ts is None and (mode != "ai" and notes):
        ok_slot, _err_st, _err_p, new_ts = _reserve_ai_quota_slot(actor_type, actor_key, time.time())
        if not ok_slot:
            return {"aiStatus": "ai_limit", "analysis": "", "aiPausedUntil": time.time() + 1800.0}
        reserved_ai_ts = new_ts
        own_reserved = True

    def _combined_refund():
        refund_fn()
        if reserved_ai_ts is not None:
            _release_ai_quota_slot(actor_type, actor_key, reserved_ai_ts)

    res = doc_checker_nlm.execute_doc_check_ai_stage(
        job_id=job_id,
        session_id=session_id,
        mode=mode,
        notes=notes,
        upload_items=upload_items,
        rule_result=rule_result,
        identity=identity,
        lock=_DOC_CHECK_LOCK,
        jobs_map=_DOC_CHECK_JOBS,
        sessions_map=_DOC_CHECK_SESSIONS,
        in_flight_set=_IN_FLIGHT_SOURCE_IDS,
        rebuild_active_fn=_rebuild_active_session_source_ids_locked,
        refund_fn=_combined_refund,
        base_postprocessor=postprocess_ai_answer,
        runtime_dir=WEB_DIR / "runtime",
    )
    if res.get("aiStatus") != "done" and (own_reserved or reserved_ai_ts is not None):
        _release_ai_quota_slot(actor_type, actor_key, reserved_ai_ts)
    return res


_DOC_CHECK_AI_STAGE_RUNNER = _default_doc_check_ai_stage_runner


def _start_doc_check_cleanup_loop():
    """Dọn thư mục tạm c04_nlm_* lúc khởi động và chạy bước dọn nguồn quá 7 ngày mỗi giờ (R4-08, R5-03)."""
    doc_checker_nlm.cleanup_stale_temp_dirs()

    def _get_active_ids() -> set[str]:
        with _DOC_CHECK_LOCK:
            _prune_doc_check_state_locked(time.time())
            return set(_ACTIVE_SESSION_SOURCE_IDS)

    def _loop():
        while True:
            nb_id = (os.environ.get("THUYSTALK_DOCCHECK_NOTEBOOK_ID") or "").strip()
            if nb_id:
                doc_checker_nlm.run_startup_and_hourly_cleanup(
                    nb_id,
                    get_active_ids_fn=_get_active_ids,
                    runtime_dir=WEB_DIR / "runtime",
                )
            time.sleep(3600)

    t = threading.Thread(target=_loop, daemon=True)
    t.start()


def _determine_doc_check_mode(identity: dict | None, bearer_token: str, now: float) -> dict:
    """Xác định chế độ AI/Máy, modeReason và consentUpdateRequired theo R4-01, R4-04, R4-17."""
    if not identity:
        return {
            "authenticated": False,
            "mode": "machine",
            "modeReason": "guest",
            "consentUpdateRequired": False,
            "aiPausedUntil": 0.0,
        }

    email = str(identity.get("email") or "").lower()
    uid = str(identity.get("uid") or "")
    if email in ADMIN_EMAILS:
        consent_ok = True
        consent_update_required = False
    else:
        fetch_ok, ver = _fetch_learner_consent_version(uid, bearer_token)
        if fetch_ok:
            consent_ok = ver >= CURRENT_PRIVACY_CONSENT_VERSION
            consent_update_required = not consent_ok
        else:
            consent_ok = False
            consent_update_required = False

    if not consent_ok:
        return {
            "authenticated": True,
            "mode": "machine",
            "modeReason": "consent",
            "consentUpdateRequired": consent_update_required,
            "aiPausedUntil": 0.0,
        }

    ai_ok, ai_reason, paused_until = _check_doc_check_ai_availability(now)
    if not ai_ok:
        return {
            "authenticated": True,
            "mode": "machine",
            "modeReason": ai_reason,
            "consentUpdateRequired": False,
            "aiPausedUntil": paused_until,
        }

    site_limit = _get_positive_int_env("THUYSTALK_DOCCHECK_DAILY_LIMIT", 30)
    today_vn = _vn_day_key(now)
    with _DOC_CHECK_LOCK:
        _prune_doc_check_state_locked(now)
        site_used = len(_DOC_CHECK_AI_SITE_DAILY.get(today_vn, []))
    if site_used >= site_limit:
        return {
            "authenticated": True,
            "mode": "machine",
            "modeReason": "ai_limit",
            "consentUpdateRequired": False,
            "aiPausedUntil": _next_vn_midnight_ts(now),
        }

    return {
        "authenticated": True,
        "mode": "ai",
        "modeReason": "",
        "consentUpdateRequired": False,
        "aiPausedUntil": 0.0,
    }


def _get_doc_check_quota_counts(actor_type: str, actor_key: str, now: float) -> tuple[int, int]:
    """Trả về (remaining, limit) cho khách (2/ngày IP) hoặc user (10/ngày uid)."""
    today_vn = _vn_day_key(now)
    if actor_type == "ip":
        limit = _get_positive_int_env("THUYSTALK_DOCCHECK_GUEST_DAILY", 2)
        with _DOC_CHECK_LOCK:
            _prune_doc_check_state_locked(now)
            used = len(_DOC_CHECK_GUEST_DAILY.get(today_vn, {}).get(actor_key, []))
        return max(0, limit - used), limit
    limit = _get_positive_int_env("THUYSTALK_DOCCHECK_USER_DAILY", 10)
    with _DOC_CHECK_LOCK:
        _prune_doc_check_state_locked(now)
        used = len(_DOC_CHECK_USER_DAILY.get(today_vn, {}).get(actor_key, []))
    return max(0, limit - used), limit


def _refund_doc_check_daily_turn(
    actor_type: str,
    actor_key: str,
    day_key: str,
    daily_token_ts: float | None,
    ai_site_token_ts: float | None,
):
    """Hoàn trả lượt ngày (giữ nguyên lượt giờ 15/giờ theo kế hoạch)."""
    with _DOC_CHECK_LOCK:
        if daily_token_ts is not None:
            daily_map = _DOC_CHECK_GUEST_DAILY if actor_type == "ip" else _DOC_CHECK_USER_DAILY
            day_bucket = daily_map.get(day_key, {})
            hits = day_bucket.get(actor_key, [])
            if daily_token_ts in hits:
                hits.remove(daily_token_ts)
        if ai_site_token_ts is not None:
            site_hits = _DOC_CHECK_AI_SITE_DAILY.get(day_key, [])
            if ai_site_token_ts in site_hits:
                site_hits.remove(ai_site_token_ts)


def _execute_doc_check_job_worker(
    job_id: str,
    session_id: str,
    actor_type: str,
    actor_key: str,
    identity: dict | None,
    trade_type: str,
    notes: str,
    decoded_files: list[dict],
    mode: str,
    mode_reason: str,
    day_key: str,
    daily_token_ts: float | None,
    ai_site_token_ts: float | None,
    worker_slot_acquired: bool,
):
    """Luồng nền chạy tiến trình con đọc tệp, đối chiếu quy tắc D-03 và gọi AI (nếu bật)."""
    local_worker_held = worker_slot_acquired
    try:
        extracted_results: list[dict] = []
        if decoded_files:
            with _DOC_CHECK_LOCK:
                job = _DOC_CHECK_JOBS.get(job_id)
                if job:
                    job["status"] = "extracting"
            extracted_results = doc_checker_worker.run_worker_extract(decoded_files, mode=mode)
            if local_worker_held:
                _DOC_CHECK_WORKER_SEMAPHORE.release()
                local_worker_held = False

        now = time.time()
        clean_images_for_upload = []
        new_session_records = []
        for idx, file_item in enumerate(decoded_files):
            raw_bytes = file_item["bytes"]
            res = extracted_results[idx] if idx < len(extracted_results) else {
                "filename": file_item["filename"],
                "ext": Path(file_item["filename"]).suffix.lower(),
                "status": "không đọc được",
                "reason": "tệp hỏng",
                "text": "",
                "tables": [],
                "isScan": False,
                "cleanBytes": b"",
                "cleanExt": "",
            }
            sha = hashlib.sha256(raw_bytes).hexdigest()
            rec = {
                "filename": file_item["filename"],
                "sha256": sha,
                "size": len(raw_bytes),
                "status": res.get("status", "không đọc được"),
                "reason": res.get("reason", ""),
                "text": res.get("text", ""),
                "tables": res.get("tables") or [],
                "isScan": bool(res.get("isScan")),
            }
            new_session_records.append(rec)
            # Chuẩn bị bản tải lên NLM (nếu chế độ AI): giữ bytes gốc PDF/DOCX/TXT/MD/CSV, EXIF-stripped ảnh, .txt cho XLSX
            if mode == "ai" and rec["status"] in ("đọc được", "AI đọc"):
                ext = Path(file_item["filename"]).suffix.lower()
                if ext in (".jpg", ".jpeg", ".png", ".webp"):
                    c_bytes = res.get("cleanBytes") or b""
                    c_ext = res.get("cleanExt") or ext
                    if c_bytes:
                        clean_images_for_upload.append((file_item["filename"], c_ext, c_bytes))
                elif ext == ".xlsx":
                    txt_bytes = (rec["text"] or "").encode("utf-8")
                    if txt_bytes:
                        clean_images_for_upload.append((file_item["filename"], ".txt", txt_bytes))
                else:
                    clean_images_for_upload.append((file_item["filename"], ext, raw_bytes))
            # Thả bytes thô khỏi dict ngay khi không còn cần ở bước extract
            file_item["bytes"] = b""

        with _DOC_CHECK_LOCK:
            sess = _DOC_CHECK_SESSIONS.get(session_id)
            if not sess:
                raise RuntimeError("session_missing")
            sess["files"].extend(new_session_records)
            for rec in new_session_records:
                sess["file_hashes"].add(rec["sha256"])
            sess["total_bytes"] += sum(r["size"] for r in new_session_records)
            sess["file_count"] = len(sess["files"])
            sess["mode"] = mode
            sess["last_used_at"] = now
            all_session_files = list(sess["files"])

        rule_result = doc_checker_rules.evaluate_session_rules(
            all_session_files,
            trade_type=trade_type,
            mode=mode,
        )
        with _DOC_CHECK_LOCK:
            sess = _DOC_CHECK_SESSIONS.get(session_id)
            if sess:
                sess["latest_rule_result"] = rule_result
                sess["last_used_at"] = time.time()
            job = _DOC_CHECK_JOBS.get(job_id)
            if job:
                job["status"] = "rules_done"
                job["ruleResult"] = rule_result
                job["files"] = rule_result.get("files", [])

        # G-C04-R6-05: Chế độ máy, có tệp gửi lên nhưng không đọc được tệp nào (toàn ảnh/scan/lỗi) và không có câu hỏi -> hoàn lượt
        readable_new = sum(1 for r in new_session_records if r["status"] == "đọc được")
        refunded = False
        if mode == "machine" and decoded_files and readable_new == 0 and not notes:
            _refund_doc_check_daily_turn(actor_type, actor_key, day_key, daily_token_ts, ai_site_token_ts)
            refunded = True
            daily_token_ts = None
            ai_site_token_ts = None

        # Xác định có cần chạy bước AI hay không:
        # - Chế độ AI: luôn chạy nếu có tệp mới hoặc câu hỏi
        # - Chế độ máy: CHỈ chạy nếu khách có nhập notes (hỏi từ KB_), không gửi nội dung tệp của họ
        should_run_ai = (mode == "ai") or (mode == "machine" and bool(notes))
        ai_status = mode_reason or ("ai_login" if not identity else "ai_done")
        ai_analysis = ""
        ai_paused_until = 0.0

        if should_run_ai and callable(_DOC_CHECK_AI_STAGE_RUNNER):
            ai_out = _DOC_CHECK_AI_STAGE_RUNNER(
                job_id=job_id,
                session_id=session_id,
                actor_type=actor_type,
                actor_key=actor_key,
                identity=identity,
                mode=mode,
                notes=notes,
                upload_items=clean_images_for_upload,
                rule_result=rule_result,
                refund_fn=lambda: _refund_doc_check_daily_turn(actor_type, actor_key, day_key, daily_token_ts, ai_site_token_ts),
            )
            ai_status = ai_out.get("aiStatus", "done")
            ai_analysis = ai_out.get("analysis", "")
            ai_paused_until = float(ai_out.get("aiPausedUntil") or 0.0)
        elif should_run_ai and not callable(_DOC_CHECK_AI_STAGE_RUNNER):
            ai_status = mode_reason or "ai_off"
        else:
            if not identity:
                ai_status = "ai_login"
            elif mode_reason == "consent":
                ai_status = "ai_consent"
            elif mode_reason in ("ai_paused", "ai_limit", "ai_off"):
                ai_status = mode_reason
            else:
                ai_status = "done"

        rem_after, lim_after = _get_doc_check_quota_counts(actor_type, actor_key, time.time())
        with _DOC_CHECK_LOCK:
            job = _DOC_CHECK_JOBS.get(job_id)
            if job:
                job.update(
                    {
                        "status": "done",
                        "finished_at": time.time(),
                        "aiStatus": ai_status,
                        "analysis": ai_analysis,
                        "aiPausedUntil": ai_paused_until,
                        "disclaimer": DOC_CHECK_DISCLAIMER,
                        "remaining": rem_after,
                        "limit": lim_after,
                        "refunded": refunded,
                    }
                )
    except Exception as exc:
        _refund_doc_check_daily_turn(actor_type, actor_key, day_key, daily_token_ts, ai_site_token_ts)
        print(f"[DOC_CHECK JOB ERROR] job={job_id[:8]} err={type(exc).__name__}", flush=True)
        with _DOC_CHECK_LOCK:
            job = _DOC_CHECK_JOBS.get(job_id)
            if job:
                job.update(
                    {
                        "status": "error",
                        "finished_at": time.time(),
                        "error_code": "doccheck_error",
                        "error": "Quá trình kiểm tra bộ chứng từ gặp gián đoạn. Lượt của bạn đã được hoàn lại.",
                    }
                )
    finally:
        if local_worker_held:
            _DOC_CHECK_WORKER_SEMAPHORE.release()


class ThuysTalkRequestHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(STATIC_DIR), **kwargs)

    def list_directory(self, path):
        self.send_error(404, "Not Found")
        return None

    def end_headers(self):
        origin = (self.headers.get("Origin") or "").strip()
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        super().end_headers()

    def _is_origin_allowed(self) -> bool:
        origin = (self.headers.get("Origin") or "").strip()
        if origin:
            return origin in ALLOWED_ORIGINS
        referer = (self.headers.get("Referer") or "").strip()
        if referer:
            parsed_ref = urllib.parse.urlparse(referer)
            ref_origin = f"{parsed_ref.scheme}://{parsed_ref.netloc}" if parsed_ref.scheme and parsed_ref.netloc else ""
            return ref_origin in ALLOWED_ORIGINS
        return True

    def _verify_firebase_id_token(self):
        """Xác minh Firebase ID Token chung: kiểm tra Bearer, audience, issuer và email_verified."""
        auth_header = (self.headers.get("Authorization") or "").strip()
        if not auth_header.startswith("Bearer "):
            return False, 401, None, "Thiếu token xác thực."
        token = auth_header[7:].strip()
        if not token:
            return False, 401, None, "Token xác thực không được để trống."
        try:
            claims = google_id_token.verify_firebase_token(
                token,
                GOOGLE_AUTH_REQUEST,
                audience=FIREBASE_PROJECT_ID,
            )
        except Exception:
            return False, 401, None, "Phiên đăng nhập không hợp lệ hoặc đã hết hạn."
        if not isinstance(claims, dict):
            return False, 401, None, "Token xác thực không hợp lệ."
        if claims.get("iss") != FIREBASE_ISSUER:
            return False, 401, None, "Token xác thực không hợp lệ."
        if claims.get("email_verified") is not True:
            return False, 403, None, "Tài khoản chưa xác thực email."
        uid = str(claims.get("user_id") or claims.get("sub") or "").strip()
        email = str(claims.get("email") or "").strip().lower()
        if not uid or not email:
            return False, 401, None, "Thông tin xác thực không đầy đủ."
        return True, 200, {"uid": uid, "email": email}, ""

    def _verify_admin_token(self):
        ok, status_code, identity, err_msg = self._verify_firebase_id_token()
        if not ok:
            return False, status_code, err_msg
        if identity["email"] not in ADMIN_EMAILS:
            return False, 403, "Tài khoản không có quyền Quản trị viên."
        return True, 200, identity["email"]

    def _verify_learner_token(self):
        ok, status_code, identity, err_msg = self._verify_firebase_id_token()
        if not ok:
            return False, status_code, err_msg
        return True, 200, identity

    def _read_json_body(self, content_length: int):
        if content_length <= 0:
            return {}
        raw_body = self.rfile.read(content_length).decode("utf-8")
        if not raw_body.strip():
            return {}
        payload = json.loads(raw_body)
        if not isinstance(payload, dict):
            raise ValueError("JSON body phải là một object.")
        return payload

    def do_OPTIONS(self):
        origin = (self.headers.get("Origin") or "").strip()
        if origin and origin not in ALLOWED_ORIGINS:
            self.close_connection = True
            self._send_json(403, {"ok": False, "error": "Origin không được phép."})
            return
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/notebook-status":
            nlm_path = shutil.which("nlm")
            self._send_json(
                200,
                {
                    "ok": True,
                    "service": "ThuysTalk Knowledge Engine API",
                    "nlm_cli_installed": bool(nlm_path),
                    "notebooks": ALLOWED_NOTEBOOK_IDS,
                },
            )
            return

        if parsed.path == "/api/notebook-job":
            if not self._is_origin_allowed():
                self.close_connection = True
                self._send_json(403, {"ok": False, "error": "Origin không được phép."})
                return
            self.handle_notebook_job_status(parsed)
            return

        if parsed.path == "/api/doc-check/quota":
            if not self._is_origin_allowed():
                self.close_connection = True
                self._send_json(403, {"ok": False, "error": "Origin không được phép."})
                return
            self.handle_doc_check_quota()
            return

        if parsed.path == "/api/doc-check/job":
            if not self._is_origin_allowed():
                self.close_connection = True
                self._send_json(403, {"ok": False, "error": "Origin không được phép."})
                return
            self.handle_doc_check_job(parsed)
            return

        raw_path = urllib.parse.unquote(parsed.path)
        if "\x00" in raw_path or "\\" in raw_path:
            self.send_error(404, "Not Found")
            return
        parts = [p for p in raw_path.split("/") if p]
        if any(p.startswith(".") or p in ("..", "_headers") for p in parts):
            self.send_error(404, "Not Found")
            return
        static_root = STATIC_DIR.resolve()
        target = (static_root / "/".join(parts)).resolve() if parts else (static_root / "index.html")
        try:
            target.relative_to(static_root)
        except ValueError:
            self.send_error(404, "Not Found")
            return
        if target.is_dir() or not target.is_file():
            self.send_error(404, "Not Found")
            return

        super().do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        allowed_post_routes = {
            "/api/notebook-query",
            "/api/parse-excel",
            "/api/send-bulk-email",
            "/api/device/send-code",
            "/api/device/verify",
            "/api/doc-check/analyze",
            "/api/doc-check/send",
            "/api/doc-check/end",
            "/api/parse-doc-training",
        }
        if parsed.path not in allowed_post_routes:
            self.close_connection = True
            self._send_json(404, {"ok": False, "error": "Endpoint Not Found"})
            return

        if not self._is_origin_allowed():
            self.close_connection = True
            self._send_json(403, {"ok": False, "error": "Origin không được phép."})
            return

        content_type = (self.headers.get("Content-Type") or "").split(";", 1)[0].strip().lower()
        if parsed.path == "/api/doc-check/end":
            if content_type not in ("application/json", "text/plain"):
                self.close_connection = True
                self._send_json(415, {"ok": False, "error": "Chỉ chấp nhận JSON hoặc text/plain."})
                return
        elif content_type != "application/json":
            self.close_connection = True
            self._send_json(415, {"ok": False, "error": "Chỉ chấp nhận Content-Type: application/json."})
            return

        try:
            content_length = int(self.headers.get("Content-Length", "0") or "0")
        except ValueError:
            self.close_connection = True
            self._send_json(400, {"ok": False, "error": "Header Content-Length không hợp lệ."})
            return

        if parsed.path == "/api/doc-check/end":
            max_body = DOC_CHECK_END_MAX_BODY_BYTES
        elif parsed.path in ("/api/doc-check/analyze", "/api/doc-check/send"):
            max_body = MAX_DOC_CHECK_BODY_BYTES
        else:
            max_body = MAX_POST_BODY_BYTES
        if content_length < 0 or content_length > max_body:
            limit_label = "4 KB" if max_body == DOC_CHECK_END_MAX_BODY_BYTES else f"{max_body // (1024 * 1024)} MB"
            self.close_connection = True
            self._send_json(413, {"ok": False, "error": f"Dữ liệu gửi lên vượt quá giới hạn {limit_label}."})
            return

        learner_identity = None
        doc_preflight = None
        worker_slot_acquired = False
        if parsed.path in ("/api/parse-excel", "/api/send-bulk-email", "/api/parse-doc-training"):
            auth_ok, status_code, auth_msg = self._verify_admin_token()
            if not auth_ok:
                self.close_connection = True
                self._send_json(status_code, {"ok": False, "error": auth_msg})
                return
        elif parsed.path in ("/api/device/send-code", "/api/device/verify", "/api/doc-check/send"):
            auth_ok, status_code, auth_res = self._verify_learner_token()
            if not auth_ok:
                self.close_connection = True
                self._send_json(status_code, {"ok": False, "error": auth_res})
                return
            learner_identity = auth_res
        elif parsed.path == "/api/doc-check/analyze":
            ok_pre, err_st, err_payload, doc_preflight, worker_slot_acquired = self._preflight_doc_check_analyze(content_length)
            if not ok_pre:
                self.close_connection = True
                self._send_json(err_st, err_payload)
                return

        try:
            try:
                payload = self._read_json_body(content_length)
            except Exception as exc:
                self._send_json(400, {"ok": False, "error": f"JSON body không hợp lệ: {exc}"})
                return

            if parsed.path == "/api/notebook-query":
                self.handle_notebook_query(payload)
            elif parsed.path == "/api/parse-excel":
                self.handle_parse_excel(payload)
            elif parsed.path == "/api/send-bulk-email":
                self.handle_send_bulk_email(payload)
            elif parsed.path == "/api/device/send-code":
                self.handle_device_send_code(payload, learner_identity)
            elif parsed.path == "/api/device/verify":
                self.handle_device_verify(payload, learner_identity)
            elif parsed.path == "/api/doc-check/analyze":
                handed_off = self.handle_doc_check_analyze(payload, doc_preflight, worker_slot_acquired)
                if handed_off:
                    worker_slot_acquired = False
            elif parsed.path == "/api/doc-check/send":
                self.handle_doc_check_send(payload, learner_identity)
            elif parsed.path == "/api/doc-check/end":
                self.handle_doc_check_end(payload)
            elif parsed.path == "/api/parse-doc-training":
                self.handle_parse_doc_training(payload)
        finally:
            if worker_slot_acquired:
                _DOC_CHECK_WORKER_SEMAPHORE.release()

    def handle_send_bulk_email(self, payload: dict):
        try:
            doc_title = str(payload.get("docTitle", "")).replace("\r", " ").replace("\n", " ").strip()
            doc_type = str(payload.get("docType", "Bài viết chuyên sâu")).strip()
            content_preview = str(payload.get("content", "")).strip()
            recipients = payload.get("recipients", [])

            if not doc_title:
                doc_title = "Tài liệu chuyên môn ThuysTalk"

            if not recipients or not isinstance(recipients, list):
                self._send_json(400, {"ok": False, "error": "Danh sách người nhận không hợp lệ hoặc đang trống."})
                return

            smtp_cfg = _get_smtp_config()
            if not smtp_cfg["app_password"]:
                print("[SMTP TAT] Bo qua gui email hang loat vi chua cau hinh THUYSTALK_SMTP_APP_PASSWORD trong .env.", flush=True)
                self._send_json(503, {
                    "ok": False,
                    "emailDisabled": True,
                    "error": "Tính năng gửi email hàng loạt đang tắt (chưa cấu hình THUYSTALK_SMTP_APP_PASSWORD trong .env)."
                })
                return

            sent_count = 0
            failed_emails = []

            # Prepare text attachment
            doc_text = f"THUYSTALK - BÀI VIẾT & TÀI LIỆU CHUYÊN MÔN XUẤT NHẬP KHẨU\n"
            doc_text += f"Tài liệu: {doc_title}\n"
            doc_text += f"Chuyên mục: {doc_type}\n"
            doc_text += f"Thời gian gửi: {datetime.datetime.now().strftime('%d/%m/%Y %H:%M:%S')}\n"
            doc_text += f"--------------------------------------------------\n\n"
            doc_text += f"Tiêu đề: {doc_title}\n"
            doc_text += f"Chuyên mục: {doc_type}\n\n"
            if content_preview:
                doc_text += f"Nội dung chi tiết:\n{content_preview}\n\n"
            doc_text += f"Chia sẻ bởi: Nguyễn Thị Ngọc Thúy (Sáng lập ThuysTalk / Giám đốc Eureka Logistics)\n"
            doc_text += f"Hotline tư vấn chuyên sâu / Zalo: 0767.648.862\n"

            safe_fname = "ThuysTalk_" + "".join(c for c in doc_title if c.isalnum() or c in (" ", "_", "-")).rstrip()[:40].replace(" ", "_") + ".txt"
            clean_preview = content_preview[:1200] + ("..." if len(content_preview) > 1200 else "")

            safe_doc_title = html.escape(doc_title, quote=True)
            safe_doc_type = html.escape(doc_type, quote=True)
            safe_fname_html = html.escape(safe_fname, quote=True)
            safe_preview_html = html.escape(clean_preview, quote=True).replace("\n", "<br>")

            # Open single SSL connection to Gmail SMTP for efficiency
            server, sender_email = _open_smtp_connection(timeout=25)

            for rec in recipients:
                if not isinstance(rec, dict):
                    continue
                rec_email = str(rec.get("email", "")).strip().lower()
                rec_name = str(rec.get("name", "")).strip() or "Học viên / Đối tác"

                if not rec_email or "@" not in rec_email or "\r" in rec_email or "\n" in rec_email:
                    continue

                safe_rec_name = html.escape(rec_name, quote=True)

                try:
                    msg = MIMEMultipart("alternative")
                    msg["From"] = f"ThuysTalk Official <{sender_email}>"
                    msg["To"] = rec_email
                    msg["Subject"] = f"[ThuysTalk] Tài Liệu Mới: {doc_title}"

                    html_content = f"""<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; line-height: 1.6; color: #1E293B; background: #F8FAFC; margin: 0; padding: 20px; }}
    .container {{ max-width: 600px; margin: 0 auto; background: #FFFFFF; border-radius: 12px; overflow: hidden; border: 1px solid #E2E8F0; box-shadow: 0 4px 12px rgba(0,0,0,0.06); }}
    .header {{ background: linear-gradient(135deg, #065F46 0%, #047857 100%); color: #FFFFFF; padding: 28px 24px; text-align: center; }}
    .header h1 {{ margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.5px; color: #FFFFFF; }}
    .header p {{ margin: 6px 0 0; font-size: 14px; opacity: 0.95; color: #E6F4EA; }}
    .body-wrap {{ padding: 28px 24px; }}
    .doc-card {{ background: #F0FDF4; border-left: 4px solid #059669; padding: 16px; border-radius: 6px; margin: 20px 0; }}
    .doc-title {{ font-size: 16px; font-weight: 800; color: #065F46; margin: 0 0 6px; }}
    .doc-type {{ font-size: 12px; font-weight: 700; color: #D97706; text-transform: uppercase; margin: 0; }}
    .footer {{ background: #F1F5F9; padding: 20px 24px; text-align: center; font-size: 12px; color: #64748B; border-top: 1px solid #E2E8F0; }}
    .btn {{ display: inline-block; background: #047857; color: #FFFFFF !important; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: 700; font-size: 14px; margin-top: 14px; }}
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>ThuysTalk | Pháp Lý & Xuất Nhập Khẩu Thực Tế</h1>
      <p>Chia sẻ từ Nguyễn Thị Ngọc Thúy · Sáng lập ThuysTalk & Giám đốc Eureka Logistics</p>
    </div>
    <div class="body-wrap">
      <p>Kính gửi <strong>{safe_rec_name}</strong>,</p>
      <p>ThuysTalk xin gửi tới Anh/Chị toàn văn tài liệu / bài viết chuyên sâu mới nhất được cập nhật trên nền tảng <strong>ThuysTalk</strong>:</p>
      
      <div class="doc-card">
        <p class="doc-type">{safe_doc_type}</p>
        <h3 class="doc-title">{safe_doc_title}</h3>
        <p style="margin: 8px 0 0; font-size: 13px; color: #334155;">Toàn bộ biểu mẫu và công văn trích dẫn đã được đính kèm ở tệp <strong>{safe_fname_html}</strong> bên dưới.</p>
      </div>

      <div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:8px; padding:16px; font-size:13px; color:#334155; margin:16px 0; line-height:1.6;">
        <strong style="color:#065F46; display:block; margin-bottom:6px;">Tóm lược nội dung chính:</strong>
        {safe_preview_html}
      </div>

      <p style="margin-top: 24px;">Nếu Anh/Chị có bất kỳ vướng mắc nghiệp vụ hải quan hoặc cần tư vấn trực tiếp cho lô hàng của doanh nghiệp mình, hãy kết nối cùng Thúy qua Zalo:</p>
      <div style="text-align: center; margin: 20px 0;">
        <a href="https://zalo.me/84767648862" class="btn" target="_blank" style="background:#047857; color:#FFFFFF; padding:12px 24px; text-decoration:none; border-radius:8px; font-weight:bold; display:inline-block;">Nhắn Zalo Với Thúy (0767.648.862)</a>
      </div>
    </div>
    <div class="footer">
      <p style="margin: 0 0 6px;"><strong>ThuysTalk</strong> · Nền tảng Đào tạo E-Learning & Tra cứu Pháp lý XNK</p>
      <p style="margin: 0;">Hotline / Zalo: 0767.648.862 · Website: ThuysTalk</p>
    </div>
  </div>
</body>
</html>"""
                    msg.attach(MIMEText(html_content, "html", "utf-8"))

                    part = MIMEBase("application", "octet-stream")
                    part.set_payload(doc_text.encode("utf-8"))
                    encoders.encode_base64(part)
                    part.add_header("Content-Disposition", f'attachment; filename="{safe_fname}"')
                    msg.attach(part)

                    server.send_message(msg)
                    sent_count += 1
                    print(f"[BULK SMTP] Đã gửi tới {rec_email} ({sent_count}/{len(recipients)})")
                except Exception as send_err:
                    print(f"[BULK SMTP ERROR] Thất bại khi gửi tới {rec_email}: {send_err}")
                    failed_emails.append(rec_email)

            try:
                server.quit()
            except Exception:
                pass

            self._send_json(200, {
                "ok": True,
                "sentCount": sent_count,
                "total": len(recipients),
                "failed": failed_emails,
                "message": f"Đã gửi thành công {sent_count}/{len(recipients)} email."
            })
        except Exception as exc:
            self._send_json(500, {"ok": False, "error": f"Lỗi xử lý gửi email hàng loạt: {exc}"})

    def handle_parse_excel(self, payload: dict):
        try:
            filename = str(payload.get("filename", "")).lower()
            b64_data = str(payload.get("data_base64", ""))
            file_bytes = base64.b64decode(b64_data)

            rows = []
            if filename.endswith(".csv") or filename.endswith(".txt"):
                text = file_bytes.decode("utf-8-sig", errors="replace")
                reader = csv.reader(io.StringIO(text))
                rows = list(reader)
            else:
                import openpyxl
                wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True)
                ws = wb.active
                for r in ws.iter_rows(values_only=True):
                    rows.append(["" if cell is None else str(cell) for cell in r])

            questions = parse_minitest_rows(rows)
            self._send_json(200, {"ok": True, "count": len(questions), "questions": questions})
        except Exception as exc:
            self._send_json(400, {"ok": False, "error": f"Lỗi đọc file Excel/CSV: {exc}"})

    def _resolve_ai_caller_identity(self):
        """Lấy định danh tính quota AI: ưu tiên uid từ ID token hợp lệ, không tin uid body; nếu chưa đăng nhập lấy IP."""
        auth_header = (self.headers.get("Authorization") or "").strip()
        if auth_header.startswith("Bearer "):
            ok, _status, identity, _msg = self._verify_firebase_id_token()
            if ok and identity and identity.get("uid"):
                return "user", identity["uid"]
        cf_ip = (self.headers.get("CF-Connecting-IP") or "").split(",", 1)[0].strip()
        client_ip = cf_ip or (self.client_address[0] if getattr(self, "client_address", None) else "") or "127.0.0.1"
        return "ip", str(client_ip)[:64]

    def handle_notebook_job_status(self, parsed):
        params = urllib.parse.parse_qs(parsed.query)
        job_id = (params.get("id") or [""])[0].strip()
        if not job_id or len(job_id) > 64:
            self._send_json(400, {"ok": False, "error": "Mã phiên tra cứu không hợp lệ."})
            return

        now = time.time()
        with _AI_LOCK:
            _prune_ai_state(now)
            job = _AI_JOBS.get(job_id)
            if not job:
                self._send_json(404, {"ok": False, "error": "Phiên tra cứu không tồn tại hoặc đã hết hạn."})
                return
            snapshot = {
                "ok": job.get("status") != "error",
                "job_id": job_id,
                "status": job.get("status", "queued"),
                "branch_name": job.get("branch_name", ""),
                "query": job.get("query", ""),
                "cached": bool(job.get("cached", False)),
            }
            if job.get("status") == "done":
                snapshot["answer"] = job.get("answer", "")
                snapshot["sources"] = list(job.get("sources") or [])
            elif job.get("status") == "error":
                snapshot["error"] = job.get("error", "Đã xảy ra lỗi khi tra cứu.")
                snapshot["error_code"] = job.get("error_code", "ai_error")
                if job.get("paused_until"):
                    snapshot["paused_until"] = job["paused_until"]
                if job.get("reset_time_str"):
                    snapshot["reset_time_str"] = job["reset_time_str"]

        self._send_json(200, snapshot)

    def handle_notebook_query(self, payload: dict):
        try:
            notebook_id = str(payload.get("notebook_id", "")).strip()
            query = str(payload.get("query", "")).strip()

            if notebook_id not in ALLOWED_NOTEBOOK_IDS:
                notebook_id = "c3b76775-2095-4866-b634-139c71e0df40"

            if not query or len(query) > 600:
                self._send_json(400, {"ok": False, "error": "Câu hỏi không hợp lệ hoặc quá dài."})
                return

            branch_name = ALLOWED_NOTEBOOK_IDS.get(notebook_id, "Kho Tri Thức Pháp Lý ThuysTalk")
            norm_query = _normalize_ai_query(query)
            now = time.time()

            with _AI_LOCK:
                _prune_ai_state(now)
                cached = _AI_RESPONSE_CACHE.get((notebook_id, norm_query))
                if cached and (now - float(cached.get("cached_at", 0))) <= AI_CACHE_TTL_SECONDS:
                    job_id = uuid.uuid4().hex
                    cached_sources = list(cached.get("sources") or [])
                    _AI_JOBS[job_id] = {
                        "job_id": job_id,
                        "status": "done",
                        "created_at": now,
                        "finished_at": now,
                        "branch_name": cached.get("branch_name", branch_name),
                        "query": query,
                        "answer": cached.get("answer", ""),
                        "sources": cached_sources,
                        "cached": True,
                    }
                    _prune_ai_state(now)
                    self._send_json(
                        200,
                        {
                            "ok": True,
                            "job_id": job_id,
                            "status": "done",
                            "cached": True,
                            "branch_name": cached.get("branch_name", branch_name),
                            "query": query,
                            "answer": cached.get("answer", ""),
                            "sources": cached_sources,
                        },
                    )
                    return

            actor_type, actor_key = self._resolve_ai_caller_identity()
            allowed, err_status, err_payload, reserved_ts = _reserve_ai_quota_slot(actor_type, actor_key, now)
            if not allowed:
                self._send_json(err_status, err_payload)
                return

            job_id = uuid.uuid4().hex
            with _AI_LOCK:
                _AI_JOBS[job_id] = {
                    "job_id": job_id,
                    "status": "queued",
                    "created_at": now,
                    "branch_name": branch_name,
                    "query": query,
                    "cached": False,
                }
                _prune_ai_state(now)

            worker = threading.Thread(
                target=_execute_notebook_job_worker,
                args=(job_id, notebook_id, query, norm_query, actor_type, actor_key, reserved_ts),
                daemon=True,
            )
            worker.start()

            self._send_json(
                200,
                {
                    "ok": True,
                    "job_id": job_id,
                    "status": "queued",
                    "branch_name": branch_name,
                    "query": query,
                },
            )
        except Exception as exc:
            self._send_json(500, {"ok": False, "error": f"Lỗi khởi tạo phiên tra cứu: {type(exc).__name__}"})

    def handle_device_send_code(self, payload: dict, identity: dict):
        uid = identity["uid"]
        email = identity["email"]
        device_id = str(payload.get("deviceId") or "").strip()
        if not DEVICE_ID_RE.match(device_id):
            self._send_json(400, {"ok": False, "error": "Mã thiết bị không hợp lệ."})
            return

        smtp_cfg = _get_smtp_config()
        if not smtp_cfg["app_password"]:
            self._send_json(
                503,
                {
                    "ok": False,
                    "emailDisabled": True,
                    "error": "Chưa gửi được mã xác nhận lúc này. Bạn có thể đăng nhập bằng Google hoặc thử lại sau.",
                },
            )
            return

        now = time.time()
        per_user_limit = _get_positive_int_env("THUYSTALK_DEVICE_CODES_PER_USER_HOURLY", 3)
        global_limit = _get_positive_int_env("THUYSTALK_DEVICE_CODES_GLOBAL_HOURLY", 30)

        with _DEVICE_LOCK:
            _prune_device_state(now)
            user_recent = _DEVICE_USER_SENDS.setdefault(uid, [])
            if len(_DEVICE_GLOBAL_SENDS) >= global_limit or len(user_recent) >= per_user_limit:
                if not user_recent:
                    _DEVICE_USER_SENDS.pop(uid, None)
                self._send_json(
                    429,
                    {
                        "ok": False,
                        "rateLimited": True,
                        "error": "Bạn đã yêu cầu gửi mã quá số lần quy định trong 1 giờ. Vui lòng chờ rồi thử lại sau.",
                    },
                )
                return
            reserved_ts = now
            _DEVICE_GLOBAL_SENDS.append(reserved_ts)
            user_recent.append(reserved_ts)

        code = f"{secrets.randbelow(1000000):06d}"
        secret = _get_device_code_secret()
        challenge_digest = _compute_device_hmac(secret, f"{uid}:{device_id}:{code}")
        body_text = (
            f"Mã xác nhận đăng nhập ThuysTalk: {code}. "
            "Mã hết hạn sau 10 phút. Nếu không phải bạn, hãy đổi mật khẩu."
        )

        try:
            server, sender_email = _open_smtp_connection(timeout=15)
            msg = MIMEMultipart("alternative")
            msg["From"] = f"ThuysTalk <{sender_email}>"
            msg["To"] = email
            msg["Subject"] = "[ThuysTalk] Mã xác nhận đăng nhập thiết bị mới"
            msg.attach(MIMEText(body_text, "plain", "utf-8"))
            html_body = (
                "<div style=\"font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;"
                "border:1px solid #e2e8f0;border-radius:12px;color:#0f172a;\">"
                "<h2 style=\"color:#065f46;margin:0 0 12px;\">ThuysTalk — Xác nhận thiết bị mới</h2>"
                f"<p style=\"font-size:15px;line-height:1.6;\">{html.escape(body_text)}</p>"
                "</div>"
            )
            msg.attach(MIMEText(html_body, "html", "utf-8"))
            server.send_message(msg)
            try:
                server.quit()
            except Exception:
                pass
        except Exception as exc:
            with _DEVICE_LOCK:
                if reserved_ts in _DEVICE_GLOBAL_SENDS:
                    _DEVICE_GLOBAL_SENDS.remove(reserved_ts)
                user_sends = _DEVICE_USER_SENDS.get(uid)
                if user_sends and reserved_ts in user_sends:
                    user_sends.remove(reserved_ts)
                    if not user_sends:
                        _DEVICE_USER_SENDS.pop(uid, None)
            print(f"[DEVICE CODE ERROR] Khong the gui email ma xac nhan ({type(exc).__name__})", flush=True)
            self._send_json(
                503,
                {
                    "ok": False,
                    "error": "Chưa gửi được mã xác nhận lúc này. Bạn có thể đăng nhập bằng Google hoặc thử lại sau.",
                },
            )
            return

        sent_at = time.time()
        with _DEVICE_LOCK:
            _prune_device_state(sent_at)
            _DEVICE_CHALLENGES[(uid, device_id)] = {
                "digest": challenge_digest,
                "expires_at": sent_at + DEVICE_CODE_TTL_SECONDS,
                "attempts": 0,
            }

        print(f"[DEVICE CODE] Sent challenge for uid_prefix={uid[:8]}", flush=True)
        self._send_json(200, {"ok": True, "expiresInSeconds": DEVICE_CODE_TTL_SECONDS})

    def handle_device_verify(self, payload: dict, identity: dict):
        uid = identity["uid"]
        device_id = str(payload.get("deviceId") or "").strip()
        code = str(payload.get("code") or "").strip()
        if not DEVICE_ID_RE.match(device_id) or not code or len(code) > 16:
            self._send_json(400, {"ok": False, "error": "Thông tin xác nhận thiết bị không hợp lệ."})
            return

        now = time.time()
        secret = _get_device_code_secret()
        candidate_digest = _compute_device_hmac(secret, f"{uid}:{device_id}:{code}")

        with _DEVICE_LOCK:
            entry = _DEVICE_CHALLENGES.get((uid, device_id))
            if not entry or now > float(entry.get("expires_at", 0)):
                _DEVICE_CHALLENGES.pop((uid, device_id), None)
                self._send_json(
                    400,
                    {
                        "ok": False,
                        "requireNewCode": True,
                        "error": "Mã xác nhận không tồn tại hoặc đã hết hạn. Vui lòng yêu cầu mã mới.",
                    },
                )
                return

            entry["attempts"] = int(entry.get("attempts", 0)) + 1
            if hmac.compare_digest(candidate_digest, str(entry.get("digest", ""))):
                _DEVICE_CHALLENGES.pop((uid, device_id), None)
                issued_at = str(int(now))
                trust = _compute_device_hmac(secret, f"{uid}:{device_id}:{issued_at}")
                self._send_json(200, {"ok": True, "trust": trust, "issuedAt": issued_at})
                return

            attempts = entry["attempts"]
            if attempts >= DEVICE_CODE_MAX_ATTEMPTS:
                _DEVICE_CHALLENGES.pop((uid, device_id), None)
                self._send_json(
                    429,
                    {
                        "ok": False,
                        "requireNewCode": True,
                        "error": "Bạn đã nhập sai 5 lần. Mã đã bị vô hiệu hóa, vui lòng xin mã mới.",
                    },
                )
                return

            remaining = DEVICE_CODE_MAX_ATTEMPTS - attempts
            self._send_json(
                400,
                {
                    "ok": False,
                    "attemptsRemaining": remaining,
                    "error": f"Mã xác nhận chưa chính xác. Bạn còn {remaining} lần thử.",
                },
            )

    def handle_parse_doc_training(self, payload: dict):
        """Phân tích tệp tài liệu huấn luyện AI kiểm tra chứng từ do Admin tải lên."""
        try:
            raw_name = _sanitize_doc_filename(payload.get("filename"), fallback="rule.txt")
            ext = Path(raw_name).suffix.lower()
            if ext not in DOC_TRAINING_ALLOWED_EXTENSIONS:
                self._send_json(400, {
                    "ok": False,
                    "error": "Định dạng tài liệu huấn luyện không hỗ trợ. Chỉ nhận .txt, .md, .csv, .xlsx, .docx, .pdf.",
                })
                return
            raw_bytes = _decode_uploaded_base64(payload.get("contentBase64"), max_bytes=4 * 1024 * 1024)
            extracted = _extract_document_payload(raw_name, raw_bytes)
            content = extracted["text"].strip()
            if not content:
                self._send_json(400, {
                    "ok": False,
                    "error": "Không trích xuất được nội dung chữ từ tài liệu này (nếu là PDF scan hãy chuyển sang DOCX/TXT hoặc gõ tóm tắt vào ô quy tắc).",
                })
                return
            self._send_json(200, {
                "ok": True,
                "title": Path(raw_name).stem[:120],
                "filename": raw_name,
                "content": content[:8000],
                "chars": len(content),
            })
        except ValueError as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})
        except Exception as exc:
            self._send_json(500, {"ok": False, "error": f"Lỗi đọc tài liệu huấn luyện: {exc}"})

    def handle_doc_check(self, payload: dict):
        """Nhận bộ chứng từ khách hàng, kiểm tra đồng nhất bằng AI và gửi bảo mật về thuystalk.official@gmail.com."""
        client_ip = (self.client_address[0] if self.client_address else "unknown") or "unknown"
        now = time.time()
        with _DOC_CHECK_LOCK:
            cutoff = now - 3600.0
            for ip_key in list(_DOC_CHECK_IP_HITS.keys()):
                kept = [ts for ts in _DOC_CHECK_IP_HITS[ip_key] if ts >= cutoff]
                if kept:
                    _DOC_CHECK_IP_HITS[ip_key] = kept
                else:
                    del _DOC_CHECK_IP_HITS[ip_key]
            recent_hits = _DOC_CHECK_IP_HITS.get(client_ip, [])
            if len(recent_hits) >= DOC_CHECK_IP_HOURLY_LIMIT:
                self._send_json(429, {
                    "ok": False,
                    "error": "Bạn đã gửi quá nhiều yêu cầu kiểm tra trong 1 giờ. Vui lòng thử lại sau hoặc liên hệ trực tiếp Thúy 0767.648.862.",
                })
                return

        name = str(payload.get("name") or "").strip()
        phone = str(payload.get("phone") or "").strip()
        email_addr = str(payload.get("email") or "").strip()
        trade_type = str(payload.get("tradeType") or "Xuất nhập khẩu").strip()[:100]
        notes = str(payload.get("notes") or "").strip()[:2500]
        files_in = payload.get("files")

        if len(name) < 2 or len(phone) < 7:
            self._send_json(400, {"ok": False, "error": "Vui lòng nhập đầy đủ Họ tên và Số điện thoại / Zalo để nhận hỗ trợ."})
            return
        if not isinstance(files_in, list) or not files_in:
            self._send_json(400, {"ok": False, "error": "Vui lòng đính kèm ít nhất 1 tệp chứng từ (PDF, DOCX, XLSX hoặc ảnh JPG/PNG)."})
            return
        if len(files_in) > DOC_CHECK_MAX_FILES:
            self._send_json(400, {"ok": False, "error": f"Tối đa {DOC_CHECK_MAX_FILES} tệp cho mỗi lượt kiểm tra."})
            return

        decoded_files = []
        total_decoded_bytes = 0
        for idx, f_item in enumerate(files_in, start=1):
            if not isinstance(f_item, dict):
                self._send_json(400, {"ok": False, "error": f"Dữ liệu tệp thứ {idx} không hợp lệ."})
                return
            fname = _sanitize_doc_filename(f_item.get("filename"), fallback=f"chung-tu-{idx}.bin")
            ext = Path(fname).suffix.lower()
            if ext not in DOC_CHECK_ALLOWED_EXTENSIONS:
                self._send_json(400, {
                    "ok": False,
                    "error": f"Tệp '{fname}' có định dạng không được hỗ trợ. Chỉ nhận PDF, DOCX, XLSX/XLS, CSV, TXT, JPG, PNG, WEBP.",
                })
                return
            try:
                raw_bytes = _decode_uploaded_base64(f_item.get("contentBase64"), max_bytes=DOC_CHECK_MAX_SINGLE_FILE_BYTES)
            except ValueError as exc:
                self._send_json(400, {"ok": False, "error": f"Tệp '{fname}': {exc}"})
                return
            total_decoded_bytes += len(raw_bytes)
            if total_decoded_bytes > DOC_CHECK_MAX_TOTAL_FILE_BYTES:
                self._send_json(413, {"ok": False, "error": "Tổng dung lượng bộ chứng từ vượt quá giới hạn 14 MB."})
                return
            decoded_files.append({"filename": fname, "bytes": raw_bytes})

        with _DOC_CHECK_LOCK:
            _DOC_CHECK_IP_HITS.setdefault(client_ip, []).append(now)

        customer_meta = {
            "name": name[:120],
            "phone": phone[:40],
            "email": email_addr[:160],
            "tradeType": trade_type,
            "notes": notes,
        }
        extracted_docs = [_extract_document_payload(f["filename"], f["bytes"]) for f in decoded_files]
        training_rules = _fetch_doc_checker_training_rules()
        ai_analysis, engine_used = _evaluate_dossier_with_gemini(customer_meta, extracted_docs, training_rules)
        mail_ok, mail_err = _send_confidential_dossier_email(customer_meta, decoded_files, ai_analysis)

        self._send_json(200, {
            "ok": True,
            "engine": engine_used,
            "analysis": ai_analysis,
            "fileNames": [f["filename"] for f in decoded_files],
            "confidentialEmailSent": mail_ok,
            "confidentialEmailError": "" if mail_ok else mail_err,
            "disclaimer": DOC_CHECK_DISCLAIMER,
        })

    def _get_client_ip(self) -> str:
        cf_ip = (self.headers.get("CF-Connecting-IP") or "").split(",", 1)[0].strip()
        client_ip = cf_ip or (self.client_address[0] if getattr(self, "client_address", None) else "") or "127.0.0.1"
        return str(client_ip)[:64]

    def _preflight_doc_check_analyze(self, content_length: int):
        """Kiểm tra token, lượt giờ/ngày khách và Semaphore(2) từ header trước khi đọc body lớn."""
        raw_auth = (self.headers.get("Authorization") or "").strip()
        identity = None
        bearer_token = ""
        if raw_auth:
            ok_tok, st_code, ident, err_msg = self._verify_firebase_id_token()
            if not ok_tok:
                return False, st_code, {"ok": False, "error": err_msg}, None, False
            identity = ident
            bearer_token = raw_auth[7:].strip()

        client_ip = self._get_client_ip()
        actor_type = "user" if identity else "ip"
        actor_key = identity["uid"] if identity else client_ip
        now = time.time()

        with _DOC_CHECK_LOCK:
            _prune_doc_check_state_locked(now)
            hourly_hits = _DOC_CHECK_HOURLY_HITS.get((actor_type, actor_key), [])
            if len(hourly_hits) >= DOC_CHECK_IP_HOURLY_LIMIT:
                return (
                    False,
                    429,
                    {
                        "ok": False,
                        "error_code": "doccheck_hourly_limit",
                        "error": "Bạn đã gửi quá nhiều lần trong 1 giờ. Vui lòng thử lại sau ít phút.",
                    },
                    None,
                    False,
                )
            if actor_type == "ip":
                guest_limit = _get_positive_int_env("THUYSTALK_DOCCHECK_GUEST_DAILY", 2)
                today_vn = _vn_day_key(now)
                used_guest = len(_DOC_CHECK_GUEST_DAILY.get(today_vn, {}).get(actor_key, []))
                if used_guest >= guest_limit:
                    return (
                        False,
                        429,
                        {
                            "ok": False,
                            "error_code": "doccheck_login_required",
                            "loginRequired": True,
                            "remaining": 0,
                            "limit": guest_limit,
                            "error": "Bạn đã dùng hết 2 lượt. Đăng nhập để hỏi tiếp và để AI đọc cả ảnh, bản scan.",
                        },
                        None,
                        False,
                    )

        worker_slot_acquired = False
        if content_length > 4096:
            if not _DOC_CHECK_WORKER_SEMAPHORE.acquire(blocking=False):
                return (
                    False,
                    429,
                    {
                        "ok": False,
                        "error_code": "doccheck_busy",
                        "error": "Hệ thống đang bận, bạn thử lại sau ít phút.",
                    },
                    None,
                    False,
                )
            worker_slot_acquired = True

        preflight = {
            "identity": identity,
            "bearer_token": bearer_token,
            "actor_type": actor_type,
            "actor_key": actor_key,
            "now": now,
        }
        return True, 200, None, preflight, worker_slot_acquired

    def handle_doc_check_quota(self):
        """GET /api/doc-check/quota: trả về remaining, limit, authenticated, mode, modeReason, consentUpdateRequired, aiPausedUntil."""
        raw_auth = (self.headers.get("Authorization") or "").strip()
        identity = None
        bearer_token = ""
        if raw_auth:
            ok_tok, st_code, ident, err_msg = self._verify_firebase_id_token()
            if not ok_tok:
                self._send_json(st_code, {"ok": False, "error": err_msg})
                return
            identity = ident
            bearer_token = raw_auth[7:].strip()

        actor_type = "user" if identity else "ip"
        actor_key = identity["uid"] if identity else self._get_client_ip()
        now = time.time()
        mode_info = _determine_doc_check_mode(identity, bearer_token, now)
        remaining, limit = _get_doc_check_quota_counts(actor_type, actor_key, now)
        self._send_json(
            200,
            {
                "ok": True,
                "remaining": remaining,
                "limit": limit,
                "authenticated": mode_info["authenticated"],
                "mode": mode_info["mode"],
                "modeReason": mode_info["modeReason"],
                "consentUpdateRequired": mode_info["consentUpdateRequired"],
                "aiPausedUntil": mode_info["aiPausedUntil"],
            },
        )

    def handle_doc_check_job(self, parsed):
        """GET /api/doc-check/job?id=: trả trạng thái, kết quả máy (từ rules_done) và nhận xét AI; không lộ prompt/ID nguồn."""
        params = urllib.parse.parse_qs(parsed.query)
        job_id = (params.get("id") or [""])[0].strip()
        if not job_id or len(job_id) > 64:
            self._send_json(400, {"ok": False, "error": "Mã job kiểm tra không hợp lệ."})
            return

        now = time.time()
        with _DOC_CHECK_LOCK:
            _prune_doc_check_state_locked(now)
            job = _DOC_CHECK_JOBS.get(job_id)
            if not job:
                self._send_json(404, {"ok": False, "error": "Phiên kiểm tra không tồn tại hoặc đã hết hạn."})
                return
            snapshot = {
                "ok": job.get("status") != "error",
                "jobId": job_id,
                "status": job.get("status", "queued"),
                "mode": job.get("mode", "machine"),
                "modeReason": job.get("modeReason", ""),
                "uploadDone": int(job.get("uploadDone", 0)),
                "uploadTotal": int(job.get("uploadTotal", 0)),
            }
            if job.get("ruleResult") is not None:
                snapshot["ruleResult"] = job["ruleResult"]
                snapshot["files"] = job.get("files", [])
            if job.get("status") == "done":
                snapshot["aiStatus"] = job.get("aiStatus", "done")
                snapshot["analysis"] = job.get("analysis", "")
                snapshot["aiPausedUntil"] = job.get("aiPausedUntil", 0.0)
                snapshot["disclaimer"] = job.get("disclaimer", DOC_CHECK_DISCLAIMER)
                snapshot["remaining"] = job.get("remaining")
                snapshot["limit"] = job.get("limit")
                snapshot["refunded"] = bool(job.get("refunded", False))
            elif job.get("status") == "error":
                snapshot["error"] = job.get("error", "Đã xảy ra lỗi khi kiểm tra bộ chứng từ.")
                snapshot["error_code"] = job.get("error_code", "doccheck_error")
        self._send_json(200, snapshot)

    def handle_doc_check_end(self, payload: dict):
        """POST /api/doc-check/end: kết thúc phiên trong RAM (nhận cả JSON và text/plain của sendBeacon)."""
        sess_id = str(payload.get("session") or "").strip()
        if sess_id and len(sess_id) <= 128:
            with _DOC_CHECK_LOCK:
                _DOC_CHECK_SESSIONS.pop(sess_id, None)
                _rebuild_active_session_source_ids_locked()
        self._send_json(200, {"ok": True})

    def handle_doc_check_analyze(self, payload: dict, preflight: dict, worker_slot_acquired: bool) -> bool:
        """
        POST /api/doc-check/analyze:
        Nhận session (tùy chọn), tradeType, notes (<= 500 ký tự), files[{name, contentBase64}] (0-8 tệp).
        Trả True nếu đã bàn giao worker_slot cho luồng nền.
        """
        identity = preflight["identity"]
        bearer_token = preflight["bearer_token"]
        actor_type = preflight["actor_type"]
        actor_key = preflight["actor_key"]
        now = preflight["now"]

        sess_in = str(payload.get("session") or "").strip()
        trade_type = str(payload.get("tradeType") or "Xuất nhập khẩu").strip()[:100]
        notes = str(payload.get("notes") or "").strip()
        files_in = payload.get("files")
        if files_in is None:
            files_in = []

        if len(notes) > 500:
            self._send_json(400, {"ok": False, "error": "Câu hỏi / ghi chú không vượt quá 500 ký tự."})
            return False
        if not isinstance(files_in, list):
            self._send_json(400, {"ok": False, "error": "Danh sách tệp không hợp lệ."})
            return False
        if not files_in and not notes:
            self._send_json(400, {"ok": False, "error": "Vui lòng đính kèm ít nhất 1 tệp hoặc nhập câu hỏi."})
            return False
        if len(files_in) > DOC_CHECK_MAX_FILES:
            self._send_json(400, {"ok": False, "error": f"Tối đa {DOC_CHECK_MAX_FILES} tệp cho mỗi lần gửi."})
            return False

        # Nếu có tệp mà chưa giữ Semaphore(2) ở bước header (do payload <= 4096 bytes), giữ ngay tại đây
        need_local_slot = bool(files_in) and not worker_slot_acquired
        if need_local_slot:
            if not _DOC_CHECK_WORKER_SEMAPHORE.acquire(blocking=False):
                self._send_json(
                    429,
                    {"ok": False, "error_code": "doccheck_busy", "error": "Hệ thống đang bận, bạn thử lại sau ít phút."},
                )
                return False
            worker_slot_acquired = True

        decoded_files = []
        total_decoded_bytes = 0
        try:
            for idx, f_item in enumerate(files_in, start=1):
                if not isinstance(f_item, dict):
                    self._send_json(400, {"ok": False, "error": f"Dữ liệu tệp thứ {idx} không hợp lệ."})
                    return False
                raw_name = f_item.get("name") or f_item.get("filename")
                fname = _sanitize_doc_filename(raw_name, fallback=f"chung-tu-{idx}.bin")
                ext = Path(fname).suffix.lower()
                if ext not in DOC_CHECK_ALLOWED_EXTENSIONS:
                    self._send_json(
                        400,
                        {
                            "ok": False,
                            "error": f"Tệp '{fname}' có định dạng không được hỗ trợ. Chỉ nhận PDF, DOCX, XLSX, CSV, TXT, MD, JPG, PNG, WEBP.",
                        },
                    )
                    return False
                try:
                    raw_bytes = _decode_uploaded_base64(f_item.get("contentBase64"), max_bytes=DOC_CHECK_MAX_SINGLE_FILE_BYTES)
                except ValueError as exc:
                    self._send_json(400, {"ok": False, "error": f"Tệp '{fname}': {exc}"})
                    return False
                total_decoded_bytes += len(raw_bytes)
                if total_decoded_bytes > DOC_CHECK_MAX_TOTAL_FILE_BYTES:
                    self._send_json(413, {"ok": False, "error": "Tổng dung lượng các tệp vượt quá giới hạn 14 MB."})
                    return False
                decoded_files.append({"filename": fname, "bytes": raw_bytes})

            mode_info = _determine_doc_check_mode(identity, bearer_token, now)
            mode = mode_info["mode"]
            mode_reason = mode_info["modeReason"]
            today_vn = _vn_day_key(now)

            # Kiểm tra phiên trước khi trừ lượt để yêu cầu sai không mất lượt
            with _DOC_CHECK_LOCK:
                _prune_doc_check_state_locked(now)
                if sess_in:
                    existing_sess = _DOC_CHECK_SESSIONS.get(sess_in)
                    if not existing_sess:
                        self._send_json(
                            409,
                            {
                                "ok": False,
                                "error_code": "session_expired",
                                "error": "Phiên kiểm tra đã hết hạn hoặc máy chủ vừa khởi động lại. Vui lòng bấm Bộ mới và gửi lại tệp.",
                            },
                        )
                        return False
                    if existing_sess["actor_type"] != actor_type or existing_sess["actor_key"] != actor_key:
                        self._send_json(
                            403,
                            {
                                "ok": False,
                                "error_code": "session_owner",
                                "error": "Phiên kiểm tra thuộc về người dùng hoặc phiên đăng nhập khác.",
                            },
                        )
                        return False
                    if (
                        existing_sess["file_count"] + len(decoded_files) > DOC_CHECK_MAX_FILES
                        or existing_sess["total_bytes"] + total_decoded_bytes > DOC_CHECK_MAX_TOTAL_FILE_BYTES
                    ):
                        self._send_json(
                            413,
                            {
                                "ok": False,
                                "error_code": "session_full",
                                "error": "Phiên hiện tại đã vượt giới hạn 8 tệp hoặc 14 MB cộng dồn. Vui lòng bấm Bộ mới để kiểm bộ khác.",
                            },
                        )
                        return False

            # Với user đã đăng nhập gửi câu hỏi tiếp 0 tệp -> đi qua _reserve_ai_quota_slot nếu AI sẵn sàng
            reserved_follow_ai_ts = None
            if actor_type == "user" and not decoded_files and notes and mode_reason not in ("ai_off", "ai_paused"):
                ok_q, err_q_st, err_q_payload, reserved_follow_ai_ts = _reserve_ai_quota_slot("user", actor_key, now)
                if not ok_q:
                    self._send_json(err_q_st, err_q_payload)
                    return False

            daily_token_ts = None
            ai_site_token_ts = None
            guest_limit = _get_positive_int_env("THUYSTALK_DOCCHECK_GUEST_DAILY", 2)
            user_limit = _get_positive_int_env("THUYSTALK_DOCCHECK_USER_DAILY", 10)
            site_ai_limit = _get_positive_int_env("THUYSTALK_DOCCHECK_DAILY_LIMIT", 30)

            with _DOC_CHECK_LOCK:
                _prune_doc_check_state_locked(now)
                if actor_type == "ip":
                    g_bucket = _DOC_CHECK_GUEST_DAILY.setdefault(today_vn, {})
                    g_hits = g_bucket.setdefault(actor_key, [])
                    if len(g_hits) >= guest_limit:
                        if reserved_follow_ai_ts is not None:
                            _release_ai_quota_slot("user", actor_key, reserved_follow_ai_ts)
                        self._send_json(
                            429,
                            {
                                "ok": False,
                                "error_code": "doccheck_login_required",
                                "loginRequired": True,
                                "remaining": 0,
                                "limit": guest_limit,
                                "error": "Bạn đã dùng hết 2 lượt. Đăng nhập để hỏi tiếp và để AI đọc cả ảnh, bản scan.",
                            },
                        )
                        return False
                    g_hits.append(now)
                    daily_token_ts = now
                    remaining_after = max(0, guest_limit - len(g_hits))
                    limit_out = guest_limit
                else:
                    u_bucket = _DOC_CHECK_USER_DAILY.setdefault(today_vn, {})
                    u_hits = u_bucket.setdefault(actor_key, [])
                    if decoded_files:
                        if len(u_hits) >= user_limit:
                            if reserved_follow_ai_ts is not None:
                                _release_ai_quota_slot("user", actor_key, reserved_follow_ai_ts)
                            reset_hhmm = _format_vn_hh_mm(_next_vn_midnight_ts(now))
                            self._send_json(
                                429,
                                {
                                    "ok": False,
                                    "error_code": "doccheck_daily_limit",
                                    "reset_time_str": reset_hhmm,
                                    "remaining": 0,
                                    "limit": user_limit,
                                    "error": f"Bạn đã dùng hết {user_limit} lượt gửi bộ chứng từ trong ngày. Lượt mới mở lại lúc {reset_hhmm}.",
                                },
                            )
                            return False
                        u_hits.append(now)
                        daily_token_ts = now
                    remaining_after = max(0, user_limit - len(u_hits))
                    limit_out = user_limit

                # Trần 30 lần gửi có AI mỗi ngày toàn site
                if mode == "ai" and decoded_files:
                    site_hits = _DOC_CHECK_AI_SITE_DAILY.setdefault(today_vn, [])
                    if len(site_hits) >= site_ai_limit:
                        mode = "machine"
                        mode_reason = "ai_limit"
                    else:
                        site_hits.append(now)
                        ai_site_token_ts = now

                # Ghi nhận 15/giờ
                _DOC_CHECK_HOURLY_HITS.setdefault((actor_type, actor_key), []).append(now)

                if sess_in:
                    session_id = sess_in
                    _DOC_CHECK_SESSIONS[session_id]["last_used_at"] = now
                else:
                    session_id = secrets.token_urlsafe(24)
                    _DOC_CHECK_SESSIONS[session_id] = {
                        "session_id": session_id,
                        "actor_type": actor_type,
                        "actor_key": actor_key,
                        "mode": mode,
                        "source_ids": [],
                        "source_names": {},
                        "files": [],
                        "file_hashes": set(),
                        "total_bytes": 0,
                        "file_count": 0,
                        "latest_rule_result": None,
                        "turns": [],
                        "created_at": now,
                        "last_used_at": now,
                    }

                job_id = secrets.token_urlsafe(16)
                _DOC_CHECK_JOBS[job_id] = {
                    "job_id": job_id,
                    "session_id": session_id,
                    "status": "queued",
                    "mode": mode,
                    "modeReason": mode_reason,
                    "uploadDone": 0,
                    "uploadTotal": len(decoded_files) if mode == "ai" else 0,
                    "created_at": now,
                    "reserved_follow_ai_ts": reserved_follow_ai_ts,
                }
                _prune_doc_check_state_locked(now)

            # Bàn giao Semaphore cho luồng nền; nếu không có tệp mới thì nhả ngay nếu có giữ
            worker_for_bg = worker_slot_acquired if bool(decoded_files) else False
            if not decoded_files and worker_slot_acquired:
                _DOC_CHECK_WORKER_SEMAPHORE.release()
                worker_slot_acquired = False

            bg = threading.Thread(
                target=_execute_doc_check_job_worker,
                args=(
                    job_id,
                    session_id,
                    actor_type,
                    actor_key,
                    identity,
                    trade_type,
                    notes,
                    decoded_files,
                    mode,
                    mode_reason,
                    today_vn,
                    daily_token_ts,
                    ai_site_token_ts,
                    worker_for_bg,
                ),
                daemon=True,
            )
            bg.start()

            self._send_json(
                200,
                {
                    "ok": True,
                    "jobId": job_id,
                    "session": session_id,
                    "remaining": remaining_after,
                    "limit": limit_out,
                    "loginRequired": False,
                    "mode": mode,
                    "modeReason": mode_reason,
                },
            )
            return True
        except Exception:
            if need_local_slot and worker_slot_acquired:
                _DOC_CHECK_WORKER_SEMAPHORE.release()
            raise

    def handle_doc_check_send(self, payload: dict, identity: dict):
        """POST /api/doc-check/send: gửi bảo mật bộ chứng từ tới thuystalk.official@gmail.com (D-05, R3-12, R6-13)."""
        uid = str((identity or {}).get("uid") or "").strip()
        account_email = str((identity or {}).get("email") or "").strip().lower()
        if not uid or not account_email:
            self._send_json(401, {"ok": False, "error": "Thiếu thông tin tài khoản xác thực."})
            return

        name = str(payload.get("name") or "").replace("\r", " ").replace("\n", " ").strip()
        phone = str(payload.get("phone") or "").replace("\r", " ").replace("\n", " ").strip()
        notes = str(payload.get("notes") or "").strip()[:2500]
        consent = payload.get("consent") is True
        consent_ver_raw = payload.get("consentVersion")
        sess_in = str(payload.get("session") or "").strip()
        files_in = payload.get("files")

        if len(name) < 2 or len(phone) < 7:
            self._send_json(400, {"ok": False, "error": "Vui lòng nhập đầy đủ Họ tên và Số điện thoại / Zalo."})
            return
        if not consent:
            self._send_json(400, {"ok": False, "error": "Bạn cần tích đồng ý điều khoản gửi bộ chứng từ cho Thúy."})
            return
        if consent_ver_raw is None or str(consent_ver_raw).strip() == "":
            consent_ver_str = str(CURRENT_PRIVACY_CONSENT_VERSION)
        else:
            consent_ver_str = re.sub(r"[\r\n]+", "", str(consent_ver_raw).strip())[:32]

        if not isinstance(files_in, list) or not files_in:
            self._send_json(400, {"ok": False, "error": "Vui lòng đính kèm ít nhất 1 tệp chứng từ."})
            return
        if len(files_in) > DOC_CHECK_MAX_FILES:
            self._send_json(400, {"ok": False, "error": f"Tối đa {DOC_CHECK_MAX_FILES} tệp cho mỗi lần gửi."})
            return

        decoded_files = []
        total_decoded_bytes = 0
        for idx, f_item in enumerate(files_in, start=1):
            if not isinstance(f_item, dict):
                self._send_json(400, {"ok": False, "error": f"Dữ liệu tệp thứ {idx} không hợp lệ."})
                return
            raw_name = f_item.get("name") or f_item.get("filename")
            fname = _sanitize_doc_filename(raw_name, fallback=f"chung-tu-{idx}.bin")
            ext = Path(fname).suffix.lower()
            if ext not in DOC_CHECK_ALLOWED_EXTENSIONS:
                self._send_json(400, {"ok": False, "error": f"Tệp '{fname}' có định dạng không được hỗ trợ."})
                return
            try:
                raw_bytes = _decode_uploaded_base64(f_item.get("contentBase64"), max_bytes=DOC_CHECK_MAX_SINGLE_FILE_BYTES)
            except ValueError as exc:
                self._send_json(400, {"ok": False, "error": f"Tệp '{fname}': {exc}"})
                return
            sec_err = doc_checker_worker.validate_file_security(fname, raw_bytes)
            if sec_err:
                self._send_json(400, {"ok": False, "error": f"Tệp '{fname}': {sec_err}."})
                return
            total_decoded_bytes += len(raw_bytes)
            if total_decoded_bytes > DOC_CHECK_MAX_TOTAL_FILE_BYTES:
                self._send_json(413, {"ok": False, "error": "Tổng dung lượng bộ chứng từ vượt quá 14 MB."})
                return
            decoded_files.append({
                "filename": fname,
                "ext": ext,
                "bytes": raw_bytes,
                "sha256": hashlib.sha256(raw_bytes).hexdigest(),
            })

        now = time.time()
        today_vn = _vn_day_key(now)
        uid_hourly_limit = _get_positive_int_env("THUYSTALK_DOCCHECK_SEND_HOURLY", 3)
        site_daily_limit = _get_positive_int_env("THUYSTALK_DOCCHECK_SEND_DAILY", 20)

        matched_rule_result = None
        matched_turns = []
        incoming_hashes = {f["sha256"] for f in decoded_files}

        with _DOC_CHECK_LOCK:
            _prune_doc_check_state_locked(now)
            u_hits = _DOC_CHECK_SEND_UID_HOURLY.setdefault(uid, [])
            if len(u_hits) >= uid_hourly_limit:
                self._send_json(429, {"ok": False, "error": "Bạn đã gửi bộ chứng từ quá 3 lần trong 1 giờ. Vui lòng thử lại sau."})
                return
            g_hits = _DOC_CHECK_SEND_GLOBAL_DAILY.setdefault(today_vn, [])
            if len(g_hits) >= site_daily_limit:
                self._send_json(429, {"ok": False, "error": "Hệ thống đã đạt giới hạn gửi thư trong ngày. Vui lòng thử lại vào ngày mai."})
                return
            u_hits.append(now)
            g_hits.append(now)

            if sess_in:
                sess = _DOC_CHECK_SESSIONS.get(sess_in)
                if (
                    sess
                    and sess.get("actor_type") == "user"
                    and sess.get("actor_key") == uid
                    and sess.get("file_hashes")
                    and incoming_hashes == set(sess.get("file_hashes") or set())
                ):
                    matched_rule_result = sess.get("latest_rule_result")
                    matched_turns = list(sess.get("turns") or [])[-10:]

        now_vn_str = datetime.datetime.fromtimestamp(now, tz=VN_TZ).strftime("%d/%m/%Y %H:%M:%S")
        safe_name_subj = re.sub(r"[\r\n]+", " ", name)[:60]
        safe_phone_subj = re.sub(r"[\r\n]+", " ", phone)[:30]
        subject = f"[ThuysTalk · Bộ chứng từ] {safe_name_subj} ({safe_phone_subj}) - {len(decoded_files)} tệp"

        smtp_cfg = _get_smtp_config()
        if not smtp_cfg["app_password"]:
            with _DOC_CHECK_LOCK:
                if now in _DOC_CHECK_SEND_UID_HOURLY.get(uid, []):
                    _DOC_CHECK_SEND_UID_HOURLY[uid].remove(now)
                if now in _DOC_CHECK_SEND_GLOBAL_DAILY.get(today_vn, []):
                    _DOC_CHECK_SEND_GLOBAL_DAILY[today_vn].remove(now)
            self._send_json(503, {"ok": False, "error": "Không thể gửi thư lúc này, vui lòng thử lại sau."})
            return

        msg = MIMEMultipart("mixed")
        msg["From"] = f"ThuysTalk Doc Auditor <{smtp_cfg['sender']}>"
        msg["To"] = DOC_AUDIT_RECEIVER
        msg["Subject"] = str(Header(subject, "utf-8"))
        if "\r" not in account_email and "\n" not in account_email and _SAFE_EMAIL_RE.match(account_email):
            msg["Reply-To"] = account_email

        file_rows = "".join(
            f"<li><strong>{html.escape(f['filename'])}</strong> ({len(f['bytes']):,} bytes)</li>"
            for f in decoded_files
        )

        if matched_rule_result is not None or matched_turns:
            rule_summary_html = ""
            if isinstance(matched_rule_result, dict):
                crit_rows = []
                for c in matched_rule_result.get("criteria") or []:
                    vals_str = "; ".join(f"{k}: {v}" for k, v in (c.get("giaTriTheoChungTu") or {}).items())
                    crit_rows.append(
                        f"<tr>"
                        f"<td style='padding:5px;border:1px solid #E5E7EB;'>{html.escape(str(c.get('tieuChi') or ''))}</td>"
                        f"<td style='padding:5px;border:1px solid #E5E7EB;'><strong>{html.escape(str(c.get('trangThai') or ''))}</strong></td>"
                        f"<td style='padding:5px;border:1px solid #E5E7EB;'>{html.escape(vals_str)}</td>"
                        f"<td style='padding:5px;border:1px solid #E5E7EB;'>{html.escape(str(c.get('ghiChu') or ''))}</td>"
                        f"</tr>"
                    )
                rule_summary_html = (
                    f"<p><strong>{html.escape(str(matched_rule_result.get('summary') or ''))}</strong></p>"
                    "<table style='width:100%;border-collapse:collapse;font-size:12px;margin-bottom:12px;'>"
                    "<thead><tr style='background:#F3F4F6;'>"
                    "<th style='padding:5px;border:1px solid #E5E7EB;text-align:left;'>Tiêu chí</th>"
                    "<th style='padding:5px;border:1px solid #E5E7EB;text-align:left;'>Trạng thái</th>"
                    "<th style='padding:5px;border:1px solid #E5E7EB;text-align:left;'>Giá trị</th>"
                    "<th style='padding:5px;border:1px solid #E5E7EB;text-align:left;'>Ghi chú</th>"
                    "</tr></thead><tbody>" + "".join(crit_rows) + "</tbody></table>"
                )
            turns_html = ""
            if matched_turns:
                turn_blocks = []
                for idx_t, t in enumerate(matched_turns, start=1):
                    q_esc = html.escape(str(t.get("question") or ""))
                    a_esc = html.escape(str(t.get("answer") or "")).replace("\n", "<br>")
                    turn_blocks.append(f"<div style='margin-bottom:10px;'><strong>Lượt #{idx_t} — Hỏi:</strong> {q_esc}<br><strong>AI:</strong> {a_esc}</div>")
                turns_html = "<h4 style='margin:10px 0 6px;color:#0D4738;'>Nhận xét AI trong phiên:</h4>" + "".join(turn_blocks)
            analysis_section = rule_summary_html + turns_html
        else:
            analysis_section = "<p><em>Chưa kèm kết quả đối chiếu (tệp đã đổi hoặc phiên đã kết thúc).</em></p>"

        html_body = (
            "<div style='font-family:Arial,Helvetica,sans-serif;max-width:760px;margin:0 auto;color:#111827;line-height:1.55;'>"
            "<div style='background:#0D4738;color:#FFFFFF;padding:18px 22px;border-radius:12px 12px 0 0;'>"
            "<div style='font-size:12px;letter-spacing:0.06em;color:#FDBA74;font-weight:700;'>HỒ SƠ BỘ CHỨNG TỪ TỪ KHO E · THUYSTALK</div>"
            f"<h2 style='margin:6px 0 0;font-size:18px;'>Khách hàng: {html.escape(name)}</h2>"
            "</div>"
            "<div style='border:1px solid #D1D5DB;border-top:none;padding:20px 22px;border-radius:0 0 12px 12px;background:#FFFFFF;'>"
            "<table style='width:100%;border-collapse:collapse;margin-bottom:16px;font-size:14px;'>"
            f"<tr><td style='padding:6px 0;width:160px;color:#4B5563;'><strong>Điện thoại / Zalo:</strong></td><td><strong>{html.escape(phone)}</strong></td></tr>"
            f"<tr><td style='padding:6px 0;color:#4B5563;'><strong>Email tài khoản:</strong></td><td>{html.escape(account_email)}</td></tr>"
            f"<tr><td style='padding:6px 0;color:#4B5563;'><strong>Thời gian gửi:</strong></td><td>{html.escape(now_vn_str)} (UTC+7)</td></tr>"
            f"<tr><td style='padding:6px 0;color:#4B5563;vertical-align:top;'><strong>Ghi chú khách hàng:</strong></td><td>{html.escape(notes or '(Không có)')}</td></tr>"
            "</table>"
            f"<p style='font-size:12px;color:#374151;background:#ECFDF5;padding:8px 12px;border-radius:6px;'>"
            f"Khách đồng ý lúc {html.escape(now_vn_str)} (UTC+7), điều khoản phiên bản {html.escape(consent_ver_str)}.</p>"
            f"<h3 style='color:#0D4738;margin:14px 0 6px;'>Danh sách {len(decoded_files)} chứng từ đính kèm:</h3>"
            f"<ul style='margin:0 0 16px 18px;padding:0;font-size:13px;'>{file_rows}</ul>"
            "<h3 style='color:#0D4738;margin:14px 0 8px;'>Kết quả đối chiếu sơ bộ của phiên:</h3>"
            f"<div style='background:#F9FAFB;border:1px solid #E5E7EB;border-left:4px solid #F47A20;padding:14px;border-radius:8px;font-size:13px;'>{analysis_section}</div>"
            "</div></div>"
        )
        msg.attach(MIMEText(html_body, "html", "utf-8"))

        for f in decoded_files:
            maintype, subtype = _DOC_CHECK_SEND_MIME_MAP.get(f["ext"], ("application", "octet-stream"))
            part = MIMEBase(maintype, subtype)
            part.set_payload(f["bytes"])
            encoders.encode_base64(part)
            part.add_header("Content-Disposition", "attachment", filename=("utf-8", "", f["filename"]))
            msg.attach(part)

        server = None
        try:
            server, sender = _open_smtp_connection(timeout=18)
            server.sendmail(sender, [DOC_AUDIT_RECEIVER], msg.as_string())
        except Exception as exc:
            with _DOC_CHECK_LOCK:
                if now in _DOC_CHECK_SEND_UID_HOURLY.get(uid, []):
                    _DOC_CHECK_SEND_UID_HOURLY[uid].remove(now)
                if now in _DOC_CHECK_SEND_GLOBAL_DAILY.get(today_vn, []):
                    _DOC_CHECK_SEND_GLOBAL_DAILY[today_vn].remove(now)
            print(f"[DOC_CHECK_SEND] Loi gui email ({type(exc).__name__})", flush=True)
            self._send_json(503, {"ok": False, "error": "Không thể gửi thư lúc này, vui lòng thử lại sau."})
            return
        finally:
            if server is not None:
                try:
                    server.quit()
                except Exception:
                    pass

        self._send_json(200, {
            "ok": True,
            "fileNames": [f["filename"] for f in decoded_files],
            "attachedSessionResults": bool(matched_rule_result is not None or matched_turns),
        })

    def _send_json(self, status_code: int, data: dict):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    os.chdir(WEB_DIR)
    _start_doc_check_cleanup_loop()
    url = f"http://localhost:{PORT}"
    smtp_cfg = _get_smtp_config()
    smtp_status_line = (
        f"  - Trang thai Email  : BAT (sender: {smtp_cfg['sender']})"
        if smtp_cfg["app_password"]
        else "  - Trang thai Email  : TAT (chua cau hinh THUYSTALK_SMTP_APP_PASSWORD trong .env)"
    )
    print("=" * 72, flush=True)
    print(f"THUYSTALK WEB & KNOWLEDGE API DANG CHAY TAI: {url}", flush=True)
    print(smtp_status_line, flush=True)
    print(f"  - Trang chu         : {url}/index.html", flush=True)
    print(f"  - Trang E-Learning  : {url}/elearning.html", flush=True)
    print(f"  - Trang Video       : {url}/videos.html", flush=True)
    print(f"  - Trang Bai viet    : {url}/bai-viet.html", flush=True)
    print(f"  - Trang Tra cuu AI  : {url}/tra-cuu.html", flush=True)
    print(f"  - Trang Quan tri CMS: {url}/admin.html", flush=True)
    print("Nhan Ctrl+C de dung server.", flush=True)
    print("=" * 72, flush=True)
    if "--no-browser" not in sys.argv:
        try:
            webbrowser.open(url)
        except Exception:
            pass
    with http.server.ThreadingHTTPServer(("127.0.0.1", PORT), ThuysTalkRequestHandler) as httpd:
        httpd.serve_forever()
