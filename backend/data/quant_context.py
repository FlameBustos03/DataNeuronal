"""Descriptive risk metrics and ECB FX.

Sortino, beta, a simple factor snapshot, Engle-Granger cointegration
and a GARCH(1,1) variance path describe the recent sample. They are
not a forecast and not a COMPRA/VENTA verdict.
"""

import logging
import time
from datetime import datetime, timedelta

import numpy as np

from data.openbb_client import num, reachable, rows, section_error
from data.panel_guard import PanelCache, protect_panel

CACHE_TTL_SECONDS = 15 * 60
_cache = PanelCache(CACHE_TTL_SECONDS)

# ECB publishes units of each currency per euro. EUR itself is the base.
FX_SYMBOLS = ('USD', 'GBP', 'JPY', 'CHF', 'CAD')


def _returns(closes):
    prices = np.asarray(closes, dtype=float)
    prices = prices[np.isfinite(prices) & (prices > 0)]
    if len(prices) < 3:
        return np.array([])
    return np.diff(np.log(prices))


def sortino_ratio(returns, periods=252, target=0.0):
    series = np.asarray(returns, dtype=float)
    series = series[np.isfinite(series)]
    if len(series) < 8:
        return None
    downside = series[series < target] - target
    if len(downside) == 0:
        return None
    denom = np.sqrt(np.mean(np.square(downside)))
    if denom == 0:
        return None
    return round(float(((series.mean() - target) / denom) * np.sqrt(periods)), 3)


def beta_against(asset_returns, bench_returns):
    n = min(len(asset_returns), len(bench_returns))
    if n < 8:
        return None
    asset = np.asarray(asset_returns[-n:], dtype=float)
    bench = np.asarray(bench_returns[-n:], dtype=float)
    var = np.var(bench, ddof=1)
    if var == 0:
        return None
    cov = np.cov(asset, bench, ddof=1)[0, 1]
    return round(float(cov / var), 3)


def factor_snapshot(returns):
    series = np.asarray(returns, dtype=float)
    series = series[np.isfinite(series)]
    if len(series) < 20:
        return None
    momentum = float(np.sum(series[-21:])) if len(series) >= 21 else float(np.sum(series))
    vol = float(np.std(series[-21:], ddof=1) * np.sqrt(252)) if len(series) >= 21 else None
    return {
        'momentum_21d': round(momentum * 100, 2),
        'realized_vol_21d': round(vol * 100, 2) if vol is not None else None,
        'mean_daily': round(float(series.mean()) * 100, 4),
    }


def _ols(y, x):
    design = np.column_stack([np.ones(len(x)), x])
    coef, _, _, _ = np.linalg.lstsq(design, y, rcond=None)
    fitted = design @ coef
    return coef, y - fitted


def engle_granger(left, right):
    n = min(len(left), len(right))
    if n < 40:
        return None
    y = np.asarray(left[-n:], dtype=float)
    x = np.asarray(right[-n:], dtype=float)
    coef, resid = _ols(y, x)
    lagged = resid[:-1]
    delta = np.diff(resid)
    if len(lagged) < 10 or np.var(lagged) == 0:
        return None
    slope, _, _, _ = np.linalg.lstsq(np.column_stack([np.ones(len(lagged)), lagged]), delta, rcond=None)
    stderr = np.std(delta - (slope[0] + slope[1] * lagged), ddof=1)
    t_stat = float(slope[1] / (stderr / np.sqrt(np.sum((lagged - lagged.mean()) ** 2)))) if stderr else None
    # Critical value is a rough descriptive gate, not a published p-value.
    stationary = t_stat is not None and t_stat < -2.86
    return {
        'hedge_ratio': round(float(coef[1]), 4),
        'df_t': round(t_stat, 3) if t_stat is not None else None,
        'sample': n,
        'read': (
            'Los residuos se ven estacionarios en esta muestra. Descripción, no una operación.'
            if stationary
            else 'Esta muestra no muestra cointegración clara. Descripción, no una operación.'
        ),
    }


def garch11(returns):
    series = np.asarray(returns, dtype=float)
    series = series[np.isfinite(series)]
    if len(series) < 40:
        return None
    omega = float(np.var(series) * 0.05)
    alpha = 0.08
    beta = 0.90
    variance = float(np.var(series))
    path = []
    for shock in series:
        variance = omega + alpha * (shock ** 2) + beta * variance
        path.append(variance)
    last = path[-1]
    return {
        'omega': omega,
        'alpha': alpha,
        'beta': beta,
        'last_vol_annual': round(float(np.sqrt(last) * np.sqrt(252) * 100), 2),
        'note': 'GARCH(1,1) con parámetros fijos de descripción. No es un pronóstico operable.',
    }


def normalize_fx(rows_in):
    latest = {}
    for row in rows_in or []:
        if not isinstance(row, dict):
            continue
        symbol = str(row.get('symbol') or '').upper()
        close = num(row.get('close'))
        date = str(row.get('date') or '')[:10]
        if not symbol or close is None or not date:
            continue
        previous = latest.get(symbol)
        if previous is None or date >= previous['date']:
            latest[symbol] = {'symbol': symbol, 'date': date, 'close': close}
    return [latest[key] for key in sorted(latest)]


def _closes_from_frame(frame):
    if frame is None or getattr(frame, 'empty', True):
        return []
    return [float(value) for value in frame['Close'].tolist() if value == value]


@protect_panel(CACHE_TTL_SECONDS, with_symbol=True)
def build_quant_panel(symbol='SPY', fetcher=None, force=False):
    symbol = str(symbol or 'SPY').upper().strip() or 'SPY'
    now = time.time()
    cached = _cache.get(symbol)
    if not force and cached and now - cached['ts'] < CACHE_TTL_SECONDS:
        return cached['payload']

    errors = {}
    metrics = {
        'sortino': None,
        'beta': None,
        'factors': None,
        'cointegration': None,
        'garch': None,
        'benchmark': None,
        'pair': None,
    }
    fx = []

    if fetcher is not None:
        try:
            crypto = bool(fetcher.resolve_binance_symbol(symbol))
            if crypto:
                frame = fetcher.fetch_binance_klines(symbol, interval='1d', limit=260)
                bench_frame = fetcher.fetch_binance_klines('BTCUSD', interval='1d', limit=260)
                pair_symbol = 'SOLUSD' if str(symbol).upper() in ('ETH', 'ETHUSD') else 'ETHUSD'
                pair_frame = fetcher.fetch_binance_klines(pair_symbol, interval='1d', limit=260)
                metrics['benchmark'] = 'BTCUSD'
                metrics['pair'] = pair_symbol
                periods = 365
            else:
                frame = fetcher.fetch_historical_data(symbol, period='1y', interval='1d')
                bench_frame = fetcher.fetch_historical_data('SPY', period='1y', interval='1d')
                pair_frame = fetcher.fetch_historical_data('QQQ', period='1y', interval='1d')
                metrics['benchmark'] = 'SPY'
                metrics['pair'] = 'QQQ'
                periods = 252
            closes = _closes_from_frame(frame)
            bench = _closes_from_frame(bench_frame)
            pair = _closes_from_frame(pair_frame)
            rets = _returns(closes)
            bench_rets = _returns(bench)
            metrics['sortino'] = sortino_ratio(rets, periods=periods)
            metrics['beta'] = beta_against(rets, bench_rets)
            metrics['factors'] = factor_snapshot(rets)
            metrics['garch'] = garch11(rets)
            metrics['cointegration'] = engle_granger(np.log(np.asarray(closes[-180:])), np.log(np.asarray(pair[-180:]))) if len(closes) >= 40 and len(pair) >= 40 else None
            metrics['last_close'] = closes[-1] if closes else None
            metrics['bars'] = len(closes)
        except Exception as exc:  # noqa: BLE001
            logging.getLogger(__name__).exception('Error calculando métricas de contexto')
            errors['metrics'] = section_error(exc)

    try:
        start = (datetime.utcnow() - timedelta(days=21)).strftime('%Y-%m-%d')
        fx = normalize_fx(rows(
            '/api/v1/ecb/exchange_rates',
            {'symbol': ','.join(FX_SYMBOLS), 'start_date': start},
        ))
    except Exception as exc:  # noqa: BLE001
        errors['fx'] = section_error(exc)

    payload = {
        'status': 'ok' if metrics.get('sortino') is not None or fx else 'empty',
        'badge': 'CONTEXT',
        'feed': 'LIVE' if fetcher is not None and fetcher.resolve_binance_symbol(symbol) else 'DELAYED',
        'source': 'quantboard+openbb',
        'symbol': symbol,
        'as_of': datetime.now().isoformat(timespec='seconds'),
        'cache_seconds': CACHE_TTL_SECONDS,
        'openbb': reachable(),
        'note': 'Métricas descriptivas de la muestra reciente. No son un predictor ni una orden.',
        'metrics': metrics,
        'fx': fx,
        'fx_note': 'Fixing diario del BCE: unidades de cada moneda por euro. CONTEXT, no un tape LIVE.',
        'errors': errors,
    }
    _cache[symbol] = {'ts': now, 'payload': payload}
    return payload
