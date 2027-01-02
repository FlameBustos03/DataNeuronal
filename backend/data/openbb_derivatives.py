"""Deribit crypto derivatives via the local OpenBB API.

Funding, DVOL and option open interest describe positioning.
They are context, not a COMPRA/VENTA signal. Binance stays the live tape.
"""

import os
import time
from datetime import datetime

import requests
from data.panel_guard import protect_panel, upstream_slot

OPENBB_BASE = os.environ.get('OPENBB_API_URL', 'http://127.0.0.1:6900').rstrip('/')

CACHE_TTL_SECONDS = 5 * 60
REQUEST_TIMEOUT = 40

_cache = {'ts': 0.0, 'payload': None}

ASSETS = (
    {'currency': 'BTC', 'perpetual': 'BTC-PERPETUAL'},
    {'currency': 'ETH', 'perpetual': 'ETH-PERPETUAL'},
)


def _num(value):
    if value is None or value == '':
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if number != number:
        return None
    return number


def funding_to_percent(value):
    """Deribit publishes funding as a decimal. 0.0001 -> 0.01%."""
    number = _num(value)
    if number is None:
        return None
    return round(number * 100, 4)


def normalize_funding(rows, current=None):
    series = []
    for row in rows or []:
        if not isinstance(row, dict):
            continue
        rate = funding_to_percent(row.get('interest_8h'))
        date = row.get('date')
        if rate is None or not date:
            continue
        series.append({
            'date': str(date),
            'rate_8h': rate,
            'index_price': _num(row.get('index_price')),
        })
    series.sort(key=lambda item: item['date'])
    latest = series[-1] if series else None
    current_pct = funding_to_percent(current)
    if current_pct is not None:
        latest = {
            'date': latest['date'] if latest else None,
            'rate_8h': current_pct,
            'index_price': latest.get('index_price') if latest else None,
        }
    return {
        'latest': latest,
        'series': series[-24:],
    }


def normalize_dvol(rows):
    series = []
    for row in rows or []:
        if not isinstance(row, dict):
            continue
        close = _num(row.get('close'))
        date = row.get('date')
        if close is None or not date:
            continue
        series.append({'date': str(date)[:10], 'close': close})
    series.sort(key=lambda item: item['date'])
    return {
        'latest': series[-1] if series else None,
        'series': series[-30:],
    }


def normalize_realized(rows):
    parsed = []
    for row in rows or []:
        if not isinstance(row, dict):
            continue
        vol = _num(row.get('volatility'))
        date = row.get('date')
        if vol is None or not date:
            continue
        parsed.append({'date': str(date), 'volatility': round(vol, 2)})
    parsed.sort(key=lambda item: item['date'])
    return parsed[-1] if parsed else None


def summarize_chain(rows, strikes_each_side=3):
    contracts = [row for row in (rows or []) if isinstance(row, dict) and row.get('expiration')]
    if not contracts:
        return {
            'expiration': None,
            'underlying_price': None,
            'call_oi': None,
            'put_oi': None,
            'put_call_oi': None,
            'atm_iv': None,
            'strikes': [],
        }

    expirations = sorted({str(row['expiration'])[:10] for row in contracts})
    expiration = expirations[0]
    near = [row for row in contracts if str(row.get('expiration'))[:10] == expiration]
    underlying = _num(near[0].get('underlying_price'))

    call_oi = 0.0
    put_oi = 0.0
    by_strike = {}
    for row in near:
        strike = _num(row.get('strike'))
        if strike is None:
            continue
        side = 'call' if str(row.get('option_type') or '').lower().startswith('c') else 'put'
        oi = _num(row.get('open_interest')) or 0.0
        iv = _num(row.get('implied_volatility'))
        bucket = by_strike.setdefault(strike, {'strike': strike, 'call_iv': None, 'put_iv': None, 'call_oi': 0.0, 'put_oi': 0.0})
        if side == 'call':
            call_oi += oi
            bucket['call_oi'] += oi
            if iv is not None:
                bucket['call_iv'] = iv
        else:
            put_oi += oi
            bucket['put_oi'] += oi
            if iv is not None:
                bucket['put_iv'] = iv

    ratio = round(put_oi / call_oi, 3) if call_oi else None
    strikes = [by_strike[key] for key in sorted(by_strike)]
    atm_iv = None
    window = strikes
    if underlying is not None and strikes:
        atm = min(strikes, key=lambda item: abs(item['strike'] - underlying))
        ivs = [value for value in (atm.get('call_iv'), atm.get('put_iv')) if value is not None]
        atm_iv = round(sum(ivs) / len(ivs), 2) if ivs else None
        index = strikes.index(atm)
        start = max(0, index - strikes_each_side)
        window = strikes[start:index + strikes_each_side + 1]

    return {
        'expiration': expiration,
        'underlying_price': underlying,
        'call_oi': round(call_oi, 2),
        'put_oi': round(put_oi, 2),
        'put_call_oi': ratio,
        'atm_iv': atm_iv,
        'strikes': window,
    }


def describe_positioning(asset):
    currency = asset.get('currency')
    funding = ((asset.get('funding') or {}).get('latest') or {}).get('rate_8h')
    ratio = (asset.get('options') or {}).get('put_call_oi')
    dvol = ((asset.get('dvol') or {}).get('latest') or {}).get('close')
    bits = []
    if funding is not None:
        if funding >= 0.05:
            side = 'los largos pagan funding alto'
        elif funding <= -0.05:
            side = 'los cortos pagan funding alto'
        elif funding > 0:
            side = 'funding positivo, sesgo largo moderado'
        elif funding < 0:
            side = 'funding negativo, sesgo corto moderado'
        else:
            side = 'funding plano'
        bits.append(f'{currency}: {side} ({funding:+.4f}% / 8h).')
    if ratio is not None:
        if ratio >= 1.15:
            bits.append(f'Open interest del vencimiento cercano cargado a puts ({ratio:.2f}).')
        elif ratio <= 0.85:
            bits.append(f'Open interest del vencimiento cercano cargado a calls ({ratio:.2f}).')
        else:
            bits.append(f'Open interest put/call equilibrado ({ratio:.2f}).')
    if dvol is not None:
        bits.append(f'DVOL {dvol:.1f}.')
    if not bits:
        return f'{currency}: sin series de derivados.'
    return ' '.join(bits)


def _read(path, params=None):
    with upstream_slot():
        response = requests.get(
            f'{OPENBB_BASE}{path}',
            params=params or {},
            timeout=REQUEST_TIMEOUT,
        )
    response.raise_for_status()
    body = response.json()
    if isinstance(body, dict) and 'results' in body:
        return body.get('results')
    return body


def _rows(path, params=None):
    payload = _read(path, params)
    if isinstance(payload, list):
        return payload
    return []


def openbb_reachable():
    try:
        response = requests.get(f'{OPENBB_BASE}/docs', timeout=3)
        return response.status_code < 500
    except requests.RequestException:
        return False


def _section_error(exc):
    if isinstance(exc, requests.HTTPError) and exc.response is not None:
        return f'OpenBB respondió {exc.response.status_code}.'
    if isinstance(exc, requests.Timeout):
        return 'OpenBB tardó demasiado en responder.'
    if isinstance(exc, requests.RequestException):
        return 'OpenBB no respondió en el puerto 6900.'
    return 'No se pudo leer esta serie.'


def _asset_panel(currency, perpetual):
    errors = {}
    funding = {'latest': None, 'series': []}
    dvol = {'latest': None, 'series': []}
    realized = None
    options = summarize_chain([])

    try:
        history = _rows('/api/v1/deribit/rates/funding_history', {'symbol': perpetual})
        current = _read('/api/v1/deribit/rates/funding_value', {'symbol': perpetual})
        if isinstance(current, dict):
            current = current.get('results', current)
        funding = normalize_funding(history, current if isinstance(current, (int, float)) else None)
    except Exception as exc:  # noqa: BLE001
        errors['funding'] = _section_error(exc)

    try:
        dvol = normalize_dvol(_rows(
            '/api/v1/deribit/volatility/index',
            {'currency': currency, 'interval': '1d'},
        ))
    except Exception as exc:  # noqa: BLE001
        errors['dvol'] = _section_error(exc)

    try:
        realized = normalize_realized(_rows(
            '/api/v1/deribit/volatility/realized',
            {'currency': currency},
        ))
    except Exception as exc:  # noqa: BLE001
        errors['realized'] = _section_error(exc)

    try:
        options = summarize_chain(_rows('/api/v1/deribit/options/chains', {'symbol': currency}))
    except Exception as exc:  # noqa: BLE001
        errors['options'] = _section_error(exc)

    asset = {
        'currency': currency,
        'perpetual': perpetual,
        'funding': funding,
        'dvol': dvol,
        'realized': realized,
        'options': options,
        'errors': errors,
    }
    asset['story'] = describe_positioning(asset)
    return asset


@protect_panel(CACHE_TTL_SECONDS)
def build_derivatives_panel(force=False):
    now = time.time()
    if (
        not force
        and _cache['payload'] is not None
        and now - _cache['ts'] < CACHE_TTL_SECONDS
    ):
        cached = dict(_cache['payload'])
        cached['cached'] = True
        return cached

    if not openbb_reachable():
        return _payload('openbb_down', [], {'openbb': 'OpenBB no está escuchando en el puerto 6900.'}, False)

    assets = [_asset_panel(item['currency'], item['perpetual']) for item in ASSETS]
    errors = {}
    for asset in assets:
        for key, message in (asset.get('errors') or {}).items():
            errors[f"{asset['currency'].lower()}_{key}"] = message

    has_data = any(
        (asset.get('funding') or {}).get('latest')
        or (asset.get('dvol') or {}).get('latest')
        or (asset.get('options') or {}).get('expiration')
        for asset in assets
    )
    if has_data and errors:
        status = 'partial'
    elif has_data:
        status = 'ok'
    else:
        status = 'empty'

    payload = _payload(status, assets, errors, False)
    if has_data:
        _cache['ts'] = now
        _cache['payload'] = payload
    return payload


def _payload(status, assets, errors, cached):
    stories = [asset.get('story') for asset in assets if asset.get('story')]
    return {
        'status': status,
        'badge': 'CONTEXT',
        'feed': 'CONTEXT',
        'source': 'openbb',
        'provider': 'deribit',
        'cached': cached,
        'cache_ttl_seconds': CACHE_TTL_SECONDS,
        'timestamp': datetime.now().isoformat(),
        'note': (
            'Funding, DVOL y open interest de Deribit. '
            'Sirven para ver si el mercado está cargado de un lado. '
            'No son una señal de COMPRA o VENTA. '
            'El precio en vivo sigue en Binance.'
        ),
        'regime': ' '.join(stories) if stories else 'Sin series de derivados para describir el posicionamiento.',
        'assets': assets,
        'errors': errors,
    }


def clear_cache():
    _cache['ts'] = 0.0
    _cache['payload'] = None
