"""Honest data-label contract for API payloads.

LIVE is reserved for the Binance tape. Daily fear indices use DAILY.
Fear, divergence and similar indicators use CONTEXT.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, Optional

ALLOWED_LABELS = ("LIVE", "DELAYED", "DAILY", "CONTEXT", "REF")
BINANCE_TAPE = "binance_tape"
DISCLAIMER = (
    "Context indicator from public news metadata. "
    "Not a trading entry signal and not investment advice."
)


def _parse(ts: str) -> datetime:
    text = ts.strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    dt = datetime.fromisoformat(text)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def freshness_seconds(captured_at: str, now: Optional[str] = None) -> int:
    current = _parse(now) if now else datetime.now(timezone.utc)
    delta = (current - _parse(captured_at)).total_seconds()
    return max(0, int(delta))


def reject_live_unless_binance_tape(label: str, source: Optional[str] = None) -> None:
    if label not in ALLOWED_LABELS:
        raise ValueError("unknown label")
    if label == "LIVE" and source != BINANCE_TAPE:
        raise ValueError("LIVE is reserved for the Binance tape")


def attach_label(
    payload: Dict[str, Any],
    label: str,
    as_of: str,
    captured_at: str,
    now: Optional[str] = None,
    source: Optional[str] = None,
) -> Dict[str, Any]:
    reject_live_unless_binance_tape(label, source=source)
    out = dict(payload)
    out["label"] = label
    out["as_of"] = as_of
    out["freshness_s"] = freshness_seconds(captured_at, now=now)
    out["disclaimer"] = DISCLAIMER
    return out
