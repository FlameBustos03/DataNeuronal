"""Read-only fear map endpoints."""

from __future__ import annotations

import os
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, Optional, Tuple

from flask import Blueprint, Flask, jsonify, request

from data.store.pit import PointInTimeStore, to_utc_z, utc_now
from fear.catalog import allowed_isos, allowed_topics, load_catalog
from fear.index import compute_index_for_date, persist_index
from fear.ingest.gdelt import default_store_path
from fear.labels import attach_label
from fear.security import (
    apply_security_headers,
    generic_error,
    rate_limit_or_reject,
)

fear_bp = Blueprint("fear", __name__)

ISO_RE = re.compile(r"^[A-Z]{2}$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
MAX_SPAN_DAYS = 90
MAX_LIMIT = 100

_STORE: Optional[PointInTimeStore] = None


def get_store() -> PointInTimeStore:
    global _STORE
    path = Path(os.environ.get("FEAR_STORE_PATH") or default_store_path())
    if _STORE is None or Path(_STORE.path) != path:
        if _STORE is not None:
            _STORE.close()
        _STORE = PointInTimeStore(path)
    return _STORE


def reset_store_for_tests() -> None:
    global _STORE
    if _STORE is not None:
        _STORE.close()
        _STORE = None


def _parse_date(value: Optional[str], default: Optional[str] = None) -> str:
    text = value or default
    if not text or not DATE_RE.match(text):
        raise ValueError("invalid date")
    datetime.strptime(text, "%Y-%m-%d")
    return text


def _parse_as_of(value: Optional[str], date_str: str) -> str:
    if not value:
        return utc_now()
    if DATE_RE.match(value):
        return f"{value}T23:59:59Z"
    try:
        parsed = to_utc_z(value)
    except ValueError as exc:
        raise ValueError("invalid as_of") from exc
    return parsed


def _limit_offset() -> Tuple[int, int]:
    try:
        limit = int(request.args.get("limit", 50))
        offset = int(request.args.get("offset", 0))
    except (TypeError, ValueError) as exc:
        raise ValueError("invalid pagination") from exc
    if limit < 1 or limit > MAX_LIMIT or offset < 0 or offset > 1000:
        raise ValueError("invalid pagination")
    return limit, offset


def _topic(value: Optional[str]) -> str:
    topic = (value or "ALL").strip()
    if topic not in allowed_topics():
        raise ValueError("invalid topic")
    return topic


def _latest_date(store: PointInTimeStore, as_of: str) -> Optional[str]:
    rows = store.raw_items_as_of(as_of)
    if not rows:
        return None
    return max(row["published_at"][:10] for row in rows)


def _ensure_index(store: PointInTimeStore, date_str: str, as_of: str) -> None:
    existing = store.fear_daily_as_of(as_of, date_from=date_str, date_to=date_str)
    if existing:
        stored_first_seen = max(row["first_seen_at"] for row in existing)
        stored_ingested = max(row["ingested_at"] for row in existing)
        latest_raw = store.latest_raw_first_seen(as_of)
        latest_ingested = store.latest_raw_ingested_at(as_of)
        if not latest_raw or (
            latest_raw <= stored_first_seen
            and (not latest_ingested or latest_ingested <= stored_ingested)
        ):
            return
    rows = compute_index_for_date(store, date_str, as_of=as_of)
    persist_index(store, rows)


def _row_payload(row: Dict[str, Any], catalog: Dict[str, Any]) -> Dict[str, Any]:
    iso = row["iso"]
    meta = catalog["countries"].get(iso) or catalog.get("regions", {}).get(iso) or {}
    return {
        "iso": iso,
        "name": meta.get("name", iso),
        "topic": row["topic"],
        "date": row["as_of_date"],
        "fear_index": row["fear_index"],
        "n_docs": row["n_docs"],
        "neg_tone": row["neg_tone"],
        "fear_share": row["fear_share"],
        "label": row["label"],
        "low_confidence": bool(row["low_confidence"]),
    }


def _envelope(payload: Dict[str, Any], as_of: str, captured_at: str) -> Dict[str, Any]:
    labeled = attach_label(
        payload,
        label="CONTEXT",
        as_of=as_of,
        captured_at=captured_at,
        source="gdelt_gkg",
    )
    labeled["sources"] = ["gdelt_gkg"]
    labeled["index_label"] = "DAILY"
    labeled["captured_at"] = captured_at
    return labeled


@fear_bp.before_request
def _guard():
    rejected = rate_limit_or_reject()
    if rejected is not None:
        return rejected
    if request.method == "OPTIONS":
        return apply_security_headers(jsonify({"ok": True}))
    return None


@fear_bp.after_request
def _headers(response):
    return apply_security_headers(response)


@fear_bp.errorhandler(Exception)
def _unhandled(_exc):
    return generic_error("internal error", 500)


@fear_bp.route("/api/fear/world", methods=["GET", "OPTIONS"])
def fear_world():
    try:
        catalog = load_catalog()
        store = get_store()
        topic = _topic(request.args.get("topic"))
        limit, offset = _limit_offset()
        as_of_hint = request.args.get("as_of")
        date_hint = request.args.get("date")
        probe_as_of = as_of_hint or utc_now()
        if date_hint:
            date_str = _parse_date(date_hint)
        else:
            latest = _latest_date(store, probe_as_of if as_of_hint else utc_now())
            date_str = latest or datetime.now(timezone.utc).strftime("%Y-%m-%d")
        as_of = _parse_as_of(as_of_hint, date_str)
        _ensure_index(store, date_str, as_of)
        rows = [
            row
            for row in store.fear_daily_as_of(as_of, topic=topic, date_from=date_str, date_to=date_str)
        ]
        rows.sort(key=lambda r: r["iso"])
        page = rows[offset : offset + limit]
        used_as_of = max((row["first_seen_at"] for row in rows), default=as_of)
        captured = store.latest_raw_first_seen(used_as_of) or used_as_of
        payload = {
            "date": date_str,
            "topic": topic,
            "total": len(rows),
            "limit": limit,
            "offset": offset,
            "countries": [_row_payload(row, catalog) for row in page],
        }
        return jsonify(_envelope(payload, as_of=used_as_of, captured_at=captured)), 200
    except ValueError:
        return generic_error("invalid request", 400)


@fear_bp.route("/api/fear/country/<iso>", methods=["GET", "OPTIONS"])
def fear_country(iso: str):
    try:
        iso = (iso or "").upper()
        if not ISO_RE.match(iso) or iso not in allowed_isos():
            raise ValueError("invalid iso")
        catalog = load_catalog()
        store = get_store()
        topic = _topic(request.args.get("topic"))
        limit, offset = _limit_offset()
        latest = _latest_date(store, request.args.get("as_of") or utc_now())
        default_to = latest or datetime.now(timezone.utc).strftime("%Y-%m-%d")
        date_to = _parse_date(request.args.get("to"), default_to)
        default_from = (
            datetime.strptime(date_to, "%Y-%m-%d") - timedelta(days=13)
        ).strftime("%Y-%m-%d")
        date_from = _parse_date(request.args.get("from"), default_from)
        start = datetime.strptime(date_from, "%Y-%m-%d")
        end = datetime.strptime(date_to, "%Y-%m-%d")
        if end < start or (end - start).days > MAX_SPAN_DAYS:
            raise ValueError("invalid range")
        as_of = _parse_as_of(request.args.get("as_of"), date_to)
        day = start
        while day <= end:
            _ensure_index(store, day.strftime("%Y-%m-%d"), as_of)
            day += timedelta(days=1)
        rows = store.fear_daily_as_of(
            as_of, iso=iso, topic=topic, date_from=date_from, date_to=date_to
        )
        page = rows[offset : offset + limit]
        used_as_of = max((row["first_seen_at"] for row in rows), default=as_of)
        captured = store.latest_raw_first_seen(used_as_of) or used_as_of
        meta = catalog["countries"].get(iso) or catalog.get("regions", {}).get(iso) or {}
        payload = {
            "iso": iso,
            "name": meta.get("name", iso),
            "topic": topic,
            "from": date_from,
            "to": date_to,
            "total": len(rows),
            "limit": limit,
            "offset": offset,
            "series": [_row_payload(row, catalog) for row in page],
        }
        return jsonify(_envelope(payload, as_of=used_as_of, captured_at=captured)), 200
    except ValueError:
        return generic_error("invalid request", 400)


@fear_bp.route("/api/fear/topics", methods=["GET", "OPTIONS"])
def fear_topics():
    try:
        catalog = load_catalog()
        store = get_store()
        iso = (request.args.get("iso") or "US").upper()
        if iso not in allowed_isos():
            raise ValueError("invalid iso")
        limit, offset = _limit_offset()
        latest = _latest_date(store, request.args.get("as_of") or utc_now())
        date_str = _parse_date(request.args.get("date"), latest or datetime.now(timezone.utc).strftime("%Y-%m-%d"))
        as_of = _parse_as_of(request.args.get("as_of"), date_str)
        _ensure_index(store, date_str, as_of)
        rows = [
            row
            for row in store.fear_daily_as_of(as_of, iso=iso, date_from=date_str, date_to=date_str)
            if row["topic"] != "ALL"
        ]
        rows.sort(key=lambda r: r["topic"])
        page = rows[offset : offset + limit]
        used_as_of = max((row["first_seen_at"] for row in rows), default=as_of)
        captured = store.latest_raw_first_seen(used_as_of) or used_as_of
        payload = {
            "iso": iso,
            "date": date_str,
            "total": len(rows),
            "limit": limit,
            "offset": offset,
            "topics": [
                {
                    "topic": row["topic"],
                    "fear_index": row["fear_index"],
                    "n_docs": row["n_docs"],
                    "label": row["label"],
                    "low_confidence": bool(row["low_confidence"]),
                    "keywords": list((catalog["topics"][row["topic"]].get("keywords") or {}).get("en") or [])[:6],
                }
                for row in page
            ],
        }
        return jsonify(_envelope(payload, as_of=used_as_of, captured_at=captured)), 200
    except ValueError:
        return generic_error("invalid request", 400)


def register_fear(app: Flask) -> None:
    app.config["DEBUG"] = os.environ.get("FLASK_DEBUG", "").lower() in {"1", "true", "yes"}
    app.register_blueprint(fear_bp)
