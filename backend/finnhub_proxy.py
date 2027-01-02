"""Read-only Finnhub proxy. The API key never leaves the backend."""

import json
import os
import re
import threading
import time
from collections import OrderedDict, deque
from datetime import date

import requests
from flask import Blueprint, jsonify, request

finnhub_bp = Blueprint("finnhub", __name__, url_prefix="/api/finnhub")

UPSTREAM = "https://finnhub.io/api/v1"
ALLOWED = {
    "quote": ("/quote", frozenset({"symbol"})),
    "calendar/economic": ("/calendar/economic", frozenset({"from", "to"})),
    "calendar/earnings": ("/calendar/earnings", frozenset({"from", "to"})),
}
SYMBOL = re.compile(r"\^?[A-Z0-9][A-Z0-9._=\-]{0,23}")
DAY = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")
MAX_RANGE_DAYS = 31
CACHE_TTL = 25
CACHE_MAX = 256
MAX_RESPONSE_BYTES = 2 * 1024 * 1024
UPSTREAM_LIMIT = 55
LIMIT_WINDOW = 60

_lock = threading.Lock()
_cache = OrderedDict()
_calls = deque()


def _api_key():
    key = os.environ.get("FINNHUB_API_KEY", "").strip()
    if not key or key == "your_finnhub_key":
        return ""
    return key


def _error(message, status):
    return jsonify({"error": message}), status


def _parse_day(value):
    if not DAY.fullmatch(value):
        raise ValueError("invalid date")
    return date.fromisoformat(value)


def _validate(endpoint, args):
    allowed = ALLOWED[endpoint][1]
    keys = set(args.keys())
    if keys != allowed:
        raise ValueError("invalid parameters")
    params = {}
    for key in allowed:
        values = args.getlist(key)
        if len(values) != 1:
            raise ValueError("duplicate parameter")
        params[key] = values[0]
    if endpoint == "quote":
        symbol = params["symbol"]
        if not SYMBOL.fullmatch(symbol) or ".." in symbol:
            raise ValueError("invalid symbol")
    else:
        start = _parse_day(params["from"])
        end = _parse_day(params["to"])
        if end < start or (end - start).days > MAX_RANGE_DAYS:
            raise ValueError("invalid date range")
    return params


@finnhub_bp.after_request
def _no_store(response):
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@finnhub_bp.get("/status")
def status():
    if request.args:
        return _error("invalid parameters", 400)
    return jsonify({"enabled": bool(_api_key())})


@finnhub_bp.get("/<path:endpoint>")
def proxy(endpoint):
    if endpoint not in ALLOWED:
        return _error("endpoint not allowed", 404)
    try:
        params = _validate(endpoint, request.args)
    except ValueError:
        return _error("invalid parameters", 400)

    key = _api_key()
    if not key:
        return _error("Finnhub is not configured", 503)

    now = time.monotonic()
    cache_key = (endpoint, tuple(sorted(params.items())), key)
    with _lock:
        cached = _cache.get(cache_key)
        if cached and now - cached[0] < CACHE_TTL:
            return jsonify(cached[1])
        _cache.pop(cache_key, None)
        while _calls and now - _calls[0] >= LIMIT_WINDOW:
            _calls.popleft()
        if len(_calls) >= UPSTREAM_LIMIT:
            return _error("Finnhub rate limit exceeded", 429)
        _calls.append(now)

    try:
        with requests.get(
            UPSTREAM + ALLOWED[endpoint][0],
            params=params,
            headers={"X-Finnhub-Token": key, "Accept": "application/json"},
            timeout=(3.05, 8),
            allow_redirects=False,
            stream=True,
        ) as upstream:
            if upstream.status_code == 429:
                return _error("Finnhub rate limit exceeded", 429)
            if upstream.status_code != 200:
                return _error("Finnhub request failed", 502)
            body = bytearray()
            for chunk in upstream.iter_content(chunk_size=65536):
                body.extend(chunk)
                if len(body) > MAX_RESPONSE_BYTES:
                    return _error("Finnhub response too large", 502)
        text = body.decode("utf-8")
        if key in text:
            return _error("Finnhub request failed", 502)
        data = json.loads(text)
        if not isinstance(data, dict):
            return _error("invalid Finnhub response", 502)
        # Also catch JSON-escaped occurrences of the key.
        if key in json.dumps(data, ensure_ascii=False):
            return _error("Finnhub request failed", 502)
    except (requests.RequestException, ValueError, UnicodeError):
        # Do not return upstream exception text; it may contain request details.
        return _error("Finnhub request failed", 502)

    with _lock:
        _cache[cache_key] = (time.monotonic(), data)
        _cache.move_to_end(cache_key)
        while len(_cache) > CACHE_MAX:
            _cache.popitem(last=False)
    return jsonify(data)
