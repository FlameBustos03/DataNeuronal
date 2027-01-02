"""Input validation helpers for numeric query parameters."""

from __future__ import annotations

import math
from typing import Optional


def parse_finite_float(
    raw: Optional[str],
    default: float,
    *,
    min_val: Optional[float] = None,
    max_val: Optional[float] = None,
    name: str = "parameter",
) -> float:
    """Parse a float query parameter, rejecting NaN, Infinity, and out-of-range values."""
    if raw is None or str(raw).strip() == "":
        val = float(default)
    else:
        try:
            val = float(raw)
        except (TypeError, ValueError) as exc:
            raise ValueError(f"Invalid float for {name}") from exc

    if not math.isfinite(val):
        raise ValueError(f"{name} must be a finite number")
    if min_val is not None and val < min_val:
        raise ValueError(f"{name} must be >= {min_val}")
    if max_val is not None and val > max_val:
        raise ValueError(f"{name} must be <= {max_val}")
    return val
