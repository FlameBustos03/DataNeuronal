"""OpenBB RSS headlines and the San Francisco Fed daily news sentiment.

Headlines are CONTEXT. The sentiment index is a daily research series,
not a trade signal. Intel still keeps its own crypto RSS wire.
"""

import time
from datetime import datetime
from urllib.parse import urlparse

from data.openbb_client import num, reachable, rows, section_error
from data.panel_guard import protect_panel

CACHE_TTL_SECONDS = 10 * 60
_cache = {'ts': 0.0, 'payload': None}

OUTLETS = ('bbc', 'fortune', 'wired', 'yahoo_finance')


def safe_news_url(url):
    if not isinstance(url, str):
        return None
    url = url.strip()
    if not url or any(ord(ch) < 32 or ord(ch) == 127 for ch in url) or '\\' in url:
        return None
    try:
        parsed = urlparse(url)
        if parsed.scheme.lower() in ('http', 'https') and parsed.hostname:
            return url
    except ValueError:
        pass
    return None


def normalize_headline(row, outlet):
    if not isinstance(row, dict):
        return None
    title = (row.get('title') or '').strip()
    if not title:
        return None
    return {
        'title': title,
        'date': row.get('date'),
        'author': row.get('author'),
        'url': safe_news_url(row.get('url')),
        'excerpt': (row.get('excerpt') or '')[:280] or None,
        'outlet': outlet,
    }


def normalize_sentiment(rows_in, limit=30):
    series = []
    for row in rows_in or []:
        if not isinstance(row, dict):
            continue
        value = num(row.get('news_sentiment'))
        date = str(row.get('date') or '')[:10]
        if value is None or not date:
            continue
        series.append({'date': date, 'value': round(value, 4)})
    series.sort(key=lambda item: item['date'])
    latest = series[-1] if series else None
    return {'latest': latest, 'series': series[-limit:]}


@protect_panel(CACHE_TTL_SECONDS)
def build_news_panel(force=False):
    now = time.time()
    if not force and _cache['payload'] and now - _cache['ts'] < CACHE_TTL_SECONDS:
        return _cache['payload']

    errors = {}
    headlines = []
    for outlet in OUTLETS:
        try:
            for row in rows('/api/v1/news/rss', {'outlet': outlet, 'limit': 6}):
                item = normalize_headline(row, outlet)
                if item:
                    headlines.append(item)
        except Exception as exc:  # noqa: BLE001
            errors[outlet] = section_error(exc)

    headlines.sort(key=lambda item: item.get('date') or '', reverse=True)

    sentiment = {'latest': None, 'series': []}
    try:
        sentiment = normalize_sentiment(rows('/api/v1/federal_reserve/sf/news_sentiment'))
    except Exception as exc:  # noqa: BLE001
        errors['sentiment'] = section_error(exc)

    payload = {
        'status': 'ok' if headlines or sentiment.get('latest') else 'empty',
        'badge': 'CONTEXT',
        'feed': 'CONTEXT',
        'source': 'openbb',
        'as_of': datetime.now().isoformat(timespec='seconds'),
        'cache_seconds': CACHE_TTL_SECONDS,
        'openbb': reachable(),
        'note': 'RSS de OpenBB y el índice diario de sentimiento de la Fed de San Francisco. Contexto, no una señal.',
        'headlines': headlines[:24],
        'sentiment': sentiment,
        'errors': errors,
    }
    _cache['ts'] = now
    _cache['payload'] = payload
    return payload
