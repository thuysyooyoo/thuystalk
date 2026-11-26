# -*- coding: utf-8 -*-
"""Test tích hợp HTTP cục bộ cho các endpoint Card 04 (D-01, R4-01, R4-17, R6-03, R6-04, R6-06, R6-13, R6-14)."""

from __future__ import annotations

import base64
import http.server
import io
import json
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path
from unittest import mock

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

import server_thuystalk as srv  # noqa: E402
from tests._nlm_guard import FAKE_KHO_E_UUID, install_nlm_subprocess_guard, uninstall_nlm_subprocess_guard  # noqa: E402


def setUpModule():
    install_nlm_subprocess_guard()


def tearDownModule():
    uninstall_nlm_subprocess_guard()


def _make_tiny_png() -> bytes:
    from PIL import Image  # type: ignore

    img = Image.new("RGB", (4, 4), color=(10, 20, 30))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


class TestDocCheckerApi(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), srv.ThuysTalkRequestHandler)
        cls.port = cls.httpd.server_address[1]
        cls.base_url = f"http://127.0.0.1:{cls.port}"
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()

    def setUp(self):
        with srv._DOC_CHECK_LOCK:
            srv._DOC_CHECK_HOURLY_HITS.clear()
            srv._DOC_CHECK_GUEST_DAILY.clear()
            srv._DOC_CHECK_USER_DAILY.clear()
            srv._DOC_CHECK_AI_SITE_DAILY.clear()
            srv._DOC_CHECK_SEND_UID_HOURLY.clear()
            srv._DOC_CHECK_SEND_GLOBAL_DAILY.clear()
            srv._DOC_CHECK_SESSIONS.clear()
            srv._DOC_CHECK_JOBS.clear()
            srv._ACTIVE_SESSION_SOURCE_IDS.clear()
            srv._IN_FLIGHT_SOURCE_IDS.clear()
        with srv._AI_LOCK:
            srv._AI_USER_SENDS.clear()
            srv._AI_IP_SENDS.clear()
            srv._AI_GLOBAL_HOURLY_SENDS.clear()
            srv._AI_GLOBAL_DAILY_SENDS.clear()
            srv._AI_PAUSED_UNTIL = 0.0
        with srv.doc_checker_nlm._NLM_CACHE_LOCK:
            srv.doc_checker_nlm._USAGE_CACHE.update({"fetched_at": 0.0, "result": None})
            srv.doc_checker_nlm._SOURCE_LIST_CACHE.update({"notebook_id": "", "fetched_at": 0.0, "items": []})

    def _req(self, method: str, path: str, body: bytes | str | dict | None = None, headers: dict | None = None):
        hdrs = {"Origin": "http://localhost:8099"}
        if headers:
            hdrs.update(headers)
        data = None
        if body is not None:
            if isinstance(body, dict):
                data = json.dumps(body, ensure_ascii=False).encode("utf-8")
                hdrs.setdefault("Content-Type", "application/json")
            elif isinstance(body, str):
                data = body.encode("utf-8")
            else:
                data = body
        req = urllib.request.Request(self.base_url + path, data=data, headers=hdrs, method=method)
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as err:
            raw = err.read().decode("utf-8", errors="replace")
            try:
                parsed = json.loads(raw)
            except Exception:
                parsed = {"raw": raw}
            return err.code, parsed

    def _wait_job_done(self, job_id: str, timeout_s: float = 10.0) -> dict:
        deadline = time.monotonic() + timeout_s
        saw_rules_done = False
        while time.monotonic() < deadline:
            st, data = self._req("GET", f"/api/doc-check/job?id={job_id}")
            self.assertEqual(st, 200)
            if data.get("status") == "rules_done":
                saw_rules_done = True
            if data.get("status") in ("done", "error"):
                data["_sawRulesDone"] = saw_rules_done
                return data
            time.sleep(0.05)
        self.fail(f"Job {job_id} did not finish within {timeout_s}s")

    def test_routes_cors_and_end_text_plain(self):
        # Old routes removed
        st, _ = self._req("POST", "/api/doc-check", {"files": []})
        self.assertEqual(st, 404)
        st_tr, _ = self._req("POST", "/api/parse-doc-training", {"filename": "a.txt"})
        self.assertEqual(st_tr, 404)

        # Kho E isolation: id sổ Kho E thực và id sổ không thuộc Kho A–D không nằm trong ALLOWED_NOTEBOOK_IDS
        self.assertNotIn("55daffe6-e4e2-4793-96af-f0b054a17592", srv.ALLOWED_NOTEBOOK_IDS)
        self.assertIn("https://thuysyooyoo.github.io", srv.ALLOWED_ORIGINS)
        called_nb = []

        def _fake_nq_worker(job_id, notebook_id, query, norm_query, actor_type, actor_key, reserved_ts):
            called_nb.append(notebook_id)
            srv._release_ai_quota_slot(actor_type, actor_key, reserved_ts)

        with mock.patch.object(srv, "_execute_notebook_job_worker", side_effect=_fake_nq_worker):
            st_nq, _ = self._req("POST", "/api/notebook-query", {
                "notebook_id": FAKE_KHO_E_UUID,
                "query": "TEST isolation Kho A fallback",
            })
            self.assertEqual(st_nq, 200)
            deadline = time.monotonic() + 3.0
            while not called_nb and time.monotonic() < deadline:
                time.sleep(0.01)
            self.assertEqual(called_nb, [next(iter(srv.ALLOWED_NOTEBOOK_IDS))])

        # Disallowed origin -> 403
        st, _ = self._req("GET", "/api/doc-check/quota", headers={"Origin": "https://evil.example.com"})
        self.assertEqual(st, 403)

        # text/plain rejected on non-/end routes with 415
        st, _ = self._req("POST", "/api/notebook-query", "{}", headers={"Content-Type": "text/plain"})
        self.assertEqual(st, 415)
        st, _ = self._req("POST", "/api/doc-check/analyze", "{}", headers={"Content-Type": "text/plain"})
        self.assertEqual(st, 415)

        # text/plain accepted on /api/doc-check/end (R6-14)
        st, data = self._req("POST", "/api/doc-check/end", json.dumps({"session": "TEST_NONEXISTENT"}), headers={"Content-Type": "text/plain"})
        self.assertEqual(st, 200)
        self.assertTrue(data["ok"])

        # /api/doc-check/end > 4 KiB -> 413
        st, _ = self._req("POST", "/api/doc-check/end", "x" * 5000, headers={"Content-Type": "text/plain"})
        self.assertEqual(st, 413)

    def test_quota_modes_and_firestore_consent(self):
        # Guest
        st, data = self._req("GET", "/api/doc-check/quota")
        self.assertEqual(st, 200)
        self.assertFalse(data["authenticated"])
        self.assertEqual(data["mode"], "machine")
        self.assertEqual(data["modeReason"], "guest")
        self.assertEqual((data["remaining"], data["limit"]), (2, 2))

        # User with consent v1 -> consentUpdateRequired=True, modeReason="consent"
        fake_verify = (True, 200, {"uid": "TEST_UID_1", "email": "test.user@example.com"}, "")
        with mock.patch.object(srv.ThuysTalkRequestHandler, "_verify_firebase_id_token", return_value=fake_verify), \
             mock.patch.object(srv, "_fetch_learner_consent_version", return_value=(True, 1)):
            st, data = self._req("GET", "/api/doc-check/quota", headers={"Authorization": "Bearer TEST_TOK"})
            self.assertEqual(st, 200)
            self.assertTrue(data["authenticated"])
            self.assertTrue(data["consentUpdateRequired"])
            self.assertEqual(data["mode"], "machine")
            self.assertEqual(data["modeReason"], "consent")
            self.assertEqual((data["remaining"], data["limit"]), (10, 10))

        # User with consent v2 when notebook ID missing -> modeReason="ai_off"
        with mock.patch.object(srv.ThuysTalkRequestHandler, "_verify_firebase_id_token", return_value=fake_verify), \
             mock.patch.object(srv, "_fetch_learner_consent_version", return_value=(True, srv.CURRENT_PRIVACY_CONSENT_VERSION)), \
             mock.patch.dict(srv.os.environ, {"THUYSTALK_DOCCHECK_NOTEBOOK_ID": ""}, clear=False):
            st, data = self._req("GET", "/api/doc-check/quota", headers={"Authorization": "Bearer TEST_TOK"})
            self.assertEqual(st, 200)
            self.assertFalse(data["consentUpdateRequired"])
            self.assertEqual(data["mode"], "machine")
            self.assertEqual(data["modeReason"], "ai_off")

        # Simulated Firestore read error -> machine mode safely
        with mock.patch.object(srv.ThuysTalkRequestHandler, "_verify_firebase_id_token", return_value=fake_verify), \
             mock.patch.object(srv, "_fetch_learner_consent_version", return_value=(False, 0)):
            st, data = self._req("GET", "/api/doc-check/quota", headers={"Authorization": "Bearer TEST_TOK"})
            self.assertEqual(st, 200)
            self.assertEqual(data["mode"], "machine")
            self.assertEqual(data["modeReason"], "consent")

    def test_early_token_rejection_and_semaphore_limit(self):
        # Bad token -> 401
        with mock.patch.object(
            srv.ThuysTalkRequestHandler,
            "_verify_firebase_id_token",
            return_value=(False, 401, None, "Phiên đăng nhập không hợp lệ."),
        ):
            st, _ = self._req("POST", "/api/doc-check/analyze", {"notes": "TEST"}, headers={"Authorization": "Bearer BAD"})
            self.assertEqual(st, 401)

        # Unverified email -> 403
        with mock.patch.object(
            srv.ThuysTalkRequestHandler,
            "_verify_firebase_id_token",
            return_value=(False, 403, None, "Tài khoản chưa xác thực email."),
        ):
            st, _ = self._req("POST", "/api/doc-check/analyze", {"notes": "TEST"}, headers={"Authorization": "Bearer UNVER"})
            self.assertEqual(st, 403)

        # Semaphore(2) busy -> 429 before body
        self.assertTrue(srv._DOC_CHECK_WORKER_SEMAPHORE.acquire(blocking=False))
        self.assertTrue(srv._DOC_CHECK_WORKER_SEMAPHORE.acquire(blocking=False))
        try:
            pad_body = {"notes": "TEST " + ("x" * 5000)}  # > 4096 bytes triggers header preflight semaphore
            # Trigger length check cleanly using files array > 4096
            big_txt = base64.b64encode(b"TEST CONTENT " * 400).decode("ascii")
            st, data = self._req("POST", "/api/doc-check/analyze", {"files": [{"name": "TEST.txt", "contentBase64": big_txt}]})
            self.assertEqual(st, 429)
            self.assertEqual(data.get("error_code"), "doccheck_busy")
        finally:
            srv._DOC_CHECK_WORKER_SEMAPHORE.release()
            srv._DOC_CHECK_WORKER_SEMAPHORE.release()

    def test_guest_2_turns_image_refund_and_hourly_limit(self):
        img_b64 = base64.b64encode(_make_tiny_png()).decode("ascii")
        txt_b64 = base64.b64encode(b"COMMERCIAL INVOICE\nInvoice No: TEST-01\nSeller: TEST ACME CO\n").decode("ascii")

        # Lần 1: toàn ảnh, không notes -> chạy xong hoàn lượt (remaining vẫn 2)
        st, d1 = self._req("POST", "/api/doc-check/analyze", {"files": [{"name": "TEST_img.png", "contentBase64": img_b64}]})
        self.assertEqual(st, 200)
        j1 = self._wait_job_done(d1["jobId"])
        self.assertTrue(j1["refunded"])
        self.assertEqual(j1["remaining"], 2)

        # Lần 2: gửi tệp chữ -> trừ lượt 1 (remaining = 1)
        st, d2 = self._req("POST", "/api/doc-check/analyze", {
            "session": d1["session"],
            "files": [{"name": "TEST_inv.txt", "contentBase64": txt_b64}],
        })
        self.assertEqual(st, 200)
        j2 = self._wait_job_done(d2["jobId"])
        self.assertFalse(j2["refunded"])
        self.assertEqual(j2["remaining"], 1)
        self.assertEqual(j2["ruleResult"]["preliminary"], True)
        self.assertNotIn("prompt", j2)
        self.assertNotIn("sourceIds", j2)

        # Lần 3: gửi ảnh KÈM notes -> trừ lượt 2 (remaining = 0)
        st, d3 = self._req("POST", "/api/doc-check/analyze", {
            "session": d1["session"],
            "notes": "TEST ảnh chứng từ cần lưu ý gì?",
            "files": [{"name": "TEST_img2.png", "contentBase64": img_b64}],
        })
        self.assertEqual(st, 200)
        j3 = self._wait_job_done(d3["jobId"])
        self.assertFalse(j3["refunded"])
        self.assertEqual(j3["remaining"], 0)

        # Lần 4 (lượt thứ 3 tính phí): bị 429 doccheck_login_required
        st, d4 = self._req("POST", "/api/doc-check/analyze", {"notes": "TEST câu thứ 3"})
        self.assertEqual(st, 429)
        self.assertEqual(d4.get("error_code"), "doccheck_login_required")
        self.assertTrue(d4.get("loginRequired"))

    def test_session_lifecycle_ownership_full_and_logged_in_quotas(self):
        fake_user_a = (True, 200, {"uid": "TEST_UID_A", "email": "a@example.com"}, "")
        fake_user_b = (True, 200, {"uid": "TEST_UID_B", "email": "b@example.com"}, "")
        txt_b64 = base64.b64encode(b"COMMERCIAL INVOICE\nInvoice No: TEST-A1\n").decode("ascii")

        with mock.patch.object(srv.ThuysTalkRequestHandler, "_verify_firebase_id_token", return_value=fake_user_a), \
             mock.patch.object(srv, "_fetch_learner_consent_version", return_value=(True, 1)):
            # 1. Tạo phiên
            st, res1 = self._req(
                "POST",
                "/api/doc-check/analyze",
                {"files": [{"name": "TEST_a1.txt", "contentBase64": txt_b64}]},
                headers={"Authorization": "Bearer TOK_A"},
            )
            self.assertEqual(st, 200)
            sess_id = res1["session"]
            self._wait_job_done(res1["jobId"])

            # 2. Hỏi tiếp 0 tệp -> không trừ vào 10 lượt gửi tệp
            st, res2 = self._req(
                "POST",
                "/api/doc-check/analyze",
                {"session": sess_id, "notes": "TEST hỏi tiếp"},
                headers={"Authorization": "Bearer TOK_A"},
            )
            self.assertEqual(st, 200)
            self.assertEqual(res2["remaining"], 9)
            self._wait_job_done(res2["jobId"])

            # 3. Vượt 8 tệp cộng dồn -> 413 session_full
            st, res_full = self._req(
                "POST",
                "/api/doc-check/analyze",
                {"session": sess_id, "files": [{"name": f"TEST_{i}.txt", "contentBase64": txt_b64} for i in range(8)]},
                headers={"Authorization": "Bearer TOK_A"},
            )
            self.assertEqual(st, 413)
            self.assertEqual(res_full.get("error_code"), "session_full")

        # 4. Người B dùng mã phiên của người A -> 403 session_owner
        with mock.patch.object(srv.ThuysTalkRequestHandler, "_verify_firebase_id_token", return_value=fake_user_b), \
             mock.patch.object(srv, "_fetch_learner_consent_version", return_value=(True, 1)):
            st, res_b = self._req(
                "POST",
                "/api/doc-check/analyze",
                {"session": sess_id, "notes": "TEST"},
                headers={"Authorization": "Bearer TOK_B"},
            )
            self.assertEqual(st, 403)
            self.assertEqual(res_b.get("error_code"), "session_owner")

        # 5. Kết thúc phiên bằng /end -> dùng lại trả 409 session_expired
        st, _ = self._req("POST", "/api/doc-check/end", json.dumps({"session": sess_id}), headers={"Content-Type": "text/plain"})
        self.assertEqual(st, 200)
        with mock.patch.object(srv.ThuysTalkRequestHandler, "_verify_firebase_id_token", return_value=fake_user_a), \
             mock.patch.object(srv, "_fetch_learner_consent_version", return_value=(True, 1)):
            st, res_exp = self._req(
                "POST",
                "/api/doc-check/analyze",
                {"session": sess_id, "notes": "TEST sau khi end"},
                headers={"Authorization": "Bearer TOK_A"},
            )
            self.assertEqual(st, 409)
            self.assertEqual(res_exp.get("error_code"), "session_expired")

    def test_doc_check_send_mock_smtp(self):
        fake_user = (True, 200, {"uid": "TEST_UID_SEND", "email": "test.sender@example.com"}, "")
        pdf_bytes = b"%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF\n"
        pdf_b64 = base64.b64encode(pdf_bytes).decode("ascii")

        # 1. Thiếu token -> 401
        st, _ = self._req("POST", "/api/doc-check/send", {"name": "TEST", "phone": "0900000000", "consent": True, "files": []})
        self.assertEqual(st, 401)

        sent_messages = []

        class _FakeSmtp:
            def sendmail(self, sender, rcpts, raw_msg):
                sent_messages.append((sender, rcpts, raw_msg))

            def quit(self):
                pass

        with mock.patch.object(srv.ThuysTalkRequestHandler, "_verify_firebase_id_token", return_value=fake_user), \
             mock.patch.object(srv, "_fetch_learner_consent_version", return_value=(True, 2)), \
             mock.patch.object(srv, "_get_smtp_config", return_value={"host": "smtp.test", "port": 465, "sender": "thuystalk.official@gmail.com", "app_password": "TEST_APP_PASS"}), \
             mock.patch.object(srv, "_open_smtp_connection", side_effect=lambda timeout=18: (_FakeSmtp(), "thuystalk.official@gmail.com")):

            # 2. Thiếu đồng ý hoặc thiếu consentVersion -> 400
            st, _ = self._req(
                "POST",
                "/api/doc-check/send",
                {"name": "TEST Nguyen", "phone": "0901234567", "consent": False, "consentVersion": 2, "files": [{"name": "TEST.pdf", "contentBase64": pdf_b64}]},
                headers={"Authorization": "Bearer TOK_S"},
            )
            self.assertEqual(st, 400)
            st_nover, _ = self._req(
                "POST",
                "/api/doc-check/send",
                {"name": "TEST Nguyen", "phone": "0901234567", "consent": True, "files": [{"name": "TEST.pdf", "contentBase64": pdf_b64}]},
                headers={"Authorization": "Bearer TOK_S"},
            )
            self.assertEqual(st_nover, 400)

            # 3. Tạo phiên qua analyze với tệp đọc được để có kết quả đối chiếu & hash khớp
            inv_txt_bytes = b"COMMERCIAL INVOICE\nInvoice No: TEST-INV-01\nGross Weight: 100 kg\n"
            inv_txt_b64 = base64.b64encode(inv_txt_bytes).decode("ascii")
            st, res_a = self._req(
                "POST",
                "/api/doc-check/analyze",
                {"files": [{"name": "TEST_chungtu.txt", "contentBase64": inv_txt_b64}]},
                headers={"Authorization": "Bearer TOK_S"},
            )
            self.assertEqual(st, 200)
            sess_id = res_a["session"]
            self._wait_job_done(res_a["jobId"])

            # 4. Gửi thật (SMTP giả) khớp hash + chèn CR/LF vào tên -> phải sạch header
            st, res_s = self._req(
                "POST",
                "/api/doc-check/send",
                {
                    "name": "TEST Khach\r\nBcc: evil@attacker.com",
                    "phone": "0901234567",
                    "notes": "TEST can kiem",
                    "consent": True,
                    "consentVersion": 2,
                    "session": sess_id,
                    "files": [{"name": "TEST_chungtu.txt", "contentBase64": inv_txt_b64}],
                },
                headers={"Authorization": "Bearer TOK_S"},
            )
            self.assertEqual(st, 200)
            self.assertTrue(res_s["attachedSessionResults"])
            self.assertEqual(len(sent_messages), 1)
            _sender, rcpts, raw_eml = sent_messages[0]
            self.assertEqual(rcpts, ["thuystalk.official@gmail.com"])
            self.assertNotIn("Bcc: evil@attacker.com\r\n", raw_eml)
            self.assertIn("Reply-To: test.sender@example.com", raw_eml)
            self.assertIn("Content-Type: text/plain", raw_eml)
            # PB7: nội dung thư và các part văn bản không chứa mã nội bộ /s36
            import email
            parsed_msg = email.message_from_string(raw_eml)
            for part in parsed_msg.walk():
                ctype = part.get_content_type()
                if ctype in ("text/plain", "text/html"):
                    payload_bytes = part.get_payload(decode=True) or b""
                    decoded_text = payload_bytes.decode(part.get_content_charset() or "utf-8", errors="replace")
                    self.assertNotIn("/s36", decoded_text.lower())

            # 5. Đổi tệp -> không khớp phiên, vẫn gửi kèm ghi chú
            other_b64 = base64.b64encode(b"%PDF-1.4\nOTHER\n").decode("ascii")
            st, res_s2 = self._req(
                "POST",
                "/api/doc-check/send",
                {
                    "name": "TEST Khach 2",
                    "phone": "0901234567",
                    "consent": True,
                    "consentVersion": 2,
                    "session": sess_id,
                    "files": [{"name": "TEST_other.pdf", "contentBase64": other_b64}],
                },
                headers={"Authorization": "Bearer TOK_S"},
            )
            self.assertEqual(st, 200)
            self.assertFalse(res_s2["attachedSessionResults"])

            # 6. Lần 3 thành công, lần 4 vượt trần 3/giờ -> 429
            st, _ = self._req(
                "POST",
                "/api/doc-check/send",
                {"name": "TEST 3", "phone": "0901234567", "consent": True, "consentVersion": 2, "files": [{"name": "TEST.pdf", "contentBase64": pdf_b64}]},
                headers={"Authorization": "Bearer TOK_S"},
            )
            self.assertEqual(st, 200)
            st, _ = self._req(
                "POST",
                "/api/doc-check/send",
                {"name": "TEST 4", "phone": "0901234567", "consent": True, "consentVersion": 2, "files": [{"name": "TEST.pdf", "contentBase64": pdf_b64}]},
                headers={"Authorization": "Bearer TOK_S"},
            )
            self.assertEqual(st, 429)

    def test_worker_semaphore_not_leaked_after_rejected_small_requests(self):
        """A1: 3 yêu cầu nhỏ (<= 4096 B) bị từ chối ở mọi nhánh đều nhả Semaphore(2); lần 4 hợp lệ phải được 200."""
        small_txt = base64.b64encode(b"COMMERCIAL INVOICE\nInvoice No: TEST-A1\n").decode("ascii")
        # Tạo sẵn phiên rồi làm đầy 8 tệp để kích hoạt 413 session_full với yêu cầu nhỏ
        st, d_init = self._req(
            "POST",
            "/api/doc-check/analyze",
            {"files": [{"name": f"TEST_{i}.txt", "contentBase64": small_txt} for i in range(8)]},
        )
        self.assertEqual(st, 200)
        self._wait_job_done(d_init["jobId"])

        # 3 yêu cầu nhỏ bị từ chối: đuôi .exe (400), base64 sai (400), session_full (413)
        st_exe, _ = self._req("POST", "/api/doc-check/analyze", {"files": [{"name": "TEST.exe", "contentBase64": small_txt}]})
        self.assertEqual(st_exe, 400)
        st_b64, _ = self._req("POST", "/api/doc-check/analyze", {"files": [{"name": "TEST.txt", "contentBase64": "!!!not_base64!!!"}]})
        self.assertEqual(st_b64, 400)
        st_full, d_full = self._req(
            "POST",
            "/api/doc-check/analyze",
            {"session": d_init["session"], "files": [{"name": "TEST_9.txt", "contentBase64": small_txt}]},
        )
        self.assertEqual(st_full, 413)
        self.assertEqual(d_full.get("error_code"), "session_full")

        # Lần thứ 4 hợp lệ -> phải trả 200 OK (không bị 429 doccheck_busy)
        st_ok, d_ok = self._req("POST", "/api/doc-check/analyze", {"files": [{"name": "TEST_ok.txt", "contentBase64": small_txt}]})
        self.assertEqual(st_ok, 200)
        self._wait_job_done(d_ok["jobId"])

        # Kiểm thêm trường hợp payload > 4096 bytes nhưng files=[] (trên IP khác để không đụng trần 2 lượt/ngày) -> không rò preflight slot
        pad_str = "x" * 4500
        for idx, hdr in enumerate([{"CF-Connecting-IP": "203.0.113.51"}, {"CF-Connecting-IP": "203.0.113.52"}, {"CF-Connecting-IP": "203.0.113.53"}]):
            st_n, d_n = self._req("POST", "/api/doc-check/analyze", {"notes": f"TEST {idx}", "_pad": pad_str}, headers=hdr)
            self.assertEqual(st_n, 200)
            self._wait_job_done(d_n["jobId"])
        self.assertTrue(srv._DOC_CHECK_WORKER_SEMAPHORE.acquire(blocking=False))
        self.assertTrue(srv._DOC_CHECK_WORKER_SEMAPHORE.acquire(blocking=False))
        srv._DOC_CHECK_WORKER_SEMAPHORE.release()
        srv._DOC_CHECK_WORKER_SEMAPHORE.release()

    def test_kho_e_ai_shares_quota_semaphore_and_pause_with_kho_ad(self):
        """A2: Kho E dùng chung _reserve_ai_quota_slot, _AI_SEMAPHORE, _AI_PAUSED_UNTIL và _is_nlm_quota_error."""
        fake_user = (True, 200, {"uid": "TEST_UID_A2", "email": "a2@example.com"}, "")
        nb_uuid = FAKE_KHO_E_UUID
        kb_uuid = "11111111-1111-1111-1111-111111111111"
        up_uuid = "22222222-2222-2222-2222-222222222222"
        txt_b64 = base64.b64encode(b"COMMERCIAL INVOICE\nInvoice No: TEST-A2\n").decode("ascii")

        query_behavior = {"mode": "ok"}

        def _fake_nlm_runner(args, timeout=30.0):
            if args[:2] == ["nlm", "usage"]:
                return 0, json.dumps({"windows": [{"window": "rolling", "percent_remaining": 80.0}, {"window": "weekly", "percent_remaining": 80.0}]}), ""
            if args[:3] == ["nlm", "source", "list"]:
                return 0, json.dumps([{"id": kb_uuid, "title": "KB_Doc.md"}]), ""
            if args[:3] == ["nlm", "source", "add"]:
                return 0, json.dumps({"source_id": up_uuid, "title": "C04_test.txt"}), ""
            if args[:3] == ["nlm", "source", "delete"]:
                return 0, "{}", ""
            if args[:3] == ["nlm", "query", "notebook"]:
                if query_behavior["mode"] == "quota_err":
                    return 1, "", "rate limit exceeded quota exhausted"
                if query_behavior["mode"] == "fail":
                    return 1, "", "temporary network failure"
                return 0, json.dumps({
                    "answer": "TEST nhan xet hop le.",
                    "conversation_id": "CONV_A2",
                    "sources_used": [kb_uuid, up_uuid],
                    "citations": {},
                    "references": [],
                }), ""
            return 1, "", "unknown"

        with tempfile.TemporaryDirectory(prefix="c04_a2_rt_") as tmp_rt, \
             mock.patch.object(srv.ThuysTalkRequestHandler, "_verify_firebase_id_token", return_value=fake_user), \
             mock.patch.object(srv, "_fetch_learner_consent_version", return_value=(True, 2)), \
             mock.patch.object(srv, "WEB_DIR", Path(tmp_rt)), \
             mock.patch.dict(srv.os.environ, {"THUYSTALK_DOCCHECK_NOTEBOOK_ID": nb_uuid}, clear=False), \
             mock.patch("doc_checker_nlm.default_nlm_runner", side_effect=_fake_nlm_runner), \
             mock.patch("doc_checker_nlm.delete_chat_history_subprocess", return_value=True), \
             mock.patch.object(srv, "_fetch_nlm_reset_timestamp", side_effect=lambda now_ts: now_ts + 1800.0):
            # 1. Gửi tệp ở chế độ AI thành công -> giữ đúng 1 slot từ _reserve_ai_quota_slot
            st, r1 = self._req(
                "POST",
                "/api/doc-check/analyze",
                {"files": [{"name": "TEST_a2.txt", "contentBase64": txt_b64}]},
                headers={"Authorization": "Bearer TOK_A2"},
            )
            self.assertEqual(st, 200)
            self.assertEqual(r1["mode"], "ai")
            j1 = self._wait_job_done(r1["jobId"])
            self.assertEqual(j1["aiStatus"], "done")
            with srv._AI_LOCK:
                self.assertEqual(len(srv._AI_USER_SENDS.get("TEST_UID_A2", [])), 1)
                self.assertEqual(len(srv._AI_GLOBAL_DAILY_SENDS), 1)

            # 2. Nếu nlm lỗi thường -> hoàn lại slot AI đã giữ (vẫn chỉ là 1)
            query_behavior["mode"] = "fail"
            st, r2 = self._req(
                "POST",
                "/api/doc-check/analyze",
                {"session": r1["session"], "notes": "TEST lỗi thường"},
                headers={"Authorization": "Bearer TOK_A2"},
            )
            self.assertEqual(st, 200)
            j2 = self._wait_job_done(r2["jobId"])
            self.assertEqual(j2["aiStatus"], "ai_error")
            with srv._AI_LOCK:
                self.assertEqual(len(srv._AI_USER_SENDS.get("TEST_UID_A2", [])), 1)

            # 3. Nếu đang giữ hết _AI_SEMAPHORE (2 chỗ từ Kho A-D), job Kho E chờ tới khi nhả
            query_behavior["mode"] = "ok"
            self.assertTrue(srv._AI_SEMAPHORE.acquire(blocking=False))
            self.assertTrue(srv._AI_SEMAPHORE.acquire(blocking=False))
            try:
                st, r3 = self._req(
                    "POST",
                    "/api/doc-check/analyze",
                    {"session": r1["session"], "notes": "TEST đợi semaphore"},
                    headers={"Authorization": "Bearer TOK_A2"},
                )
                self.assertEqual(st, 200)
                time.sleep(0.18)
                st_p, d_p = self._req("GET", f"/api/doc-check/job?id={r3['jobId']}")
                self.assertEqual(st_p, 200)
                self.assertNotEqual(d_p.get("status"), "done")
            finally:
                srv._AI_SEMAPHORE.release()
                srv._AI_SEMAPHORE.release()
            j3 = self._wait_job_done(r3["jobId"])
            self.assertEqual(j3["aiStatus"], "done")

            # 4. Gặp lỗi hạn mức NLM -> đặt _AI_PAUSED_UNTIL, hoàn slot, trả ai_paused và /quota nhận diện ngay
            query_behavior["mode"] = "quota_err"
            with srv._AI_LOCK:
                used_before = len(srv._AI_USER_SENDS.get("TEST_UID_A2", []))
            st, r4 = self._req(
                "POST",
                "/api/doc-check/analyze",
                {"session": r1["session"], "notes": "TEST lỗi quota NLM"},
                headers={"Authorization": "Bearer TOK_A2"},
            )
            self.assertEqual(st, 200)
            j4 = self._wait_job_done(r4["jobId"])
            self.assertEqual(j4["aiStatus"], "ai_paused")
            self.assertGreater(srv._AI_PAUSED_UNTIL, time.time())
            with srv._AI_LOCK:
                self.assertEqual(len(srv._AI_USER_SENDS.get("TEST_UID_A2", [])), used_before)

            st_q, q_paused = self._req("GET", "/api/doc-check/quota", headers={"Authorization": "Bearer TOK_A2"})
            self.assertEqual(st_q, 200)
            self.assertEqual(q_paused["mode"], "machine")
            self.assertEqual(q_paused["modeReason"], "ai_paused")
            self.assertGreater(q_paused["aiPausedUntil"], time.time())

    def test_pb9_refunded_turn_does_not_keep_files_or_duplicate_on_resend(self):
        """PB9: Lượt bị hoàn (AI tắt / khách gửi ảnh không câu hỏi) không giữ tệp vào phiên, không trừ lượt và gửi lại không trùng bản ghi."""
        import zlib, struct

        def _png_chunk(tag, data):
            return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

        ihdr = struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0)
        idat = zlib.compress(b"\x00\xff\x00\x00")
        png_bytes = b"\x89PNG\r\n\x1a\n" + _png_chunk(b"IHDR", ihdr) + _png_chunk(b"IDAT", idat) + _png_chunk(b"IEND", b"")
        png_b64 = base64.b64encode(png_bytes).decode("ascii")

        fake_user = (True, 200, {"uid": "TEST_UID_PB9", "email": "pb9@example.com"}, "")

        # 1. Đã đăng nhập, AI tắt -> gửi 1 ảnh không câu hỏi -> refunded=True, quota vẫn 10/10, phiên không giữ tệp
        with mock.patch.object(srv.ThuysTalkRequestHandler, "_verify_firebase_id_token", return_value=fake_user), \
             mock.patch.object(srv, "_fetch_learner_consent_version", return_value=(True, 2)), \
             mock.patch.dict(srv.os.environ, {"THUYSTALK_DOCCHECK_NOTEBOOK_ID": ""}, clear=False):
            st, r1 = self._req(
                "POST",
                "/api/doc-check/analyze",
                {"files": [{"name": "TEST_scan.png", "contentBase64": png_b64}], "notes": ""},
                headers={"Authorization": "Bearer TOK_PB9"},
            )
            self.assertEqual(st, 200)
            self.assertEqual(r1["mode"], "machine")
            self.assertEqual(r1["modeReason"], "ai_off")
            j1 = self._wait_job_done(r1["jobId"])
            self.assertTrue(j1["refunded"])
            self.assertEqual(j1["aiStatus"], "ai_off")
            self.assertEqual(j1["remaining"], 10)
            self.assertEqual(j1["limit"], 10)
            self.assertTrue(j1.get("ruleResult") and j1["files"])

            with srv._DOC_CHECK_LOCK:
                sess = srv._DOC_CHECK_SESSIONS.get(r1["session"])
                self.assertIsNotNone(sess)
                self.assertEqual(sess["file_count"], 0)
                self.assertEqual(len(sess["files"]), 0)
                self.assertEqual(len(sess["file_hashes"]), 0)

            # 2. Gửi lại cùng ảnh khi AI vẫn tắt -> vẫn được gửi lại, vẫn hoàn lượt, phiên vẫn 0 tệp
            st2, r2 = self._req(
                "POST",
                "/api/doc-check/analyze",
                {"session": r1["session"], "files": [{"name": "TEST_scan.png", "contentBase64": png_b64}], "notes": ""},
                headers={"Authorization": "Bearer TOK_PB9"},
            )
            self.assertEqual(st2, 200)
            j2 = self._wait_job_done(r2["jobId"])
            self.assertTrue(j2["refunded"])
            with srv._DOC_CHECK_LOCK:
                self.assertEqual(srv._DOC_CHECK_SESSIONS[r1["session"]]["file_count"], 0)

        # 3. Khi AI bật trở lại -> gửi lại cùng ảnh vào chính phiên đó -> ghi đúng 1 tệp; gửi thêm lần nữa cũng không trùng
        def _fake_ai_stage(**kwargs):
            return {"aiStatus": "done", "analysis": "TEST OK", "aiPausedUntil": 0.0}

        with mock.patch.object(srv.ThuysTalkRequestHandler, "_verify_firebase_id_token", return_value=fake_user), \
             mock.patch.object(srv, "_fetch_learner_consent_version", return_value=(True, 2)), \
             mock.patch.dict(srv.os.environ, {"THUYSTALK_DOCCHECK_NOTEBOOK_ID": FAKE_KHO_E_UUID}, clear=False), \
             mock.patch.object(srv, "_DOC_CHECK_AI_QUOTA_CHECKER", return_value=(True, "", 0.0)), \
             mock.patch.object(srv, "_DOC_CHECK_AI_STAGE_RUNNER", side_effect=_fake_ai_stage):
            st3, r3 = self._req(
                "POST",
                "/api/doc-check/analyze",
                {"session": r1["session"], "files": [{"name": "TEST_scan.png", "contentBase64": png_b64}], "notes": ""},
                headers={"Authorization": "Bearer TOK_PB9"},
            )
            self.assertEqual(st3, 200)
            j3 = self._wait_job_done(r3["jobId"])
            self.assertFalse(j3["refunded"])
            self.assertEqual(j3["aiStatus"], "done")
            with srv._DOC_CHECK_LOCK:
                self.assertEqual(srv._DOC_CHECK_SESSIONS[r1["session"]]["file_count"], 1)

            st4, r4 = self._req(
                "POST",
                "/api/doc-check/analyze",
                {"session": r1["session"], "files": [{"name": "TEST_scan.png", "contentBase64": png_b64}], "notes": ""},
                headers={"Authorization": "Bearer TOK_PB9"},
            )
            self.assertEqual(st4, 200)
            self._wait_job_done(r4["jobId"])
            with srv._DOC_CHECK_LOCK:
                self.assertEqual(srv._DOC_CHECK_SESSIONS[r1["session"]]["file_count"], 1)

        # 4. Khách chưa đăng nhập gửi 1 ảnh không câu hỏi -> refunded=True, remaining vẫn 2, phiên 0 tệp
        st_g, rg = self._req(
            "POST",
            "/api/doc-check/analyze",
            {"files": [{"name": "TEST_guest_scan.png", "contentBase64": png_b64}], "notes": ""},
        )
        self.assertEqual(st_g, 200)
        jg = self._wait_job_done(rg["jobId"])
        self.assertTrue(jg["refunded"])
        self.assertEqual(jg["aiStatus"], "ai_login")
        self.assertEqual(jg["remaining"], 2)
        with srv._DOC_CHECK_LOCK:
            self.assertEqual(srv._DOC_CHECK_SESSIONS[rg["session"]]["file_count"], 0)

    def test_pb10_end_expiry_and_nonblocking_when_nlm_hangs(self):
        """PB10: /end xóa nguồn đúng phiên, hết hạn 12h xóa nguồn ngoài lock, /end trả 200 ngay cả khi nlm treo."""
        src_a = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1"
        src_b = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2"
        deleted_batches: list[list[str]] = []
        lock_held_during_nlm: list[bool] = []
        release_hang_evt = threading.Event()
        hang_once = {"active": False}
        delete_done_evt = threading.Event()

        def _fake_nlm(args, timeout=30.0):
            lock_held_during_nlm.append(srv._DOC_CHECK_LOCK.locked())
            if args[:3] == ["nlm", "source", "delete"]:
                if hang_once["active"]:
                    hang_once["active"] = False
                    release_hang_evt.wait(timeout=5.0)
                idx = args.index("--") + 1
                deleted_batches.append(args[idx:])
                delete_done_evt.set()
                return 0, "{}", ""
            return 1, "", "unexpected"

        now_ts = time.time()
        with srv._DOC_CHECK_LOCK:
            srv._DOC_CHECK_SESSIONS["TEST_S_A"] = {
                "session_id": "TEST_S_A",
                "actor_type": "ip",
                "actor_key": "127.0.0.1",
                "files": [],
                "file_hashes": set(),
                "total_bytes": 0,
                "file_count": 0,
                "source_ids": [src_a],
                "source_names": {src_a: "TEST_A.txt"},
                "turns": [],
                "mode": "ai",
                "last_used_at": now_ts,
            }
            srv._DOC_CHECK_SESSIONS["TEST_S_B"] = {
                "session_id": "TEST_S_B",
                "actor_type": "ip",
                "actor_key": "127.0.0.1",
                "files": [],
                "file_hashes": set(),
                "total_bytes": 0,
                "file_count": 0,
                "source_ids": [src_b],
                "source_names": {src_b: "TEST_B.txt"},
                "turns": [],
                "mode": "ai",
                "last_used_at": now_ts,
            }
            srv._rebuild_active_session_source_ids_locked()

        with mock.patch("doc_checker_nlm.default_nlm_runner", side_effect=_fake_nlm):
            # 1. /end cho S_A khi nlm treo -> vẫn phải trả 200 ngay (< 0.5s), không chạm S_B
            hang_once["active"] = True
            t0 = time.monotonic()
            st_end, d_end = self._req("POST", "/api/doc-check/end", {"session": "TEST_S_A"})
            elapsed = time.monotonic() - t0
            self.assertEqual(st_end, 200)
            self.assertTrue(d_end["ok"])
            self.assertLess(elapsed, 0.5)
            release_hang_evt.set()
            self.assertTrue(delete_done_evt.wait(timeout=3.0))
            self.assertIn([src_a], deleted_batches)
            with srv._DOC_CHECK_LOCK:
                self.assertIn("TEST_S_B", srv._DOC_CHECK_SESSIONS)
                self.assertIn(src_b, srv._ACTIVE_SESSION_SOURCE_IDS)

            # 2. Hết hạn > 12h cho S_B -> _prune xóa S_B và kích hoạt xóa nền ngoài _DOC_CHECK_LOCK
            deleted_batches.clear()
            delete_done_evt.clear()
            with srv._DOC_CHECK_LOCK:
                srv._DOC_CHECK_SESSIONS["TEST_S_B"]["last_used_at"] = now_ts - srv.DOC_CHECK_SESSION_TTL_SECONDS - 60
                srv._prune_doc_check_state_locked(now_ts)
            self.assertTrue(delete_done_evt.wait(timeout=3.0))
            self.assertEqual(deleted_batches, [[src_b]])
            self.assertTrue(lock_held_during_nlm and all(not held for held in lock_held_during_nlm))

    def test_pb11_send_subset_match_notes_unchecked_files(self):
        """PB11: gửi Thúy khi tập tệp phiên nằm trong tập tệp gửi đi -> vẫn kèm kết quả phiên và ghi 'Tệp chưa kiểm'."""
        fake_user = (True, 200, {"uid": "TEST_UID_PB11", "email": "pb11@example.com"}, "")
        inv_b64 = base64.b64encode(b"COMMERCIAL INVOICE\nInvoice No: INV-PB11\nGross Weight: 100 kg\n").decode("ascii")
        extra_png_b64 = base64.b64encode(_make_tiny_png()).decode("ascii")
        sent_messages = []

        class _FakeSmtp:
            def sendmail(self, sender, rcpts, raw_msg):
                sent_messages.append(raw_msg)

            def quit(self):
                pass

        with mock.patch.object(srv.ThuysTalkRequestHandler, "_verify_firebase_id_token", return_value=fake_user), \
             mock.patch.object(srv, "_fetch_learner_consent_version", return_value=(True, 2)), \
             mock.patch.object(srv, "_get_smtp_config", return_value={"host": "smtp.test", "port": 465, "sender": "thuystalk.official@gmail.com", "app_password": "TEST_APP_PASS"}), \
             mock.patch.object(srv, "_open_smtp_connection", side_effect=lambda timeout=18: (_FakeSmtp(), "thuystalk.official@gmail.com")):
            st_a, res_a = self._req(
                "POST",
                "/api/doc-check/analyze",
                {"files": [{"name": "TEST_checked.txt", "contentBase64": inv_b64}]},
                headers={"Authorization": "Bearer TOK_PB11"},
            )
            self.assertEqual(st_a, 200)
            self._wait_job_done(res_a["jobId"])

            st_s, res_s = self._req(
                "POST",
                "/api/doc-check/send",
                {
                    "name": "TEST Khach PB11",
                    "phone": "0901234567",
                    "consent": True,
                    "consentVersion": 2,
                    "session": res_a["session"],
                    "files": [
                        {"name": "TEST_checked.txt", "contentBase64": inv_b64},
                        {"name": "TEST_EXTRA_UNCHECKED.png", "contentBase64": extra_png_b64},
                    ],
                },
                headers={"Authorization": "Bearer TOK_PB11"},
            )
            self.assertEqual(st_s, 200)
            self.assertTrue(res_s["attachedSessionResults"])
            self.assertEqual(len(sent_messages), 1)
            import email
            parsed = email.message_from_string(sent_messages[0])
            html_parts = [
                (p.get_payload(decode=True) or b"").decode("utf-8", errors="replace")
                for p in parsed.walk()
                if p.get_content_type() == "text/html"
            ]
            joined = "\n".join(html_parts)
            self.assertIn("Tệp chưa kiểm:", joined)
            self.assertIn("TEST_EXTRA_UNCHECKED.png", joined)

    def test_pb13_early_reject_big_body_returns_json_without_abort(self):
        """PB13: từ chối sớm /analyze với thân ~3.2 MB (khi hết lượt) vẫn trả đủ JSON 429 không gây ConnectionAbortedError."""
        import http.client

        txt_b64 = base64.b64encode(b"COMMERCIAL INVOICE\nInvoice No: INV-PB13\n").decode("ascii")
        for idx in (1, 2):
            st, res = self._req(
                "POST",
                "/api/doc-check/analyze",
                {"files": [{"name": f"TEST_PB13_{idx}.txt", "contentBase64": txt_b64}]},
            )
            self.assertEqual(st, 200)
            self._wait_job_done(res["jobId"])

        big_raw = b"TEST_PB13_FILLER_LINE_\n" * 100000  # ~2.3 MB raw -> ~3.07 MB base64
        big_body = json.dumps(
            {"files": [{"name": "TEST_PB13_BIG.txt", "contentBase64": base64.b64encode(big_raw).decode("ascii")}]}
        ).encode("utf-8")
        self.assertGreater(len(big_body), 2 * 1024 * 1024)
        self.assertLess(len(big_body), srv.MAX_DOC_CHECK_BODY_BYTES)

        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=15)
        try:
            conn.putrequest("POST", "/api/doc-check/analyze")
            conn.putheader("Content-Type", "application/json")
            conn.putheader("Content-Length", str(len(big_body)))
            conn.putheader("Origin", "http://localhost:8099")
            conn.endheaders()
            conn.send(big_body)
            resp = conn.getresponse()
            raw_resp = resp.read()
            payload = json.loads(raw_resp.decode("utf-8"))
        finally:
            conn.close()

        self.assertEqual(resp.status, 429)
        self.assertEqual(payload.get("error_code"), "doccheck_login_required")


if __name__ == "__main__":
    unittest.main()
