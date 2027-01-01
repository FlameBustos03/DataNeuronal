"""SSRF-safe HTTPS fetcher with a host allowlist."""

from __future__ import annotations

import ipaddress
import socket
import time
from typing import Callable, Iterable, List, Optional, Sequence
from urllib.parse import urljoin, urlparse

import requests

ALLOWED_HOSTS = frozenset({"data.gdeltproject.org", "api.gdeltproject.org"})
USER_AGENT = (
    "DataNeuronal-FearIndex/0.1 "
    "(research; +https://github.com/FlameBustos03/DataNeuronal)"
)
DEFAULT_TIMEOUT = (5, 25)
DEFAULT_MAX_BYTES = 40 * 1024 * 1024
REDIRECTS = {301, 302, 303, 307, 308}


class FetchError(RuntimeError):
    pass


_BLOCKED_NETWORKS = (
    ipaddress.ip_network("0.0.0.0/8"),
    ipaddress.ip_network("10.0.0.0/8"),
    ipaddress.ip_network("127.0.0.0/8"),
    ipaddress.ip_network("169.254.0.0/16"),
    ipaddress.ip_network("172.16.0.0/12"),
    ipaddress.ip_network("192.168.0.0/16"),
    ipaddress.ip_network("::1/128"),
    ipaddress.ip_network("fc00::/7"),
    ipaddress.ip_network("fe80::/10"),
)


def _is_blocked_ip(value: str) -> bool:
    addr = ipaddress.ip_address(value)
    if isinstance(addr, ipaddress.IPv6Address) and addr.ipv4_mapped:
        addr = addr.ipv4_mapped
    if addr.is_multicast or addr.is_unspecified or addr.is_loopback or addr.is_link_local:
        return True
    return any(addr in network for network in _BLOCKED_NETWORKS)


def _resolve_public(host: str) -> List[str]:
    try:
        infos = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise FetchError("host resolution failed") from exc
    ips = []
    for info in infos:
        ip = info[4][0]
        if _is_blocked_ip(ip):
            raise FetchError("blocked address")
        ips.append(ip)
    if not ips:
        raise FetchError("host resolution failed")
    return ips


def assert_public_https_url(url: str, allow_hosts: Optional[Iterable[str]] = None) -> str:
    parsed = urlparse(url)
    hosts = frozenset(allow_hosts) if allow_hosts is not None else ALLOWED_HOSTS
    if parsed.scheme != "https":
        raise FetchError("https required")
    host = (parsed.hostname or "").lower()
    if host not in hosts:
        raise FetchError("host not allowed")
    if parsed.username or parsed.password:
        raise FetchError("userinfo not allowed")
    if parsed.port not in (None, 443):
        raise FetchError("port not allowed")
    _resolve_public(host)
    return url


class SafeFetcher:
    def __init__(
        self,
        session: Optional[requests.Session] = None,
        allow_hosts: Optional[Sequence[str]] = None,
        timeout=DEFAULT_TIMEOUT,
        max_bytes: int = DEFAULT_MAX_BYTES,
        retries: int = 3,
        sleeper: Callable[[float], None] = time.sleep,
    ):
        self.session = session or requests.Session()
        self.allow_hosts = frozenset(allow_hosts) if allow_hosts else ALLOWED_HOSTS
        self.timeout = timeout
        self.max_bytes = max_bytes
        self.retries = retries
        self.sleeper = sleeper

    def get(self, url: str) -> bytes:
        current = url
        last_error: Optional[Exception] = None
        for attempt in range(self.retries):
            try:
                return self._get_once(current)
            except FetchError as exc:
                last_error = exc
                message = str(exc)
                retryable = message.startswith("retryable")
                if not retryable or attempt == self.retries - 1:
                    raise
                self.sleeper(0.5 * (2 ** attempt))
        raise FetchError("fetch failed") from last_error

    def _get_once(self, url: str) -> bytes:
        hops = 0
        current = url
        while hops < 3:
            assert_public_https_url(current, self.allow_hosts)
            try:
                response = self.session.get(
                    current,
                    headers={"User-Agent": USER_AGENT, "Accept": "*/*"},
                    timeout=self.timeout,
                    allow_redirects=False,
                    stream=True,
                )
            except requests.RequestException as exc:
                raise FetchError("retryable network error") from exc
            try:
                if response.status_code in REDIRECTS:
                    location = response.headers.get("Location")
                    if not location:
                        raise FetchError("redirect without location")
                    nxt = urljoin(current, location)
                    parsed_from = urlparse(current)
                    parsed_to = urlparse(nxt)
                    if parsed_to.scheme != "https" or parsed_to.hostname != parsed_from.hostname:
                        raise FetchError("cross-host redirect blocked")
                    current = nxt
                    hops += 1
                    continue
                if response.status_code in (429, 500, 502, 503, 504):
                    raise FetchError("retryable status")
                if response.status_code != 200:
                    raise FetchError("unexpected status")
                return self._read_limited(response)
            finally:
                response.close()
        raise FetchError("too many redirects")

    def _read_limited(self, response) -> bytes:
        chunks = []
        total = 0
        for chunk in response.iter_content(chunk_size=65536):
            if not chunk:
                continue
            total += len(chunk)
            if total > self.max_bytes:
                raise FetchError("response too large")
            chunks.append(chunk)
        return b"".join(chunks)
