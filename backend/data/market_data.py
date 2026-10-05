"""
Market Data Fetcher Module
Real free market data: Binance public REST (crypto) + Yahoo Finance via yfinance (oil, DXY).
No API keys. Cached responses; callers may fall back to simulation when None/empty.
"""

from __future__ import annotations

import time
import warnings
from datetime import datetime
from typing import Any, Dict, Optional, Tuple

import numpy as np
import pandas as pd
import requests
import yfinance as yf

warnings.filterwarnings("ignore")

BINANCE_HOSTS = [
    "https://api.binance.com",
    "https://data-api.binance.vision",
    "https://api1.binance.com",
]

YAHOO_SYMBOLS = {
    "WTI": "CL=F",
    "BRENT": "BZ=F",
    "DXY": "DX-Y.NYB",
    "USD/OIL": "CL=F",
    "USD/INDEX": "DX-Y.NYB",
    "CL=F": "CL=F",
    "BZ=F": "BZ=F",
    "DX-Y.NYB": "DX-Y.NYB",
}

BINANCE_SYMBOLS = {
    "BTC": "BTCUSDT",
    "BTCUSD": "BTCUSDT",
    "ETH": "ETHUSDT",
    "ETHUSD": "ETHUSDT",
    "SOL": "SOLUSDT",
    "SOLUSD": "SOLUSDT",
    "BNB": "BNBUSDT",
    "DYDX": "DYDXUSDT",
    "XRP": "XRPUSDT",
    "DOGE": "DOGEUSDT",
    "LINK": "LINKUSDT",
    "ADA": "ADAUSDT",
}


def _flatten_yf_columns(df: pd.DataFrame) -> pd.DataFrame:
    """Newer yfinance returns MultiIndex columns even for a single ticker."""
    if df is None or df.empty:
        return df
    if isinstance(df.columns, pd.MultiIndex):
        df = df.copy()
        df.columns = [c[0] if isinstance(c, tuple) else c for c in df.columns]
    df = df.loc[:, ~pd.Index(df.columns).duplicated()]
    return df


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

    def _cache_get(self, key: str, ttl: float):
        item = self.cache.get(key)
        if not item:
            return None
        data, ts = item
        if time.time() - ts < ttl:
            return data
        return None

    def _cache_set(self, key: str, data: Any):
        self.cache[key] = (data, time.time())

    def _cache_get_stale(self, key: str):
        item = self.cache.get(key)
        return item[0] if item else None

    def resolve_yahoo_ticker(self, symbol: str) -> str:
        return YAHOO_SYMBOLS.get(symbol, symbol)

    def fetch_historical_data(
        self,
        ticker: str,
        period: str = "1y",
        interval: str = "1d",
    ) -> Optional[pd.DataFrame]:
        yahoo = self.resolve_yahoo_ticker(ticker)
        cache_key = f"yf_hist:{yahoo}:{period}:{interval}"
        cached = self._cache_get(cache_key, self.history_ttl_s)
        if cached is not None:
            return cached

        try:
            print(f"📊 Yahoo fetch {yahoo} period={period} interval={interval}")
            data = yf.download(
                yahoo,
                period=period,
                interval=interval,
                progress=False,
                auto_adjust=True,
                threads=False,
            )
            data = _flatten_yf_columns(data)
            if data is None or data.empty:
                self.last_errors[cache_key] = "empty"
                print(f"⚠️ No Yahoo data for {yahoo}")
                return self._cache_get_stale(cache_key)

            required = ["Open", "High", "Low", "Close", "Volume"]
            for col in required:
                if col not in data.columns:
                    data[col] = np.nan
            data = data[required].dropna(subset=["Close"])
            if data.empty:
                return self._cache_get_stale(cache_key)

            self._cache_set(cache_key, data)
            self.last_errors.pop(cache_key, None)
            print(f"✅ Yahoo {yahoo}: {len(data)} bars, last={float(data['Close'].iloc[-1]):.4f}")
            return data
        except Exception as e:
            self.last_errors[cache_key] = str(e)
            print(f"❌ Yahoo error {yahoo}: {e}")
            return self._cache_get_stale(cache_key)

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
        if s.endswith("USDT"):
            return s
        return BINANCE_SYMBOLS.get(symbol)

    def _binance_get(self, path: str, params: Optional[dict] = None, timeout: float = 8.0):
        last_err = None
        hosts = BINANCE_HOSTS[self._binance_host_idx:] + BINANCE_HOSTS[:self._binance_host_idx]
        for host in hosts:
            try:
                resp = requests.get(f"{host}{path}", params=params or {}, timeout=timeout)
                if resp.status_code == 200:
                    self._binance_host_idx = BINANCE_HOSTS.index(host)
                    return resp.json()
                last_err = f"HTTP {resp.status_code}"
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

        try:
            raw = self._binance_get(
                "/api/v3/klines",
                params={"symbol": pair, "interval": interval, "limit": limit},
            )
            if not isinstance(raw, list) or not raw:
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
            self.last_errors.pop(cache_key, None)
            return df
        except Exception as e:
            self.last_errors[cache_key] = str(e)
            print(f"❌ Binance klines {pair}: {e}")
            return self._cache_get_stale(cache_key)

    def fetch_binance_ticker(self, symbol: str) -> Optional[Dict[str, Any]]:
        pair = self.resolve_binance_symbol(symbol) or symbol
        cache_key = f"bn_ticker:{pair}"
        cached = self._cache_get(cache_key, self.binance_ttl_s)
        if cached is not None:
            return cached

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
            self.last_errors.pop(cache_key, None)
            return quote
        except Exception as e:
            self.last_errors[cache_key] = str(e)
            print(f"❌ Binance ticker {pair}: {e}")
            return self._cache_get_stale(cache_key)

    def fetch_live_bundle(self) -> Dict[str, Any]:
        """Oil/DXY via Yahoo + crypto pack via Binance. data_source live|simulated."""
        bundle: Dict[str, Any] = {
            "data_source": "simulated",
            "fetched_at": datetime.now().isoformat(),
            "assets": {},
            "errors": {},
        }
        live_any = False

        for key, ticker in (("WTI", "CL=F"), ("BRENT", "BZ=F"), ("DXY", "DX-Y.NYB")):
            try:
                q = self.fetch_yahoo_quote(ticker)
                if q:
                    bundle["assets"][key] = q
                    live_any = True
                else:
                    bundle["errors"][key] = self.last_errors.get(f"yf_quote:{ticker}", "unavailable")
            except Exception as e:
                bundle["errors"][key] = str(e)

        for key in ("BTC", "ETH", "DYDX", "SOL"):
            try:
                q = self.fetch_binance_ticker(key)
                if q:
                    q = dict(q)
                    kdf = self.fetch_binance_klines(key, interval="1h", limit=60)
                    if kdf is not None and not kdf.empty:
                        q["closes"] = [float(x) for x in kdf["Close"].tolist()]
                        q["volumes"] = [float(x) for x in kdf["Volume"].tolist()]
                    bundle["assets"][key] = q
                    live_any = True
                else:
                    pair = self.resolve_binance_symbol(key)
                    bundle["errors"][key] = self.last_errors.get(f"bn_ticker:{pair}", "unavailable")
            except Exception as e:
                bundle["errors"][key] = str(e)

        bundle["data_source"] = "live" if live_any else "simulated"
        return bundle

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
