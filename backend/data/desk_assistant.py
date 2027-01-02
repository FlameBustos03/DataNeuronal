"""Read-only desk assistant.

Bloomberg-style commands resolve against cached Flask panels. There is
no order path, no broker, and no model call unless a local command
needs one. OpenBB MCP, when running, is reported as a local tool
server and is not given trading permissions.
"""

import os

import requests

from data.panel_guard import sanitize_command
from data.openbb_cot import build_cot_panel
from data.openbb_derivatives import build_derivatives_panel
from data.openbb_equities import build_equities_panel
from data.openbb_equity_options import build_equity_options_panel
from data.openbb_macro import build_macro_panel
from data.openbb_news import build_news_panel
from data.quant_context import build_quant_panel

MCP_URL = os.environ.get('OPENBB_MCP_URL', 'http://127.0.0.1:8001').rstrip('/')

HELP = (
    'Comandos: MACRO, DERIV, QUOTE SPY, HOLDINGS SPY, FIN AAPL, COT WTI, '
    'EIA, FX, OPTIONS SPY, QUANT SPY, NEWS, SENTIMENT. Solo lectura. Sin órdenes.'
)

BLOCKED = ('BUY', 'SELL', 'COMPRA', 'VENTA', 'ORDER', 'ORDEN', 'BROKER')


def mcp_status():
    try:
        response = requests.get(f'{MCP_URL}/mcp', timeout=1.5)
        return {'up': response.status_code < 500, 'url': f'{MCP_URL}/mcp'}
    except requests.RequestException:
        return {'up': False, 'url': MCP_URL}


def _blocked(text):
    upper = text.upper()
    return any(word in upper.split() or f' {word} ' in f' {upper} ' for word in BLOCKED)


def answer_command(raw, fetcher=None):
    text = sanitize_command('' if raw is None else raw)
    if not text:
        return {'ok': True, 'command': 'HELP', 'text': HELP, 'orders': False}
    if _blocked(text):
        return {
            'ok': False,
            'command': text,
            'text': 'Este asistente no envía órdenes ni habla con un broker.',
            'orders': False,
        }

    parts = text.upper().split()
    verb = parts[0]
    arg = parts[1] if len(parts) > 1 else None

    if verb in ('HELP', '?', 'AYUDA'):
        body = HELP
    elif verb == 'MACRO':
        panel = build_macro_panel()
        curve = panel.get('yield_curve') or {}
        ten = next((point.get('rate') for point in curve.get('points') or [] if point.get('maturity') == '10Y'), None)
        cpi = ((panel.get('cpi') or {}).get('latest') or {}).get('value')
        body = f"Curva {curve.get('as_of') or '—'}: 10Y {ten if ten is not None else '—'}% · CPI {cpi if cpi is not None else '—'}%. CONTEXT."
    elif verb in ('DERIV', 'DERIVADOS'):
        panel = build_derivatives_panel()
        bits = []
        for asset in panel.get('assets') or []:
            funding = ((asset.get('funding') or {}).get('latest') or {}).get('rate_8h')
            bits.append(f"{asset.get('currency')} funding {funding}%")
        body = ' · '.join(bits) or 'Sin derivados.'
        body += ' CONTEXT.'
    elif verb in ('QUOTE', 'PRECIO'):
        panel = build_equities_panel(arg or 'SPY')
        quote = next((item for item in panel.get('quotes') or [] if item['symbol'] == (arg or 'SPY')), None)
        body = (
            f"{quote['symbol']} {quote['price']} ({quote.get('change_pct')}%) DELAYED Nasdaq."
            if quote else 'Sin quote delayed.'
        )
    elif verb in ('HOLDINGS', 'ETF'):
        panel = build_equities_panel(arg or 'SPY')
        top = ', '.join(
            f"{item.get('symbol') or item.get('name')} {item.get('weight')}%"
            for item in (panel.get('holdings') or [])[:5]
        )
        body = f"{panel.get('symbol')} holdings ({panel.get('holdings_source')}): {top or 'sin pesos'}."
    elif verb in ('FIN', 'FINANCIALS'):
        panel = build_equities_panel(arg or 'AAPL')
        last = (panel.get('financials') or [None])[0]
        body = (
            f"{panel.get('symbol')} FY {last.get('fiscal_year')}: revenue {last.get('revenue')} · "
            f"net {last.get('net_income')} SEC."
            if last else 'Sin estados SEC.'
        )
    elif verb == 'COT':
        panel = build_cot_panel()
        wanted = (arg or 'WTI').upper()
        market = next(
            (item for item in panel.get('markets') or [] if wanted in (item.get('label') or '').upper() or wanted == item.get('id', '').upper()),
            (panel.get('markets') or [None])[0],
        )
        body = (market or {}).get('read') or 'Sin COT.'
    elif verb == 'EIA':
        eia = build_cot_panel().get('eia') or {}
        body = eia.get('note') or 'EIA sin dato.'
    elif verb == 'FX':
        panel = build_quant_panel(fetcher=fetcher)
        body = ' · '.join(f"{row['symbol']} {row['close']}" for row in panel.get('fx') or []) or 'Sin FX BCE.'
        body += ' CONTEXT BCE.'
    elif verb in ('OPTIONS', 'OPCIONES'):
        panel = build_equity_options_panel(arg or 'SPY')
        chain = panel.get('chain') or {}
        body = (
            f"{panel.get('symbol')} expiry {chain.get('expiry')} ATM {chain.get('atm_strike')} "
            f"P/C OI {chain.get('put_call_oi')} DELAYED. Paper/análisis."
        )
    elif verb == 'QUANT':
        panel = build_quant_panel(arg or 'SPY', fetcher=fetcher)
        metrics = panel.get('metrics') or {}
        beta = metrics.get('beta')
        beta_txt = 'n/a' if beta is None else beta
        body = (
            f"{panel.get('symbol')} Sortino {metrics.get('sortino')} · beta {beta_txt} · "
            f"GARCH vol {((metrics.get('garch') or {}).get('last_vol_annual'))}. Descriptivo."
        )
    elif verb == 'NEWS':
        panel = build_news_panel()
        first = (panel.get('headlines') or [None])[0]
        body = first.get('title') if first else 'OpenBB RSS sin titulares ahora.'
    elif verb in ('SENTIMENT', 'SENT'):
        latest = ((build_news_panel().get('sentiment') or {}).get('latest') or {})
        body = (
            f"SF Fed news sentiment {latest.get('value')} al {latest.get('date')}. Índice diario, CONTEXT."
            if latest else 'Sin índice de sentimiento.'
        )
    else:
        body = f'No reconozco {verb}. {HELP}'

    return {
        'ok': True,
        'command': text,
        'text': body,
        'orders': False,
        'mcp': mcp_status(),
        'badge': 'CONTEXT',
    }
