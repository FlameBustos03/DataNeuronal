"""Tests for DN-09 evaluation harness (backend/eval/)."""

from __future__ import annotations

import json
import math
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pytest

from data.store.pit import PointInTimeStore
from eval.leakage import (
    LookaheadLeakageError,
    PointInTimeFeatureContext,
    assert_no_future_leakage,
)
from eval.metrics import (
    brier_score,
    calibration_curve,
    diebold_mariano,
    mse,
    qlike,
)
from eval.synthetic import (
    build_synthetic_store,
    run_synthetic_evaluation,
)
from eval.walk_forward import WalkForwardConfig, run_walk_forward


def test_mse_and_qlike_exact_values():
    y_true = np.array([1.0, 2.0, 4.0])
    y_pred = np.array([1.0, 2.0, 4.0])
    assert mse(y_true, y_pred) == pytest.approx(0.0)
    assert qlike(y_true, y_pred) == pytest.approx(0.0)

    y_pred_bad = np.array([2.0, 2.0, 2.0])
    assert mse(y_true, y_pred_bad) == pytest.approx((1.0 + 0.0 + 4.0) / 3.0)
    expected_qlike = np.mean([
        (1.0 / 2.0) - math.log(1.0 / 2.0) - 1.0,
        0.0,
        (4.0 / 2.0) - math.log(4.0 / 2.0) - 1.0,
    ])
    assert qlike(y_true, y_pred_bad) == pytest.approx(expected_qlike)
    assert qlike(y_true, y_pred_bad) > 0.0


def test_qlike_rejects_non_positive_values():
    with pytest.raises(ValueError):
        qlike(np.array([0.0, 1.0]), np.array([1.0, 1.0]))
    with pytest.raises(ValueError):
        qlike(np.array([1.0, 1.0]), np.array([-0.5, 1.0]))


def test_brier_and_calibration_curve():
    y_true = np.array([0, 0, 1, 1, 0, 1, 1, 1], dtype=float)
    y_prob = np.array([0.1, 0.2, 0.8, 0.9, 0.3, 0.7, 0.85, 0.95], dtype=float)
    score = brier_score(y_true, y_prob)
    assert 0.0 < score < 0.1

    cal = calibration_curve(y_true, y_prob, n_bins=5)
    assert len(cal["bins"]) == 5
    assert sum(b["count"] for b in cal["bins"]) == len(y_true)
    assert 0.0 <= cal["ece"] <= 1.0


def test_diebold_mariano_detects_improvement_and_handles_ties():
    rng = np.random.default_rng(7)
    base_loss = 1.0 + rng.normal(0.0, 0.05, size=80)
    better_loss = 0.6 + rng.normal(0.0, 0.05, size=80)

    dm = diebold_mariano(better_loss, base_loss, horizon=1)
    assert dm["mean_diff"] < 0
    assert dm["statistic"] < -5.0
    assert dm["p_value"] < 0.001
    assert dm["model_better"] is True

    dm_h5 = diebold_mariano(better_loss, base_loss, horizon=5)
    assert dm_h5["horizon"] == 5
    assert dm_h5["p_value"] < 0.01

    dm_tie = diebold_mariano(base_loss, base_loss, horizon=1)
    assert dm_tie["statistic"] == pytest.approx(0.0)
    assert dm_tie["p_value"] == pytest.approx(1.0)
    assert dm_tie["model_better"] is False


def _make_small_pit_store(tmp_path: Path) -> tuple[PointInTimeStore, list[str]]:
    store = PointInTimeStore(tmp_path / "pit.sqlite")
    start = datetime(2026, 1, 1, tzinfo=timezone.utc)
    decision_dates = []
    for i in range(12):
        day = start + timedelta(days=i)
        day_str = day.strftime("%Y-%m-%d")
        seen_at = f"{day_str}T18:00:00Z"
        decision_dates.append(f"{day_str}T23:59:59Z")
        store.upsert_observation(
            series_key="rv_daily",
            observed_at=f"{day_str}T00:00:00Z",
            value=0.10 + 0.01 * i,
            payload=None,
            published_at=seen_at,
            first_seen_at=seen_at,
            ingested_at=seen_at,
        )
        store.insert_fear_daily(
            {
                "as_of_date": day_str,
                "iso": "US",
                "topic": "ALL",
                "fear_index": float(i - 5) * 0.25,
                "n_docs": 40,
                "neg_tone": 3.0,
                "fear_share": 0.2,
                "z_neg_tone": 0.1,
                "z_fear_share": 0.1,
                "label": "DAILY",
                "low_confidence": 0,
                "first_seen_at": seen_at,
                "ingested_at": seen_at,
            }
        )
    return store, decision_dates


def test_leakage_guard_passes_for_pit_feature_extractor(tmp_path):
    store, dates = _make_small_pit_store(tmp_path)
    try:
        def clean_features(st: PointInTimeStore, as_of: str) -> dict:
            ctx = PointInTimeFeatureContext(st, as_of)
            obs = ctx.observations("rv_daily")
            fear = ctx.fear_daily(iso="US", topic="ALL")
            return {
                "last_rv": float(obs[-1]["value"]) if obs else 0.0,
                "last_fear": float(fear[-1]["fear_index"]) if fear else 0.0,
            }

        result = assert_no_future_leakage(store, clean_features, dates[3:9])
        assert result["passed"] is True
        assert result["checked_dates"] == 6
    finally:
        store.close()


def test_leakage_guard_fails_if_feature_uses_data_after_decision_date(tmp_path):
    store, dates = _make_small_pit_store(tmp_path)
    try:
        def leaky_features(st: PointInTimeStore, as_of: str) -> dict:
            # BUG: uses a far-future as_of instead of the decision date!
            obs = st.observations_as_of("rv_daily", "2099-12-31T23:59:59Z")
            fear = st.fear_daily_as_of("2099-12-31T23:59:59Z", iso="US", topic="ALL")
            return {
                "mean_rv": float(np.mean([r["value"] for r in obs])),
                "last_fear": float(fear[-1]["fear_index"]),
            }

        with pytest.raises(LookaheadLeakageError) as exc_info:
            assert_no_future_leakage(store, leaky_features, dates[3:7])

        assert dates[3] in str(exc_info.value)
    finally:
        store.close()


def test_leakage_guard_fails_when_future_vintage_leaks(tmp_path):
    store, dates = _make_small_pit_store(tmp_path)
    try:
        # Revise day 2 observation on day 8 (first_seen_at after day 4 decision date)
        store.upsert_observation(
            series_key="rv_daily",
            observed_at="2026-01-03T00:00:00Z",
            value=99.0,
            payload=None,
            published_at="2026-01-09T12:00:00Z",
            first_seen_at="2026-01-09T12:00:00Z",
            ingested_at="2026-01-09T12:00:00Z",
        )

        def clean_features(st: PointInTimeStore, as_of: str) -> dict:
            ctx = PointInTimeFeatureContext(st, as_of)
            obs = ctx.observations("rv_daily")
            return {"sum_rv": float(sum(r["value"] for r in obs))}

        # At day 4 (2026-01-05), the day 9 revision must NOT be visible
        at_day4 = clean_features(store, dates[4])
        assert at_day4["sum_rv"] < 5.0
        assert assert_no_future_leakage(store, clean_features, dates[3:6])["passed"] is True
    finally:
        store.close()


def test_walk_forward_expanding_window_and_probability_task():
    rng = np.random.default_rng(123)
    n = 60
    dates = [
        (datetime(2026, 1, 1, tzinfo=timezone.utc) + timedelta(days=i)).strftime("%Y-%m-%dT23:59:59Z")
        for i in range(n)
    ]
    x_base = rng.normal(0.0, 1.0, size=(n, 1))
    x_social = rng.normal(0.0, 1.0, size=(n, 1))
    logits = 0.4 * x_base[:, 0] + 1.4 * x_social[:, 0]
    probs = 1.0 / (1.0 + np.exp(-logits))
    y_bin = (rng.uniform(0.0, 1.0, size=n) < probs).astype(float)

    report = run_walk_forward(
        decision_dates=dates,
        y_target=y_bin,
        baseline_features=x_base,
        model_features=np.hstack([x_base, x_social]),
        config=WalkForwardConfig(min_train_size=25, horizon=1, seed=123, task="probability"),
    )
    assert report["n_splits"] == n - 25 - 1
    train_sizes = [s["train_size"] for s in report["splits"]]
    assert train_sizes == list(range(25, n - 1))
    assert "brier" in report["baseline"]
    assert "brier" in report["model"]
    assert "calibration" in report["model"]
    assert "brier" in report["diebold_mariano"]


def test_synthetic_evaluation_is_reproducible_and_writes_report(tmp_path):
    out1 = tmp_path / "report1.json"
    out2 = tmp_path / "report2.json"

    r1 = run_synthetic_evaluation(output_path=out1, seed=42, n_days=80, min_train_size=25, horizon=1)
    r2 = run_synthetic_evaluation(output_path=out2, seed=42, n_days=80, min_train_size=25, horizon=1)

    assert out1.exists() and out2.exists()
    assert out1.read_text(encoding="utf-8") == out2.read_text(encoding="utf-8")
    assert r1 == r2
    assert r1["seed"] == 42
    assert r1["leakage_check"]["passed"] is True
    assert r1["model"]["qlike"] < r1["baseline"]["qlike"]
    assert r1["model"]["mse"] < r1["baseline"]["mse"]
    assert r1["diebold_mariano"]["qlike"]["model_better"] is True


def test_eval_cli_writes_json_report(tmp_path):
    out_file = tmp_path / "cli_report.json"
    repo_root = Path(__file__).resolve().parents[2]
    proc = subprocess.run(
        [
            sys.executable,
            "-m",
            "eval",
            "--output",
            str(out_file),
            "--seed",
            "42",
            "--days",
            "70",
            "--min-train",
            "25",
            "--horizon",
            "1",
        ],
        cwd=str(repo_root),
        env={**dict(**__import__("os").environ), "PYTHONPATH": str(repo_root / "backend")},
        capture_output=True,
        text=True,
        check=True,
    )
    assert out_file.exists()
    payload = json.loads(out_file.read_text(encoding="utf-8"))
    assert payload["seed"] == 42
    assert payload["leakage_check"]["passed"] is True
    assert "qlike" in payload["model"]
    assert "diebold_mariano" in payload
    assert "QLIKE" in proc.stdout
