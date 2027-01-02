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

- macOS/Linux with **Python 3.12** (supported and tested version)
- **Node 18+** / npm
- Existing `./venv` (or recreate from `requirements.txt`)

Create the backend environment with Python 3.12 / Crea el entorno del backend con Python 3.12:

```bash
python3.12 -m venv venv
source venv/bin/activate
python -m pip install -r requirements.txt
```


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

### Bind address / Dirección de escucha

El backend Flask escucha por defecto solo en **127.0.0.1:5001**. dev.sh, run.sh y start.sh heredan esta configuración. Para exponerlo a otras máquinas de la red, inicia con FLASK_HOST=0.0.0.0 python3 backend/app.py. Hazlo solo en una red de confianza: el servidor de desarrollo no requiere autenticación. Cualquier otro valor detiene el arranque. server.py (frontend sin npm) también usa 127.0.0.1 por defecto y acepta HOST=0.0.0.0 o el mismo FLASK_HOST. OpenBB y su MCP escuchan siempre en 127.0.0.1.

By default the Flask backend binds only to 127.0.0.1. Set FLASK_HOST=0.0.0.0 explicitly to listen on all interfaces.

Los paneles aceptan símbolos de hasta 15 caracteres (A-Z, 0-9, punto, ^, =, guion); un símbolo inválido devuelve 400. Cada panel por símbolo guarda como máximo 64 entradas LRU hasta que vence su TTL. refresh=1 admite 20 solicitudes por minuto por IP; dentro de 30 segundos para el mismo panel y símbolo se devuelve la respuesta anterior.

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

## Fear intelligence API (first backend slice)

Read-only context endpoints for a daily news-fear index. Labels are **DAILY** / **CONTEXT** with `as_of` and `freshness_s`. These are **not** trading entry signals.

Covered ISO codes: `US`, `GB`, `JP`, `CN`, `BR`, `IN`, `MX`, `DE`, `FR`, `IT`, `ES`, `NL`, plus regions such as `EZ` (Eurozone). Mexico is one country in that catalog.

```bash
# Offline tests (fixtures, no live network)
source venv/bin/activate
pytest backend/tests/test_pit_store.py backend/tests/test_labels.py \
  backend/tests/test_catalog.py backend/tests/test_http_safe.py \
  backend/tests/test_gdelt.py backend/tests/test_nlp.py \
  backend/tests/test_fear_index.py backend/tests/test_fear_api.py

# Optional: ingest the latest GDELT GKG file (HTTPS allowlist, metadata only)
PYTHONPATH=backend python -m fear.ingest.gdelt

# Then query the labeled JSON
curl "http://127.0.0.1:5001/api/fear/world"
curl "http://127.0.0.1:5001/api/fear/country/MX"
curl "http://127.0.0.1:5001/api/fear/topics?iso=US"
```

A live GKG pull ingests both the English (`lastupdate.txt`) and GDELT Translingual (`lastupdate-translation.txt`) feeds through the allowlisted HTTPS fetcher, tagging language from `TranslationInfo` (`srclc`) and deduplicating by `external_id`. It stores URL, domain, country, language, tone, themes and a short title — never the article body. Repeat ingest is idempotent. Set `FEAR_NLP_BACKEND=xlmr` only if you install a local XLM-R stack; the default lexicon backend needs no model download.

**Point-in-time vs. backfill rule:** publication date (`published_at`) is separated from capture time (`first_seen_at`).
- **Backfill / as-of-now mode** (default, or with a current `as_of`): for each target date and its prior 30-day baseline, items published on day `D` (`published_at <= min(as_of, D 23:59:59Z)`) and captured by the overall `as_of` (`first_seen_at <= as_of`) count toward day `D`, with history strictly restricted to days `< date` (no look-ahead).
- **Strict point-in-time replay mode** (explicit historical `as_of`, e.g. `as_of=2026-12-31T23:59:59Z`): any item whose `first_seen_at` is after that historical `as_of` is excluded, even if its `published_at` is on or before that day.

Live smoke run on 2027-01-01: ingested `https://data.gdeltproject.org/gdeltv2/20270101030000.gkg.csv.zip` (603 metadata rows; a second pass inserted 0). `GET /api/fear/world`, `/api/fear/country/MX` and `/api/fear/topics?iso=US` returned `label=CONTEXT` with `as_of` and `freshness_s`. US had 253 documents and Mexico 18 in that 15-minute file. `fear_index` stayed null and `low_confidence=true` because a z-score needs at least three prior days of the same country. That is expected on a first pull.

## Evaluation harness (DN-09)

`backend/eval/` provides a reproducible expanding-window walk-forward harness built on the point-in-time SQLite store (`backend/data/store/pit.py`):

- **Point-in-time leakage guard** (`eval.leakage.assert_no_future_leakage`): mutates and injects sentinel rows with `first_seen_at > decision_at` in a shadow copy of the store and raises `LookaheadLeakageError` if any feature changes.
- **Metrics** (`eval.metrics`): QLIKE and MSE for positive volatility forecasts, Brier score and equal-width calibration curve (ECE) for probabilities, and the Diebold-Mariano test with Bartlett (Newey-West) long-run variance and Harvey-Leybourne-Newbold finite-sample adjustment.
- **Baseline comparison** (`eval.walk_forward.run_walk_forward`): compares a baseline without social data against a social-augmented model using strictly expanding windows and a fixed random seed.

```bash
# Run the DN-09 test suite
pytest backend/tests/test_eval_harness.py

# Run the reproducible synthetic-data example and write a JSON report
PYTHONPATH=backend python -m eval --output /tmp/dn09_report.json --seed 42 --days 90 --min-train 30 --horizon 1
```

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

## Secret scanning

Pre-commit scans staged changes with Gitleaks and rejects tracked environment files. The GitHub Actions workflow is still pending.
To enable the same checks before each local commit, install [pre-commit](https://pre-commit.com/) and run:

```bash
pre-commit install
pre-commit run --all-files
```

The official Gitleaks hook requires Go. If Gitleaks 8.30.1 is already installed,
you can change the hook `id` in `.pre-commit-config.yaml` to `gitleaks-system`.

## Backend secrets

The backend reads secrets from the process environment and does not load `.env` automatically.
Before starting it, generate and export a key:

```bash
export SECRET_KEY="$(python3 -c 'import secrets; print(secrets.token_hex(32))')"
```

In production, store a stable random key in the hosting environment's secret settings.
Startup fails if `SECRET_KEY` is missing, empty, or a known placeholder.
For local development only, `FLASK_ENV=development` allows a random key per process;
`./dev.sh` selects development mode when no environment mode is set.

Optional Finnhub access is configured with `FINNHUB_API_KEY` in the backend environment.
Remove the old `REACT_APP_FINNHUB_KEY` and `VITE_FINNHUB_KEY` variables.
The frontend calls `/api/finnhub/*`, which exposes only quotes and the economic and earnings calendars.
