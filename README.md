# QuantBoard · Neural Tree · Quant

Local paper trading desk: live crypto (Binance public API), oil/DXY (Yahoo via yfinance), explainable **COMPRA / VENTA / ESPERAR** signals, Neural Tree, confluence, and Lightweight Charts — **not** financial advice and **not** a live broker.

## What is free / live

| Data | Source | Auth |
|------|--------|------|
| Crypto candles, tickers, L2 | Binance public REST/WS (`api.binance.com` → `data-api.binance.vision`) | None |
| WTI / Brent / DXY | Yahoo Finance via `yfinance` | None |
| News | Backend RSS (Cointelegraph, Decrypt, CoinDesk, BBC Business, CNBC) | None |
| Macro curve, CPI, Fed releases | OpenBB 5 local `:6900` (Federal Reserve + BLS), cached by Flask | None for this panel |
| Equities, ETF holdings, SEC financials | OpenBB Nasdaq + SEC, cached by Flask | None. DELAYED / REF |
| COT positioning | OpenBB CFTC weekly report | None. CONTEXT |
| EIA oil | OpenBB EIA | Free `EIA_API_KEY`. Without it the panel says the key is missing |
| ECB FX, SF Fed sentiment, OpenBB RSS | OpenBB local `:6900` | None. CONTEXT |
| Equity option chains | OpenBB Nasdaq delayed | None. Analysis and paper only |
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
cd ./frontend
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
| `GET /api/market/usd-oil` | WTI Yahoo DELAYED + RSI/EMA. Vacío si Yahoo no responde |
| `GET /api/market/usd-index` | DXY Yahoo DELAYED. Vacío si Yahoo no responde |
| `GET /api/market/crypto/<symbol>` | Binance OHLCV |
| `GET /api/market/candles` | Yahoo delayed OHLC for equities/ETFs. Never LIVE |
| `GET /api/market/live` | Bundle mixto: crypto Binance LIVE + oil/DXY Yahoo DELAYED |
| `GET /api/analysis/signals` | Real COMPRA/VENTA + Spanish reasons |
| `GET /api/analysis/correlation` | Pearson on recent closes; crypto LIVE, oil/DXY DELAYED |
| `GET /api/news` | Cached RSS |
| `GET /api/macro/panel` | OpenBB/FRED macro context, cached 15 min, badge CONTEXT |
| `GET /api/derivatives/panel` | Deribit funding, DVOL and BTC/ETH options, cached 5 min, badge CONTEXT |
| `GET /api/equities/panel` | Nasdaq delayed quotes, ETF holdings, SEC financials |
| `GET /api/cot/panel` | CFTC COT and EIA status |
| `GET /api/quant/context` | Descriptive risk metrics and ECB FX |
| `GET /api/news/openbb` | OpenBB RSS and daily SF Fed sentiment |
| `GET /api/equity-options/panel` | Delayed equity option chain, paper/analysis only |
| `GET /api/assistant/command` | Read-only desk commands. No orders |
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

Same COMPRA/VENTA rules as the desk, decided on `closes[:i]` and marked on the next bar.

| Assumption | Default |
|------------|---------|
| Commission / side | **10 bps (0.1%)** — Binance-like |
| Slippage / side | **5 bps** (configurable) |
| Round-trip | 30 bps (entry + exit) |
| Risk-free rate | 4% annual |
| Periods / year | 8760 (hourly crypto) |

The API and UI report **bruto vs neto** (before/after costs) and **strategy vs buy & hold** on the **same bar window**: return, max drawdown, annualized Sharpe, plus both equity curves.

```bash
curl "http://127.0.0.1:5001/api/analysis/backtest?symbol=BTCUSD&cost_bps=10&slippage_bps=5&risk_free_rate=0.04"
```

UI: **Analysis → Backtest** and the QUANT desk panel. Numbers move with the tape — re-run the endpoint; no claim of future edge.

Documentación de costos del **14 de noviembre de 2026** (commit original del walk-forward con comisión/slippage): [`4631037`](https://github.com/JBulian09/QuantBoard/commit/4631037).

### LSTM research scaffold

`backend/models/prediction_model.py` is **experimental research only** (not a live predictor). It:

- Fits the scaler **only on the training slice**
- Saves/loads under `backend/models/artifacts/` (no retrain on predict)
- Validates with **temporal walk-forward** splits (never random)
- Reports error **against a naive baseline** (tomorrow = today)

No product UI accuracy claims are published from this model.

## Important honesty labels

- **Simulación** paper ticket — fills at live prices, P&L in `localStorage` (`qnv_paper_v1`)
- Signals have **no validated precision %**
- Fundamentals / invented “portfolio performance” endpoints stay unavailable

## Dependencies / security

- Prefer **not** running `npm audit fix --force` blindly. Frontend is **Vite** (port 3000); env still accepts `REACT_APP_*` (and optional `VITE_*` aliases). `npm audit` advisory count dropped sharply after leaving `react-scripts`.
- Python deps: keep `numpy==1.24.3` for TensorFlow 2.13 compatibility (research LSTM only).

## Rollback

Local tag before auto-improve work: `git checkout pre-autoimprove` (or reset to that tag).

## License / use

Personal / educational desk. No paid APIs, no order routing, no custody.
