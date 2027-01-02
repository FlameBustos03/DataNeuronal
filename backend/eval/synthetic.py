"""Synthetic point-in-time dataset and end-to-end DN-09 evaluation example."""

from __future__ import annotations

import json
import math
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Union

import numpy as np

from data.store.pit import PointInTimeStore
from eval.leakage import PointInTimeFeatureContext, assert_no_future_leakage
from eval.walk_forward import WalkForwardConfig, run_walk_forward


def build_synthetic_store(
    store_path: Union[str, Path],
    *,
    n_days: int = 90,
    seed: int = 42,
    social_signal_strength: float = 0.45,
    iso: str = "US",
    topic: str = "ALL",
) -> Dict[str, Any]:
    """Populate a PointInTimeStore with deterministic synthetic RV and fear_daily series."""
    rng = np.random.default_rng(seed)
    store = PointInTimeStore(store_path)
    start = datetime(2026, 1, 1, tzinfo=timezone.utc)

    fear = np.zeros(n_days, dtype=float)
    log_rv = np.zeros(n_days, dtype=float)
    log_rv[0] = math.log(0.18)

    for i in range(n_days):
        if i > 0:
            fear[i] = 0.55 * fear[i - 1] + rng.normal(0.0, 0.85)
            prev_ma5 = float(np.mean(log_rv[max(0, i - 5) : i]))
            log_rv[i] = (
                -0.35
                + 0.45 * log_rv[i - 1]
                + 0.25 * prev_ma5
                + social_signal_strength * fear[i - 1]
                + rng.normal(0.0, 0.14)
            )
        else:
            fear[i] = rng.normal(0.0, 0.85)

    rv = np.exp(np.clip(log_rv, -4.0, 1.5))
    decision_dates: List[str] = []

    try:
        for i in range(n_days):
            day_str = (start + timedelta(days=i)).strftime("%Y-%m-%d")
            seen_at = f"{day_str}T18:00:00Z"
            decision_dates.append(f"{day_str}T23:59:59Z")
            store.upsert_observation(
                series_key="rv_daily",
                observed_at=f"{day_str}T00:00:00Z",
                value=float(rv[i]),
                payload=None,
                published_at=seen_at,
                first_seen_at=seen_at,
                ingested_at=seen_at,
            )
            store.insert_fear_daily(
                {
                    "as_of_date": day_str,
                    "iso": iso,
                    "topic": topic,
                    "fear_index": float(fear[i]),
                    "n_docs": int(40 + (i % 15)),
                    "neg_tone": float(3.0 + max(0.0, fear[i])),
                    "fear_share": float(np.clip(0.20 + 0.05 * fear[i], 0.01, 0.95)),
                    "z_neg_tone": float(fear[i]),
                    "z_fear_share": float(fear[i]),
                    "label": "DAILY",
                    "low_confidence": 0,
                    "first_seen_at": seen_at,
                    "ingested_at": seen_at,
                }
            )
    finally:
        store.close()

    return {
        "store_path": str(store_path),
        "n_days": n_days,
        "seed": seed,
        "iso": iso,
        "topic": topic,
        "decision_dates": decision_dates,
    }


def extract_pit_features(
    store: PointInTimeStore,
    as_of: str,
    *,
    iso: str = "US",
    topic: str = "ALL",
) -> Dict[str, float]:
    """Extract strictly point-in-time baseline (HAR-like RV) and social (fear) features."""
    ctx = PointInTimeFeatureContext(store, as_of)
    obs = ctx.observations("rv_daily")
    fear_rows = ctx.fear_daily(iso=iso, topic=topic)

    rv_vals = [float(r["value"]) for r in obs if r["value"] is not None and float(r["value"]) > 0]
    if not rv_vals:
        raise ValueError(f"No realized volatility observations available as_of={as_of}")
    log_rvs = [math.log(v) for v in rv_vals]
    rv_lag1 = log_rvs[-1]
    rv_ma5 = float(np.mean(log_rvs[-5:]))
    rv_ma20 = float(np.mean(log_rvs[-20:]))

    fear_vals = [
        float(r["fear_index"]) for r in fear_rows if r["fear_index"] is not None
    ]
    fear_lag1 = fear_vals[-1] if fear_vals else 0.0
    fear_ma5 = float(np.mean(fear_vals[-5:])) if fear_vals else 0.0

    return {
        "rv_lag1": rv_lag1,
        "rv_ma5": rv_ma5,
        "rv_ma20": rv_ma20,
        "fear_lag1": fear_lag1,
        "fear_ma5": fear_ma5,
    }


def run_synthetic_evaluation(
    *,
    output_path: Optional[Union[str, Path]] = None,
    seed: int = 42,
    n_days: int = 90,
    min_train_size: int = 30,
    horizon: int = 1,
    social_signal_strength: float = 0.45,
    check_leakage: bool = True,
) -> Dict[str, Any]:
    """Build a synthetic PIT store, verify zero lookahead leakage, run walk-forward, and optionally write report."""
    with tempfile.TemporaryDirectory(prefix="dn_eval_synth_") as tmp_dir:
        db_path = Path(tmp_dir) / "synthetic_pit.sqlite"
        meta = build_synthetic_store(
            db_path,
            n_days=n_days,
            seed=seed,
            social_signal_strength=social_signal_strength,
        )
        dates = meta["decision_dates"]
        store = PointInTimeStore(db_path)
        try:
            leakage_result: Dict[str, Any] = {"passed": None, "checked_dates": 0}
            if check_leakage:
                # Sample decision dates across the evaluation window for fast, thorough verification
                sample_indices = sorted(
                    set(
                        [
                            min_train_size,
                            min(n_days - 2, min_train_size + (n_days - min_train_size) // 2),
                            n_days - 2,
                        ]
                    )
                )
                sample_dates = [dates[i] for i in sample_indices if 0 <= i < len(dates)]
                leakage_result = assert_no_future_leakage(store, extract_pit_features, sample_dates)

            y_target = []
            x_base = []
            x_mod = []
            for d in dates:
                feats = extract_pit_features(store, d)
                obs = store.observations_as_of("rv_daily", d)
                y_target.append(float(obs[-1]["value"]))
                x_base.append([feats["rv_lag1"], feats["rv_ma5"], feats["rv_ma20"]])
                x_mod.append(
                    [
                        feats["rv_lag1"],
                        feats["rv_ma5"],
                        feats["rv_ma20"],
                        feats["fear_lag1"],
                        feats["fear_ma5"],
                    ]
                )
        finally:
            store.close()

    report = run_walk_forward(
        decision_dates=dates,
        y_target=y_target,
        baseline_features=x_base,
        model_features=x_mod,
        config=WalkForwardConfig(
            min_train_size=min_train_size,
            horizon=horizon,
            seed=seed,
            task="volatility",
        ),
    )
    report["dataset"] = {
        "kind": "synthetic",
        "n_days": n_days,
        "social_signal_strength": social_signal_strength,
        "iso": "US",
        "topic": "ALL",
        "baseline_features": ["rv_lag1", "rv_ma5", "rv_ma20"],
        "model_features": ["rv_lag1", "rv_ma5", "rv_ma20", "fear_lag1", "fear_ma5"],
    }
    report["leakage_check"] = leakage_result

    if output_path is not None:
        out = Path(output_path)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(report, indent=2, sort_keys=True) + "\n", encoding="utf-8")

    return report
