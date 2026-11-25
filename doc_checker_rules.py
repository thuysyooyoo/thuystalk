# -*- coding: utf-8 -*-
"""
Bộ đối chiếu quy tắc chứng từ XNK trên máy cho Card 04 (D-02, D-03, R3-04, R3-11, R5-05).
- Hỗ trợ 12 tiêu chí theo /s36 + ràng buộc logic (GW >= NW, C/O -> Invoice, hợp đồng -> hóa đơn).
- Trích xuất ưu tiên bảng trước, sau đó regex theo dòng có stop-labels.
- Đọc lại kho_e/quy_tac.xlsx (<= 2 MB) khi mtime thay đổi; lỗi/quá cỡ thì fallback an toàn.
"""

from __future__ import annotations

import copy
import datetime
import logging
import os
import re
import threading
from pathlib import Path
from typing import Any

logger = logging.getLogger("thuystalk.doc_checker_rules")

KHO_E_MAX_XLSX_BYTES = 2 * 1024 * 1024
DEFAULT_KHO_E_XLSX_PATH = Path(__file__).resolve().parent / "kho_e" / "quy_tac.xlsx"

DOC_TYPE_LABELS = {
    "CONTRACT": "Sales Contract (Hợp đồng)",
    "INVOICE": "Commercial Invoice (Hóa đơn thương mại)",
    "PACKING_LIST": "Packing List (Phiếu đóng gói)",
    "BL": "B/L / Arrival Notice (Vận đơn)",
    "CO": "C/O (Chứng nhận xuất xứ)",
    "OTHER": "Chứng từ khác",
}

# Thứ tự chuẩn 12 tiêu chí (/s36 + R5-05) và các trường bổ trợ logic
FIELD_ORDER = [
    "invoice_no",
    "invoice_date",
    "seller",
    "buyer",
    "pol",
    "pod",
    "total_packages",
    "gross_weight",
    "net_weight",
    "cbm",
    "container_seal",
    "goods_hs",
    "total_value_incoterms",
    "contract_no",
    "bl_no",
    "co_invoice_link",
    "gw_ge_nw",
]

DEFAULT_FIELD_RULES: dict[str, dict[str, Any]] = {
    "invoice_no": {
        "ma_truong": "invoice_no",
        "ten_hien_thi": "1. Số hóa đơn (Invoice No.)",
        "dung_sai": 0.0,
        "muc_do": "cao",
        "goi_y_khi_lech": "Số hóa đơn phải trùng khớp 100% giữa Invoice, Packing List và C/O. Đề nghị bên bán phát hành bản sửa đồng bộ.",
        "goi_y_khi_can_xem": "Kiểm tra lại ký tự/dấu gạch nối của số hóa đơn giữa các chứng từ.",
        "goi_y_khi_thieu": "Bổ sung số hóa đơn trên chứng từ còn thiếu để thông quan và đối chiếu C/O.",
        "can_cu": "Tiêu chí #1 (/s36) · Thông tư 38/2015/TT-BTC",
        "kich_hoat": True,
    },
    "invoice_date": {
        "ma_truong": "invoice_date",
        "ten_hien_thi": "2. Ngày hóa đơn (Invoice Date)",
        "dung_sai": 0.0,
        "muc_do": "trung bình",
        "goi_y_khi_lech": "Ngày phát hành hóa đơn bị lệch giữa các chứng từ; kiểm tra lại trước khi mở tờ khai và làm C/O.",
        "goi_y_khi_can_xem": "Định dạng ngày khác nhau hoặc khó đối chiếu tự động, cần xem lại bản gốc.",
        "goi_y_khi_thieu": "Kiểm tra ngày hóa đơn trên Invoice và ô số 10 của C/O.",
        "can_cu": "Tiêu chí #2 (/s36)",
        "kich_hoat": True,
    },
    "seller": {
        "ma_truong": "seller",
        "ten_hien_thi": "3. Người bán / Shipper",
        "dung_sai": 0.0,
        "muc_do": "cao",
        "goi_y_khi_lech": "Tên người bán / Shipper khác nhau giữa các chứng từ; nếu có bán hàng ba bên cần kiểm tra điều khoản third-party trên C/O và hợp đồng.",
        "goi_y_khi_can_xem": "Tên người bán gần khớp nhưng khác một số từ/viết tắt, cần rà soát lại chính xác theo giấy phép kinh doanh.",
        "goi_y_khi_thieu": "Thiếu thông tin người bán/Shipper trên ít nhất 1 chứng từ chính.",
        "can_cu": "Tiêu chí #3 (/s36)",
        "kich_hoat": True,
    },
    "buyer": {
        "ma_truong": "buyer",
        "ten_hien_thi": "4. Người mua / Consignee",
        "dung_sai": 0.0,
        "muc_do": "cao",
        "goi_y_khi_lech": "Tên Consignee / Người mua bị lệch; nếu trên B/L ghi To Order cần kiểm tra ký hậu hoặc thông tin Notify Party.",
        "goi_y_khi_can_xem": "Tên người mua gần khớp hoặc thiếu một phần tên/chi nhánh, cần kiểm lại trên B/L và Invoice.",
        "goi_y_khi_thieu": "Thiếu thông tin người mua / Consignee trên chứng từ.",
        "can_cu": "Tiêu chí #4 (/s36)",
        "kich_hoat": True,
    },
    "pol": {
        "ma_truong": "pol",
        "ten_hien_thi": "5. Cảng xếp (POL)",
        "dung_sai": 0.0,
        "muc_do": "trung bình",
        "goi_y_khi_lech": "Cảng xếp hàng (POL) không khớp giữa Hợp đồng/Invoice/B/L/C/O; dễ bị bác C/O ưu đãi hoặc vướng kiểm tra xuất xứ.",
        "goi_y_khi_can_xem": "Tên cảng xếp gần khớp (ví dụ kèm hoặc thiếu tên nước/cảng phụ), cần rà soát lại.",
        "goi_y_khi_thieu": "Thiếu thông tin cảng xếp (Port of Loading).",
        "can_cu": "Tiêu chí #5 (/s36)",
        "kich_hoat": True,
    },
    "pod": {
        "ma_truong": "pod",
        "ten_hien_thi": "6. Cảng dỡ (POD)",
        "dung_sai": 0.0,
        "muc_do": "trung bình",
        "goi_y_khi_lech": "Cảng dỡ hàng (POD) bị lệch giữa các chứng từ; kiểm tra lại địa điểm dỡ hàng thực tế trên B/L.",
        "goi_y_khi_can_xem": "Tên cảng dỡ gần khớp (ví dụ kèm mã cảng hoặc tên bến cảng), cần kiểm tra lại.",
        "goi_y_khi_thieu": "Thiếu thông tin cảng dỡ (Port of Discharge).",
        "can_cu": "Tiêu chí #6 (/s36)",
        "kich_hoat": True,
    },
    "total_packages": {
        "ma_truong": "total_packages",
        "ten_hien_thi": "7. Tổng số kiện",
        "dung_sai": 0.01,
        "muc_do": "cao",
        "goi_y_khi_lech": "Tổng số kiện lệch giữa Invoice, Packing List và B/L sẽ bị hải quan yêu cầu giải trình hoặc kiểm hóa.",
        "goi_y_khi_can_xem": "Đơn vị đóng gói khác nhau (carton/pallet/package), cần quy đổi lại rõ ràng.",
        "goi_y_khi_thieu": "Thiếu tổng số kiện trên một số chứng từ vận tải/đóng gói.",
        "can_cu": "Tiêu chí #7 (/s36)",
        "kich_hoat": True,
    },
    "gross_weight": {
        "ma_truong": "gross_weight",
        "ten_hien_thi": "8. Trọng lượng cả bì (GW, dung sai <= 5 kg)",
        "dung_sai": 5.0,
        "muc_do": "cao",
        "goi_y_khi_lech": "Trọng lượng cả bì (GW) lệch quá 5 kg giữa Packing List, B/L, Invoice hoặc C/O; cần sửa lại cho đồng nhất.",
        "goi_y_khi_can_xem": "Cần kiểm tra lại đơn vị KG/MT của trọng lượng cả bì.",
        "goi_y_khi_thieu": "Thiếu trọng lượng cả bì (Gross Weight).",
        "can_cu": "Tiêu chí #8 (/s36) · Dung sai GW <= 5 kg",
        "kich_hoat": True,
    },
    "net_weight": {
        "ma_truong": "net_weight",
        "ten_hien_thi": "9a. Trọng lượng tịnh (NW)",
        "dung_sai": 0.01,
        "muc_do": "cao",
        "goi_y_khi_lech": "Trọng lượng tịnh (NW) không khớp giữa Invoice, Packing List và B/L/C/O; dễ dẫn tới nghi vấn thiếu/thừa hàng.",
        "goi_y_khi_can_xem": "Kiểm tra lại đơn vị quy đổi KG/MT cho trọng lượng tịnh.",
        "goi_y_khi_thieu": "Thiếu trọng lượng tịnh (Net Weight).",
        "can_cu": "Tiêu chí #9 (/s36)",
        "kich_hoat": True,
    },
    "cbm": {
        "ma_truong": "cbm",
        "ten_hien_thi": "9b. Số khối (CBM / Measurement)",
        "dung_sai": 0.01,
        "muc_do": "trung bình",
        "goi_y_khi_lech": "Số khối (CBM) lệch giữa Packing List và B/L có thể phát sinh điều chỉnh phí CFS/LCL hoặc giữ hàng tại kho.",
        "goi_y_khi_can_xem": "Kiểm tra làm tròn số khối (CBM).",
        "goi_y_khi_thieu": "Chưa ghi đủ số khối (CBM) để đối chiếu giữa PL và B/L.",
        "can_cu": "Tiêu chí #9 (/s36)",
        "kich_hoat": True,
    },
    "container_seal": {
        "ma_truong": "container_seal",
        "ten_hien_thi": "10. Số Container và Số Seal",
        "dung_sai": 0.0,
        "muc_do": "cao",
        "goi_y_khi_lech": "Số container hoặc số seal không trùng khớp 100% giữa Packing List và B/L; rủi ro rất cao không thể thanh lý cảng / kiểm hóa.",
        "goi_y_khi_can_xem": "Cần kiểm tra lại đầy đủ cặp số Container và số Seal (nếu có nhiều cont).",
        "goi_y_khi_thieu": "Chưa đủ số container / số seal trên PL và B/L (nếu đi hàng LCL có thể bỏ qua số seal riêng).",
        "can_cu": "Tiêu chí #10 (/s36)",
        "kich_hoat": True,
    },
    "goods_hs": {
        "ma_truong": "goods_hs",
        "ten_hien_thi": "11. Tên hàng và Mã HS",
        "dung_sai": 0.0,
        "muc_do": "cao",
        "goi_y_khi_lech": "Mã HS ở các chứng từ khác nhau ngay từ 4–6 số đầu hoặc tên hàng mâu thuẫn; rủi ro sai thuế suất và bị bác C/O.",
        "goi_y_khi_can_xem": "Mã HS trùng 4–6 số đầu nhưng lệch các số sau (đến 8 số) hoặc độ dài HS khác nhau, cần rà soát áp đúng mã HS 8 số.",
        "goi_y_khi_thieu": "Chưa trích xuất được mã HS trên các chứng từ để đối chiếu chéo.",
        "can_cu": "Tiêu chí #11 (/s36) · Biểu thuế XNK",
        "kich_hoat": True,
    },
    "total_value_incoterms": {
        "ma_truong": "total_value_incoterms",
        "ten_hien_thi": "12. Tổng trị giá, Đồng tiền & Incoterms",
        "dung_sai": 0.01,
        "muc_do": "cao",
        "goi_y_khi_lech": "Tổng trị giá, đồng tiền thanh toán hoặc điều kiện Incoterms bị lệch giữa Hợp đồng và Invoice (dễ bị bác hồ sơ ngân hàng / trị giá hải quan).",
        "goi_y_khi_can_xem": "Kiểm tra lại địa điểm kèm Incoterms hoặc phí cộng/trừ trên hóa đơn.",
        "goi_y_khi_thieu": "Thiếu tổng trị giá, đồng tiền hoặc điều kiện Incoterms trên Hợp đồng/Invoice.",
        "can_cu": "Tiêu chí #12 (/s36) · Incoterms 2020",
        "kich_hoat": True,
    },
    "contract_no": {
        "ma_truong": "contract_no",
        "ten_hien_thi": "Bổ trợ: Số hợp đồng (Contract No.)",
        "dung_sai": 0.0,
        "muc_do": "trung bình",
        "goi_y_khi_lech": "Số hợp đồng tham chiếu trên Invoice/chứng từ khác bị lệch so với bản Sales Contract.",
        "goi_y_khi_can_xem": "Kiểm tra lại số hợp đồng tham chiếu.",
        "goi_y_khi_thieu": "Không thấy số hợp đồng trên các chứng từ tham chiếu.",
        "can_cu": "Đối chiếu Contract – Invoice",
        "kich_hoat": True,
    },
    "bl_no": {
        "ma_truong": "bl_no",
        "ten_hien_thi": "Bổ trợ: Số vận đơn (B/L No.)",
        "dung_sai": 0.0,
        "muc_do": "trung bình",
        "goi_y_khi_lech": "Số B/L tham chiếu giữa các chứng từ không khớp 100%.",
        "goi_y_khi_can_xem": "Kiểm tra lại số vận đơn gốc.",
        "goi_y_khi_thieu": "Thiếu số vận đơn để đối chiếu chéo.",
        "can_cu": "Đối chiếu chứng từ vận tải",
        "kich_hoat": True,
    },
    "co_invoice_link": {
        "ma_truong": "co_invoice_link",
        "ten_hien_thi": "Ràng buộc: Số hóa đơn trên C/O khớp Invoice",
        "dung_sai": 0.0,
        "muc_do": "cao",
        "goi_y_khi_lech": "Số hóa đơn ghi tại ô số 10 trên C/O không khớp với Commercial Invoice; hải quan sẽ từ chối hưởng ưu đãi thuế quan.",
        "goi_y_khi_can_xem": "Kiểm tra lại ngày/số hóa đơn ghi trên C/O.",
        "goi_y_khi_thieu": "Bộ hồ sơ chưa có C/O hoặc chưa đọc được số hóa đơn tại C/O.",
        "can_cu": "Thông tư 33/2023/TT-BTC · Kiểm tra xuất xứ",
        "kich_hoat": True,
    },
    "gw_ge_nw": {
        "ma_truong": "gw_ge_nw",
        "ten_hien_thi": "Ràng buộc logic: GW >= NW trên từng chứng từ",
        "dung_sai": 0.0,
        "muc_do": "cao",
        "goi_y_khi_lech": "Phát hiện chứng từ có Trọng lượng cả bì (GW) nhỏ hơn Trọng lượng tịnh (NW) — lỗi logic nghiêm trọng cần sửa ngay.",
        "goi_y_khi_can_xem": "GW bằng đúng NW; kiểm tra xem hàng có bao bì hay không.",
        "goi_y_khi_thieu": "Chưa có đồng thời cả GW và NW trên cùng một chứng từ để kiểm tra logic.",
        "can_cu": "Ràng buộc logic trọng lượng",
        "kich_hoat": True,
    },
}

DEFAULT_MANDATORY_DOCS: list[dict[str, Any]] = [
    {
        "ma_quy_tac": "REQ_CONTRACT",
        "loai_hinh": "Chung",
        "loai_chung_tu": "CONTRACT",
        "muc_do_bat_buoc": "Khuyến nghị",
        "ghi_chu_goi_y": "Nên kèm Sales Contract để đối chiếu Incoterms, trị giá và điều khoản thanh toán với Invoice.",
        "can_cu": "Thông tư 38/2015/TT-BTC",
        "kich_hoat": True,
    },
    {
        "ma_quy_tac": "REQ_INVOICE",
        "loai_hinh": "Chung",
        "loai_chung_tu": "INVOICE",
        "muc_do_bat_buoc": "Bắt buộc",
        "ghi_chu_goi_y": "Hồ sơ hải quan bắt buộc có Commercial Invoice thể hiện người bán/mua, trị giá, tiền tệ, Incoterms.",
        "can_cu": "Điều 16 Thông tư 38/2015/TT-BTC",
        "kich_hoat": True,
    },
    {
        "ma_quy_tac": "REQ_PL",
        "loai_hinh": "Chung",
        "loai_chung_tu": "PACKING_LIST",
        "muc_do_bat_buoc": "Bắt buộc",
        "ghi_chu_goi_y": "Cần Packing List để đối chiếu số kiện, GW, NW, CBM với Invoice và B/L.",
        "can_cu": "Nghiệp vụ thông quan XNK",
        "kich_hoat": True,
    },
    {
        "ma_quy_tac": "REQ_BL",
        "loai_hinh": "Chung",
        "loai_chung_tu": "BL",
        "muc_do_bat_buoc": "Bắt buộc",
        "ghi_chu_goi_y": "Cần Vận đơn (B/L hoặc AWB) để kiểm tra Consignee, cảng xếp/dỡ, cont/seal và trọng lượng.",
        "can_cu": "Điều 16 Thông tư 38/2015/TT-BTC",
        "kich_hoat": True,
    },
    {
        "ma_quy_tac": "REQ_CO",
        "loai_hinh": "Nhập khẩu",
        "loai_chung_tu": "CO",
        "muc_do_bat_buoc": "Nếu hưởng ưu đãi FTA",
        "ghi_chu_goi_y": "Nếu áp thuế suất ưu đãi đặc biệt (FTA) cần kiểm tra kỹ C/O khớp số Invoice, tên hàng, HS và trọng lượng.",
        "can_cu": "Thông tư 33/2023/TT-BTC",
        "kich_hoat": True,
    },
]

_STOP_LABEL_TEXT = (
    r"(?:Commercial\s+Invoice|Invoice\s+No\.?|Inv\.?\s*No\.?|Invoice\s+Date|Date\s+of\s+Invoice|"
    r"Contract\s+No\.?|Sales\s+Contract|B/?L\s+No\.?|Bill\s+of\s+Lading|AWB\s+No\.?|"
    r"Booking\s+No\.?|Carrier|Freight|Vessel(?:\s*/\s*Voyage)?|"
    r"Place\s+of\s+Delivery|Place\s+of\s+Receipt|Place\s+and\s+Date\s+of\s+Issue|Shipped\s+on\s+Board(?:\s+Date)?|"
    r"Number\s+and\s+date\s+of\s+invoices|Number\s+of\s+Original\s+B/?L|Goods\s+consigned\s+from|Goods\s+consigned\s+to|"
    r"Seller|Shipper|Exporter|Consignor|Buyer|Consignee|Importer|Notify\s+Party|"
    r"Port\s+of\s+Loading|POL|Loading\s+Port|Port\s+of\s+Discharge|POD|Discharge\s+Port|"
    r"Total\s+Packages?|No\.?\s*of\s*Packages?|Cartons?|Gross\s+Weight|G\.?W\.?|Net\s+Weight|N\.?W\.?|"
    r"Measurement|CBM|Container\s+No\.?|Container\s*/\s*Seal|Seal\s+No\.?|HS\s*Code|"
    r"Incoterms?|Delivery\s+Terms?|Total\s+Amount|Total\s+Value|Currency|Payment\s+Terms?|"
    r"Description\s+of\s+Goods|Marks\s*(?:&|and)\s*Numbers|Date)"
)
_STOP_LOOKAHEAD_RE = re.compile(rf"(?i)(?=(?:\s+(?:{_STOP_LABEL_TEXT})\s*[:：#]))")

_EXTRA_KNOWN_LABELS_RE = re.compile(
    r"^(?:booking(?:\s*no\.?)?|carrier|freight(?:\s+terms?)?|notify\s+party|also\s+notify|"
    r"vessel(?:\s*/\s*voyage)?|voyage(?:\s*no\.?)?|ocean\s+vessel|feeder\s+vessel|"
    r"place\s+of\s+delivery|place\s+of\s+receipt|final\s+destination|pre[\-\s]*carriage\s+by|"
    r"place\s+and\s+date\s+of\s+issue|shipped\s+on\s+board(?:\s+date)?|on\s+board\s+date|"
    r"number\s+of\s+original\s+b/?l|for\s+delivery\s+of\s+goods|marks\s*(?:&|and)\s*numbers|"
    r"payment\s+terms?|terms\s+of\s+payment|country\s+of\s+origin|origin\s+criterion|"
    r"particulars\s+furnished\s+by\s+shipper|remarks?)$",
    re.IGNORECASE,
)

_LEGAL_SUFFIX_RE = re.compile(
    r"\b(?:co\.?|company|ltd\.?|limited|inc\.?|incorporated|corp\.?|corporation|jsc|llc|"
    r"gmbh|pte\.?|sdn\.?\s*bhd\.?|tnhh|cp|joint\s+stock|import\s+export|trading)\b",
    re.IGNORECASE,
)

_EMPTY_VALUE_RE = re.compile(r"^(?:n/?a|nil|none|tba|unknown|-+|—+)$", re.IGNORECASE)

_KHO_E_LOCK = threading.Lock()
_KHO_E_CACHE: dict[str, Any] = {
    "path": "",
    "mtime": None,
    "size": None,
    "rules": None,
}


def _truthy(val: Any, default: bool = True) -> bool:
    if val is None or str(val).strip() == "":
        return default
    s = str(val).strip().lower()
    if s in ("0", "false", "no", "n", "không", "khong", "tắt", "tat"):
        return False
    if s in ("1", "true", "yes", "y", "có", "co", "x", "bật", "bat"):
        return True
    return default


def _default_rules_bundle() -> dict[str, Any]:
    return {
        "field_rules": copy.deepcopy(DEFAULT_FIELD_RULES),
        "mandatory_docs": copy.deepcopy(DEFAULT_MANDATORY_DOCS),
        "source": "default",
    }


def _parse_kho_e_workbook(xlsx_path: Path) -> dict[str, Any]:
    """Đọc kho_e/quy_tac.xlsx và gộp đè lên bộ mặc định."""
    import openpyxl  # type: ignore

    bundle = _default_rules_bundle()
    wb = openpyxl.load_workbook(xlsx_path, read_only=True, data_only=True)
    try:
        if "DOI_CHIEU_TRUONG" in wb.sheetnames:
            ws = wb["DOI_CHIEU_TRUONG"]
            rows_iter = ws.iter_rows(values_only=True)
            headers = [str(c or "").strip().lower() for c in next(rows_iter, ())]
            col_idx = {h: i for i, h in enumerate(headers) if h}
            for row in rows_iter:
                if not row or all(str(c or "").strip() == "" for c in row):
                    continue

                def _cell(name: str) -> str:
                    i = col_idx.get(name)
                    if i is None or i >= len(row) or row[i] is None:
                        return ""
                    return str(row[i]).strip()

                ma_truong = _cell("ma_truong")
                if not ma_truong:
                    continue
                if ma_truong not in bundle["field_rules"]:
                    logger.warning("Kho E bo qua ma_truong la: %s", ma_truong)
                    continue
                rule = bundle["field_rules"][ma_truong]
                if _cell("ten_hien_thi"):
                    rule["ten_hien_thi"] = _cell("ten_hien_thi")
                tol_raw = _cell("dung_sai")
                if tol_raw:
                    parsed_tol = parse_number_locale(tol_raw)
                    if parsed_tol is not None and parsed_tol >= 0:
                        rule["dung_sai"] = float(parsed_tol)
                muc_do = _cell("muc_do").lower()
                if muc_do in ("cao", "trung bình", "thấp"):
                    rule["muc_do"] = muc_do
                for k in ("goi_y_khi_lech", "goi_y_khi_can_xem", "goi_y_khi_thieu", "can_cu"):
                    val = _cell(k)
                    if val:
                        rule[k] = val
                rule["kich_hoat"] = _truthy(_cell("kich_hoat"), default=True)

        if "CHUNG_TU_BAT_BUOC" in wb.sheetnames:
            ws2 = wb["CHUNG_TU_BAT_BUOC"]
            rows_iter2 = ws2.iter_rows(values_only=True)
            headers2 = [str(c or "").strip().lower() for c in next(rows_iter2, ())]
            col_idx2 = {h: i for i, h in enumerate(headers2) if h}
            loaded_docs = []
            for row in rows_iter2:
                if not row or all(str(c or "").strip() == "" for c in row):
                    continue

                def _cell2(name: str) -> str:
                    i = col_idx2.get(name)
                    if i is None or i >= len(row) or row[i] is None:
                        return ""
                    return str(row[i]).strip()

                doc_code = _cell2("loai_chung_tu").upper()
                if not doc_code:
                    continue
                loaded_docs.append(
                    {
                        "ma_quy_tac": _cell2("ma_quy_tac") or f"REQ_{doc_code}",
                        "loai_hinh": _cell2("loai_hinh") or "Chung",
                        "loai_chung_tu": doc_code,
                        "muc_do_bat_buoc": _cell2("muc_do_bat_buoc") or "Khuyến nghị",
                        "ghi_chu_goi_y": _cell2("ghi_chu_goi_y"),
                        "can_cu": _cell2("can_cu"),
                        "kich_hoat": _truthy(_cell2("kich_hoat"), default=True),
                    }
                )
            if loaded_docs:
                bundle["mandatory_docs"] = loaded_docs
    finally:
        wb.close()

    bundle["source"] = str(xlsx_path)
    return bundle


def load_kho_e_rules(xlsx_path: Path | None = None) -> dict[str, Any]:
    """
    Nạp bộ quy tắc từ kho_e/quy_tac.xlsx, tự động đọc lại khi mtime/size thay đổi.
    Nếu tệp lỗi, bị khóa hoặc vượt 2 MB: giữ bản tốt gần nhất hoặc bộ mặc định, không crash.
    """
    target = Path(xlsx_path or DEFAULT_KHO_E_XLSX_PATH)
    with _KHO_E_LOCK:
        target_str = str(target)
        if not target.exists():
            if _KHO_E_CACHE.get("path") == target_str and _KHO_E_CACHE.get("rules") is not None:
                # Nếu vừa bị xóa, quay lại mặc định
                _KHO_E_CACHE.update({"path": target_str, "mtime": None, "size": None, "rules": None})
            return _default_rules_bundle()

        try:
            st = target.stat()
        except OSError as exc:
            logger.warning("Kho E khong doc duoc stat %s: %s", target_str, exc)
            return copy.deepcopy(_KHO_E_CACHE["rules"]) if _KHO_E_CACHE.get("rules") else _default_rules_bundle()

        if st.st_size > KHO_E_MAX_XLSX_BYTES:
            logger.warning("Kho E vuot qua 2 MB (%s bytes), giu ban truoc hoac mac dinh.", st.st_size)
            return copy.deepcopy(_KHO_E_CACHE["rules"]) if _KHO_E_CACHE.get("rules") else _default_rules_bundle()

        if (
            _KHO_E_CACHE.get("path") == target_str
            and _KHO_E_CACHE.get("mtime") == st.st_mtime
            and _KHO_E_CACHE.get("size") == st.st_size
            and _KHO_E_CACHE.get("rules") is not None
        ):
            return copy.deepcopy(_KHO_E_CACHE["rules"])

        try:
            parsed = _parse_kho_e_workbook(target)
            _KHO_E_CACHE.update(
                {
                    "path": target_str,
                    "mtime": st.st_mtime,
                    "size": st.st_size,
                    "rules": parsed,
                }
            )
            return copy.deepcopy(parsed)
        except Exception as exc:
            logger.warning("Kho E loi doc %s (%s), giu ban tot gan nhat hoac mac dinh.", target_str, exc)
            return copy.deepcopy(_KHO_E_CACHE["rules"]) if _KHO_E_CACHE.get("rules") else _default_rules_bundle()


def parse_number_locale(raw: str, unit_hint: str = "") -> float | None:
    """Đọc số hỗ trợ cả 1,234.50 và 1.234,50; tôn trọng đơn vị MT/CBM có 3 chữ số thập phân."""
    s = str(raw or "").strip()
    if not s:
        return None
    m = re.search(r"[-+]?\d[\d.,\s]*", s)
    if not m:
        return None
    num = re.sub(r"\s+", "", m.group(0))
    if not num or not re.search(r"\d", num):
        return None

    unit_u = str(unit_hint or "").upper()
    three_dec_unit = any(u in unit_u for u in ("MT", "TON", "CBM", "M3"))

    if "," in num and "." in num:
        if num.rfind(",") > num.rfind("."):
            num = num.replace(".", "").replace(",", ".")
        else:
            num = num.replace(",", "")
    elif "," in num:
        parts = num.split(",")
        if len(parts) > 2:
            num = num.replace(",", "")
        else:
            frac = parts[1]
            if len(frac) == 3 and parts[0].lstrip("+-") not in ("0", "") and not three_dec_unit:
                num = parts[0] + frac
            else:
                num = parts[0] + "." + frac
    elif "." in num:
        parts = num.split(".")
        if len(parts) > 2:
            num = num.replace(".", "")
        else:
            frac = parts[1]
            if len(frac) == 3 and parts[0].lstrip("+-") not in ("0", "") and not three_dec_unit:
                num = parts[0] + frac
            else:
                num = parts[0] + "." + frac

    try:
        return float(num)
    except ValueError:
        return None


def _parse_weight_kg(raw: str) -> float | None:
    s = str(raw or "").strip()
    if not s:
        return None
    unit_m = re.search(r"(MT|TONS?|M/T|KGS?|KILOGRAMS?)", s, re.IGNORECASE)
    unit = unit_m.group(1).upper() if unit_m else "KG"
    val = parse_number_locale(s, unit_hint=unit)
    if val is None:
        return None
    if unit.startswith("MT") or unit.startswith("TON") or unit == "M/T":
        return val * 1000.0
    return val


def _normalize_date(raw: str) -> str:
    s = re.sub(r"\s+", " ", str(raw or "").strip())
    if not s:
        return ""
    for fmt in ("%Y-%m-%d", "%Y/%m/%d", "%d/%m/%Y", "%d-%m-%Y", "%d.%m.%Y", "%b %d, %Y", "%B %d, %Y", "%d %b %Y", "%d-%b-%Y", "%b. %d, %Y"):
        try:
            dt = datetime.datetime.strptime(s, fmt)
            return dt.strftime("%Y-%m-%d")
        except ValueError:
            pass
    return s.upper()


def _clean_captured_value(raw: str) -> str:
    s = str(raw or "").replace("\t", " ")
    s = re.sub(r"\s+", " ", s).strip(" :：-–|,;")
    if not s:
        return ""
    m_stop = _STOP_LOOKAHEAD_RE.search(s)
    if m_stop and m_stop.start() > 0:
        s = s[: m_stop.start()].strip(" :：-–|,;")
    if (
        not s
        or not re.search(r"[A-Za-z0-9\u00c0-\u024f\u1e00-\u1eff]", s)
        or _EMPTY_VALUE_RE.match(s)
        or re.match(r"^\(\s*[A-Za-z0-9/.\s]{1,14}\s*\)$", s)
        or _is_known_label(s)
    ):
        return ""
    return s[:180]


def _normalize_doc_num(raw: str) -> str:
    s = str(raw or "").upper().strip()
    s = re.sub(r"\s+", "", s)
    return s


def _normalize_entity_tokens(raw: str) -> set[str]:
    s = str(raw or "").lower()
    s = _LEGAL_SUFFIX_RE.sub(" ", s)
    s = re.sub(r"[^a-z0-9\u00c0-\u024f\u1e00-\u1eff]+", " ", s)
    tokens = {t for t in s.split() if len(t) >= 2}
    return tokens


def _normalize_port_tokens(raw: str) -> set[str]:
    s = str(raw or "").lower()
    s = re.sub(r"\b(?:port\s+of\s+loading|port\s+of\s+discharge|seaport|airport|port|cảng)\b", " ", s)
    s = re.sub(r"[^a-z0-9\u00c0-\u024f\u1e00-\u1eff]+", " ", s)
    return {t for t in s.split() if len(t) >= 2}


def _extract_hs_pairs_from_text(raw: str, require_label: bool = False) -> list[tuple[str, str]]:
    """Trích các cặp (dạng_hiển_thị, chỉ_số) mã HS, không ghép dính số xuyên dấu cách giữa 2 cụm."""
    text = re.sub(r"\b(?:19|20)\d{2}[-/.]\d{1,2}[-/.]\d{1,2}\b", " ", str(raw or ""))
    if require_label:
        pat = re.compile(r"(?i)(?:HS(?:\s*Code)?|Tariff(?:\s*Code)?|Mã\s*HS)\s*[:：#\-]?\s*(\d{4}(?:\.\d{2}){1,3}|\d{6,10})\b")
    else:
        pat = re.compile(r"(?<![A-Za-z0-9\-/\.])(\d{4}(?:\.\d{2}){1,3}|\d{6,10})(?![A-Za-z0-9\-/\.])")
    seen_digits: set[str] = set()
    out: list[tuple[str, str]] = []
    for m in pat.finditer(text):
        disp = m.group(1).strip(".")
        digits = re.sub(r"\D", "", disp)
        if 6 <= len(digits) <= 10 and digits not in seen_digits:
            seen_digits.add(digits)
            out.append((disp, digits))
    return out


def _extract_hs_codes(raw: str) -> list[str]:
    return [digits for _disp, digits in _extract_hs_pairs_from_text(raw, require_label=False)]


def _is_valid_seal(val: str) -> bool:
    """Số chì hợp lệ phải có cả chữ và số, dài tối thiểu 6 ký tự và không phải mã container 4 chữ + 7 số (A10)."""
    s = str(val or "").strip().upper()
    if len(s) < 6 or re.match(r"^[A-Z]{4}\d{7}$", s):
        return False
    return any(ch.isalpha() for ch in s) and any(ch.isdigit() for ch in s)


def _extract_containers_and_seals(raw: str) -> tuple[list[str], list[str]]:
    text = str(raw or "")
    conts = []
    for m in re.finditer(r"\b([A-Z]{4})\s?(\d{7})\b", text.upper()):
        c = m.group(1) + m.group(2)
        if c not in conts:
            conts.append(c)

    seals = []
    for pat in (
        r"(?i)\bSeal\s*(?:No\.?|#)?[ \t]*[:：\-|]?[ \t]*([A-Z0-9][A-Z0-9\-]{5,20})",
        r"(?i)\b[A-Z]{4}\s?\d{7}\s*/\s*([A-Z0-9][A-Z0-9\-]{5,20})\b",
    ):
        for m in re.finditer(pat, text):
            val = m.group(1).strip().upper()
            if _is_valid_seal(val) and val not in seals:
                seals.append(val)
    return conts, seals


def detect_doc_type(filename: str, text: str, tables: list | None = None) -> str:
    """Nhận diện loại chứng từ từ tên tệp, chữ trích xuất và bảng (kể cả ô đánh số C/O)."""
    fname = Path(str(filename or "")).stem.lower()
    head = (str(text or "")[:1800]).lower()
    full_low = (str(text or "")).lower()

    if any(k in head for k in ("certificate of origin", "goods consigned from", "number and date of invoices", "form e", "form d", "form ak", "form cptpp", "form eur.1")):
        return "CO"
    if "commercial invoice" in head or ("invoice no" in head and "packing list" not in head and "bill of lading" not in head):
        return "INVOICE"
    if "packing list" in head or "detailed packing" in head:
        return "PACKING_LIST"
    if any(k in head for k in ("bill of lading", "ocean bill", "air waybill", "arrival notice", "giấy báo hàng đến", "b/l no")):
        return "BL"
    if any(k in head for k in ("sales contract", "purchase contract", "hợp đồng ngoại thương", "hợp đồng mua bán", "contract no")):
        return "CONTRACT"

    if any(k in fname for k in ("co_", "_co", "c_o", "certificate_of_origin", "form_e", "form_d", "c-o")):
        return "CO"
    if any(k in fname for k in ("inv", "invoice", "hoa_don")):
        return "INVOICE"
    if any(k in fname for k in ("pl", "packing", "dong_goi")):
        return "PACKING_LIST"
    if any(k in fname for k in ("bl", "b_l", "lading", "van_don", "awb", "arrival")):
        return "BL"
    if any(k in fname for k in ("contract", "hd", "hop_dong", "sc_")):
        return "CONTRACT"

    if "goods consigned" in full_low or "origin criterion" in full_low:
        return "CO"
    if "bill of lading" in full_low or "shipped on board" in full_low:
        return "BL"
    if "packing list" in full_low:
        return "PACKING_LIST"
    if "commercial invoice" in full_low:
        return "INVOICE"
    if "sales contract" in full_low:
        return "CONTRACT"
    return "OTHER"


_LABEL_FIELD_MAP: list[tuple[str, re.Pattern]] = [
    ("invoice_no", re.compile(r"^(?:invoice\s*no\.?|inv\.?\s*no\.?|số\s*hóa\s*đơn|10\.\s*number\s+and\s+date\s+of\s+invoices|number\s+and\s+date\s+of\s+invoices)$", re.I)),
    ("invoice_date", re.compile(r"^(?:invoice\s*date|date\s+of\s+invoice|ngày\s*hóa\s*đơn)$", re.I)),
    ("contract_no", re.compile(r"^(?:contract\s*no\.?|sales\s*contract\s*no\.?|số\s*hợp\s*đồng)$", re.I)),
    ("bl_no", re.compile(r"^(?:b/?l\s*no\.?|bill\s+of\s+lading\s*no\.?|awb\s*no\.?|số\s*vận\s*đơn)$", re.I)),
    ("seller", re.compile(r"^(?:seller|shipper|exporter|consignor|bên\s*bán|người\s*bán|goods\s+consigned\s+from.*)$", re.I)),
    ("buyer", re.compile(r"^(?:buyer|consignee|importer|bên\s*mua|người\s*mua|goods\s+consigned\s+to.*)$", re.I)),
    ("pol", re.compile(r"^(?:pol|port\s+of\s+loading|loading\s+port|cảng\s*xếp)$", re.I)),
    ("pod", re.compile(r"^(?:pod|port\s+of\s+discharge|discharge\s+port|cảng\s*dỡ|destination\s+port)$", re.I)),
    ("total_packages", re.compile(r"^(?:total\s*packages?|no\.?\s*of\s*packages?|packages?|tổng\s*số\s*kiện)(?:\s*\([^)]{1,16}\))?$", re.I)),
    ("gross_weight", re.compile(r"^(?:gross\s*weight|g\.?w\.?|trọng\s*lượng\s*cả\s*bì)(?:\s*\([^)]{1,16}\))?$", re.I)),
    ("net_weight", re.compile(r"^(?:net\s*weight|n\.?w\.?|trọng\s*lượng\s*tịnh)(?:\s*\([^)]{1,16}\))?$", re.I)),
    ("cbm", re.compile(r"^(?:cbm|measurement|volume|số\s*khối)(?:\s*\([^)]{1,16}\))?$", re.I)),
    ("container_no", re.compile(r"^(?:container\s*no\.?|số\s*container|cntr\s*no\.?)$", re.I)),
    ("seal_no", re.compile(r"^(?:seal\s*no\.?|số\s*seal)$", re.I)),
    ("container_seal", re.compile(r"^(?:container\s*(?:no\.?\s*)?/\s*seal(?:\s*no\.?)?|container\s*(?:&|and)\s*seal)$", re.I)),
    ("goods_hs", re.compile(r"^(?:hs\s*code|mã\s*hs|tariff\s*code)(?:\s*\([^)]{1,16}\))?$", re.I)),
    ("incoterms", re.compile(r"^(?:incoterms?|trade\s*terms?|delivery\s*terms?|điều\s*kiện\s*giao\s*hàng)$", re.I)),
    ("total_amount", re.compile(r"^(?:total\s*amount|total\s*value|invoice\s*value|contract\s*value|tổng\s*trị\s*giá)(?:\s*\([^)]{1,16}\))?$", re.I)),
    ("currency", re.compile(r"^(?:currency|đồng\s*tiền)$", re.I)),
    ("goods_desc", re.compile(r"^(?:description\s+of\s+goods|commodity|tên\s*hàng|mô\s*tả\s*hàng\s*hóa)$", re.I)),
]


def _match_label(cell_text: str) -> str | None:
    clean = re.sub(r"\s+", " ", str(cell_text or "").strip().rstrip(":：#"))
    if not clean or len(clean) > 70:
        return None
    for field_key, pat in _LABEL_FIELD_MAP:
        if pat.match(clean):
            return field_key
    return None


_MULTI_LABEL_LINE_RE = re.compile(
    rf"^(?:(?:{_STOP_LABEL_TEXT})[\s:：#./\-]*)+$",
    re.IGNORECASE,
)


def _is_known_label(text: str) -> bool:
    """Trả True nếu chuỗi là 1 nhãn hoặc nhiều nhãn ghép cùng dòng chứ không phải giá trị dữ liệu (A5)."""
    clean = re.sub(r"\s+", " ", str(text or "").strip().rstrip(":：#"))
    if not clean or len(clean) > 95:
        return False
    if _match_label(clean) is not None or _EXTRA_KNOWN_LABELS_RE.match(clean):
        return True
    return bool(_MULTI_LABEL_LINE_RE.match(clean))


def _assign_if_empty(fields: dict[str, Any], key: str, raw_val: str):
    val = _clean_captured_value(raw_val)
    if not val:
        return
    if key == "invoice_no" and "dated" in val.lower():
        # Ví dụ C/O box 10: "INV-2026-001 dated 2026-10-01"
        m = re.match(r"([A-Za-z0-9\-/._]+)\s+(?:dated|date|ngày)\s+(.+)", val, re.I)
        if m:
            if not fields.get("invoice_no"):
                fields["invoice_no"] = _clean_captured_value(m.group(1))
            if not fields.get("invoice_date"):
                fields["invoice_date"] = _clean_captured_value(m.group(2))
            return
    if not fields.get(key):
        fields[key] = val


_SINGLE_LINE_ENTITY_FIELDS = {
    "invoice_no",
    "invoice_date",
    "contract_no",
    "bl_no",
    "seller",
    "buyer",
    "pol",
    "pod",
    "incoterms",
    "currency",
    "total_packages",
    "gross_weight",
    "net_weight",
    "cbm",
    "total_amount",
}


def _extract_fields_from_tables(tables: list, fields: dict[str, Any]):
    """Bước 1: ưu tiên trích cặp (nhãn, giá trị), ô xếp dọc NHÃN\\nGIÁ TRỊ (PDF 2 cột) và cột bảng."""
    for tbl in tables or []:
        if not isinstance(tbl, list) or not tbl:
            continue
        # 1a. Ô xếp dọc: NHÃN trên dòng đầu, giá trị ngay dòng dưới bên trong cùng ô/cột
        for row in tbl:
            if not isinstance(row, list):
                continue
            for cell in row:
                cell_lines = [ln.strip() for ln in str(cell or "").splitlines() if ln.strip()]
                if len(cell_lines) < 2 or _is_known_label(" ".join(cell_lines)):
                    continue
                idx = 0
                while idx < len(cell_lines):
                    fk = _match_label(cell_lines[idx])
                    if fk:
                        vals: list[str] = []
                        k = idx + 1
                        while k < len(cell_lines) and not _is_known_label(cell_lines[k]):
                            vals.append(cell_lines[k])
                            k += 1
                        if vals:
                            chosen = vals[0] if fk in _SINGLE_LINE_ENTITY_FIELDS else " ".join(vals)
                            _assign_if_empty(fields, fk, chosen)
                        idx = k
                    else:
                        idx += 1

        # 1b. Hàng tiêu đề nhiều cột (multi-column header row)
        if len(tbl) >= 2 and isinstance(tbl[0], list):
            header_map = {}
            for col_i, h_cell in enumerate(tbl[0]):
                fk = _match_label(str(h_cell or ""))
                if fk:
                    header_map[col_i] = fk
            if len(header_map) >= 2:
                for data_row in tbl[1:]:
                    for col_i, fk in header_map.items():
                        if col_i < len(data_row):
                            cell_val = str(data_row[col_i] or "").strip()
                            if fk in _SINGLE_LINE_ENTITY_FIELDS and "\n" in cell_val:
                                cell_val = cell_val.splitlines()[0].strip()
                            _assign_if_empty(fields, fk, cell_val)

        # 1c. Cặp (nhãn, giá trị) cạnh nhau trên cùng dòng
        for row in tbl:
            if not isinstance(row, list):
                continue
            for i in range(len(row) - 1):
                fk = _match_label(str(row[i] or ""))
                if not fk:
                    continue
                nxt = str(row[i + 1] or "").strip()
                if nxt and not _is_known_label(nxt):
                    if fk in _SINGLE_LINE_ENTITY_FIELDS and "\n" in nxt:
                        nxt = nxt.splitlines()[0].strip()
                    _assign_if_empty(fields, fk, nxt)


_LINE_REGEX_RULES: list[tuple[str, re.Pattern]] = [
    ("invoice_no", re.compile(r"(?i)(?:10\.\s*)?(?:Number\s+and\s+date\s+of\s+invoices|Commercial\s+Invoice\s+No\.?|Invoice\s+No\.?|Inv\.?\s*No\.?|Số\s*hóa\s*đơn)\s*[:：#]?\s*([^\n]+)")),
    ("invoice_date", re.compile(r"(?i)(?:Invoice\s+Date|Date\s+of\s+Invoice|Ngày\s*hóa\s*đơn)\s*[:：]?\s*([^\n]+)")),
    ("contract_no", re.compile(r"(?i)(?:Sales\s+Contract\s+No\.?|Contract\s+No\.?|Số\s*hợp\s*đồng)\s*[:：#]?\s*([^\n]+)")),
    ("bl_no", re.compile(r"(?i)(?:B/?L\s+No\.?|Bill\s+of\s+Lading\s+No\.?|AWB\s+No\.?|Số\s*vận\s*đơn)\s*[:：#]?\s*([^\n]+)")),
    ("seller", re.compile(r"(?i)(?:1\.\s*Goods\s+consigned\s+from(?:\s*\([^)]*\))?|Seller|Shipper|Exporter|Consignor|Bên\s*bán|Người\s*bán)\s*[:：]?\s*([^\n]+)")),
    ("buyer", re.compile(r"(?i)(?:2\.\s*Goods\s+consigned\s+to(?:\s*\([^)]*\))?|Buyer|Consignee|Importer|Bên\s*mua|Người\s*mua)\s*[:：]?\s*([^\n]+)")),
    ("pol", re.compile(r"(?i)(?:Port\s+of\s+Loading|Loading\s+Port|\bPOL\b|Cảng\s*xếp)\s*[:：]?\s*([^\n]+)")),
    ("pod", re.compile(r"(?i)(?:Port\s+of\s+Discharge|Discharge\s+Port|\bPOD\b|Cảng\s*dỡ)\s*[:：]?\s*([^\n]+)")),
    ("total_packages", re.compile(r"(?i)(?:Total\s+(?:No\.?\s+of\s+)?Packages?|No\.?\s+of\s+Packages?|Tổng\s+số\s+kiện)\s*[:：]?\s*([^\n]+)")),
    ("gross_weight", re.compile(r"(?i)(?:Total\s+)?(?:Gross\s+Weight|\bG\.?W\.?\b|Trọng\s*lượng\s*cả\s*bì)\s*[:：]?\s*([^\n]+)")),
    ("net_weight", re.compile(r"(?i)(?:Total\s+)?(?:Net\s+Weight|\bN\.?W\.?\b|Trọng\s*lượng\s*tịnh)\s*[:：]?\s*([^\n]+)")),
    ("cbm", re.compile(r"(?i)(?:Total\s+)?(?:Measurement|Volume|\bCBM\b|Số\s*khối)\s*[:：]?\s*([^\n]+)")),
    ("container_seal", re.compile(r"(?i)(?:Container\s*(?:/|and|&)?\s*Seal(?:\s+No\.?)?|Container\s+No\.?)\s*[:：#]?\s*([^\n]+)")),
    ("goods_hs", re.compile(r"(?i)(?:HS\s*Code|Tariff\s*Code|Mã\s*HS)\s*[:：]?\s*([^\n]+)")),
    ("incoterms", re.compile(r"(?i)(?:Incoterms?(?:\s*20\d{2})?|Delivery\s*Terms?|Trade\s*Terms?|Điều\s*kiện\s*giao\s*hàng)\s*[:：]?\s*([^\n]+)")),
    ("total_amount", re.compile(r"(?i)(?:Total\s+(?:Invoice\s+|Contract\s+)?(?:Amount|Value)|Tổng\s*trị\s*giá)\s*[:：]?\s*([^\n]+)")),
    ("goods_desc", re.compile(r"(?i)(?:Description\s+of\s+Goods|Commodity|Tên\s*hàng|Mô\s*tả\s*hàng\s*hóa)\s*[:：]?\s*([^\n]+)")),
]


def extract_fields_from_document(doc: dict[str, Any]) -> dict[str, Any]:
    """Trích xuất đầy đủ các trường nghiệp vụ từ 1 chứng từ (bảng trước, regex dòng sau)."""
    text = str(doc.get("text") or "")
    tables = doc.get("tables") or []
    filename = str(doc.get("filename") or "")
    doc_type = detect_doc_type(filename, text, tables)

    fields: dict[str, Any] = {"doc_type": doc_type}
    _extract_fields_from_tables(tables, fields)

    lines = text.splitlines()
    for idx, line in enumerate(lines):
        stripped = line.strip()
        if not stripped:
            continue
        for key, pat in _LINE_REGEX_RULES:
            if fields.get(key):
                continue
            m = pat.search(stripped)
            if m:
                captured = m.group(1).strip()
                # Hỗ trợ nhãn ở dòng i và giá trị ở dòng i+1 (bỏ qua nếu phần lấy được chính là nhãn cột bên)
                if (not captured or _is_known_label(captured)) and idx + 1 < len(lines):
                    nxt_raw = lines[idx + 1].strip()
                    nxt = re.split(r"\s{2,}|\t+", nxt_raw)[0].strip() if nxt_raw else ""
                    if nxt and not _is_known_label(nxt):
                        captured = nxt
                    else:
                        captured = ""
                _assign_if_empty(fields, key, captured)

    # Hợp nhất Container & Seal từ toàn văn + trường trích từ bảng (container_no, seal_no, container_seal) (A12)
    c_raw = " ".join(filter(None, [str(fields.get("container_seal") or ""), text]))
    conts, seals = _extract_containers_and_seals(c_raw)
    if fields.get("container_no"):
        for m_c in re.finditer(r"\b([A-Z]{4})\s?(\d{7})\b", str(fields["container_no"]).upper()):
            cc = m_c.group(1) + m_c.group(2)
            if cc not in conts:
                conts.append(cc)
    if fields.get("seal_no"):
        for tok in re.split(r"[\s,;/|]+", str(fields["seal_no"]).strip().upper()):
            if _is_valid_seal(tok) and tok not in seals:
                seals.append(tok)
    fields["_containers"] = conts
    fields["_seals"] = seals
    if conts or seals:
        parts = []
        if conts:
            parts.append("Cont: " + ", ".join(conts))
        if seals:
            parts.append("Seal: " + ", ".join(seals))
        fields["container_seal"] = " / ".join(parts)

    # Mã HS & tên hàng (tách riêng từng cụm trước khi bóc mã HS, giữ dạng hiển thị như 0304.62)
    hs_pairs: list[tuple[str, str]] = []
    seen_hs_digits: set[str] = set()

    def _add_pairs(pairs: list[tuple[str, str]]):
        for disp, digits in pairs:
            if digits not in seen_hs_digits:
                seen_hs_digits.add(digits)
                hs_pairs.append((disp, digits))

    if fields.get("goods_hs"):
        _add_pairs(_extract_hs_pairs_from_text(str(fields["goods_hs"]), require_label=False))
    if fields.get("goods_desc"):
        _add_pairs(_extract_hs_pairs_from_text(str(fields["goods_desc"]), require_label=True))
    _add_pairs(_extract_hs_pairs_from_text(text, require_label=True))

    fields["_hs_codes"] = [digits for _disp, digits in hs_pairs]
    hs_displays = [disp for disp, _digits in hs_pairs]
    desc_short = ""
    if fields.get("goods_desc"):
        desc_short = re.split(r"(?i)\b(?:HS\s*Code|Carrying\s+temperature|SHIPPER'?S\s+LOAD)\b", str(fields["goods_desc"]))[0].strip(" :：-–|,;")
    if hs_displays:
        fields["goods_hs"] = ", ".join(hs_displays) + (f" ({desc_short})" if desc_short else "")
    elif fields.get("goods_desc"):
        fields["goods_hs"] = str(fields["goods_desc"])

    # Đồng tiền, trị giá & Incoterms
    amt_str = str(fields.get("total_amount") or "")
    inco_str = str(fields.get("incoterms") or "")
    curr_str = str(fields.get("currency") or "")
    m_inco = re.search(r"\b(EXW|FCA|FAS|FOB|CFR|CIF|CPT|CIP|DAP|DPU|DDP)\b", inco_str or text, re.I)
    if m_inco:
        fields["_incoterm"] = m_inco.group(1).upper()
    m_curr = re.search(r"\b(USD|EUR|CNY|RMB|VND|JPY|GBP|SGD|KRW)\b", curr_str or amt_str or text, re.I)
    if m_curr:
        fields["_currency"] = m_curr.group(1).upper()
    if amt_str:
        parsed_amt = parse_number_locale(amt_str, unit_hint=fields.get("_currency", ""))
        if parsed_amt is not None:
            fields["_total_amount_num"] = parsed_amt
    if fields.get("_total_amount_num") is not None or fields.get("_incoterm") or fields.get("_currency"):
        fields["total_value_incoterms"] = " ".join(
            p for p in [
                fields.get("_incoterm", ""),
                fields.get("_currency", ""),
                f"{fields['_total_amount_num']:,.2f}" if fields.get("_total_amount_num") is not None else "",
            ] if p
        )

    # Giá trị số chuẩn hóa
    if fields.get("total_packages"):
        fields["_packages_num"] = parse_number_locale(str(fields["total_packages"]))
    if fields.get("gross_weight"):
        fields["_gw_kg"] = _parse_weight_kg(str(fields["gross_weight"]))
    if fields.get("net_weight"):
        fields["_nw_kg"] = _parse_weight_kg(str(fields["net_weight"]))
    if fields.get("cbm"):
        fields["_cbm_num"] = parse_number_locale(str(fields["cbm"]), unit_hint="CBM")
    if fields.get("invoice_date"):
        fields["_invoice_date_norm"] = _normalize_date(str(fields["invoice_date"]))

    return fields


def _compare_values_for_field(
    field_key: str,
    extracted_docs: list[dict[str, Any]],
    rule: dict[str, Any],
) -> tuple[str, dict[str, str], str]:
    """Đối chiếu 1 trường trên các chứng từ đọc được; trả về (status, per_doc_display, note)."""
    per_doc: dict[str, str] = {}
    tol = float(rule.get("dung_sai") or 0.0)

    if field_key == "gw_ge_nw":
        bad_docs = []
        equal_docs = []
        checked = 0
        for d in extracted_docs:
            f = d["fields"]
            fname = d["filename"]
            gw = f.get("_gw_kg")
            nw = f.get("_nw_kg")
            if gw is not None and nw is not None:
                checked += 1
                per_doc[fname] = f"GW {gw:g} kg / NW {nw:g} kg"
                if gw < nw - 1e-6:
                    bad_docs.append(fname)
                elif abs(gw - nw) <= 1e-6:
                    equal_docs.append(fname)
        if checked == 0:
            return "thiếu", per_doc, "Chưa có chứng từ nào đủ đồng thời GW và NW."
        if bad_docs:
            return "lệch", per_doc, f"GW nhỏ hơn NW tại: {', '.join(bad_docs)}."
        if equal_docs:
            return "cần xem", per_doc, f"GW bằng đúng NW tại: {', '.join(equal_docs)}."
        return "khớp", per_doc, "GW >= NW hợp lệ trên mọi chứng từ có số liệu."

    if field_key == "co_invoice_link":
        inv_vals = []
        co_vals = []
        for d in extracted_docs:
            f = d["fields"]
            dtype = f.get("doc_type")
            if dtype == "INVOICE" and f.get("invoice_no"):
                per_doc[d["filename"]] = str(f["invoice_no"])
                inv_vals.append(_normalize_doc_num(f["invoice_no"]))
            elif dtype == "CO" and f.get("invoice_no"):
                per_doc[d["filename"]] = str(f["invoice_no"])
                co_vals.append(_normalize_doc_num(f["invoice_no"]))
        if not co_vals or not inv_vals:
            return "thiếu", per_doc, "Thiếu C/O hoặc Invoice để đối chiếu số hóa đơn."
        if set(co_vals) == set(inv_vals) and len(set(inv_vals)) == 1:
            return "khớp", per_doc, "Số hóa đơn trên C/O khớp 100% với Commercial Invoice."
        return "lệch", per_doc, "Số hóa đơn trên C/O không khớp Commercial Invoice."

    if field_key in ("invoice_no", "contract_no", "bl_no"):
        norms = []
        for d in extracted_docs:
            val = d["fields"].get(field_key)
            if val:
                per_doc[d["filename"]] = str(val)
                norms.append(_normalize_doc_num(str(val)))
        if len(norms) < 2:
            return "thiếu", per_doc, "Chưa đủ từ 2 chứng từ có số hiệu để đối chiếu chéo."
        if len(set(norms)) == 1:
            return "khớp", per_doc, "Trùng khớp 100%."
        return "lệch", per_doc, "Số chứng từ khác nhau giữa các tệp."

    if field_key == "invoice_date":
        norms = []
        for d in extracted_docs:
            raw = d["fields"].get("invoice_date")
            if raw:
                per_doc[d["filename"]] = str(raw)
                norms.append(d["fields"].get("_invoice_date_norm") or str(raw).strip().upper())
        if len(norms) < 2:
            return "thiếu", per_doc, "Chưa đủ từ 2 chứng từ có ngày hóa đơn."
        if len(set(norms)) == 1:
            return "khớp", per_doc, "Ngày hóa đơn trùng khớp."
        return "lệch", per_doc, "Ngày hóa đơn lệch nhau."

    if field_key in ("seller", "buyer", "pol", "pod"):
        tok_sets = []
        for d in extracted_docs:
            raw = d["fields"].get(field_key)
            if raw:
                per_doc[d["filename"]] = str(raw)
                tset = _normalize_port_tokens(str(raw)) if field_key in ("pol", "pod") else _normalize_entity_tokens(str(raw))
                if tset:
                    tok_sets.append(tset)
        if len(tok_sets) < 2:
            return "thiếu", per_doc, "Chưa đủ từ 2 chứng từ có thông tin để đối chiếu."
        if all(s == tok_sets[0] for s in tok_sets[1:]):
            return "khớp", per_doc, "Tên khớp theo tập từ sau khi chuẩn hóa."
        # Kiểm tra bao hàm hoặc giao lớn: CHỈ báo "cần xem", KHÔNG báo "khớp"
        base = tok_sets[0]
        all_overlap = all(len(base & s) / max(1, len(base | s)) >= 0.45 or base.issubset(s) or s.issubset(base) for s in tok_sets[1:])
        if all_overlap:
            return "cần xem", per_doc, "Gần khớp / bao hàm một phần; không tự kết luận khớp."
        return "lệch", per_doc, "Tên/cảng khác nhau rõ rệt giữa các chứng từ."

    if field_key in ("total_packages", "gross_weight", "net_weight", "cbm"):
        num_key = {
            "total_packages": "_packages_num",
            "gross_weight": "_gw_kg",
            "net_weight": "_nw_kg",
            "cbm": "_cbm_num",
        }[field_key]
        nums = []
        for d in extracted_docs:
            val = d["fields"].get(num_key)
            if val is not None:
                unit = " kg" if field_key in ("gross_weight", "net_weight") else ""
                per_doc[d["filename"]] = f"{d['fields'].get(field_key)} (={val:g}{unit})" if unit else str(d["fields"].get(field_key))
                nums.append(float(val))
        if len(nums) < 2:
            return "thiếu", per_doc, "Chưa đủ từ 2 chứng từ có số liệu để đối chiếu."
        diff = max(nums) - min(nums)
        if diff <= tol + 1e-9:
            note = f"Chênh lệch {diff:g} nằm trong dung sai <= {tol:g}." if diff > 0 else "Số liệu trùng khớp 100%."
            return "khớp", per_doc, note
        return "lệch", per_doc, f"Chênh lệch {diff:g}, vượt dung sai {tol:g}."

    if field_key == "container_seal":
        cont_sets = []
        seal_sets = []
        for d in extracted_docs:
            f = d["fields"]
            conts = f.get("_containers") or []
            seals = f.get("_seals") or []
            if conts or seals:
                per_doc[d["filename"]] = str(f.get("container_seal") or "")
                cont_sets.append(set(conts))
                seal_sets.append(set(seals))
        if len(cont_sets) < 2:
            return "thiếu", per_doc, "Cần ít nhất 2 chứng từ (ví dụ PL và B/L) có số Container/Seal."
        cont_match = all(cs == cont_sets[0] for cs in cont_sets[1:]) and bool(cont_sets[0])
        non_empty_seals = [ss for ss in seal_sets if ss]
        seal_match = (len(non_empty_seals) < 2) or all(ss == non_empty_seals[0] for ss in non_empty_seals[1:])
        if not cont_match or not seal_match:
            return "lệch", per_doc, "Số Container hoặc số Seal không trùng khớp 100%."
        if len(non_empty_seals) < len(cont_sets):
            return "cần xem", per_doc, "Container khớp, nhưng một chứng từ chưa ghi số Seal."
        return "khớp", per_doc, "Số Container và số Seal khớp 100%."

    if field_key == "goods_hs":
        hs_sets = []
        for d in extracted_docs:
            f = d["fields"]
            hs_list = f.get("_hs_codes") or []
            if f.get("goods_hs"):
                per_doc[d["filename"]] = str(f["goods_hs"])
            if hs_list:
                hs_sets.append(set(hs_list))
        if len(hs_sets) < 2:
            return "thiếu", per_doc, "Chưa đủ từ 2 chứng từ có mã HS để đối chiếu."
        if all(s == hs_sets[0] for s in hs_sets[1:]):
            return "khớp", per_doc, "Mã HS trùng khớp hoàn toàn."
        # Kiểm tra trùng 4-6 số đầu nhưng lệch các số sau -> cần xem
        all_codes = sorted({c for s in hs_sets for c in s})
        prefix4 = {c[:4] for c in all_codes}
        if len(prefix4) == 1:
            return "cần xem", per_doc, "Các mã HS trùng 4–6 số đầu nhưng khác nhau ở các số sau (đến 8 số)."
        return "lệch", per_doc, "Mã HS khác nhau ngay từ nhóm 4 số đầu."

    if field_key == "total_value_incoterms":
        target_docs = [d for d in extracted_docs if d["fields"].get("doc_type") in ("CONTRACT", "INVOICE")] or extracted_docs
        incos = []
        currs = []
        amts = []
        for d in target_docs:
            f = d["fields"]
            if f.get("total_value_incoterms"):
                per_doc[d["filename"]] = str(f["total_value_incoterms"])
            if f.get("_incoterm"):
                incos.append(f["_incoterm"])
            if f.get("_currency"):
                currs.append(f["_currency"])
            if f.get("_total_amount_num") is not None:
                amts.append(float(f["_total_amount_num"]))
        if len(per_doc) < 2:
            return "thiếu", per_doc, "Cần cả Hợp đồng và Invoice có tổng trị giá/Incoterms để đối chiếu."
        if (len(set(currs)) > 1) or (len(set(incos)) > 1):
            return "lệch", per_doc, "Điều kiện Incoterms hoặc đồng tiền không khớp giữa Hợp đồng và Invoice."
        if len(amts) >= 2 and (max(amts) - min(amts)) > tol + 1e-9:
            return "lệch", per_doc, f"Tổng trị giá lệch {max(amts) - min(amts):,.2f}."
        if not incos or len(amts) < 2:
            return "cần xem", per_doc, "Thiếu đủ cả Incoterms và tổng tiền trên ít nhất một chứng từ."
        return "khớp", per_doc, "Tổng trị giá, đồng tiền và Incoterms trùng khớp."

    return "thiếu", per_doc, ""


def evaluate_session_rules(
    session_docs: list[dict[str, Any]],
    trade_type: str = "Xuất nhập khẩu",
    mode: str = "machine",
    kho_e_path: Path | None = None,
) -> dict[str, Any]:
    """
    Chạy bộ đối chiếu quy tắc D-03 trên mọi tệp trong phiên.
    Mỗi phần tử trong `session_docs` gồm:
      {"filename": str, "status": str, "reason": str, "text": str, "tables": list, "isScan": bool}
    Kết quả luôn ghi rõ 'sơ bộ'.
    """
    bundle = load_kho_e_rules(kho_e_path)
    field_rules = bundle["field_rules"]
    mandatory_docs = bundle["mandatory_docs"]

    readable_docs: list[dict[str, Any]] = []
    file_statuses: list[dict[str, Any]] = []
    has_scan_or_image = False

    for doc in session_docs:
        fname = str(doc.get("filename") or "")
        status = str(doc.get("status") or "không đọc được")
        reason = str(doc.get("reason") or "")
        if status in ("AI đọc", "cần đăng nhập để AI đọc") or doc.get("isScan"):
            has_scan_or_image = True

        doc_type = "OTHER"
        if status == "đọc được":
            fields = extract_fields_from_document(doc)
            doc_type = fields.get("doc_type", "OTHER")
            readable_docs.append(
                {
                    "filename": fname,
                    "doc_type": doc_type,
                    "fields": fields,
                }
            )
        else:
            doc_type = detect_doc_type(fname, "")

        file_statuses.append(
            {
                "filename": fname,
                "docType": doc_type,
                "docTypeLabel": DOC_TYPE_LABELS.get(doc_type, doc_type),
                "status": status,
                "reason": reason,
            }
        )

    unreadable_count = sum(1 for f in file_statuses if f["status"] == "không đọc được")
    criteria_rows: list[dict[str, Any]] = []
    counts = {"khớp": 0, "cần xem": 0, "lệch": 0, "thiếu": 0, "không đọc được": 0}

    for field_key in FIELD_ORDER:
        rule = field_rules.get(field_key)
        if not rule or not rule.get("kich_hoat", True):
            continue
        if not readable_docs:
            st = "không đọc được" if unreadable_count > 0 else "thiếu"
            per_doc = {}
            note = (
                "xem phần AI nhận xét"
                if (mode == "ai" and has_scan_or_image)
                else ("Không có tệp chữ đọc được để đối chiếu." if unreadable_count else "Chưa có tệp đọc được.")
            )
        else:
            st, per_doc, note = _compare_values_for_field(field_key, readable_docs, rule)

        suggestion = ""
        if st == "lệch":
            suggestion = rule.get("goi_y_khi_lech", "")
        elif st == "cần xem":
            suggestion = rule.get("goi_y_khi_can_xem", "")
        elif st == "thiếu":
            suggestion = rule.get("goi_y_khi_thieu", "")

        counts[st] = counts.get(st, 0) + 1
        criteria_rows.append(
            {
                "maTruong": field_key,
                "tieuChi": rule.get("ten_hien_thi", field_key),
                "trangThai": st,
                "mucDo": rule.get("muc_do", "trung bình"),
                "giaTriTheoChungTu": per_doc,
                "ghiChu": note,
                "goiY": suggestion,
                "canCu": rule.get("can_cu", ""),
            }
        )

    # Kiểm tra danh mục chứng từ bắt buộc theo kho_e
    present_types = {d["doc_type"] for d in readable_docs} | {
        f["docType"] for f in file_statuses if f["status"] in ("AI đọc", "cần đăng nhập để AI đọc")
    }
    missing_mandatory = []
    trade_low = str(trade_type or "").lower()
    for m_rule in mandatory_docs:
        if not m_rule.get("kich_hoat", True):
            continue
        lh = str(m_rule.get("loai_hinh") or "Chung").strip().lower()
        if lh != "chung" and lh not in trade_low and "xuất nhập khẩu" not in trade_low:
            continue
        req_type = m_rule.get("loai_chung_tu", "")
        if req_type and req_type not in present_types:
            missing_mandatory.append(
                {
                    "maQuyTac": m_rule.get("ma_quy_tac", ""),
                    "loaiChungTu": DOC_TYPE_LABELS.get(req_type, req_type),
                    "mucDo": m_rule.get("muc_do_bat_buoc", ""),
                    "goiY": m_rule.get("ghi_chu_goi_y", ""),
                    "canCu": m_rule.get("can_cu", ""),
                }
            )

    manual_review_items = [
        "Mô tả hàng hóa chi tiết giữa các chứng từ: chưa đối chiếu tự động (chuyển phần AI nhận xét).",
        "Đơn giá & số lượng từng dòng hàng: chưa đối chiếu tự động (chuyển phần AI nhận xét).",
        "Điều khoản thanh toán & ngân hàng thụ hưởng: chưa đối chiếu tự động (chuyển phần AI nhận xét).",
    ]

    scan_note = ""
    if has_scan_or_image:
        if mode == "ai":
            scan_note = "Các tệp ảnh chụp hoặc PDF scan không nằm trong bảng đối chiếu chữ của máy; xem phần AI nhận xét."
        else:
            scan_note = "PDF này là bản scan / ảnh chụp: cần đăng nhập để AI đọc."

    summary_text = (
        f"Kết quả kiểm tra sơ bộ ({len(file_statuses)} tệp trong phiên): "
        f"{counts['khớp']} khớp · {counts['cần xem']} cần xem · "
        f"{counts['lệch']} lệch · {counts['thiếu']} thiếu"
        + (f" · {counts['không đọc được']} không đọc được" if counts["không đọc được"] else "")
        + "."
    )

    return {
        "preliminary": True,
        "summary": summary_text,
        "scanNote": scan_note,
        "files": file_statuses,
        "criteria": criteria_rows,
        "missingMandatoryDocs": missing_mandatory,
        "manualReviewItems": manual_review_items,
        "counts": counts,
    }
