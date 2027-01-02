"""Input validation, bounded caches and refresh limits for context panels."""

from __future__ import annotations

import functools
import inspect
import math
import re
import threading
import time
from collections import OrderedDict, deque

SYMBOL_PATTERN = r'[A-Z0-9.^=\-]{1,15}'
MAX_CACHE_ENTRIES = 64
MIN_REFRESH_SECONDS = 30
MAX_COMMAND_LENGTH = 64


class InvalidPanelInput(ValueError):
    """Client input rejected before any upstream request."""


class RefreshThrottled(Exception):
    def __init__(self, retry_after=1):
        super().__init__('Demasiadas actualizaciones. Intenta de nuevo en unos segundos.')
        self.retry_after = max(1, int(math.ceil(retry_after)))


def normalize_symbol(raw, default='SPY'):
    error = InvalidPanelInput('Símbolo inválido. Usa hasta 15 caracteres: letras, números o . ^ = -')
    if not isinstance(raw, str) or len(raw) > 64 or not raw.isascii():
        raise error
    symbol = raw.strip(' ')
    if not symbol and default is not None:
        return default
    symbol = symbol.upper()
    if not re.fullmatch(SYMBOL_PATTERN, symbol):
        raise error
    return symbol


def sanitize_command(raw):
    error = InvalidPanelInput('Comando inválido. Usa un comando corto, por ejemplo QUOTE SPY.')
    if not isinstance(raw, str) or len(raw) > MAX_COMMAND_LENGTH or not raw.isascii():
        raise error
    text = ' '.join(part for part in raw.split(' ') if part)
    if not text:
        return ''
    if text == '?':
        return text
    parts = text.upper().split(' ')
    if len(parts) > 2:
        # Keep the assistant's refusal for order commands without executing anything.
        if parts[0] in ('BUY', 'SELL', 'COMPRA', 'VENTA', 'ORDER', 'ORDEN', 'BROKER') and re.fullmatch(r'[A-Z0-9 .^=\-]+', text):
            return parts[0]
        raise error
    if not re.fullmatch(r'[A-Z]+', parts[0]):
        raise error
    if len(parts) == 2:
        parts[1] = normalize_symbol(parts[1], default=None)
    return ' '.join(parts)


class PanelCache:
    """Thread-safe LRU cache with a fixed size and time-to-live."""

    def __init__(self, ttl, max_entries=MAX_CACHE_ENTRIES, clock=None):
        self.ttl = ttl
        self.max_entries = max_entries
        self._clock = clock or (lambda: time.time())
        self._items = OrderedDict()
        self._lock = threading.RLock()

    def _prune(self):
        now = self._clock()
        for key in list(self._items):
            if now - self._items[key]['ts'] >= self.ttl:
                del self._items[key]

    def get(self, key, default=None):
        with self._lock:
            self._prune()
            if key not in self._items:
                return default
            self._items.move_to_end(key)
            return self._items[key]

    def __setitem__(self, key, value):
        with self._lock:
            self._prune()
            self._items[key] = value
            self._items.move_to_end(key)
            while len(self._items) > self.max_entries:
                self._items.popitem(last=False)

    def __len__(self):
        with self._lock:
            return len(self._items)

    def __contains__(self, key):
        with self._lock:
            self._prune()
            return key in self._items

    def clear(self):
        with self._lock:
            self._items.clear()


class RefreshLimiter:
    """Sliding-window limit per client, with a bounded number of clients."""

    def __init__(self, limit=20, window=60, max_clients=1024, clock=None):
        self.limit = limit
        self.window = window
        self.max_clients = max_clients
        self._clock = clock or (lambda: time.monotonic())
        self._clients = OrderedDict()
        self._lock = threading.Lock()

    def check(self, client):
        now = self._clock()
        with self._lock:
            for key in list(self._clients):
                hits = self._clients[key]
                if not hits or now - hits[-1] >= self.window:
                    del self._clients[key]
            if client not in self._clients:
                if len(self._clients) >= self.max_clients:
                    raise RefreshThrottled(self.window)
                self._clients[client] = deque()
            hits = self._clients[client]
            while hits and now - hits[0] >= self.window:
                hits.popleft()
            if len(hits) >= self.limit:
                raise RefreshThrottled(self.window - (now - hits[0]))
            hits.append(now)

    def clear(self):
        with self._lock:
            self._clients.clear()


def protect_panel(ttl, with_symbol=False):
    """Validate symbols and keep forced refreshes at least MIN_REFRESH_SECONDS apart."""

    def decorator(fn):
        signature = inspect.signature(fn)
        # Stores the latest result briefly so a suppressed refresh can reuse it,
        # including offline results that the panel itself does not cache.
        recent = PanelCache(MIN_REFRESH_SECONDS, clock=lambda: time.monotonic())
        locks = [threading.RLock() for _ in range(16)]

        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            bound = signature.bind(*args, **kwargs)
            bound.apply_defaults()
            key = ''
            if with_symbol:
                key = normalize_symbol(bound.arguments['symbol'])
                bound.arguments['symbol'] = key
            force = bool(bound.arguments.get('force', False))
            with locks[hash(key) % len(locks)]:
                previous = recent.get(key)
                if force and previous is not None:
                    if previous.get('failed'):
                        remaining = MIN_REFRESH_SECONDS - (time.monotonic() - previous['ts'])
                        raise RefreshThrottled(remaining)
                    return previous['payload']
                try:
                    result = fn(*bound.args, **bound.kwargs)
                except InvalidPanelInput:
                    raise
                except Exception:
                    recent[key] = {'ts': time.monotonic(), 'payload': None, 'failed': True}
                    raise
                # Only actual fetches, not repeated cached reads, start a new interval.
                now = time.monotonic()
                if force or previous is None or not _same_result(previous.get('payload'), result):
                    recent[key] = {'ts': now, 'payload': result}
                return result

        wrapper.reset = recent.clear
        _PROTECTED.append(wrapper)
        return wrapper

    return decorator


def _same_result(previous, result):
    if previous is result:
        return True
    if isinstance(previous, dict) and isinstance(result, dict) and result.get('cached'):
        for field in ('as_of', 'timestamp'):
            if field in previous or field in result:
                return previous.get(field) == result.get(field)
    return False


_PROTECTED = []


def reset_panel_guards():
    for wrapper in _PROTECTED:
        wrapper.reset()


def resolve_bind_host(value):
    """Loopback by default; all interfaces only when explicitly requested."""
    host = (value or '').strip()
    if host in ('', '127.0.0.1', 'localhost'):
        return '127.0.0.1'
    if host == '0.0.0.0':
        return '0.0.0.0'
    raise ValueError('La dirección de escucha debe ser 127.0.0.1 o 0.0.0.0.')


# ---------------------------------------------------------------------------
# Legacy market endpoints: allowlists for period / interval / limit / symbols.
# ---------------------------------------------------------------------------

YAHOO_PERIODS = frozenset({'1d', '5d', '1mo', '3mo', '6mo', '1y', '2y', '5y', '10y', 'ytd', 'max'})
BINANCE_INTERVALS = frozenset({
    '1m', '3m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '8h', '12h', '1d', '3d', '1w', '1M',
})
MAX_KLINE_LIMIT = 1000
MAX_QUOTE_SYMBOLS = 80


def normalize_period(raw, default='1y'):
    value = default if raw is None or str(raw).strip() == '' else str(raw).strip().lower()
    if value not in YAHOO_PERIODS:
        raise InvalidPanelInput('Parámetro period inválido.')
    return value


def normalize_interval(raw, default='1h'):
    value = default if raw is None or str(raw).strip() == '' else str(raw).strip()
    # '1M' (month) is case-sensitive on Binance; everything else is lowercase.
    if value != '1M':
        value = value.lower()
    if value not in BINANCE_INTERVALS:
        raise InvalidPanelInput('Parámetro interval inválido.')
    return value


def normalize_int(raw, default, minimum, maximum, name):
    if raw is None or str(raw).strip() == '':
        return default
    text = str(raw).strip()
    if not text.isascii() or not text.isdigit() or len(text) > 6:
        raise InvalidPanelInput(f'Parámetro {name} inválido.')
    value = int(text)
    if value < minimum or value > maximum:
        raise InvalidPanelInput(f'Parámetro {name} fuera de rango ({minimum}-{maximum}).')
    return value


def normalize_symbol_list(raw, max_symbols=MAX_QUOTE_SYMBOLS):
    """Validate a comma-separated symbol list; reject the whole request on any bad entry."""
    text = str(raw or '')
    if len(text) > 32 * max_symbols:
        raise InvalidPanelInput('Demasiados símbolos.')
    symbols = []
    for part in text.split(','):
        if not part.strip(' '):
            continue
        symbols.append(normalize_symbol(part, default=None))
        if len(symbols) > max_symbols:
            raise InvalidPanelInput(f'Demasiados símbolos (máximo {max_symbols}).')
    return symbols


# ---------------------------------------------------------------------------
# Concurrency cap for upstream market-data / OpenBB calls.
# ---------------------------------------------------------------------------

UPSTREAM_MAX_CONCURRENCY = 8
UPSTREAM_WAIT_SECONDS = 10


class UpstreamBusy(Exception):
    """Too many upstream calls in flight; the request should be retried later."""

    retry_after = 5


_upstream_slots = threading.BoundedSemaphore(UPSTREAM_MAX_CONCURRENCY)


class _UpstreamSlot:
    def __init__(self, timeout):
        self.timeout = timeout
        self.acquired = False

    def __enter__(self):
        self.acquired = _upstream_slots.acquire(timeout=self.timeout)
        if not self.acquired:
            raise UpstreamBusy('Demasiadas consultas externas en curso.')
        return self

    def __exit__(self, *exc):
        if self.acquired:
            _upstream_slots.release()
            self.acquired = False
        return False


def upstream_slot(timeout=None):
    return _UpstreamSlot(UPSTREAM_WAIT_SECONDS if timeout is None else timeout)
