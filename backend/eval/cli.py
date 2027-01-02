"""CLI entry point for the DN-09 walk-forward evaluation harness."""

from __future__ import annotations

import argparse
from typing import Optional, Sequence

from eval.synthetic import run_synthetic_evaluation


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(
        prog="python -m eval",
        description="Run reproducible point-in-time walk-forward evaluation (DN-09).",
    )
    parser.add_argument(
        "--output",
        type=str,
        default="eval_report.json",
        help="Path to write the JSON evaluation report.",
    )
    parser.add_argument("--seed", type=int, default=42, help="Fixed random seed.")
    parser.add_argument("--days", type=int, default=90, help="Number of synthetic days.")
    parser.add_argument("--min-train", type=int, default=30, help="Minimum expanding train window.")
    parser.add_argument("--horizon", type=int, default=1, help="Forecast horizon in days.")
    parser.add_argument(
        "--social-strength",
        type=float,
        default=0.45,
        help="Synthetic social-fear signal strength.",
    )
    args = parser.parse_args(argv)

    report = run_synthetic_evaluation(
        output_path=args.output,
        seed=args.seed,
        n_days=args.days,
        min_train_size=args.min_train,
        horizon=args.horizon,
        social_signal_strength=args.social_strength,
        check_leakage=True,
    )

    dm_q = report["diebold_mariano"]["qlike"]
    dm_m = report["diebold_mariano"]["mse"]
    print(
        f"DN-09 Walk-Forward Report (seed={report['seed']}, splits={report['n_splits']}, "
        f"leakage_check={report['leakage_check']['passed']})"
    )
    print(
        f"  QLIKE: baseline={report['baseline']['qlike']:.6f}  "
        f"model={report['model']['qlike']:.6f}  "
        f"DM={dm_q['statistic']:.3f} (p={dm_q['p_value']:.4f})"
    )
    print(
        f"  MSE:   baseline={report['baseline']['mse']:.6f}  "
        f"model={report['model']['mse']:.6f}  "
        f"DM={dm_m['statistic']:.3f} (p={dm_m['p_value']:.4f})"
    )
    print(f"  Report written to: {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
