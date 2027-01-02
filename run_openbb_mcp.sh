#!/usr/bin/env bash
# Local OpenBB MCP. Read-only data tools. Binds 127.0.0.1:8001.
# No broker, no order routes. Never prints secrets from .env.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

VENV="$ROOT/venv-openbb"
if [[ ! -x "$VENV/bin/openbb-mcp" ]]; then
  echo "Falta openbb-mcp en ./venv-openbb." >&2
  exit 1
fi

if lsof -nP -iTCP:8001 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "El puerto 8001 ya está en uso." >&2
  exit 1
fi

if [[ -f "$ROOT/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$ROOT/.env"
  set +a
fi

echo "OpenBB MCP → http://127.0.0.1:8001"
exec "$VENV/bin/openbb-mcp" --transport streamable-http --host 127.0.0.1 --port 8001
