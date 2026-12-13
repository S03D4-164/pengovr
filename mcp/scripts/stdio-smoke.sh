#!/usr/bin/env bash
# MCPサーバー(stdio)に対してJSON-RPCでinitialize→tools/list→tools/callを順に送り、
# 実際にツールが呼べることを確認するスモークスクリプト(順次応答待ちのドライバ版)。
set -euo pipefail
cd "$(dirname "$0")/.."
exec node scripts/stdio-smoke.mjs
