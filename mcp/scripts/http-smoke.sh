#!/usr/bin/env bash
# HTTPトランスポートのスモーク(認証拒否・initialize・tools/list・tools/call・stdioパリティ)。
set -euo pipefail
cd "$(dirname "$0")/.."
exec node scripts/http-smoke.mjs
