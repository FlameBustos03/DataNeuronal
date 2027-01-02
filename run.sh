#!/bin/bash
# Neural Tree Stack Launcher
# Runs backend (Flask) and frontend (Python server) without npm

set -e

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
VENV_DIR="$PROJECT_DIR/venv"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}╔════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║  Neural Tree - Full Stack (No NPM)            ║${NC}"
echo -e "${BLUE}╚════════════════════════════════════════════════╝${NC}\n"

# Flask listens on loopback unless FLASK_HOST=0.0.0.0 is set explicitly.
export FLASK_HOST="${FLASK_HOST:-127.0.0.1}"

# Kill existing processes
echo -e "${YELLOW}🧹 Cleaning up existing processes...${NC}"
lsof -ti:5001 | xargs kill -9 2>/dev/null || true
lsof -ti:3000 | xargs kill -9 2>/dev/null || true
sleep 1
echo -e "${GREEN}✅ Ports cleaned${NC}\n"

# Activate virtual environment
echo -e "${YELLOW}🐍 Activating Python environment...${NC}"
source "$VENV_DIR/bin/activate"
echo -e "${GREEN}✅ Python venv activated${NC}\n"

# Start Backend (Flask)
echo -e "${YELLOW}🚀 Starting Flask Backend (port 5001)...${NC}"
cd "$PROJECT_DIR"
python3 backend/app.py > /tmp/flask.log 2>&1 &
BACKEND_PID=$!
echo -e "${GREEN}✅ Flask started (PID: $BACKEND_PID)${NC}"
sleep 2

# Verify backend is running
if ! kill -0 $BACKEND_PID 2>/dev/null; then
    echo -e "${RED}❌ Backend failed to start${NC}"
    cat /tmp/flask.log
    exit 1
fi

# Start Frontend (Python Server)
echo -e "${YELLOW}🎨 Starting Frontend Server (port 3000)...${NC}"
cd "$PROJECT_DIR"
python3 server.py > /tmp/frontend.log 2>&1 &
FRONTEND_PID=$!
echo -e "${GREEN}✅ Frontend started (PID: $FRONTEND_PID)${NC}"
sleep 1

# Verify frontend is running
if ! kill -0 $FRONTEND_PID 2>/dev/null; then
    echo -e "${RED}❌ Frontend failed to start${NC}"
    cat /tmp/frontend.log
    kill $BACKEND_PID 2>/dev/null || true
    exit 1
fi

echo -e "\n${GREEN}╔════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║  🎉 Stack is running!                         ║${NC}"
echo -e "${GREEN}╠════════════════════════════════════════════════╣${NC}"
echo -e "${GREEN}║  🌐 Frontend: http://localhost:3000           ║${NC}"
echo -e "${GREEN}║  ⚙️  Backend:  http://localhost:5001           ║${NC}"
echo -e "${GREEN}║  📊 Logs:                                      ║${NC}"
echo -e "${GREEN}║     tail -f /tmp/flask.log                    ║${NC}"
echo -e "${GREEN}║     tail -f /tmp/frontend.log                 ║${NC}"
echo -e "${GREEN}║                                                ║${NC}"
echo -e "${GREEN}║  Press Ctrl+C to stop all services             ║${NC}"
echo -e "${GREEN}╚════════════════════════════════════════════════╝${NC}\n"

# Handle Ctrl+C
trap "echo -e '\n${YELLOW}Stopping services...${NC}'; kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; echo -e '${GREEN}✅ All services stopped${NC}'; exit 0" SIGINT

# Keep script running
wait
