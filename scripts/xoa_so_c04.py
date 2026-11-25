# -*- coding: utf-8 -*-
"""
Xóa sớm các nguồn C04_ của một email trong sổ Card 04 theo chỉ mục runtime/c04_sources.json (R4-16).
Ví dụ:
  python scripts/xoa_so_c04.py --email khach@example.com --dry-run
  python scripts/xoa_so_c04.py --email khach@example.com
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

import doc_checker_nlm as nlm_mod  # noqa: E402


def early_delete_for_email(
    email: str,
    dry_run: bool = False,
    runtime_dir: Path | None = None,
    nlm_runner=nlm_mod.default_nlm_runner,
) -> dict:
    target_email = str(email or "").strip().lower()
    if not target_email or "@" not in target_email:
        raise ValueError("Email không hợp lệ.")
    rt_dir = Path(runtime_dir or (ROOT_DIR / "runtime"))
    idx_file = nlm_mod._index_path(rt_dir)
    records = nlm_mod._read_source_index_locked(idx_file)
    matched = [r for r in records if str(r.get("email") or "").strip().lower() == target_email]
    source_ids = [str(r.get("source_id") or "").strip() for r in matched if r.get("source_id")]

    if dry_run or not source_ids:
        return {"email": target_email, "dryRun": dry_run, "matched": matched, "deleted": []}

    deleted = nlm_mod.delete_sources_in_batches(source_ids, nlm_runner=nlm_runner)
    if deleted:
        nlm_mod.remove_sources_from_index(deleted, runtime_dir=rt_dir)
    return {"email": target_email, "dryRun": False, "matched": matched, "deleted": deleted}


def main() -> int:
    parser = argparse.ArgumentParser(description="Xóa sớm nguồn C04_ theo email trong runtime/c04_sources.json")
    parser.add_argument("--email", required=True, help="Email tài khoản cần xóa nguồn")
    parser.add_argument("--dry-run", action="store_true", help="Chỉ liệt kê, không xóa thật")
    args = parser.parse_args()

    res = early_delete_for_email(args.email, dry_run=args.dry_run)
    print(f"[XOA_SO_C04] email={res['email']} matched={len(res['matched'])} dry_run={res['dryRun']}")
    for rec in res["matched"]:
        print(f"  - source_id={rec.get('source_id')} session={rec.get('session_short')} createdAt={rec.get('createdAt')}")
    if not res["dryRun"] and res["matched"]:
        print(f"[XOA_SO_C04] deleted={len(res['deleted'])}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
