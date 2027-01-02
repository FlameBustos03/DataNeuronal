"""CFTC COT positioning and EIA oil context.

COT is a weekly delayed report. EIA needs a free key in the OpenBB
process. Neither feed is a COMPRA/VENTA signal.
"""

import os
import time
from datetime import datetime, timedelta

from data.openbb_client import num, reachable, rows, section_error
from data.panel_guard import protect_panel

CACHE_TTL_SECONDS = 30 * 60
_cache = {'ts': 0.0, 'payload': None}

MARKETS = (
    {'id': 'wti', 'label': 'WTI', 'code': 'CFTC_067651'},
    {'id': 'gold', 'label': 'Oro', 'code': 'CFTC_088691'},
    {'id': 'es', 'label': 'E-mini S&P 500', 'code': 'CFTC_13874A'},
    {'id': 'btc', 'label': 'Bitcoin CME', 'code': 'CFTC_133741'},
    {'id': 'eur', 'label': 'Euro FX', 'code': 'CFTC_099741'},
    {'id': 'dxy', 'label': 'USD Index', 'code': 'CFTC_098662'},
)


def normalize_cot_row(row):
    if not isinstance(row, dict):
        return None
    long_nc = num(row.get('non_commercial_positions_long_all'))
    short_nc = num(row.get('non_commercial_positions_short_all'))
    if long_nc is None or short_nc is None:
        return None
    net = long_nc - short_nc
    open_interest = num(row.get('open_interest_all'))
    return {
        'date': str(row.get('date') or '')[:10],
        'market': row.get('contract_market_name') or row.get('market_and_exchange_names'),
        'open_interest': open_interest,
        'noncommercial_long': long_nc,
        'noncommercial_short': short_nc,
        'noncommercial_net': net,
        'commercial_long': num(row.get('commercial_positions_long_all')),
        'commercial_short': num(row.get('commercial_positions_short_all')),
        'change_net': None,
    }


def describe_cot(latest):
    if not latest or latest.get('noncommercial_net') is None:
        return 'Sin reporte COT usable.'
    net = latest['noncommercial_net']
    side = 'largo' if net > 0 else 'corto' if net < 0 else 'plano'
    return (
        f"No comerciales netos {side} {abs(int(net)):,} contratos "
        f"al {latest.get('date')}. Contexto semanal, no una orden."
    )


def _market_panel(market):
    start = (datetime.utcnow() - timedelta(days=120)).strftime('%Y-%m-%d')
    history = []
    for row in rows('/api/v1/cftc/cot', {'code': market['code'], 'start_date': start}):
        item = normalize_cot_row(row)
        if item:
            history.append(item)
    history.sort(key=lambda item: item['date'])
    latest = history[-1] if history else None
    previous = history[-2] if len(history) > 1 else None
    if latest and previous:
        latest = dict(latest)
        latest['change_net'] = latest['noncommercial_net'] - previous['noncommercial_net']
    return {
        'id': market['id'],
        'label': market['label'],
        'code': market['code'],
        'latest': latest,
        'series': history[-16:],
        'read': describe_cot(latest),
    }


def _eia_key_present():
    key = (os.environ.get('EIA_API_KEY') or '').strip()
    return bool(key) and key != 'your_eia_key'


def _eia_panel():
    if not _eia_key_present():
        return {
            'status': 'missing_key',
            'badge': 'CONTEXT',
            'note': 'EIA pide una clave gratis. Sin EIA_API_KEY no se inventan inventarios ni precios spot.',
            'spot': [],
            'stocks': None,
        }
    errors = {}
    spot = []
    stocks = None
    try:
        for row in rows('/api/v1/eia/petroleum/prices/spot_prices')[-8:]:
            if not isinstance(row, dict):
                continue
            price = num(row.get('price') or row.get('value') or row.get('close'))
            if price is None:
                continue
            spot.append({
                'date': str(row.get('date') or '')[:10],
                'symbol': row.get('symbol') or row.get('series') or row.get('product'),
                'price': price,
            })
    except Exception as exc:  # noqa: BLE001
        errors['spot'] = section_error(exc)
    try:
        stock_rows = rows('/api/v1/eia/petroleum/status_report')
        if stock_rows:
            last = stock_rows[-1] if isinstance(stock_rows[-1], dict) else {}
            stocks = {
                'date': str(last.get('date') or '')[:10] or None,
                'crude': num(last.get('crude') or last.get('commercial_crude') or last.get('value')),
            }
    except Exception as exc:  # noqa: BLE001
        errors['stocks'] = section_error(exc)
    return {
        'status': 'ok' if spot or stocks else 'empty',
        'badge': 'DELAYED',
        'note': 'EIA es dato oficial retrasado. El WTI del desk sigue en Yahoo DELAYED.',
        'spot': spot,
        'stocks': stocks,
        'errors': errors,
    }


@protect_panel(CACHE_TTL_SECONDS)
def build_cot_panel(force=False):
    now = time.time()
    if not force and _cache['payload'] and now - _cache['ts'] < CACHE_TTL_SECONDS:
        return _cache['payload']

    errors = {}
    markets = []
    for market in MARKETS:
        try:
            markets.append(_market_panel(market))
        except Exception as exc:  # noqa: BLE001
            errors[market['id']] = section_error(exc)
            markets.append({
                'id': market['id'],
                'label': market['label'],
                'code': market['code'],
                'latest': None,
                'series': [],
                'read': 'No se pudo leer el COT.',
            })

    payload = {
        'status': 'ok' if any(item.get('latest') for item in markets) else 'empty',
        'badge': 'CONTEXT',
        'feed': 'DELAYED',
        'source': 'openbb',
        'provider': 'cftc',
        'as_of': datetime.now().isoformat(timespec='seconds'),
        'cache_seconds': CACHE_TTL_SECONDS,
        'openbb': reachable(),
        'note': 'COT es el reporte semanal de la CFTC. Describe posicionamiento, no una señal.',
        'markets': markets,
        'eia': _eia_panel(),
        'errors': errors,
    }
    _cache['ts'] = now
    _cache['payload'] = payload
    return payload
