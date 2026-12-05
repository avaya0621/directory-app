#!/usr/bin/env bash
set -euo pipefail
python3 -m unittest discover -s tests -v
if command -v docker >/dev/null 2>&1; then docker compose config --quiet; fi
echo "Foundation checks passed. This does not certify production readiness."
