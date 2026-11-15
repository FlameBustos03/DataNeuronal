# QuantumNeuronalView · Neural Tree · Quant

Local paper trading desk: live crypto (Binance public API), oil/DXY (Yahoo via yfinance), explainable **COMPRA / VENTA / ESPERAR** signals, Neural Tree, confluence, and Lightweight Charts — **not** financial advice and **not** a live broker.

## What is free / live

| Data | Source | Auth |
|------|--------|------|
| Crypto candles, tickers, L2 | Binance public REST/WS (`api.binance.com` → `data-api.binance.vision`) | None |
| WTI / Brent / DXY | Yahoo Finance via `yfinance` | None |
| News | Backend RSS (Cointelegraph, Decrypt, CoinDesk, BBC Business, CNBC) | None |
| Paper trading & alerts | Browser `localStorage` | Local only |

If Yahoo/Binance fail, the backend falls back to simulation and flags `data_source: "simulated"` (top bar shows **Simulado**).

## Requirements

- macOS/Linux with **Python 3.9+** (project venv is 3.9.6)
- **Node 18+** / npm
- Existing `./venv` (or recreate from `requirements.txt`)

## Quick start (two terminals)

```bash
# Terminal 1 — backend (port 5001)
cd <project-root>
source venv/bin/activate
VECLIB_MAXIMUM_THREADS=1 python3 backend/app.py

# Terminal 2 — frontend (port 3000)
cd <project-root>/frontend
npm start
```

Open **http://localhost:3000**

### One command (optional)

```bash
./dev.sh
```

Starts backend + Vite frontend together (logs under `/tmp/dn-*.log`). Stop with Ctrl+C.

## Backend API (Flask + Socket.IO · `:5001`)

| Route | Notes |
|-------|--------|
| `GET /api/health` | Status + `market_data_source` |
| `GET /api/market/usd-oil` | WTI history + RSI/EMA |
| `GET /api/market/usd-index` | DXY |
| `GET /api/market/crypto/<symbol>` | Binance OHLCV |
| `GET /api/market/live` | Live bundle (oil + crypto) |
| `GET /api/analysis/signals` | Real COMPRA/VENTA + Spanish reasons |
| `GET /api/analysis/correlation` | Pearson on live closes |
| `GET /api/news` | Cached RSS |
| Socket `market_update` | `price`, `volume`, `rsi`, `nodes`, `connections`, `data_source` |

## Hotkeys

`⌘K` command palette · `M` Market · `F` FLOW · `K` Markets · `T` Tree · `H` Heatmap · `I` Intel · `Q` QUANT · `A` Analysis · `N` Alerts · `V` Stream · `C` Chats · `J` Notebook · `E` Explore · `D` Data

## Tests

```bash
# Backend (network mocked)
source venv/bin/activate
pytest   # uses pytest.ini (pythonpath=backend)

# Frontend unit tests (CI-friendly)
cd frontend && CI=true npm test -- --watchAll=false
```

## Walk-forward backtest (descriptive, not a validated edge)

Same COMPRA/VENTA rules as the desk, decided on `closes[:i]` and marked on the next bar. **Cost 5 bps + slippage 5 bps per side (20 bps round-trip)** are subtracted before compounding. Sharpe is **mean / σ of net per-trade returns** (not annualized). Buy & hold is the first-entry → last-exit window with **no** trade costs.

Sample run against live closes (`GET /api/analysis/backtest`, 14 Nov 2026). Re-run the endpoint — these numbers move with the tape.

| Symbol | Bars | Trades | Cost / side | Slippage / side | Round-trip | Strategy return | Buy & hold | Max drawdown | Sharpe (per trade) |
|--------|------|--------|-------------|-----------------|------------|-----------------|------------|--------------|--------------------|
| BTC | 60 | 7 | 5 bps | 5 bps | 20 bps | +1.04% | −5.31% | −0.65% | 0.28 |
| ETH | 60 | 11 | 5 bps | 5 bps | 20 bps | +1.76% | −7.51% | −1.74% | 0.16 |

UI: **Analysis → Backtest** and the QUANT desk panel. No claim of future edge.

## Important honesty labels

- **Simulación** paper ticket — fills at live prices, P&L in `localStorage` (`qnv_paper_v1`)
- Signals have **no validated precision %**
- The oil **LSTM** in `backend/models/` is an **experimental research** scaffold only — not a live predictor, and no accuracy numbers are published from it
- Fundamentals / invented “portfolio performance” endpoints stay unavailable

## Dependencies / security

- Prefer **not** running `npm audit fix --force` blindly. Frontend is **Vite** (port 3000); env still accepts `REACT_APP_*` (and optional `VITE_*` aliases). `npm audit` advisory count dropped sharply after leaving `react-scripts`.
- Python deps: keep `numpy==1.24.3` for TensorFlow 2.13 compatibility (research LSTM only).

## Rollback

Local tag before auto-improve work: `git checkout pre-autoimprove` (or reset to that tag).

## License / use

Personal / educational desk. No paid APIs, no order routing, no custody.
