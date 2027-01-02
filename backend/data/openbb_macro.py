"""Macro panel via the local OpenBB 5 API.

OpenBB runs as a separate process on 127.0.0.1:6900. This module only
reads that API, caches the normalized panel, and never invents rates.
Live crypto prices stay on Binance and Socket.IO.
"""

import os
import time
from datetime import datetime, timedelta

import requests
from data.panel_guard import protect_panel, upstream_slot

OPENBB_BASE = os.environ.get('OPENBB_API_URL', 'http://127.0.0.1:6900').rstrip('/')

CACHE_TTL_SECONDS = 15 * 60
REQUEST_TIMEOUT = 20

_cache = {'ts': 0.0, 'payload': None}

MATURITY_ORDER = [
    '1M', '2M', '3M', '4M', '6M',
    '1Y', '2Y', '3Y', '5Y', '7Y', '10Y', '20Y', '30Y',
]

FED_MARKERS = (
    'fomc',
    'federal reserve',
    'fed funds',
    'federal funds',
    'interest rate decision',
)


def _num(value):
    if value is None or value == '':
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if number != number:  # NaN
        return None
    return number


def rate_to_percent(value):
    """Fed and Treasury feeds publish decimals (0.0434). Show percent."""
    number = _num(value)
    if number is None:
        return None
    if abs(number) <= 1:
        return round(number * 100, 4)
    return number


def _maturity_key(label):
    text = str(label or '').strip().upper().replace(' ', '')
    aliases = {
        '1MO': '1M', '3MO': '3M', '6MO': '6M',
        '1YR': '1Y', '2YR': '2Y', '5YR': '5Y', '10YR': '10Y', '30YR': '30Y',
        '1MONTH': '1M', '3MONTH': '3M', '6MONTH': '6M',
        '1YEAR': '1Y', '2YEAR': '2Y', '10YEAR': '10Y', '30YEAR': '30Y',
        'MONTH_1': '1M', 'MONTH_3': '3M', 'MONTH_6': '6M',
        'YEAR_1': '1Y', 'YEAR_2': '2Y', 'YEAR_3': '3Y', 'YEAR_5': '5Y',
        'YEAR_7': '7Y', 'YEAR_10': '10Y', 'YEAR_20': '20Y', 'YEAR_30': '30Y',
    }
    return aliases.get(text, text)


def normalize_yield_curve(rows):
    points = []
    as_of = None
    for row in rows or []:
        if not isinstance(row, dict):
            continue
        maturity = _maturity_key(row.get('maturity'))
        rate = rate_to_percent(row.get('rate'))
        if not maturity or rate is None:
            continue
        date = row.get('date')
        if date and (as_of is None or str(date) > str(as_of)):
            as_of = str(date)[:10]
        points.append({'maturity': maturity, 'rate': rate, 'date': str(date)[:10] if date else None})

    def sort_key(point):
        try:
            return MATURITY_ORDER.index(point['maturity'])
        except ValueError:
            return len(MATURITY_ORDER)

    points.sort(key=sort_key)
    by_maturity = {p['maturity']: p['rate'] for p in points}
    two = by_maturity.get('2Y')
    ten = by_maturity.get('10Y')
    spread = None if two is None or ten is None else round(ten - two, 3)
    if spread is None:
        shape = 'sin dato'
    elif spread < 0:
        shape = 'invertida'
    elif spread < 0.25:
        shape = 'plana'
    else:
        shape = 'positiva'
    return {
        'as_of': as_of,
        'points': points,
        'spread_10y_2y': spread,
        'shape': shape,
    }


def normalize_cpi(rows):
    series = []
    for row in rows or []:
        if not isinstance(row, dict):
            continue
        value = _num(row.get('value'))
        date = row.get('date')
        if value is None or not date:
            continue
        series.append({
            'date': str(date)[:10],
            'value': value,
            'country': row.get('country') or 'united_states',
        })
    series.sort(key=lambda item: item['date'])
    latest = series[-1] if series else None
    previous = series[-2] if len(series) > 1 else None
    change = None
    if latest and previous:
        change = round(latest['value'] - previous['value'], 3)
    return {
        'transform': 'yoy',
        'unit': 'percent',
        'latest': latest,
        'previous': previous,
        'change': change,
        'series': series[-18:],
    }


def normalize_effr(rows):
    parsed = []
    for row in rows or []:
        if not isinstance(row, dict):
            continue
        rate = rate_to_percent(row.get('rate'))
        date = row.get('date')
        if rate is None or not date:
            continue
        parsed.append({
            'date': str(date)[:10],
            'rate': rate,
            'target_low': rate_to_percent(row.get('target_range_lower')),
            'target_high': rate_to_percent(row.get('target_range_upper')),
        })
    parsed.sort(key=lambda item: item['date'])
    return parsed[-1] if parsed else None


def _is_fed_event(row):
    blob = ' '.join(
        str(row.get(key) or '')
        for key in ('event', 'category', 'source', 'release')
    ).lower()
    return any(marker in blob for marker in FED_MARKERS)


def normalize_bls_cpi(rows):
    points = []
    for row in rows or []:
        if not isinstance(row, dict):
            continue
        if str(row.get('label') or '').strip().lower() != 'all items':
            continue
        value = _num(row.get('pct_change_12m'))
        date = row.get('date')
        if value is None or not date:
            continue
        points.append({
            'date': str(date)[:10],
            'value': value,
            'country': 'united_states',
            'source': 'bls',
        })
    points.sort(key=lambda item: item['date'])
    latest = points[-1] if points else None
    return latest


def normalize_cleveland_cpi(rows):
    series = []
    for row in rows or []:
        if not isinstance(row, dict):
            continue
        value = _num(row.get('CPI'))
        date = row.get('date')
        if value is None or not date:
            continue
        series.append({
            'date': str(date)[:10],
            'value': value,
            'country': 'united_states',
            'source': 'federal_reserve',
        })
    series.sort(key=lambda item: item['date'])
    return series


def attach_cpi(latest, series):
    history = list(series or [])
    if latest and (not history or history[-1]['date'] != latest['date']):
        history.append(latest)
    history.sort(key=lambda item: item['date'])
    previous = history[-2] if len(history) > 1 else None
    change = None
    if latest and previous:
        change = round(latest['value'] - previous['value'], 3)
    return {
        'transform': 'yoy',
        'unit': 'percent',
        'latest': latest,
        'previous': previous,
        'change': change,
        'series': history[-18:],
    }


def normalize_calendar(rows, limit=12):
    events = []
    for row in rows or []:
        if not isinstance(row, dict):
            continue
        name = row.get('event') or row.get('release') or row.get('name')
        date = row.get('date')
        if not name or not date:
            continue
        if not _is_fed_event(row) and row.get('_keep') is not True:
            # Caller may pass already-filtered Fed rows. Unfiltered FRED
            # rows stay only when they look like a Fed release.
            if not _is_fed_event({'event': name, 'category': row.get('category'), 'source': row.get('source')}):
                continue
        events.append({
            'date': str(date)[:19],
            'event': str(name),
            'category': row.get('category'),
            'importance': row.get('importance'),
            'actual': row.get('actual'),
            'previous': row.get('previous'),
            'consensus': row.get('consensus'),
            'source': row.get('source') or 'fred',
        })
    events.sort(key=lambda item: item['date'])
    return events[:limit]


def normalize_fed_releases(rows, limit=12):
    events = []
    for row in rows or []:
        if not isinstance(row, dict):
            continue
        name = row.get('title') or row.get('event') or row.get('name') or row.get('release')
        date = row.get('date') or row.get('release_date')
        if not name or not date:
            continue
        events.append({
            'date': str(date)[:19],
            'event': str(name),
            'category': row.get('category') or 'federal_reserve',
            'importance': row.get('importance'),
            'actual': row.get('actual'),
            'previous': row.get('previous'),
            'consensus': row.get('consensus'),
            'source': 'federal_reserve',
        })
    events.sort(key=lambda item: item['date'])
    return events[:limit]


def describe_regime(curve, cpi, effr):
    """Plain-language context. This is not a COMPRA/VENTA verdict."""
    bits = []
    shape = (curve or {}).get('shape')
    spread = (curve or {}).get('spread_10y_2y')
    if shape and shape != 'sin dato' and spread is not None:
        bits.append(f'Curva {shape} (10 años menos 2 años: {spread:+.2f} pp).')
    latest = (cpi or {}).get('latest')
    if latest and latest.get('value') is not None:
        bits.append(f'Inflación CPI interanual: {latest["value"]:.2f}% al {latest["date"]}.')
    if effr and effr.get('rate') is not None:
        band = ''
        if effr.get('target_low') is not None and effr.get('target_high') is not None:
            band = f', rango objetivo {effr["target_low"]:.2f}–{effr["target_high"]:.2f}%'
        bits.append(f'Fondos federales efectivos: {effr["rate"]:.2f}%{band}.')
    if not bits:
        return 'Sin series macro suficientes para describir el régimen.'
    bits.append('Contexto de publicación oficial, no una señal de entrada.')
    return ' '.join(bits)


def _get(path, params=None, timeout=REQUEST_TIMEOUT):
    url = f'{OPENBB_BASE}{path}'
    with upstream_slot():
        response = requests.get(url, params=params or {}, timeout=timeout)
    response.raise_for_status()
    body = response.json()
    if isinstance(body, dict) and 'results' in body:
        return body.get('results') or []
    if isinstance(body, list):
        return body
    return []


def openbb_reachable():
    try:
        response = requests.get(f'{OPENBB_BASE}/api/v1/', timeout=3)
        return response.status_code < 500
    except requests.RequestException:
        try:
            response = requests.get(f'{OPENBB_BASE}/docs', timeout=3)
            return response.status_code < 500
        except requests.RequestException:
            return False


def _section_error(exc):
    detail = ''
    if isinstance(exc, requests.HTTPError) and exc.response is not None:
        try:
            body = exc.response.json()
            detail = str(body.get('detail') or '')
        except ValueError:
            detail = exc.response.text or ''
        lowered = detail.lower()
        if 'fred_api_key' in lowered or 'missing credential' in lowered:
            return 'Falta FRED_API_KEY en el .env del servicio OpenBB.'
        return f'OpenBB respondió {exc.response.status_code}.'
    if isinstance(exc, requests.Timeout):
        return 'OpenBB tardó demasiado en responder.'
    if isinstance(exc, requests.RequestException):
        return 'OpenBB no respondió en el puerto 6900.'
    return 'No se pudo leer esta serie.'


@protect_panel(CACHE_TTL_SECONDS)
def build_macro_panel(force=False):
    now = time.time()
    if (
        not force
        and _cache['payload'] is not None
        and now - _cache['ts'] < CACHE_TTL_SECONDS
    ):
        cached = dict(_cache['payload'])
        cached['cached'] = True
        return cached

    today = datetime.now().date()
    start = (today - timedelta(days=400)).isoformat()
    cal_start = (today - timedelta(days=7)).isoformat()
    cal_end = (today + timedelta(days=45)).isoformat()

    errors = {}
    curve = {'as_of': None, 'points': [], 'spread_10y_2y': None, 'shape': 'sin dato'}
    cpi = {'transform': 'yoy', 'unit': 'percent', 'latest': None, 'previous': None, 'change': None, 'series': []}
    effr = None
    calendar = []

    reachable = openbb_reachable()
    if not reachable:
        payload = _payload(
            status='openbb_down',
            curve=curve,
            cpi=cpi,
            effr=effr,
            calendar=calendar,
            errors={'openbb': 'OpenBB no está escuchando en el puerto 6900.'},
            cached=False,
        )
        return payload

    try:
        curve = normalize_yield_curve(_get('/api/v1/federal_reserve/yield_curve'))
    except Exception as exc:  # noqa: BLE001 — surface the section, keep the rest
        errors['yield_curve'] = _section_error(exc)

    latest_cpi = None
    cpi_series = []
    try:
        latest_cpi = normalize_bls_cpi(_get('/api/v1/bls/cpi/t7_12m_analysis'))
    except Exception as exc:  # noqa: BLE001
        errors['cpi'] = _section_error(exc)
    try:
        cpi_series = normalize_cleveland_cpi(_get(
            '/api/v1/federal_reserve/cleveland/median_cpi',
            {'start_date': start},
        ))
    except Exception as exc:  # noqa: BLE001
        errors['cpi_history'] = _section_error(exc)
    if latest_cpi is None and cpi_series:
        latest_cpi = cpi_series[-1]
    cpi = attach_cpi(latest_cpi, cpi_series)
    if latest_cpi is None and not cpi_series and 'cpi' not in errors:
        errors['cpi'] = 'BLS no devolvió el CPI de todos los artículos.'

    try:
        effr = normalize_effr(_get(
            '/api/v1/federal_reserve/ny/effr',
            {'start_date': (today - timedelta(days=21)).isoformat()},
        ))
    except Exception as exc:  # noqa: BLE001
        errors['effr'] = _section_error(exc)

    # FRED's economy calendar repeats daily series names such as
    # "FOMC Press Release" on every date. That is a data-release index,
    # not a meeting schedule, so the panel uses the Fed publication calendar.
    try:
        fed_events = normalize_fed_releases(_get(
            '/api/v1/federal_reserve/release_calendar',
            {'start_date': cal_start, 'end_date': cal_end},
        ))
    except Exception as exc:  # noqa: BLE001
        fed_events = []
        errors['fed_calendar'] = _section_error(exc)

    seen = set()
    for event in fed_events:
        key = (event['date'][:10], event['event'])
        if key in seen:
            continue
        seen.add(key)
        calendar.append(event)
    calendar.sort(key=lambda item: item['date'])
    calendar = calendar[:16]

    has_data = bool(curve['points'] or cpi['series'] or effr or calendar)
    if has_data and errors:
        status = 'partial'
    elif has_data:
        status = 'ok'
    else:
        status = 'empty'

    payload = _payload(
        status=status,
        curve=curve,
        cpi=cpi,
        effr=effr,
        calendar=calendar,
        errors=errors,
        cached=False,
    )
    if has_data:
        _cache['ts'] = now
        _cache['payload'] = payload
    return payload


def _payload(status, curve, cpi, effr, calendar, errors, cached):
    return {
        'status': status,
        'badge': 'CONTEXT',
        'feed': 'DELAYED',
        'source': 'openbb',
        'provider': 'federal_reserve+bls',
        'openbb_url': OPENBB_BASE,
        'cached': cached,
        'cache_ttl_seconds': CACHE_TTL_SECONDS,
        'timestamp': datetime.now().isoformat(),
        'note': (
            'Curva y fondos federales: Reserva Federal. CPI: BLS, con historia de la Fed de Cleveland. '
            'El calendario son publicaciones estadísticas de la Fed, no las fechas de reunión del FOMC. '
            'Publicación con retraso. Sirve para ver el régimen. No es una señal de COMPRA o VENTA. '
            'El precio en vivo sigue en Binance.'
        ),
        'regime': describe_regime(curve, cpi, effr),
        'yield_curve': curve,
        'cpi': cpi,
        'effr': effr,
        'calendar': calendar,
        'errors': errors,
    }


def clear_cache():
    _cache['ts'] = 0.0
    _cache['payload'] = None
