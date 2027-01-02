"""Delayed equity option chains from Nasdaq via OpenBB.

Chains are for analysis and paper only. Nasdaq currently publishes
implied volatility as 0 on this feed, so IV is omitted rather than
shown as a real zero. No order routing.
"""

import time
from datetime import datetime

from data.openbb_client import num, reachable, rows, section_error
from data.panel_guard import PanelCache, protect_panel

CACHE_TTL_SECONDS = 10 * 60
_cache = PanelCache(CACHE_TTL_SECONDS)


def summarize_equity_chain(rows_in, wings=6):
    contracts = []
    spot = None
    for row in rows_in or []:
        if not isinstance(row, dict):
            continue
        strike = num(row.get('strike'))
        expiry = str(row.get('expiration') or '')[:10]
        kind = str(row.get('option_type') or '').lower()
        if strike is None or not expiry or kind not in ('call', 'put'):
            continue
        price = num(row.get('underlying_price'))
        if price:
            spot = price
        iv = num(row.get('implied_volatility'))
        contracts.append({
            'expiration': expiry,
            'strike': strike,
            'option_type': kind,
            'bid': num(row.get('bid')),
            'ask': num(row.get('ask')),
            'last': num(row.get('last_trade_price')),
            'open_interest': num(row.get('open_interest')) or 0,
            'volume': num(row.get('volume')) or 0,
            'delta': num(row.get('delta')),
            'iv': iv if iv and iv > 0 else None,
        })
    if not contracts:
        return {
            'expiry': None,
            'spot': spot,
            'atm_strike': None,
            'put_call_oi': None,
            'iv_available': False,
            'strikes': [],
        }

    expiry = min(item['expiration'] for item in contracts)
    near = [item for item in contracts if item['expiration'] == expiry]
    strikes = sorted({item['strike'] for item in near})
    atm = min(strikes, key=lambda strike: abs(strike - (spot or strike))) if strikes else None
    window = [strike for strike in strikes if atm is None or abs(strikes.index(strike) - strikes.index(atm)) <= wings]
    calls_oi = sum(item['open_interest'] for item in near if item['option_type'] == 'call')
    puts_oi = sum(item['open_interest'] for item in near if item['option_type'] == 'put')
    ivs = [item['iv'] for item in near if item['iv'] is not None]
    table = []
    for strike in window:
        call = next((item for item in near if item['strike'] == strike and item['option_type'] == 'call'), None)
        put = next((item for item in near if item['strike'] == strike and item['option_type'] == 'put'), None)
        table.append({
            'strike': strike,
            'call_bid': call.get('bid') if call else None,
            'call_ask': call.get('ask') if call else None,
            'call_oi': call.get('open_interest') if call else None,
            'put_bid': put.get('bid') if put else None,
            'put_ask': put.get('ask') if put else None,
            'put_oi': put.get('open_interest') if put else None,
        })
    return {
        'expiry': expiry,
        'spot': spot,
        'atm_strike': atm,
        'put_call_oi': round(puts_oi / calls_oi, 2) if calls_oi else None,
        'call_oi': calls_oi,
        'put_oi': puts_oi,
        'iv_available': bool(ivs),
        'atm_iv': round(sum(ivs) / len(ivs), 2) if ivs else None,
        'strikes': table,
        'contracts': len(near),
    }


@protect_panel(CACHE_TTL_SECONDS, with_symbol=True)
def build_equity_options_panel(symbol='SPY', force=False):
    symbol = str(symbol or 'SPY').upper().strip() or 'SPY'
    now = time.time()
    cached = _cache.get(symbol)
    if not force and cached and now - cached['ts'] < CACHE_TTL_SECONDS:
        return cached['payload']

    errors = {}
    summary = summarize_equity_chain([])
    try:
        summary = summarize_equity_chain(
            rows('/api/v1/nasdaq/options/chains', {'symbol': symbol}, timeout=70)
        )
    except Exception as exc:  # noqa: BLE001
        errors['chain'] = section_error(exc)

    payload = {
        'status': 'ok' if summary.get('expiry') else 'empty',
        'badge': 'DELAYED',
        'feed': 'DELAYED',
        'source': 'openbb',
        'provider': 'nasdaq',
        'symbol': symbol,
        'as_of': datetime.now().isoformat(timespec='seconds'),
        'cache_seconds': CACHE_TTL_SECONDS,
        'openbb': reachable(),
        'note': 'Cadena delayed de Nasdaq. Solo análisis y paper. Sin envío de órdenes. Si IV llega en 0, no se muestra.',
        'chain': summary,
        'errors': errors,
    }
    _cache[symbol] = {'ts': now, 'payload': payload}
    return payload
