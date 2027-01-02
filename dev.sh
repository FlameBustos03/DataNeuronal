#!/usr/bin/env bash
# One-command local desk: Flask :5001 + Vite :3000
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
log() { echo -e "${GREEN}[dev]${NC} $*"; }
warn() { echo -e "${YELLOW}[dev]${NC} $*"; }

if [[ ! -x "$ROOT/venv/bin/python" ]]; then
  echo "Missing ./venv — create it and pip install -r requirements.txt" >&2
  exit 1
fi

# Flask listens on loopback unless FLASK_HOST=0.0.0.0 is set explicitly.
export FLASK_HOST="${FLASK_HOST:-127.0.0.1}"

# Free ports if leftovers from a prior crash (never kill unrelated hosts)
for port in 5001 3000; do
  if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
    warn "Port $port in use — stopping previous listener"
    lsof -nP -tiTCP:"$port" -sTCP:LISTEN | xargs kill 2>/dev/null || true
    sleep 1
  fi
done

mkdir -p /tmp
BACKEND_LOG=/tmp/dn-backend.log
FRONTEND_LOG=/tmp/dn-frontend.log
: > "$BACKEND_LOG"
: > "$FRONTEND_LOG"

cleanup() {
  warn "Stopping…"
  [[ -n "${BACKEND_PID:-}" ]] && kill "$BACKEND_PID" 2>/dev/null || true
  [[ -n "${FRONTEND_PID:-}" ]] && kill "$FRONTEND_PID" 2>/dev/null || true
  pkill -f "vite --port 3000" 2>/dev/null || true
  pkill -f "backend/app.py" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

log "Backend → http://127.0.0.1:5001  (log $BACKEND_LOG)"
(
  cd "$ROOT"
  if [ -z "${FLASK_ENV:-}" ] && [ -z "${APP_ENV:-}" ]; then
    export FLASK_ENV=development
  fi
  VECLIB_MAXIMUM_THREADS=1 "$ROOT/venv/bin/python" backend/app.py
) >"$BACKEND_LOG" 2>&1 &
BACKEND_PID=$!

# Wait for health
for i in $(seq 1 40); do
  if curl -sf --max-time 1 http://127.0.0.1:5001/api/health >/dev/null 2>&1; then
    log "Backend healthy"
    break
  fi
  if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
    echo "Backend exited early — see $BACKEND_LOG" >&2
    exit 1
  fi
  sleep 0.5
done

log "Frontend (Vite) → http://127.0.0.1:3000  (log $FRONTEND_LOG)"
(
  cd "$ROOT/frontend"
  BROWSER=none npm start
) >"$FRONTEND_LOG" 2>&1 &
FRONTEND_PID=$!

log "Desk starting. Open http://localhost:3000  (Ctrl+C to stop both)"
wait
