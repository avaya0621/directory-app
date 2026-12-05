#!/usr/bin/env python3
"""Safely spool encrypted pending envelopes from Cloudflare; does NOT acknowledge them.

This is an interim retrieval utility. A later milestone adds decryption, PostgreSQL
commit, and acknowledgement. Never put plaintext contact records in this spool.
"""
from __future__ import annotations

import json
import os
import tempfile
import urllib.error
import urllib.request
import uuid
from pathlib import Path


def main() -> int:
    api_url = os.environ.get("FIELD_API_URL", "").rstrip("/")
    token = os.environ.get("LAPTOP_SYNC_TOKEN", "")
    spool_dir = Path(os.environ.get("FIELD_SYNC_SPOOL", "~/.local/share/field-survey/envelopes")).expanduser()
    if not api_url.startswith("https://") and not api_url.startswith("http://127.0.0.1"):
        raise SystemExit("FIELD_API_URL must be HTTPS (or localhost for development).")
    if len(token) < 32:
        raise SystemExit("Set LAPTOP_SYNC_TOKEN to a long secret (32+ characters).")
    spool_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
    os.chmod(spool_dir, 0o700)
    request = urllib.request.Request(
        f"{api_url}/internal/sync/pending",
        headers={"X-Laptop-Sync-Token": token, "Accept": "application/json"},
        method="GET",
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            payload = json.loads(response.read())
    except urllib.error.HTTPError as exc:
        raise SystemExit(f"Cloud sync request failed with HTTP {exc.code}.") from exc
    except urllib.error.URLError as exc:
        raise SystemExit(f"Cloud sync request failed: {exc.reason}") from exc

    saved = 0
    for item in payload.get("items", []):
        record_id = item.get("recordId", "")
        if not isinstance(record_id, str):
            continue
        try:
            safe_id = str(uuid.UUID(record_id))
        except ValueError:
            continue
        target = spool_dir / f"{safe_id}.json"
        if target.exists():
            continue
        # The response contains encrypted envelopes only. Atomic write prevents partial files.
        fd, temp_name = tempfile.mkstemp(prefix=f".{safe_id}.", suffix=".tmp", dir=spool_dir)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                os.chmod(temp_name, 0o600)
                json.dump(item, handle, separators=(",", ":"))
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(temp_name, target)
            os.chmod(target, 0o600)
            saved += 1
        finally:
            if os.path.exists(temp_name):
                os.unlink(temp_name)
    print(f"Saved {saved} encrypted envelope(s) to {spool_dir}. No records were acknowledged.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
