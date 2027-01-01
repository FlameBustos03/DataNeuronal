"""Request hardening for the fear API blueprint."""

from __future__ import annotations

import os
import time
from collections import defaultdict, deque
from typing import Deque, Dict, Iterable, Optional, Tuple

from flask import Request, Response, jsonify, request

DEFAULT_ORIGINS = (
    "http://localhost:3000",
    "http://127.0.0.1:3000",
)


def cors_allowlist() -> Tuple[str, ...]:
    raw = os.environ.get("FEAR_CORS_ORIGINS", ",".join(DEFAULT_ORIGINS))
    origins = tuple(part.strip() for part in raw.split(",") if part.strip() and part.strip() != "*")
    return origins or DEFAULT_ORIGINS


class SimpleLimiter:
    def __init__(self, max_calls: int = 60, window_s: int = 60):
        self.max_calls = max_calls
        self.window_s = window_s
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)

    def allow(self, key: str, now: Optional[float] = None) -> bool:
        current = time.time() if now is None else now
        bucket = self._hits[key]
        cutoff = current - self.window_s
        while bucket and bucket[0] < cutoff:
            bucket.popleft()
        if len(bucket) >= self.max_calls:
            return False
        bucket.append(current)
        return True


LIMITER = SimpleLimiter(
    max_calls=int(os.environ.get("FEAR_RATE_LIMIT", "60")),
    window_s=int(os.environ.get("FEAR_RATE_WINDOW_S", "60")),
)


def client_key(req: Request) -> str:
    forwarded = req.headers.get("X-Forwarded-For", "")
    if forwarded:
        return forwarded.split(",")[0].strip()[:64]
    return (req.remote_addr or "unknown")[:64]


def apply_security_headers(response: Response) -> Response:
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Fear-API"] = "context"
    origin = request.headers.get("Origin")
    if origin and origin in cors_allowlist():
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Vary"] = "Origin"
        response.headers["Access-Control-Allow-Methods"] = "GET, OPTIONS"
        response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    return response


def rate_limit_or_reject():
    if request.method == "OPTIONS":
        return None
    if not LIMITER.allow(client_key(request)):
        resp = jsonify({"error": "rate limit exceeded"})
        resp.status_code = 429
        return apply_security_headers(resp)
    return None


def generic_error(message: str, status: int):
    resp = jsonify({"error": message})
    resp.status_code = status
    return apply_security_headers(resp)
