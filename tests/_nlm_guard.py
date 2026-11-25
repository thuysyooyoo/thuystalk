# -*- coding: utf-8 -*-
"""Chốt chặn test C1: cấm mọi lời gọi subprocess tới `nlm` hoặc Python của notebooklm-mcp-cli khi chưa mock."""

from __future__ import annotations

import subprocess
from pathlib import Path

FAKE_KHO_E_UUID = "00000000-0000-4000-8000-0000000000e5"

_ORIG_RUN = subprocess.run
_ORIG_POPEN = subprocess.Popen
_INSTALLED = False


class BlockedNlmSubprocessError(BaseException):
    """Ngoại lệ mức BaseException để khối try/except Exception không thể nuốt lỗi gọi nlm thật khi test."""


def _is_blocked_nlm_cmd(args) -> str | None:
    if isinstance(args, (list, tuple)):
        parts = [str(x or "") for x in args]
        exe_name = Path(parts[0]).name.lower() if parts else ""
        joined = " ".join(parts).lower()
    else:
        parts = [str(args or "")]
        exe_name = Path(parts[0].split()[0]).name.lower() if parts[0].strip() else ""
        joined = parts[0].lower()

    if exe_name in ("nlm", "nlm.exe"):
        return f"nlm CLI ({parts[:3]})"
    if "notebooklm-mcp-cli" in joined or "notebooklm_tools" in joined:
        return "notebooklm-mcp-cli Python subprocess"
    return None


def _guarded_run(args, *pargs, **kwargs):
    blocked = _is_blocked_nlm_cmd(args)
    if blocked:
        raise BlockedNlmSubprocessError(f"TEST GUARD (C1): blocked unmocked NotebookLM call -> {blocked}")
    return _ORIG_RUN(args, *pargs, **kwargs)


def _guarded_popen(args, *pargs, **kwargs):
    blocked = _is_blocked_nlm_cmd(args)
    if blocked:
        raise BlockedNlmSubprocessError(f"TEST GUARD (C1): blocked unmocked NotebookLM Popen -> {blocked}")
    return _ORIG_POPEN(args, *pargs, **kwargs)


def install_nlm_subprocess_guard():
    global _INSTALLED
    if not _INSTALLED:
        subprocess.run = _guarded_run
        subprocess.Popen = _guarded_popen
        _INSTALLED = True


def uninstall_nlm_subprocess_guard():
    global _INSTALLED
    if _INSTALLED:
        subprocess.run = _ORIG_RUN
        subprocess.Popen = _ORIG_POPEN
        _INSTALLED = False
