"""Expanding-window walk-forward evaluation engine (DN-09)."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any, Dict, Literal, Sequence

import numpy as np
from sklearn.linear_model import LogisticRegression

from eval.metrics import (
    brier_losses,
    brier_score,
    calibration_curve,
    diebold_mariano,
    mse,
    mse_losses,
    qlike,
    qlike_losses,
)


@dataclass(frozen=True)
class WalkForwardConfig:
    min_train_size: int = 20
    horizon: int = 1
    step: int = 1
    seed: int = 42
    task: Literal["volatility", "probability"] = "volatility"
    ridge_alpha: float = 1e-2
    calibration_bins: int = 10


def _fit_predict_log_vol(
    x_train: np.ndarray,
    y_train: np.ndarray,
    x_test: np.ndarray,
    alpha: float,
) -> float:
    """Ridge regression in log-volatility space so forecasts stay strictly positive."""
    if np.any(y_train <= 0.0):
        raise ValueError("Volatility targets must be strictly positive")
    mean = np.mean(x_train, axis=0)
    std = np.std(x_train, axis=0)
    std = np.where(std < 1e-12, 1.0, std)
    x_tr = (x_train - mean) / std
    x_te = (x_test - mean) / std

    ones = np.ones((x_tr.shape[0], 1), dtype=float)
    design = np.hstack([ones, x_tr])
    reg = np.eye(design.shape[1], dtype=float) * alpha
    reg[0, 0] = 0.0  # Do not penalize intercept

    log_y = np.log(y_train)
    coef = np.linalg.solve(design.T @ design + reg, design.T @ log_y)
    pred_log = float(coef[0] + np.dot(x_te, coef[1:]))
    pred_log = float(np.clip(pred_log, -18.0, 14.0))
    return float(np.exp(pred_log))


def _fit_predict_prob(
    x_train: np.ndarray,
    y_train: np.ndarray,
    x_test: np.ndarray,
    seed: int,
) -> float:
    unique = np.unique(y_train)
    if unique.size < 2:
        return float(np.clip(unique[0], 1e-4, 1.0 - 1e-4))
    mean = np.mean(x_train, axis=0)
    std = np.std(x_train, axis=0)
    std = np.where(std < 1e-12, 1.0, std)
    x_tr = (x_train - mean) / std
    x_te = ((x_test - mean) / std).reshape(1, -1)

    clf = LogisticRegression(random_state=seed, max_iter=500, solver="newton-cg")
    clf.fit(x_tr, y_train.astype(int))
    prob = float(clf.predict_proba(x_te)[0, 1])
    return float(np.clip(prob, 1e-6, 1.0 - 1e-6))


def run_walk_forward(
    *,
    decision_dates: Sequence[str],
    y_target: Sequence[float],
    baseline_features: Sequence[Sequence[float]],
    model_features: Sequence[Sequence[float]],
    config: WalkForwardConfig = WalkForwardConfig(),
) -> Dict[str, Any]:
    """Run an expanding-window walk-forward comparing baseline (no social) vs model (with social).

    Alignment guarantee:
    - At decision index t, only outcomes y_target[0..t] are realized.
    - Therefore training pairs are (X[i], y_target[i + horizon]) for i in 0..(t - horizon),
      and the out-of-sample forecast predicts y_target[t + horizon] from X[t].
    """
    dates = list(decision_dates)
    y = np.asarray(y_target, dtype=float)
    x_base = np.asarray(baseline_features, dtype=float)
    x_mod = np.asarray(model_features, dtype=float)

    n = len(dates)
    if y.shape != (n,) or x_base.shape[0] != n or x_mod.shape[0] != n:
        raise ValueError("decision_dates, y_target, baseline_features and model_features must align")
    if x_base.ndim != 2 or x_mod.ndim != 2:
        raise ValueError("Feature matrices must be 2D")
    if config.min_train_size < 5:
        raise ValueError("min_train_size must be >= 5")
    if config.horizon < 1 or config.step < 1:
        raise ValueError("horizon and step must be >= 1")

    start_t = config.min_train_size + config.horizon - 1
    end_t = n - config.horizon  # exclusive upper bound for t
    if start_t >= end_t:
        raise ValueError("Not enough observations for the requested min_train_size and horizon")

    splits = []
    y_eval = []
    pred_base_list = []
    pred_mod_list = []

    for t in range(start_t, end_t, config.step):
        # Strictly known pairs at decision time t: i + horizon <= t
        n_train = t - config.horizon + 1
        xb_tr = x_base[:n_train]
        xm_tr = x_mod[:n_train]
        y_tr = y[config.horizon : config.horizon + n_train]

        xb_te = x_base[t]
        xm_te = x_mod[t]
        y_true_val = float(y[t + config.horizon])

        if config.task == "volatility":
            pb = _fit_predict_log_vol(xb_tr, y_tr, xb_te, config.ridge_alpha)
            pm = _fit_predict_log_vol(xm_tr, y_tr, xm_te, config.ridge_alpha)
        elif config.task == "probability":
            pb = _fit_predict_prob(xb_tr, y_tr, xb_te, config.seed)
            pm = _fit_predict_prob(xm_tr, y_tr, xm_te, config.seed)
        else:
            raise ValueError(f"Unsupported task: {config.task}")

        y_eval.append(y_true_val)
        pred_base_list.append(pb)
        pred_mod_list.append(pm)
        splits.append(
            {
                "decision_date": dates[t],
                "target_date": dates[t + config.horizon],
                "train_size": int(n_train),
                "y_true": y_true_val,
                "pred_baseline": pb,
                "pred_model": pm,
            }
        )

    y_arr = np.asarray(y_eval, dtype=float)
    pb_arr = np.asarray(pred_base_list, dtype=float)
    pm_arr = np.asarray(pred_mod_list, dtype=float)

    if config.task == "volatility":
        base_qlike_l = qlike_losses(y_arr, pb_arr)
        mod_qlike_l = qlike_losses(y_arr, pm_arr)
        base_mse_l = mse_losses(y_arr, pb_arr)
        mod_mse_l = mse_losses(y_arr, pm_arr)

        baseline_metrics = {
            "qlike": float(np.mean(base_qlike_l)),
            "mse": float(np.mean(base_mse_l)),
        }
        model_metrics = {
            "qlike": float(np.mean(mod_qlike_l)),
            "mse": float(np.mean(mod_mse_l)),
        }
        deltas = {
            "qlike": model_metrics["qlike"] - baseline_metrics["qlike"],
            "mse": model_metrics["mse"] - baseline_metrics["mse"],
        }
        dm_results = {
            "qlike": diebold_mariano(mod_qlike_l, base_qlike_l, horizon=config.horizon),
            "mse": diebold_mariano(mod_mse_l, base_mse_l, horizon=config.horizon),
        }
    else:
        base_brier_l = brier_losses(y_arr, pb_arr)
        mod_brier_l = brier_losses(y_arr, pm_arr)
        baseline_metrics = {
            "brier": float(np.mean(base_brier_l)),
            "calibration": calibration_curve(y_arr, pb_arr, n_bins=config.calibration_bins),
        }
        model_metrics = {
            "brier": float(np.mean(mod_brier_l)),
            "calibration": calibration_curve(y_arr, pm_arr, n_bins=config.calibration_bins),
        }
        deltas = {
            "brier": model_metrics["brier"] - baseline_metrics["brier"],
        }
        dm_results = {
            "brier": diebold_mariano(mod_brier_l, base_brier_l, horizon=config.horizon),
        }

    return {
        "seed": config.seed,
        "config": asdict(config),
        "n_splits": len(splits),
        "baseline": baseline_metrics,
        "model": model_metrics,
        "deltas": deltas,
        "diebold_mariano": dm_results,
        "splits": splits,
    }
