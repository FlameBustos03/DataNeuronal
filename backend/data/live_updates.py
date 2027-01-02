"""
Live market update loop for Socket.IO.
Uses MarketDataFetcher (Binance LIVE + Yahoo DELAYED). Never invents ticks.
"""

from __future__ import annotations

import threading
import time
from datetime import datetime
from typing import Any, Callable, Dict, Optional, Set

import numpy as np


class LiveMarketUpdater:
    """Background broadcaster for market_update / market_event."""

    def __init__(
        self,
        socketio,
        market_fetcher,
        indicators,
        neural_tree,
        market_state: dict,
        streaming_clients: Set[str],
        poll_seconds: float = 5.0,
        room: str = "USD/OIL",
    ):
        self.socketio = socketio
        self.market_fetcher = market_fetcher
        self.indicators = indicators
        self.neural_tree = neural_tree
        self.market_state = market_state
        self.streaming_clients = streaming_clients
        self.poll_seconds = poll_seconds
        self.room = room
        self._thread: Optional[threading.Thread] = None
        self._stop = threading.Event()
        self._last_tick: Optional[Dict[str, Any]] = None
        self._consecutive_failures = 0

    def start(self):
        if self._thread is not None and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, name="live-market", daemon=True)
        self._thread.start()
        print("🔄 Live market update thread started")

    def stop(self):
        self._stop.set()

    def _compute_rsi(self, closes) -> float:
        if closes is None or len(closes) < 15:
            return float(self.market_state.get("rsi") or 50.0)
        rsi = self.indicators.calculate_rsi(np.array(closes, dtype=float), 14)
        val = float(rsi[-1]) if len(rsi) else 50.0
        if np.isnan(val):
            return 50.0
        return float(np.clip(val, 0, 100))

    def _compute_ema_ratio(self, closes) -> float:
        if closes is None or len(closes) < 21:
            return 1.0
        arr = np.array(closes, dtype=float)
        ema9 = self.indicators.calculate_ema(arr, 9)
        ema21 = self.indicators.calculate_ema(arr, 21)
        if np.isnan(ema9[-1]) or np.isnan(ema21[-1]) or ema21[-1] == 0:
            return 1.0
        return float(ema9[-1] / ema21[-1])

    def _build_nodes(self, rsi: float, volume: float):
        nodes = self.neural_tree.generate_nodes()
        updated = []
        for node in nodes:
            n = node.copy()
            if rsi > 70:
                n["x"] += float(np.random.uniform(-5, 5))
                n["y"] -= 10
                n["color"] = "#EF5350"
            elif rsi < 30:
                n["x"] += float(np.random.uniform(-5, 5))
                n["y"] += 10
                n["color"] = "#26A69A"
            else:
                n["color"] = "#5B8CFF"
            volume_factor = volume / 2_500_000 if volume else 1.0
            n["size"] = node["size"] * (0.8 + (volume_factor * 0.4))
            updated.append(n)
        return updated

    def _live_tick(self) -> Optional[Dict[str, Any]]:
        bundle = self.market_fetcher.fetch_live_bundle()
        assets = bundle.get("assets") or {}
        # Primary feed for USD/OIL room: WTI delayed Yahoo
        primary = assets.get("WTI") or assets.get("BRENT")
        if not primary:
            return None

        closes = primary.get("closes") or []
        rsi = self._compute_rsi(closes)
        ema_ratio = self._compute_ema_ratio(closes)
        price = float(primary["price"])
        volume = float(primary.get("volume") or 0.0)

        extras = {}
        for key in ("BRENT", "DXY", "BTC", "ETH", "DYDX", "SOL"):
            if key in assets:
                a = assets[key]
                extras[key] = {
                    "price": a.get("price"),
                    "volume": a.get("volume"),
                    "source": a.get("source"),
                    "change_pct": a.get("change_pct"),
                    "data_source": a.get("data_source"),
                    "feed": a.get("feed"),
                }

        tick = {
            "price": price,
            "volume": volume,
            "rsi": rsi,
            "ema_ratio": ema_ratio,
            "data_source": "delayed",
            "feed": "DELAYED",
            "symbol": primary.get("symbol", "CL=F"),
            "bar_timestamp": primary.get("timestamp"),
            "extras": extras,
            "bundle_errors": bundle.get("errors") or {},
            "bundle_source": bundle.get("data_source"),
        }
        self._last_tick = tick
        return tick

    def _emit_payload(self, tick: Dict[str, Any]):
        nodes = self._build_nodes(tick["rsi"], tick["volume"])
        connections = self.neural_tree.generate_connections(nodes)
        ts = datetime.now().isoformat()

        self.market_state["price"] = tick["price"]
        self.market_state["volume"] = tick["volume"]
        self.market_state["rsi"] = tick["rsi"]
        self.market_state["ema_ratio"] = tick["ema_ratio"]
        self.market_state["nodes"] = nodes
        self.market_state["connections"] = connections
        self.market_state["timestamp"] = ts
        self.market_state["data_source"] = tick["data_source"]

        payload = {
            "price": float(tick["price"]),
            "volume": float(tick["volume"]),
            "rsi": float(tick["rsi"]),
            "ema_ratio": float(tick["ema_ratio"]),
            "nodes": nodes,
            "connections": connections,
            "timestamp": ts,
            "data_source": tick["data_source"],
            "feed": tick.get("feed") or "DELAYED",
            "symbol": tick.get("symbol"),
            "bar_timestamp": tick.get("bar_timestamp"),
            "extras": tick.get("extras") or {},
            "stale": bool(tick.get("stale")),
        }

        # Single broadcast (all clients). Room join still supported for subscribe UX.
        self.socketio.emit("market_update", payload)

        extras = tick.get("extras") or {}
        btc = extras.get("BTC") or {}
        chg = abs(float(btc.get("change_pct") or 0))
        if chg >= 3.0 and np.random.random() > 0.7:
            self.socketio.emit(
                "market_event",
                {
                    "type": "volatility",
                    "message": f"BTC 24h move {btc.get('change_pct')}%",
                    "timestamp": ts,
                    "data_source": "live",
                },
            )

    def _run(self):
        while not self._stop.is_set():
            try:
                # Keep polling even with zero clients so REST/cache stays warm;
                # only skip emit work lightly when nobody is listening.
                tick = None
                try:
                    tick = self._live_tick()
                except Exception as e:
                    print(f"⚠️ Live tick failed: {e}")
                    tick = None

                if tick is None:
                    self._consecutive_failures += 1
                    if self._last_tick:
                        tick = dict(self._last_tick)
                        tick["stale"] = True
                    if self._consecutive_failures <= 3 or self._consecutive_failures % 12 == 0:
                        print(
                            f"⚠️ Yahoo WTI delayed unavailable "
                            f"(failures={self._consecutive_failures}); no synthetic tick"
                        )
                else:
                    if self._consecutive_failures:
                        print("✅ Delayed WTI quote restored")
                    self._consecutive_failures = 0

                if tick is not None:
                    self._emit_payload(tick)

            except Exception as e:
                print(f"Error in live market loop: {e}")

            self._stop.wait(self.poll_seconds)
