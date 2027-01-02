"""Point-in-time feature context and counterfactual lookahead leakage guard."""

from __future__ import annotations

import sqlite3
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable, Dict, Iterable, List, Optional

import numpy as np

from data.store.pit import PointInTimeStore, to_utc_z


class LookaheadLeakageError(RuntimeError):
    """Raised when a feature extractor uses data after the decision timestamp."""


class PointInTimeFeatureContext:
    """Read-only wrapper over PointInTimeStore pinned to a single decision timestamp."""

    def __init__(self, store: PointInTimeStore, decision_at: str):
        self._store = store
        self.decision_at = to_utc_z(decision_at)

    def _assert_not_future(self, rows: List[Dict[str, Any]], table: str) -> List[Dict[str, Any]]:
        for row in rows:
            seen = row.get("first_seen_at")
            if seen and seen > self.decision_at:
                raise LookaheadLeakageError(
                    f"Row in {table} has first_seen_at={seen} > decision_at={self.decision_at}"
                )
        return rows

    def observations(self, series_key: str) -> List[Dict[str, Any]]:
        rows = self._store.observations_as_of(series_key, self.decision_at)
        return self._assert_not_future(rows, "observations")

    def fear_daily(
        self,
        *,
        iso: Optional[str] = None,
        topic: Optional[str] = None,
        date_from: Optional[str] = None,
        date_to: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        max_date = self.decision_at[:10]
        bounded_to = min(date_to, max_date) if date_to else max_date
        rows = self._store.fear_daily_as_of(
            self.decision_at,
            iso=iso,
            topic=topic,
            date_from=date_from,
            date_to=bounded_to,
        )
        return self._assert_not_future(rows, "fear_daily")

    def raw_items(
        self,
        *,
        published_from: Optional[str] = None,
        published_to: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        rows = self._store.raw_items_as_of(
            self.decision_at,
            published_from=published_from,
            published_to=published_to,
        )
        return self._assert_not_future(rows, "raw_items")


def _values_match(a: Any, b: Any, atol: float) -> bool:
    if isinstance(a, (int, float, np.floating, np.integer)) and isinstance(
        b, (int, float, np.floating, np.integer)
    ):
        return bool(np.isclose(float(a), float(b), atol=atol, rtol=1e-9, equal_nan=True))
    if isinstance(a, dict) and isinstance(b, dict):
        if set(a.keys()) != set(b.keys()):
            return False
        return all(_values_match(a[k], b[k], atol) for k in a)
    if isinstance(a, (list, tuple)) and isinstance(b, (list, tuple)):
        if len(a) != len(b):
            return False
        return all(_values_match(x, y, atol) for x, y in zip(a, b))
    return a == b


def _diff_keys(a: Dict[str, Any], b: Dict[str, Any], atol: float) -> List[str]:
    keys = sorted(set(a.keys()) | set(b.keys()))
    changed = []
    for k in keys:
        if k not in a or k not in b or not _values_match(a[k], b[k], atol):
            changed.append(k)
    return changed


def _perturb_future_rows(shadow: PointInTimeStore, decision_at: str) -> None:
    """Remove all rows with first_seen_at > decision_at and inject extreme future sentinels."""
    conn = shadow._conn
    decision_dt = datetime.fromisoformat(decision_at.replace("Z", "+00:00"))
    future_dt = decision_dt + timedelta(days=1)
    future_ts = future_dt.astimezone(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    future_day = future_ts[:10]

    series_keys = [
        r[0] for r in conn.execute("SELECT DISTINCT series_key FROM observations").fetchall()
    ]
    fear_pairs = [
        (r[0], r[1])
        for r in conn.execute("SELECT DISTINCT iso, topic FROM fear_daily").fetchall()
    ]

    conn.execute("DELETE FROM vintages WHERE first_seen_at > ?", (decision_at,))
    conn.execute("DELETE FROM observations WHERE first_seen_at > ?", (decision_at,))
    conn.execute("DELETE FROM fear_daily WHERE first_seen_at > ?", (decision_at,))
    conn.execute("DELETE FROM raw_items WHERE first_seen_at > ?", (decision_at,))
    conn.commit()

    # Inject extreme future sentinel rows strictly after decision_at
    for sk in series_keys:
        shadow.upsert_observation(
            series_key=sk,
            observed_at=f"{future_day}T00:00:00Z",
            value=999999.0,
            payload=None,
            published_at=future_ts,
            first_seen_at=future_ts,
            ingested_at=future_ts,
        )
    for iso, topic in fear_pairs:
        shadow.insert_fear_daily(
            {
                "as_of_date": future_day,
                "iso": iso,
                "topic": topic,
                "fear_index": 9999.0,
                "n_docs": 99999,
                "neg_tone": 99.0,
                "fear_share": 1.0,
                "z_neg_tone": 99.0,
                "z_fear_share": 99.0,
                "label": "DAILY",
                "low_confidence": 0,
                "first_seen_at": future_ts,
                "ingested_at": future_ts,
            }
        )


def assert_no_future_leakage(
    store: PointInTimeStore,
    feature_fn: Callable[[PointInTimeStore, str], Dict[str, Any]],
    decision_dates: Iterable[str],
    *,
    atol: float = 1e-12,
) -> Dict[str, Any]:
    """Verify counterfactual point-in-time invariance for feature_fn.

    For every decision date T, deletes and perturbs all rows in a shadow copy
    of the PointInTimeStore with first_seen_at > T, then asserts that
    feature_fn(shadow, T) returns identical values to feature_fn(store, T).
    Raises LookaheadLeakageError immediately on any discrepancy.
    """
    dates = [to_utc_z(d) for d in decision_dates]
    if not dates:
        raise ValueError("decision_dates must not be empty")

    with tempfile.TemporaryDirectory(prefix="dn_pit_guard_") as tmp_dir:
        tmp_root = Path(tmp_dir)
        for idx, decision_at in enumerate(dates):
            base_features = feature_fn(store, decision_at)
            shadow_path = tmp_root / f"shadow_{idx}.sqlite"
            dst_conn = sqlite3.connect(str(shadow_path))
            try:
                store._conn.backup(dst_conn)
            finally:
                dst_conn.close()

            shadow = PointInTimeStore(shadow_path)
            try:
                _perturb_future_rows(shadow, decision_at)
                perturbed_features = feature_fn(shadow, decision_at)
            finally:
                shadow.close()

            if not _values_match(base_features, perturbed_features, atol):
                bad_keys = _diff_keys(base_features, perturbed_features, atol)
                raise LookaheadLeakageError(
                    f"Lookahead leakage detected at decision date {decision_at} "
                    f"for feature(s): {', '.join(bad_keys)}"
                )

    return {"passed": True, "checked_dates": len(dates)}
