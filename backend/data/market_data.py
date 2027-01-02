"""
Market Data Fetcher Module
Real free market data: Binance public REST (crypto) + Yahoo Finance via yfinance (oil, DXY).
No API keys. Cached responses; callers may fall back to simulation when None/empty.
"""

from __future__ import annotations

import threading
import time
import warnings
from datetime import datetime
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np
import pandas as pd
import requests
import yfinance as yf

from data.panel_guard import UpstreamBusy, upstream_slot

warnings.filterwarnings("ignore")

BINANCE_HOSTS = [
    "https://api.binance.com",
    "https://data-api.binance.vision",
    "https://api1.binance.com",
]

YAHOO_SYMBOLS = {
    "SPLG": "SPYM",  # SPDR Portfolio S&P 500 renamed
    "SPYM": "SPYM",
    "WTI": "CL=F",
    "BRENT": "BZ=F",
    "DXY": "DX-Y.NYB",
    "USD/OIL": "CL=F",
    "USD/INDEX": "DX-Y.NYB",
    "CL=F": "CL=F",
    "BZ=F": "BZ=F",
    "DX-Y.NYB": "DX-Y.NYB",
}

# Chart interval -> Yahoo interval and the longest honest lookback Yahoo allows.
YAHOO_CHART_INTERVALS = {
    "1m": ("1m", "7d"),
    "5m": ("5m", "60d"),
    "15m": ("15m", "60d"),
    "1h": ("1h", "730d"),
    "4h": ("1h", "730d"),
    "1d": ("1d", "5y"),
}

# Short Yahoo windows sometimes come back empty around holidays. Retry a longer window.
YAHOO_PERIOD_FALLBACK = {
    "1d": "5d",
    "5d": "1mo",
    "7d": "1mo",
}


def yahoo_chart_request(interval: str):
    key = str(interval or "1d").strip().lower()
    if key == "1d" or key == "d":
        key = "1d"
    if key not in YAHOO_CHART_INTERVALS:
        key = "1d"
    yahoo_interval, period = YAHOO_CHART_INTERVALS[key]
    return key, yahoo_interval, period


def frame_to_candles(frame, limit=120):
    """Serialize a Yahoo OHLC frame. Empty input stays empty — no synthetic bars."""
    if frame is None or getattr(frame, "empty", True):
        return []
    candles = []
    for ts, row in frame.iterrows():
        close = row.get("Close")
        if close is None or pd.isna(close):
            continue
        stamp = pd.Timestamp(ts)
        if stamp.tzinfo is None:
            stamp = stamp.tz_localize("UTC")
        open_ = row.get("Open")
        high = row.get("High")
        low = row.get("Low")
        volume = row.get("Volume")
        close_n = float(close)
        candles.append({
            "x": int(stamp.timestamp() * 1000),
            "y": [
                float(open_) if open_ is not None and not pd.isna(open_) else close_n,
                float(high) if high is not None and not pd.isna(high) else close_n,
                float(low) if low is not None and not pd.isna(low) else close_n,
                close_n,
            ],
            "v": float(volume) if volume is not None and not pd.isna(volume) else 0.0,
        })
    limit = max(1, int(limit or 120))
    return candles[-limit:]


def aggregate_hourly_to_4h(frame):
    if frame is None or getattr(frame, "empty", True):
        return frame
    work = frame.copy()
    if not isinstance(work.index, pd.DatetimeIndex):
        work.index = pd.to_datetime(work.index, utc=True)
    elif work.index.tz is None:
        work.index = work.index.tz_localize("UTC")
    grouped = work.resample("4h").agg({
        "Open": "first",
        "High": "max",
        "Low": "min",
        "Close": "last",
        "Volume": "sum",
    })
    return grouped.dropna(subset=["Close"])

BINANCE_SYMBOLS = {
    "BTC": "BTCUSDT",
    "BTCUSD": "BTCUSDT",
    "ETH": "ETHUSDT",
    "ETHUSD": "ETHUSDT",
    "SOL": "SOLUSDT",
    "SOLUSD": "SOLUSDT",
    "BNB": "BNBUSDT",
    "BNBUSD": "BNBUSDT",
    "XRP": "XRPUSDT",
    "XRPUSD": "XRPUSDT",
    "DOGE": "DOGEUSDT",
    "DOGEUSD": "DOGEUSDT",
    "DYDX": "DYDXUSDT",
    "LINK": "LINKUSDT",
    "LINKUSD": "LINKUSDT",
    "AVAXUSD": "AVAXUSDT",
    "ADA": "ADAUSDT",
    "ADAUSD": "ADAUSDT",
    "DOTUSD": "DOTUSDT",
    "LTCUSD": "LTCUSDT",
    "BCHUSD": "BCHUSDT",
    "ATOMUSD": "ATOMUSDT",
    "NEARUSD": "NEARUSDT",
    "APTUSD": "APTUSDT",
    "ARBUSD": "ARBUSDT",
    "OPUSD": "OPUSDT",
    "SUIUSD": "SUIUSDT",
    "TONUSD": "TONUSDT",
    "TRXUSD": "TRXUSDT",
    "FILUSD": "FILUSDT",
    "AAVEUSD": "AAVEUSDT",
    "UNIUSD": "UNIUSDT",
    "INJUSD": "INJUSDT",
    "FETUSD": "FETUSDT",
    "RENDER": "RENDERUSDT",
    "SEIUSD": "SEIUSDT",
    "TIAUSD": "TIAUSDT",
    "HBARUSD": "HBARUSDT",
    "ICPUSD": "ICPUSDT",
    "XLMUSD": "XLMUSDT",
    "ETCUSD": "ETCUSDT",
    "SHIBUSD": "SHIBUSDT",
    "PEPEUSD": "PEPEUSDT",
    "WIFUSD": "WIFUSDT",
    "POLUSD": "POLUSDT",
    "XAUUSD": "PAXGUSDT",
    "EURUSD": "EURUSDT",
    "GBPUSD": "GBPUSDT",
    "AUDUSD": "AUDUSDT",
}


# yfinance shares download state. Concurrent Flask threads can otherwise
# cache one ticker's bars under another ticker's name.
_YF_LOCK = threading.Lock()


def _flatten_yf_columns(df: pd.DataFrame) -> pd.DataFrame:
    """Newer yfinance returns MultiIndex columns even for a single ticker."""
    if df is None or df.empty:
        return df
    if isinstance(df.columns, pd.MultiIndex):
        df = df.copy()
        df.columns = [c[0] if isinstance(c, tuple) else c for c in df.columns]
    df = df.loc[:, ~pd.Index(df.columns).duplicated()]
    return df


def select_yahoo_frame(df: pd.DataFrame, ticker: str) -> pd.DataFrame:
    """Keep only the requested ticker when Yahoo returns a MultiIndex frame."""
    if df is None or getattr(df, "empty", True):
        return df
    if isinstance(df.columns, pd.MultiIndex):
        for level in range(df.columns.nlevels):
            labels = [str(value) for value in df.columns.get_level_values(level)]
            if ticker in labels:
                return df.xs(ticker, axis=1, level=level)
    return _flatten_yf_columns(df)


def yahoo_download(tickers, **kwargs):
    with _YF_LOCK:
        with upstream_slot():
            return yf.download(tickers, **kwargs)


MARKET_CACHE_MAX_ENTRIES = 512
# Failed lookups are remembered briefly so repeated requests for a symbol with
# no data do not reach the upstream provider again.
NEGATIVE_CACHE_TTL_S = 60.0
NEGATIVE_CACHE_MAX_ENTRIES = 512
_MARKET_CACHE_LOCK = threading.RLock()


class MarketDataFetcher:
    """Fetch and process market data from free public sources."""

    def __init__(
        self,
        yahoo_ttl_s: float = 45.0,
        binance_ttl_s: float = 5.0,
        history_ttl_s: float = 300.0,
    ):
        self.cache: Dict[str, Tuple[Any, float]] = {}
        self.yahoo_ttl_s = yahoo_ttl_s
        self.binance_ttl_s = binance_ttl_s
        self.history_ttl_s = history_ttl_s
        self._binance_host_idx = 0
        self.last_errors: Dict[str, str] = {}
        self._negative: Dict[str, float] = {}

    def _touch_cache(self, key: str):
        # Plain dicts keep insertion order; reinserting gives LRU order.
        with _MARKET_CACHE_LOCK:
            if key in self.cache:
                self.cache[key] = self.cache.pop(key)

    def _cache_get(self, key: str, ttl: float):
        self._touch_cache(key)
        item = self.cache.get(key)
        if not item:
            return None
        data, ts = item
        if time.time() - ts < ttl:
            return data
        return None

    def _cache_set(self, key: str, data: Any):
        with _MARKET_CACHE_LOCK:
            self.cache.pop(key, None)
            self.cache[key] = (data, time.time())
            while len(self.cache) > MARKET_CACHE_MAX_ENTRIES:
                self.cache.pop(next(iter(self.cache)))

    def _record_error(self, key: str, message: Any):
        """Store a short error label for key, keeping last_errors bounded on every write."""
        with _MARKET_CACHE_LOCK:
            self.last_errors.pop(key, None)
            self.last_errors[key] = str(message)[:200]
            while len(self.last_errors) > MARKET_CACHE_MAX_ENTRIES:
                self.last_errors.pop(next(iter(self.last_errors)))

    def _mark_negative(self, key: str):
        with _MARKET_CACHE_LOCK:
            self._negative.pop(key, None)
            self._negative[key] = time.time()
            while len(self._negative) > NEGATIVE_CACHE_MAX_ENTRIES:
                self._negative.pop(next(iter(self._negative)))

    def _negative_hit(self, key: str) -> bool:
        with _MARKET_CACHE_LOCK:
            ts = self._negative.get(key)
            if ts is None:
                return False
            if time.time() - ts < NEGATIVE_CACHE_TTL_S:
                return True
            del self._negative[key]
            return False

    def _clear_negative(self, key: str):
        with _MARKET_CACHE_LOCK:
            self._negative.pop(key, None)

    def _cache_get_stale(self, key: str):
        self._touch_cache(key)
        item = self.cache.get(key)
        return item[0] if item else None

    def resolve_yahoo_ticker(self, symbol: str) -> str:
        return YAHOO_SYMBOLS.get(symbol, symbol)

    def fetch_historical_data(
        self,
        ticker: str,
        period: str = "1y",
        interval: str = "1d",
        _retried: bool = False,
    ) -> Optional[pd.DataFrame]:
        yahoo = self.resolve_yahoo_ticker(ticker)
        cache_key = f"yf_hist:{yahoo}:{period}:{interval}"
        cached = self._cache_get(cache_key, self.history_ttl_s)
        if cached is not None:
            return cached
        if self._negative_hit(cache_key):
            return self._cache_get_stale(cache_key)

        try:
            print(f"📊 Yahoo fetch {yahoo} period={period} interval={interval}")
            data = yahoo_download(
                yahoo,
                period=period,
                interval=interval,
                progress=False,
                auto_adjust=True,
                threads=False,
            )
            data = select_yahoo_frame(data, yahoo)
            if data is None or data.empty:
                self._record_error(cache_key, "empty")
                print(f"⚠️ No Yahoo data for {yahoo}")
                fallback = None if _retried else YAHOO_PERIOD_FALLBACK.get(str(period))
                if fallback:
                    result = self.fetch_historical_data(
                        ticker, period=fallback, interval=interval, _retried=True
                    )
                    if result is None or result.empty:
                        self._mark_negative(cache_key)
                    return result
                self._mark_negative(cache_key)
                return self._cache_get_stale(cache_key)

            required = ["Open", "High", "Low", "Close", "Volume"]
            for col in required:
                if col not in data.columns:
                    data[col] = np.nan
            data = data[required].dropna(subset=["Close"])
            if data.empty:
                fallback = None if _retried else YAHOO_PERIOD_FALLBACK.get(str(period))
                if fallback:
                    result = self.fetch_historical_data(
                        ticker, period=fallback, interval=interval, _retried=True
                    )
                    if result is None or result.empty:
                        self._mark_negative(cache_key)
                    return result
                self._mark_negative(cache_key)
                return self._cache_get_stale(cache_key)

            self._cache_set(cache_key, data)
            self._clear_negative(cache_key)
            self.last_errors.pop(cache_key, None)
            print(f"✅ Yahoo {yahoo}: {len(data)} bars, last={float(data['Close'].iloc[-1]):.4f}")
            return data
        except UpstreamBusy:
            raise
        except Exception as e:
            self._record_error(cache_key, "yahoo_error")
            print(f"❌ Yahoo error {yahoo}: {e}")
            fallback = None if _retried else YAHOO_PERIOD_FALLBACK.get(str(period))
            if fallback:
                result = self.fetch_historical_data(
                    ticker, period=fallback, interval=interval, _retried=True
                )
                if result is None or result.empty:
                    self._mark_negative(cache_key)
                return result
            self._mark_negative(cache_key)
            return self._cache_get_stale(cache_key)

    def fetch_chart_candles(self, symbol: str, interval: str = "1d", limit: int = 120) -> Dict[str, Any]:
        """Chart OHLC. Binance names stay LIVE; equities stay Yahoo DELAYED. Never synthetic."""
        chart_interval, yahoo_interval, period = yahoo_chart_request(interval)
        pair = self.resolve_binance_symbol(symbol)
        if pair:
            frame = self.fetch_binance_klines(pair, interval=chart_interval, limit=limit)
            candles = frame_to_candles(frame, limit=limit)
            return {
                "symbol": str(symbol or "").upper(),
                "interval": chart_interval,
                "candles": candles,
                "count": len(candles),
                "source": "binance",
                "feed": "LIVE",
                "data_source": "live" if candles else "empty",
                "note": "Velas Binance LIVE.",
            }
        frame = self.fetch_historical_data(symbol, period=period, interval=yahoo_interval)
        if chart_interval == "4h":
            frame = aggregate_hourly_to_4h(frame)
        candles = frame_to_candles(frame, limit=limit)
        return {
            "symbol": str(symbol or "").upper(),
            "interval": chart_interval,
            "candles": candles,
            "count": len(candles),
            "source": "yahoo",
            "feed": "DELAYED",
            "data_source": "delayed" if candles else "empty",
            "note": "Velas Yahoo delayed. No son el tape LIVE de Binance.",
        }

    def fetch_yahoo_quote(self, ticker: str) -> Optional[Dict[str, Any]]:
        yahoo = self.resolve_yahoo_ticker(ticker)
        cache_key = f"yf_quote:{yahoo}"
        cached = self._cache_get(cache_key, self.yahoo_ttl_s)
        if cached is not None:
            return cached

        df = self.fetch_historical_data(yahoo, period="1mo", interval="1d")
        if df is None or df.empty:
            df = self.fetch_historical_data(yahoo, period="5d", interval="1h")
        if df is None or df.empty:
            return self._cache_get_stale(cache_key)

        last = df.iloc[-1]
        prev = df.iloc[-2] if len(df) > 1 else last
        ts = df.index[-1]
        if hasattr(ts, "to_pydatetime"):
            ts_str = ts.to_pydatetime().isoformat()
        else:
            ts_str = str(ts)

        quote = {
            "symbol": yahoo,
            "source": "yahoo",
            "data_source": "delayed",
            "feed": "DELAYED",
            "price": float(last["Close"]),
            "open": float(last["Open"]) if not pd.isna(last["Open"]) else float(last["Close"]),
            "high": float(last["High"]) if not pd.isna(last["High"]) else float(last["Close"]),
            "low": float(last["Low"]) if not pd.isna(last["Low"]) else float(last["Close"]),
            "volume": float(last["Volume"]) if not pd.isna(last["Volume"]) else 0.0,
            "prev_close": float(prev["Close"]),
            "timestamp": ts_str,
            "closes": [float(x) for x in df["Close"].tail(60).tolist()],
            "volumes": [float(x) for x in df["Volume"].tail(60).fillna(0).tolist()],
        }
        self._cache_set(cache_key, quote)
        return quote

    def resolve_binance_symbol(self, symbol: str) -> Optional[str]:
        s = (symbol or "").upper().replace("/", "").replace("-", "")
        if s in BINANCE_SYMBOLS:
            return BINANCE_SYMBOLS[s]
        if s.endswith("USDT") and len(s) > 4:
            return s
        if s.endswith("USD") and len(s) > 3:
            mapped = BINANCE_SYMBOLS.get(s)
            if mapped:
                return mapped
        return None

    def _binance_get(self, path: str, params: Optional[dict] = None, timeout: float = 8.0):
        last_err = None
        hosts = BINANCE_HOSTS[self._binance_host_idx:] + BINANCE_HOSTS[:self._binance_host_idx]
        for host in hosts:
            try:
                with upstream_slot():
                    resp = requests.get(f"{host}{path}", params=params or {}, timeout=timeout)
                if resp.status_code == 200:
                    self._binance_host_idx = BINANCE_HOSTS.index(host)
                    return resp.json()
                last_err = f"HTTP {resp.status_code}"
            except UpstreamBusy:
                raise
            except Exception as e:
                last_err = str(e)
            self._binance_host_idx = (self._binance_host_idx + 1) % len(BINANCE_HOSTS)
        raise RuntimeError(last_err or "Binance unreachable")

    def fetch_binance_klines(
        self,
        symbol: str,
        interval: str = "1h",
        limit: int = 120,
    ) -> Optional[pd.DataFrame]:
        pair = self.resolve_binance_symbol(symbol) or symbol
        cache_key = f"bn_klines:{pair}:{interval}:{limit}"
        cached = self._cache_get(cache_key, self.binance_ttl_s)
        if cached is not None:
            return cached
        if self._negative_hit(cache_key):
            return self._cache_get_stale(cache_key)

        try:
            raw = self._binance_get(
                "/api/v3/klines",
                params={"symbol": pair, "interval": interval, "limit": limit},
            )
            if not isinstance(raw, list) or not raw:
                self._mark_negative(cache_key)
                return self._cache_get_stale(cache_key)
            rows = []
            for k in raw:
                rows.append(
                    {
                        "Open": float(k[1]),
                        "High": float(k[2]),
                        "Low": float(k[3]),
                        "Close": float(k[4]),
                        "Volume": float(k[5]),
                        "OpenTime": pd.to_datetime(int(k[0]), unit="ms", utc=True),
                    }
                )
            df = pd.DataFrame(rows).set_index("OpenTime")
            self._cache_set(cache_key, df)
            self._clear_negative(cache_key)
            self.last_errors.pop(cache_key, None)
            return df
        except UpstreamBusy:
            raise
        except Exception as e:
            self._record_error(cache_key, "binance_error")
            self._mark_negative(cache_key)
            print(f"❌ Binance klines {pair}: {e}")
            return self._cache_get_stale(cache_key)

    def fetch_binance_ticker(self, symbol: str) -> Optional[Dict[str, Any]]:
        pair = self.resolve_binance_symbol(symbol) or symbol
        cache_key = f"bn_ticker:{pair}"
        cached = self._cache_get(cache_key, self.binance_ttl_s)
        if cached is not None:
            return cached
        if self._negative_hit(cache_key):
            return self._cache_get_stale(cache_key)

        try:
            raw = self._binance_get("/api/v3/ticker/24hr", params={"symbol": pair})
            quote = {
                "symbol": pair,
                "source": "binance",
                "price": float(raw["lastPrice"]),
                "open": float(raw["openPrice"]),
                "high": float(raw["highPrice"]),
                "low": float(raw["lowPrice"]),
                "volume": float(raw["volume"]),
                "quote_volume": float(raw.get("quoteVolume", 0) or 0),
                "change_pct": float(raw.get("priceChangePercent", 0) or 0),
                "timestamp": datetime.utcnow().isoformat() + "Z",
            }
            self._cache_set(cache_key, quote)
            self._clear_negative(cache_key)
            self.last_errors.pop(cache_key, None)
            return quote
        except UpstreamBusy:
            raise
        except Exception as e:
            self._record_error(cache_key, "binance_error")
            self._mark_negative(cache_key)
            print(f"❌ Binance ticker {pair}: {e}")
            return self._cache_get_stale(cache_key)

    def fetch_live_bundle(self) -> Dict[str, Any]:
        """Oil/DXY via Yahoo DELAYED + crypto pack via Binance LIVE."""
        bundle: Dict[str, Any] = {
            "data_source": "empty",
            "fetched_at": datetime.now().isoformat(),
            "assets": {},
            "errors": {},
        }
        yahoo_any = False
        binance_any = False

        for key, ticker in (("WTI", "CL=F"), ("BRENT", "BZ=F"), ("DXY", "DX-Y.NYB")):
            try:
                q = self.fetch_yahoo_quote(ticker)
                if q:
                    q = dict(q)
                    q["data_source"] = "delayed"
                    q["feed"] = "DELAYED"
                    bundle["assets"][key] = q
                    yahoo_any = True
                else:
                    bundle["errors"][key] = "unavailable"
            except UpstreamBusy:
                raise
            except Exception as e:
                print(f"❌ Live bundle {key}: {e}")
                bundle["errors"][key] = "unavailable"

        for key in ("BTC", "ETH", "DYDX", "SOL"):
            try:
                q = self.fetch_binance_ticker(key)
                if q:
                    q = dict(q)
                    q["data_source"] = "live"
                    q["feed"] = "LIVE"
                    kdf = self.fetch_binance_klines(key, interval="1h", limit=60)
                    if kdf is not None and not kdf.empty:
                        q["closes"] = [float(x) for x in kdf["Close"].tolist()]
                        q["volumes"] = [float(x) for x in kdf["Volume"].tolist()]
                    bundle["assets"][key] = q
                    binance_any = True
                else:
                    pair = self.resolve_binance_symbol(key)
                    bundle["errors"][key] = "unavailable"
            except UpstreamBusy:
                raise
            except Exception as e:
                print(f"❌ Live bundle {key}: {e}")
                bundle["errors"][key] = "unavailable"

        if yahoo_any and binance_any:
            bundle["data_source"] = "mixed"
        elif binance_any:
            bundle["data_source"] = "live"
        elif yahoo_any:
            bundle["data_source"] = "delayed"
        else:
            bundle["data_source"] = "empty"
        return bundle


    def fetch_yahoo_quotes_batch(
        self,
        symbols: Sequence[str],
        limit: int = 48,
    ) -> Dict[str, Any]:
        """
        Batch end-of-day Yahoo quotes for equities/ETFs (free, no key).
        Cached ~yahoo_ttl_s. Returns map symbol -> quote dict with data_source.
        """
        cleaned: List[str] = []
        seen = set()
        for raw in symbols or []:
            s = str(raw or "").strip().upper()
            if not s or s in seen:
                continue
            seen.add(s)
            cleaned.append(s)
            if len(cleaned) >= max(1, min(int(limit), 64)):
                break

        if not cleaned:
            return {"quotes": {}, "data_source": "empty", "count": 0}

        cache_key = "yf_batch:" + ",".join(cleaned)
        cached = self._cache_get(cache_key, self.yahoo_ttl_s)
        if cached is not None:
            return cached
        if self._negative_hit(cache_key):
            stale = self._cache_get_stale(cache_key)
            if stale:
                return stale
            return {"quotes": {}, "data_source": "empty", "count": 0, "error": "empty"}

        # Map request symbol → yahoo ticker (identity for SPY/AAPL; remap for WTI etc.)
        req_to_yahoo = {s: self.resolve_yahoo_ticker(s) for s in cleaned}
        yahoo_list = list(dict.fromkeys(req_to_yahoo.values()))

        quotes: Dict[str, Any] = {}
        try:
            print(f"📊 Yahoo batch quotes n={len(yahoo_list)}")
            df = yahoo_download(
                yahoo_list if len(yahoo_list) > 1 else yahoo_list[0],
                period="5d",
                interval="1d",
                group_by="ticker",
                auto_adjust=True,
                threads=False,
                progress=False,
            )
            if df is None or df.empty:
                self._mark_negative(cache_key)
                stale = self._cache_get_stale(cache_key)
                if stale:
                    return stale
                return {"quotes": {}, "data_source": "empty", "count": 0, "error": "empty"}

            def row_for(yahoo: str):
                if isinstance(df.columns, pd.MultiIndex):
                    if yahoo not in df.columns.get_level_values(0):
                        return None
                    sub = df[yahoo].dropna(subset=["Close"] if "Close" in df[yahoo].columns else df[yahoo].columns[:1])
                else:
                    # single-ticker flat columns
                    sub = _flatten_yf_columns(df).dropna(subset=["Close"])
                if sub is None or sub.empty:
                    return None
                last = sub.iloc[-1]
                prev = sub.iloc[-2] if len(sub) > 1 else last
                close = float(last["Close"])
                prev_close = float(prev["Close"])
                open_ = float(last["Open"]) if "Open" in sub.columns and not pd.isna(last["Open"]) else close
                high = float(last["High"]) if "High" in sub.columns and not pd.isna(last["High"]) else close
                low = float(last["Low"]) if "Low" in sub.columns and not pd.isna(last["Low"]) else close
                vol = 0.0
                if "Volume" in sub.columns:
                    try:
                        v = last["Volume"]
                        vol = float(v) if not pd.isna(v) else 0.0
                    except Exception:
                        vol = 0.0
                chg = ((close - prev_close) / prev_close * 100.0) if prev_close else 0.0
                ts = sub.index[-1]
                ts_str = ts.to_pydatetime().isoformat() if hasattr(ts, "to_pydatetime") else str(ts)
                return {
                    "symbol": yahoo,
                    "source": "yahoo",
                    "data_source": "delayed",
                    "price": close,
                    "open": open_,
                    "high": high,
                    "low": low,
                    "volume": vol,
                    "prev_close": prev_close,
                    "changePct": round(chg, 4),
                    "timestamp": ts_str,
                }

            yahoo_quotes = {}
            for y in yahoo_list:
                q = row_for(y)
                if q:
                    yahoo_quotes[y] = q
                    # also cache single-quote key used by fetch_yahoo_quote
                    self._cache_set(f"yf_quote:{y}", q)

            for req, y in req_to_yahoo.items():
                q = yahoo_quotes.get(y)
                if not q:
                    # A batch download can drop one ticker. Refill it before
                    # the watchlist falls back to a REF seed price.
                    filled = self.fetch_yahoo_quote(req)
                    if filled and filled.get("price"):
                        prev_close = float(filled.get("prev_close") or 0)
                        price = float(filled["price"])
                        change = ((price - prev_close) / prev_close * 100.0) if prev_close else 0.0
                        q = {
                            "symbol": y,
                            "source": "yahoo",
                            "data_source": "delayed",
                            "price": price,
                            "open": filled.get("open"),
                            "high": filled.get("high"),
                            "low": filled.get("low"),
                            "volume": filled.get("volume") or 0,
                            "prev_close": prev_close or price,
                            "changePct": round(change, 4),
                            "timestamp": filled.get("timestamp"),
                        }
                        yahoo_quotes[y] = q
                if not q:
                    continue
                # clone under request symbol
                quotes[req] = {**q, "symbol": req, "yahoo": y}

        except UpstreamBusy:
            raise
        except Exception as e:
            self._record_error(cache_key, "yahoo_error")
            self._mark_negative(cache_key)
            print(f"❌ Yahoo batch error: {e}")
            stale = self._cache_get_stale(cache_key)
            if stale:
                return stale
            return {"quotes": {}, "data_source": "error", "count": 0, "error": "unavailable"}

        payload = {
            "quotes": quotes,
            "data_source": "delayed" if quotes else "empty",
            "count": len(quotes),
            "provider": "yahoo",
            "note": "EOD/delayed Yahoo via yfinance — not a live tick stream.",
        }
        self._cache_set(cache_key, payload)
        if quotes:
            self._clear_negative(cache_key)
        else:
            self._mark_negative(cache_key)
        return payload

    def fetch_multiple_assets(self, tickers, period="1y"):
        return {t: self.fetch_historical_data(t, period) for t in tickers}

    def calculate_returns(self, data):
        if data is None or data.empty:
            return None
        return data["Close"].pct_change()

    def calculate_correlation(self, data_list):
        try:
            prices = []
            for data in data_list:
                if isinstance(data, pd.DataFrame):
                    prices.append(data["Close"])
                else:
                    prices.append(data)
            return pd.concat(prices, axis=1).corr()
        except Exception as e:
            print(f"Error calculating correlation: {e}")
            return None

    def prepare_training_data(self, data, lookback=60, test_split=0.2):
        try:
            from sklearn.preprocessing import MinMaxScaler

            prices = data["Close"].values.reshape(-1, 1)
            scaler = MinMaxScaler(feature_range=(0, 1))
            scaled = scaler.fit_transform(prices)
            X, y = [], []
            for i in range(len(scaled) - lookback):
                X.append(scaled[i : i + lookback])
                y.append(scaled[i + lookback])
            X, y = np.array(X), np.array(y)
            split_idx = int(len(X) * (1 - test_split))
            return X[:split_idx], y[:split_idx], X[split_idx:], y[split_idx:], scaler
        except Exception as e:
            print(f"Error preparing training data: {e}")
            return None, None, None, None, None
