"""Evaluation metrics for volatility and probability forecasts (DN-09)."""

from __future__ import annotations

import math
from typing import Any, Dict, Sequence

import numpy as np
from scipy import stats


def _as_1d_float(values: Sequence[float], name: str) -> np.ndarray:
    arr = np.asarray(values, dtype=float)
    if arr.ndim != 1 or arr.size == 0:
        raise ValueError(f"{name} must be a non-empty 1D sequence")
    if not np.all(np.isfinite(arr)):
        raise ValueError(f"{name} contains non-finite values")
    return arr


def _validate_pair(y_true: Sequence[float], y_pred: Sequence[float]) -> tuple[np.ndarray, np.ndarray]:
    yt = _as_1d_float(y_true, "y_true")
    yp = _as_1d_float(y_pred, "y_pred")
    if yt.shape != yp.shape:
        raise ValueError("y_true and y_pred must have the same length")
    return yt, yp


def mse_losses(y_true: Sequence[float], y_pred: Sequence[float]) -> np.ndarray:
    yt, yp = _validate_pair(y_true, y_pred)
    return (yt - yp) ** 2


def mse(y_true: Sequence[float], y_pred: Sequence[float]) -> float:
    return float(np.mean(mse_losses(y_true, y_pred)))


def qlike_losses(y_true: Sequence[float], y_pred: Sequence[float]) -> np.ndarray:
    """Per-observation Patton (2011) QLIKE loss for positive volatility/variance forecasts."""
    yt, yp = _validate_pair(y_true, y_pred)
    if np.any(yt <= 0.0) or np.any(yp <= 0.0):
        raise ValueError("QLIKE requires strictly positive y_true and y_pred")
    ratio = yt / yp
    return ratio - np.log(ratio) - 1.0


def qlike(y_true: Sequence[float], y_pred: Sequence[float]) -> float:
    return float(np.mean(qlike_losses(y_true, y_pred)))


def brier_losses(y_true: Sequence[float], y_prob: Sequence[float]) -> np.ndarray:
    yt, yp = _validate_pair(y_true, y_prob)
    if np.any((yt < 0.0) | (yt > 1.0)):
        raise ValueError("y_true for Brier score must be in [0, 1]")
    if np.any((yp < 0.0) | (yp > 1.0)):
        raise ValueError("y_prob for Brier score must be in [0, 1]")
    return (yp - yt) ** 2


def brier_score(y_true: Sequence[float], y_prob: Sequence[float]) -> float:
    return float(np.mean(brier_losses(y_true, y_prob)))


def calibration_curve(
    y_true: Sequence[float],
    y_prob: Sequence[float],
    n_bins: int = 10,
) -> Dict[str, Any]:
    """Compute equal-width calibration bins and Expected Calibration Error (ECE)."""
    if n_bins < 1:
        raise ValueError("n_bins must be >= 1")
    yt, yp = _validate_pair(y_true, y_prob)
    if np.any((yp < 0.0) | (yp > 1.0)):
        raise ValueError("y_prob must be in [0, 1]")

    edges = np.linspace(0.0, 1.0, n_bins + 1)
    bins = []
    ece = 0.0
    n = float(yt.size)
    for i in range(n_bins):
        lo = float(edges[i])
        hi = float(edges[i + 1])
        if i == n_bins - 1:
            mask = (yp >= lo) & (yp <= hi)
        else:
            mask = (yp >= lo) & (yp < hi)
        count = int(np.sum(mask))
        if count > 0:
            mean_pred = float(np.mean(yp[mask]))
            emp_rate = float(np.mean(yt[mask]))
            ece += (count / n) * abs(mean_pred - emp_rate)
        else:
            mean_pred = None
            emp_rate = None
        bins.append(
            {
                "bin_lower": round(lo, 6),
                "bin_upper": round(hi, 6),
                "count": count,
                "mean_predicted": None if mean_pred is None else round(mean_pred, 6),
                "empirical_rate": None if emp_rate is None else round(emp_rate, 6),
            }
        )
    return {"n_bins": n_bins, "ece": float(ece), "bins": bins}


def diebold_mariano(
    loss_model: Sequence[float],
    loss_baseline: Sequence[float],
    horizon: int = 1,
    harvey_correction: bool = True,
) -> Dict[str, Any]:
    """Diebold-Mariano test comparing model losses against baseline losses.

    Negative mean_diff / statistic indicates the model has lower loss than the baseline.
    Uses Bartlett (Newey-West) long-run variance for horizon > 1 and optional
    Harvey-Leybourne-Newbold (1997) finite-sample adjustment.
    """
    if horizon < 1:
        raise ValueError("horizon must be >= 1")
    lm, lb = _validate_pair(loss_model, loss_baseline)
    n = int(lm.size)
    if n < 2:
        raise ValueError("Diebold-Mariano requires at least 2 observations")

    d = lm - lb
    mean_d = float(np.mean(d))
    centered = d - mean_d

    # Long-run variance with Bartlett weights up to lag (horizon - 1)
    gamma0 = float(np.dot(centered, centered) / n)
    lrv = gamma0
    max_lag = min(horizon - 1, n - 1)
    for lag in range(1, max_lag + 1):
        weight = 1.0 - (lag / float(horizon))
        gamma_k = float(np.dot(centered[lag:], centered[:-lag]) / n)
        lrv += 2.0 * weight * gamma_k

    if lrv <= 0.0:
        # Fallback to sample variance if Bartlett estimate is non-positive
        lrv = gamma0

    if lrv <= 1e-18:
        return {
            "statistic": 0.0,
            "p_value": 1.0,
            "mean_diff": mean_d,
            "horizon": horizon,
            "n": n,
            "model_better": False,
        }

    dm_stat = mean_d / math.sqrt(lrv / n)
    if harvey_correction and n > horizon:
        adj_sq = (n + 1.0 - 2.0 * horizon + (horizon * (horizon - 1.0)) / n) / n
        if adj_sq > 0.0:
            dm_stat *= math.sqrt(adj_sq)

    p_value = float(2.0 * stats.t.sf(abs(dm_stat), df=n - 1))
    return {
        "statistic": float(dm_stat),
        "p_value": p_value,
        "mean_diff": mean_d,
        "horizon": horizon,
        "n": n,
        "model_better": bool(mean_d < 0.0 and p_value < 0.05),
    }
