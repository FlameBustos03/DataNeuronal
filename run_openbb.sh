#!/usr/bin/env bash
# Local OpenBB 5 API for the macro panel. Binds 127.0.0.1:6900.
# Reads FRED_API_KEY from .env and never prints the value.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

VENV="$ROOT/venv-openbb"
if [[ ! -x "$VENV/bin/openbb-api" ]]; then
  echo "Falta ./venv-openbb con OpenBB 5. Crea el entorno con Python 3.10+ e instala requirements-openbb.txt." >&2
  exit 1
fi

if lsof -nP -iTCP:6900 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "El puerto 6900 ya está en uso. OpenBB debe quedarse en 6900; no se mueve a otro puerto." >&2
  exit 1
fi

if [[ -f "$ROOT/.env" ]]; then
  # Export keys without printing values.
  set -a
  # shellcheck disable=SC1091
  source "$ROOT/.env"
  set +a
fi

if [[ -z "${FRED_API_KEY:-}" || "${FRED_API_KEY}" == "your_fred_key" ]]; then
  echo "FRED_API_KEY no está en .env. El panel macro usa Fed y BLS, que no piden esa clave." >&2
fi

echo "OpenBB 5 → http://127.0.0.1:6900"
exec "$VENV/bin/openbb-api" --host 127.0.0.1 --port 6900
