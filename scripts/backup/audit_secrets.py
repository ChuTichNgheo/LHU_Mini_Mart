#!/usr/bin/env python3
"""Công cụ rà soát bí mật (Secret Hygiene Audit) cho LHU Mini Mart.

Kiểm tra toàn bộ file đang được Git theo dõi (`git ls-files`) nhằm bảo đảm
0 mật khẩu, 0 API key thật và 0 file `.env` / bản sao lưu DB lọt lên GitHub
(tránh bị trừ 1 điểm theo Tiêu chí 6 & 8).
"""

from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]

# Tên file nhạy cảm tuyệt đối không được track trên Git (ngoại trừ *.example)
FORBIDDEN_FILE_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("File .env nhạy cảm", re.compile(r"(^|/)\.env(\.[^/]+)?$")),
    ("Private key / chứng chỉ", re.compile(r"\.(pem|key|p12|pfx)$", re.IGNORECASE)),
    ("File sao lưu CSDL", re.compile(r"\.(dump|sql|sqlite|db)$", re.IGNORECASE)),
    ("WordPress config", re.compile(r"(^|/)wp-config\.php$", re.IGNORECASE)),
]

ALLOWED_ENV_EXAMPLES = re.compile(r"\.env(\.[A-Za-z0-9_-]+)?\.example$")

# Mẫu nhận diện secret thật bị lộ trong mã nguồn
SECRET_CONTENT_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("Private Key Block", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")),
    ("Google AI Studio Auth Key (AQ.)", re.compile(r"\bAQ\.[0-9A-Za-z._-]{30,}\b")),
    ("Legacy Google API Key", re.compile(r"\bAIza[0-9A-Za-z_-]{35}\b")),
    ("AWS Access Key ID", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("GitHub Personal Access Token", re.compile(r"\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b")),
    ("OpenAI / Anthropic Key", re.compile(r"\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{24,}\b")),
    ("Stripe Live Secret Key", re.compile(r"\bsk_live_[0-9a-zA-Z]{24,}\b")),
]

# Bỏ qua file nhị phân / lockfile nặng
SKIP_EXTENSIONS = frozenset({".png", ".jpg", ".jpeg", ".webp", ".ico", ".woff", ".woff2", ".pdf"})


def list_tracked_files(repo_root: Path) -> list[str]:
    result = subprocess.run(
        ["git", "ls-files"],
        cwd=repo_root,
        capture_output=True,
        text=True,
        check=True,
    )
    return [line.strip() for line in result.stdout.splitlines() if line.strip()]


def audit_repository(repo_root: Path = ROOT_DIR) -> list[str]:
    findings: list[str] = []
    tracked_files = list_tracked_files(repo_root)

    for rel_path in tracked_files:
        normalized = rel_path.replace("\\", "/")

        # 1. Kiểm tra tên file cấm
        if not ALLOWED_ENV_EXAMPLES.search(normalized):
            for label, pattern in FORBIDDEN_FILE_PATTERNS:
                if pattern.search(normalized):
                    findings.append(f"[FILE] {label}: {normalized}")

        # 2. Quét nội dung file văn bản
        full_path = repo_root / rel_path
        if not full_path.is_file() or full_path.suffix.lower() in SKIP_EXTENSIONS:
            continue
        # Không tự quét chính pattern trong file audit_secrets.py
        if normalized == "scripts/backup/audit_secrets.py":
            continue

        try:
            content = full_path.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue

        for line_no, line in enumerate(content.splitlines(), start=1):
            for label, pattern in SECRET_CONTENT_PATTERNS:
                if pattern.search(line):
                    findings.append(f"[SECRET] {label} tại {normalized}:{line_no}")

    return findings


def main() -> int:
    findings = audit_repository(ROOT_DIR)
    if findings:
        print(f"[FAIL] Phát hiện {len(findings)} vi phạm rò rỉ bí mật trên Git:", file=sys.stderr)
        for item in findings:
            print(f"  - {item}", file=sys.stderr)
        return 1

    print("[OK] Rà soát Git sạch: 0 file .env/backup nhạy cảm và 0 secret lọt vào Git.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
