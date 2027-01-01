"""Daily fear index: country-history z-score of negative tone and fear share."""

from __future__ import annotations

import math
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

from data.store.pit import PointInTimeStore, to_utc_z, utc_now
from fear.catalog import load_catalog, members_for
from fear.nlp.pipeline import NlpPipeline, analyze_item

MIN_HISTORY_DAYS = 3
MIN_DOCS = 1


def _day_end(date_str: str) -> str:
    return f"{date_str}T23:59:59Z"


def _mean(values: Sequence[float]) -> Optional[float]:
    if not values:
        return None
    return sum(values) / len(values)


def _std(values: Sequence[float]) -> Optional[float]:
    if len(values) < 2:
        return None
    mu = _mean(values)
    var = sum((v - mu) ** 2 for v in values) / (len(values) - 1)
    return math.sqrt(var)


def _zscore(value: Optional[float], history: Sequence[float]) -> Optional[float]:
    if value is None or len(history) < MIN_HISTORY_DAYS:
        return None
    mu = _mean(history)
    sd = _std(history)
    if mu is None or sd is None or sd == 0:
        return 0.0
    return (value - mu) / sd


def item_matches_iso(item: Dict[str, Any], iso: str, catalog=None) -> bool:
    members = set(members_for(iso, catalog))
    countries = {c for c in (item.get("countries") or "").split(",") if c}
    source = item.get("source_country")
    return bool(countries & members) or (source in members)


def _item_day(item: Dict[str, Any]) -> str:
    return str(item["published_at"])[:10]


def eligible_items(
    items: Iterable[Dict[str, Any]],
    date_str: str,
    as_of: str,
) -> List[Dict[str, Any]]:
    cutoff = to_utc_z(as_of)
    day_end = to_utc_z(_day_end(date_str))
    limit = cutoff if cutoff < day_end else day_end
    out = []
    for item in items:
        if item["first_seen_at"] > cutoff:
            continue
        if item["published_at"] > limit:
            continue
        if _item_day(item) != date_str:
            continue
        out.append(item)
    return out


def _metrics(items: List[Dict[str, Any]], topic: str, pipeline: NlpPipeline) -> Dict[str, Any]:
    selected = []
    for item in items:
        analyzed = item if item.get("nlp") else analyze_item(item, pipeline)
        topics = analyzed.get("nlp", {}).get("topics") or []
        if topic != "ALL" and topic not in topics:
            continue
        selected.append(analyzed)
    n_docs = len(selected)
    neg_vals = []
    fear_flags = []
    for item in selected:
        if item.get("negative_tone") is not None:
            neg_vals.append(float(item["negative_tone"]))
        elif item.get("tone") is not None:
            neg_vals.append(max(0.0, -float(item["tone"])))
        fear_flags.append(1.0 if item.get("nlp", {}).get("fear") else 0.0)
    return {
        "n_docs": n_docs,
        "neg_tone": _mean(neg_vals),
        "fear_share": _mean(fear_flags) if fear_flags else None,
        "items": selected,
    }


def compute_index_for_date(
    store: PointInTimeStore,
    date_str: str,
    as_of: Optional[str] = None,
    catalog=None,
    pipeline: Optional[NlpPipeline] = None,
) -> List[Dict[str, Any]]:
    catalog = catalog or load_catalog()
    pipeline = pipeline or NlpPipeline(catalog=catalog)
    as_of = to_utc_z(as_of or _day_end(date_str))
    history_from = (
        datetime.strptime(date_str, "%Y-%m-%d").replace(tzinfo=timezone.utc) - timedelta(days=30)
    ).strftime("%Y-%m-%d")
    pool = store.raw_items_as_of(as_of, published_from=history_from, published_to=date_str)
    isos = list(catalog["countries"]) + list(catalog.get("regions") or {})
    topics = ["ALL"] + list(catalog["topics"])
    rows = []
    for iso in isos:
        country_items = [item for item in pool if item_matches_iso(item, iso, catalog)]
        by_day: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
        for item in country_items:
            by_day[_item_day(item)].append(item)
        for topic in topics:
            history_neg = []
            history_share = []
            for day in sorted(d for d in by_day if d < date_str):
                day_as_of = min(as_of, _day_end(day))
                day_items = eligible_items(by_day[day], day, day_as_of)
                metrics = _metrics(day_items, topic, pipeline)
                if metrics["n_docs"] >= MIN_DOCS and metrics["neg_tone"] is not None:
                    history_neg.append(metrics["neg_tone"])
                if metrics["n_docs"] >= MIN_DOCS and metrics["fear_share"] is not None:
                    history_share.append(metrics["fear_share"])
            today_items = eligible_items(by_day.get(date_str, []), date_str, as_of)
            today = _metrics(today_items, topic, pipeline)
            z_neg = _zscore(today["neg_tone"], history_neg)
            z_share = _zscore(today["fear_share"], history_share)
            parts = [z for z in (z_neg, z_share) if z is not None]
            fear_index = sum(parts) / len(parts) if parts else None
            low = today["n_docs"] < MIN_DOCS or len(history_neg) < MIN_HISTORY_DAYS
            label = "CONTEXT" if low else "DAILY"
            rows.append(
                {
                    "as_of_date": date_str,
                    "iso": iso,
                    "topic": topic,
                    "fear_index": None if fear_index is None else round(fear_index, 4),
                    "n_docs": today["n_docs"],
                    "neg_tone": None if today["neg_tone"] is None else round(today["neg_tone"], 4),
                    "fear_share": None if today["fear_share"] is None else round(today["fear_share"], 4),
                    "z_neg_tone": None if z_neg is None else round(z_neg, 4),
                    "z_fear_share": None if z_share is None else round(z_share, 4),
                    "label": label,
                    "low_confidence": low,
                    "first_seen_at": as_of,
                    "ingested_at": utc_now(),
                }
            )
    return rows


def persist_index(store: PointInTimeStore, rows: List[Dict[str, Any]]) -> int:
    written = 0
    for row in rows:
        store.insert_fear_daily(row)
        store.upsert_observation(
            series_key=f"fear:{row['iso']}:{row['topic']}",
            observed_at=row["as_of_date"],
            value=row.get("fear_index"),
            payload={"n_docs": row["n_docs"], "label": row["label"]},
            published_at=_day_end(row["as_of_date"]),
            first_seen_at=row["first_seen_at"],
            ingested_at=row["ingested_at"],
        )
        written += 1
    return written


def rebuild_range(
    store: PointInTimeStore,
    date_from: str,
    date_to: str,
    as_of: Optional[str] = None,
) -> int:
    start = datetime.strptime(date_from, "%Y-%m-%d")
    end = datetime.strptime(date_to, "%Y-%m-%d")
    written = 0
    day = start
    while day <= end:
        date_str = day.strftime("%Y-%m-%d")
        day_as_of = as_of or _day_end(date_str)
        rows = compute_index_for_date(store, date_str, as_of=day_as_of)
        written += persist_index(store, rows)
        day += timedelta(days=1)
    return written
