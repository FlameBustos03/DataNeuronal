"""
Real technical signals from live closes.
Produces COMPRA / VENTA / ESPERAR with short Spanish explanations.
No fabricated precision percentages.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional, Sequence

import numpy as np


def _last(arr) -> Optional[float]:
    if arr is None or len(arr) == 0:
        return None
    v = float(arr[-1])
    if np.isnan(v):
        return None
    return v


def pearson_correlation(a: Sequence[float], b: Sequence[float]) -> Optional[float]:
    x = np.asarray(a, dtype=float)
    y = np.asarray(b, dtype=float)
    n = min(len(x), len(y))
    if n < 5:
        return None
    x = x[-n:]
    y = y[-n:]
    if np.std(x) == 0 or np.std(y) == 0:
        return None
    c = np.corrcoef(x, y)[0, 1]
    if np.isnan(c):
        return None
    return float(c)


def build_asset_signal(
    symbol: str,
    closes: Sequence[float],
    volumes: Optional[Sequence[float]],
    indicators,
    data_source: str = 'live',
) -> Dict[str, Any]:
    closes = [float(c) for c in closes if c is not None]
    if len(closes) < 20:
        return {
            'symbol': symbol,
            'action': 'ESPERAR',
            'signal': 'HOLD',
            'score': 0,
            'price': closes[-1] if closes else None,
            'reasons': ['Datos insuficientes para un veredicto tecnico (se necesitan ~20 cierres).'],
            'indicators': {},
            'data_source': data_source if closes else 'empty',
            'validated': False,
            'note': 'Sin porcentaje de precision — solo reglas tecnicas transparentes.',
        }

    arr = np.array(closes, dtype=float)
    rsi = indicators.calculate_rsi(arr, 14)
    ema9 = indicators.calculate_ema(arr, 9)
    ema21 = indicators.calculate_ema(arr, 21)
    macd, signal, hist = indicators.calculate_macd(arr)
    upper, mid, lower = indicators.calculate_bollinger_bands(arr, 20, 2)

    rsi_v = _last(rsi)
    ema9_v = _last(ema9)
    ema21_v = _last(ema21)
    macd_v = _last(macd)
    sig_v = _last(signal)
    hist_v = _last(hist)
    upper_v = _last(upper)
    mid_v = _last(mid)
    lower_v = _last(lower)
    price = float(arr[-1])

    score = 0  # >0 COMPRA, <0 VENTA
    reasons: List[str] = []

    if rsi_v is not None:
        if rsi_v < 30:
            score += 2
            reasons.append(f'RSI en {rsi_v:.1f}: zona de sobreventa — sesgo de COMPRA.')
        elif rsi_v > 70:
            score -= 2
            reasons.append(f'RSI en {rsi_v:.1f}: zona de sobrecompra — sesgo de VENTA.')
        elif rsi_v < 45:
            score += 1
            reasons.append(f'RSI en {rsi_v:.1f}: sesgo alcista moderado.')
        elif rsi_v > 55:
            score -= 1
            reasons.append(f'RSI en {rsi_v:.1f}: sesgo bajista moderado.')
        else:
            reasons.append(f'RSI en {rsi_v:.1f}: zona neutral.')

    if ema9_v is not None and ema21_v is not None:
        if ema9_v > ema21_v:
            score += 2
            reasons.append(f'EMA9 ({ema9_v:.4g}) por encima de EMA21 ({ema21_v:.4g}): cruce alcista.')
        else:
            score -= 2
            reasons.append(f'EMA9 ({ema9_v:.4g}) por debajo de EMA21 ({ema21_v:.4g}): cruce bajista.')
        # recent cross?
        if len(ema9) > 2 and len(ema21) > 2:
            prev_up = ema9[-2] > ema21[-2]
            now_up = ema9_v > ema21_v
            if now_up and not prev_up:
                score += 1
                reasons.append('Cruce reciente de EMA9 sobre EMA21 (momentum entrando).')
            elif (not now_up) and prev_up:
                score -= 1
                reasons.append('Cruce reciente de EMA9 bajo EMA21 (momentum saliendo).')

    if macd_v is not None and sig_v is not None:
        if macd_v > sig_v:
            score += 1
            reasons.append(f'MACD ({macd_v:.4g}) sobre su senal: impulso alcista.')
        else:
            score -= 1
            reasons.append(f'MACD ({macd_v:.4g}) bajo su senal: impulso bajista.')

    if lower_v is not None and upper_v is not None:
        if price <= lower_v:
            score += 1
            reasons.append('Precio en/bajo la banda inferior de Bollinger: posible rebote.')
        elif price >= upper_v:
            score -= 1
            reasons.append('Precio en/sobre la banda superior de Bollinger: posible agotamiento.')
        elif mid_v is not None:
            reasons.append('Precio dentro de las bandas de Bollinger (sin ruptura).')

    if volumes and len(volumes) >= 20:
        vol = np.array(volumes[-20:], dtype=float)
        if np.nanmean(vol) > 0 and vol[-1] > 1.5 * np.nanmean(vol):
            reasons.append('Volumen reciente por encima de la media (confirma el movimiento).')
            score += 1 if score >= 0 else -1

    if score >= 2:
        action = 'COMPRA'
        signal_en = 'BUY'
    elif score <= -2:
        action = 'VENTA'
        signal_en = 'SELL'
    else:
        action = 'ESPERAR'
        signal_en = 'HOLD'
        reasons.append('Senales mixtas o debiles — mejor esperar confirmacion.')

    # Soft levels from ATR-ish range (not guaranteed targets)
    recent = arr[-20:]
    atr_proxy = float(np.mean(np.abs(np.diff(recent)))) if len(recent) > 1 else price * 0.01
    target = price + (2 * atr_proxy if action == 'COMPRA' else -2 * atr_proxy if action == 'VENTA' else 0)
    stop = price - (1.5 * atr_proxy if action == 'COMPRA' else -1.5 * atr_proxy if action == 'VENTA' else 0)

    return {
        'symbol': symbol,
        'action': action,
        'signal': signal_en,
        'score': int(score),
        'price': price,
        'reasons': reasons,
        'explanation': ' '.join(reasons[:3]),
        'target': round(target, 6) if action != 'ESPERAR' else None,
        'stopLoss': round(stop, 6) if action != 'ESPERAR' else None,
        'indicators': {
            'rsi': rsi_v,
            'ema_9': ema9_v,
            'ema_21': ema21_v,
            'macd': macd_v,
            'macd_signal': sig_v,
            'macd_hist': hist_v,
            'bb_upper': upper_v,
            'bb_mid': mid_v,
            'bb_lower': lower_v,
        },
        'data_source': data_source,
        'validated': False,
        'note': 'Reglas tecnicas transparentes. No hay % de precision validado historicamente.',
        'timestamp': datetime.now().isoformat(),
    }


def _quote_data_source(quote: Dict[str, Any]) -> str:
    source = str((quote or {}).get('source') or '').lower()
    if source == 'binance':
        return 'live'
    if source == 'yahoo':
        return 'delayed'
    return str((quote or {}).get('data_source') or 'delayed')


def build_signals_bundle(assets: Dict[str, Dict[str, Any]], indicators) -> Dict[str, Any]:
    out = {}
    sources = set()
    for key, quote in (assets or {}).items():
        closes = quote.get('closes') or []
        volumes = quote.get('volumes')
        # if only ticker, skip thin
        if len(closes) < 5 and quote.get('price') is not None:
            closes = [float(quote['price'])]
        data_source = _quote_data_source(quote)
        sources.add(data_source)
        out[key] = build_asset_signal(key, closes, volumes, indicators, data_source=data_source)
    if not out:
        bundle_source = 'empty'
    elif sources == {'live'}:
        bundle_source = 'live'
    elif sources == {'delayed'}:
        bundle_source = 'delayed'
    else:
        bundle_source = 'mixed'
    return {
        'timestamp': datetime.now().isoformat(),
        'data_source': bundle_source,
        'validated': False,
        'note': 'Senales descriptivas sobre cierres LIVE o DELAYED. Sin claim de precision %.',
        'signals': out,
    }
