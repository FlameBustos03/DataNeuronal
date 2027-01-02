#!/bin/bash

# Neural Tree Market Prediction System - Startup Script
# This script starts both backend and frontend in separate terminals

set -e

# Flask listens on loopback unless FLASK_HOST=0.0.0.0 is set explicitly.
export FLASK_HOST="${FLASK_HOST:-127.0.0.1}"
case "$FLASK_HOST" in
  127.0.0.1|localhost|0.0.0.0) ;;
  *) echo "FLASK_HOST debe ser 127.0.0.1 o 0.0.0.0." >&2; exit 1 ;;
esac


echo "🧠 Neural Tree Market Prediction System"
echo "========================================"
echo ""

# Colors
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if port 5000 is in use
if lsof -Pi :5001 -sTCP:LISTEN -t >/dev/null 2>&1 ; then
    echo -e "${YELLOW}⚠️  Port 5001 is already in use. Killing existing process...${NC}"
    lsof -ti:5001 | xargs kill -9 2>/dev/null || true
    sleep 1
fi

# Check if port 3000 is in use
if lsof -Pi :3000 -sTCP:LISTEN -t >/dev/null 2>&1 ; then
    echo -e "${YELLOW}⚠️  Port 3000 is already in use. Killing existing process...${NC}"
    lsof -ti:3000 | xargs kill -9 2>/dev/null || true
    sleep 1
fi

echo -e "${GREEN}✅ Ports cleared${NC}"
echo ""

# Activate Python virtual environment
echo -e "${BLUE}🔧 Activating Python environment...${NC}"
source venv/bin/activate

# Start backend in a new terminal
echo -e "${BLUE}🚀 Starting Backend (Flask)...${NC}"
osascript -e "tell app \"Terminal\" to do script \"cd '$(pwd)' && source venv/bin/activate && FLASK_HOST=$FLASK_HOST python3 backend/app.py\"" 2>/dev/null || {
    echo -e "${YELLOW}Could not open new terminal. Running backend in background...${NC}"
    python3 backend/app.py &
    BACKEND_PID=$!
}

sleep 3

# Start frontend in a new terminal
echo -e "${BLUE}⚛️  Starting Frontend (React)...${NC}"
osascript -e "tell app \"Terminal\" to do script \"cd '$(pwd)/frontend' && npm start\"" 2>/dev/null || {
    echo -e "${YELLOW}Could not open new terminal. Running frontend in background...${NC}"
    cd frontend && npm start &
    FRONTEND_PID=$!
}

echo ""
echo -e "${GREEN}✅ System started!${NC}"
echo ""
echo "📍 Access the application:"
echo -e "   Frontend:  ${BLUE}http://localhost:3000${NC}"
echo -e "   Backend:   ${BLUE}http://localhost:5001${NC}"
echo ""
echo "📊 Features:"
echo "   🧠 Live neural tree visualization"
echo "   💹 Real-time market updates via WebSocket"
echo "   🔴🟢 Dynamic bubble movement based on RSI"
echo "   📈 Volume-based sizing"
echo ""
echo "Press Ctrl+C to stop all services"
echo ""

# Wait for backend and frontend
if [ ! -z "$BACKEND_PID" ] && [ ! -z "$FRONTEND_PID" ]; then
    wait
fi
