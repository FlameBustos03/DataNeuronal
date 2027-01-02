"""Delayed equity and ETF context via local OpenBB.

Cboe delayed quotes currently return 403 from this machine, so quotes
come from Nasdaq. Holdings use Nasdaq top weights and the latest SEC
NPORT filing. Financials come from SEC statements. All of this is
DELAYED or REF. Binance stays the live tape.
"""

import time
from datetime import datetime

from data.openbb_client import num, reachable, rows, section_error
from data.panel_guard import PanelCache, protect_panel

CACHE_TTL_SECONDS = 15 * 60
_cache = PanelCache(CACHE_TTL_SECONDS)

DEFAULT_SYMBOLS = ('SPY', 'QQQ', 'IWM', 'AAPL', 'MSFT', 'NVDA')


def weight_to_percent(value):
    number = num(value)
    if number is None:
        return None
    if abs(number) <= 1:
        return round(number * 100, 2)
    return round(number, 2)


def change_to_percent(value):
    number = num(value)
    if number is None:
        return None
    if abs(number) <= 1:
        return round(number * 100, 2)
    return round(number, 2)


def normalize_quote(row):
    if not isinstance(row, dict):
        return None
    price = num(row.get('last_price') or row.get('price') or row.get('close'))
    symbol = str(row.get('symbol') or '').upper()
    if not symbol or price is None or price <= 0:
        return None
    return {
        'symbol': symbol,
        'name': row.get('name'),
        'asset_class': row.get('asset_class'),
        'price': price,
        'change': num(row.get('change')),
        'change_pct': change_to_percent(row.get('change_percent')),
        'volume': num(row.get('volume')),
        'feed': 'DELAYED',
        'source': 'nasdaq',
    }


def normalize_holdings(rows_in, limit=12):
    holdings = []
    for row in rows_in or []:
        if not isinstance(row, dict):
            continue
        weight = weight_to_percent(row.get('weight'))
        name = row.get('name') or row.get('title')
        symbol = str(row.get('symbol') or '').upper() or None
        if weight is None or not name:
            continue
        holdings.append({
            'symbol': symbol,
            'name': name,
            'weight': weight,
            'value': num(row.get('value')),
        })
    holdings.sort(key=lambda item: item['weight'], reverse=True)
    return holdings[:limit]


def normalize_income(rows_in):
    statements = []
    for row in rows_in or []:
        if not isinstance(row, dict):
            continue
        revenue = num(row.get('total_revenue') or row.get('operating_revenue') or row.get('revenue'))
        net = num(row.get('net_income'))
        period = row.get('period_ending') or row.get('fiscal_year')
        if revenue is None and net is None:
            continue
        statements.append({
            'period_ending': str(period)[:10] if period else None,
            'fiscal_year': row.get('fiscal_year'),
            'revenue': revenue,
            'net_income': net,
            'currency': row.get('reported_currency') or 'USD',
        })
    statements.sort(key=lambda item: item.get('period_ending') or '', reverse=True)
    return statements[:4]


def _quote(symbol):
    found = rows('/api/v1/nasdaq/markets/quotes', {'symbol': symbol})
    for row in found:
        quote = normalize_quote(row)
        if quote:
            return quote
    return None


@protect_panel(CACHE_TTL_SECONDS, with_symbol=True)
def build_equities_panel(symbol='SPY', force=False):
    symbol = str(symbol or 'SPY').upper().strip() or 'SPY'
    now = time.time()
    cached = _cache.get(symbol)
    if not force and cached and now - cached['ts'] < CACHE_TTL_SECONDS:
        return cached['payload']

    errors = {}
    quotes = []
    holdings = []
    holdings_source = None
    financials = []

    for ticker in DEFAULT_SYMBOLS:
        try:
            quote = _quote(ticker)
            if quote:
                quotes.append(quote)
            else:
                errors[f'quote_{ticker}'] = 'Nasdaq no devolvió un precio usable.'
        except Exception as exc:  # noqa: BLE001
            errors[f'quote_{ticker}'] = section_error(exc)

    if symbol not in DEFAULT_SYMBOLS:
        try:
            quote = _quote(symbol)
            if quote:
                quotes.insert(0, quote)
        except Exception as exc:  # noqa: BLE001
            errors['quote'] = section_error(exc)

    selected = next((item for item in quotes if item['symbol'] == symbol), None)
    is_etf = str((selected or {}).get('asset_class') or '').upper() == 'ETF'

    if is_etf:
        try:
            holdings = normalize_holdings(rows('/api/v1/nasdaq/etf/holdings', {'symbol': symbol}))
            if holdings:
                holdings_source = 'nasdaq'
        except Exception as exc:  # noqa: BLE001
            errors['holdings_nasdaq'] = section_error(exc)

        if len(holdings) < 8:
            try:
                nport = normalize_holdings(rows('/api/v1/sec/nport_disclosure', {'symbol': symbol}), limit=12)
                if nport:
                    holdings = nport
                    holdings_source = 'sec_nport'
            except Exception as exc:  # noqa: BLE001
                errors['holdings_nport'] = section_error(exc)
    else:
        try:
            financials = normalize_income(rows(
                '/api/v1/sec/income_statement',
                {'symbol': symbol, 'period': 'annual', 'limit': 4},
            ))
        except Exception as exc:  # noqa: BLE001
            errors['financials'] = section_error(exc)

    status = 'ok' if quotes or holdings or financials else 'empty'
    payload = {
        'status': status,
        'badge': 'DELAYED',
        'feed': 'DELAYED',
        'source': 'openbb',
        'symbol': symbol,
        'as_of': datetime.now().isoformat(timespec='seconds'),
        'cache_seconds': CACHE_TTL_SECONDS,
        'openbb': reachable(),
        'note': 'Precios Nasdaq delayed. Holdings y estados SEC son referencia, no el tape LIVE de Binance.',
        'quotes': quotes,
        'holdings': holdings,
        'holdings_source': holdings_source,
        'financials': financials,
        'errors': errors,
    }
    _cache[symbol] = {'ts': now, 'payload': payload}
    return payload
