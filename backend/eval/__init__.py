"""DN-09: Point-in-time walk-forward evaluation harness."""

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
    extract_pit_features,
    run_synthetic_evaluation,
)
from eval.walk_forward import WalkForwardConfig, run_walk_forward

__all__ = [
    "LookaheadLeakageError",
    "PointInTimeFeatureContext",
    "WalkForwardConfig",
    "assert_no_future_leakage",
    "brier_score",
    "build_synthetic_store",
    "calibration_curve",
    "diebold_mariano",
    "extract_pit_features",
    "mse",
    "qlike",
    "run_synthetic_evaluation",
    "run_walk_forward",
]
