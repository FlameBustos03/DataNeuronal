"""
Honest walk-forward evaluation of the same rules as build_asset_signal.

This is NOT a validated edge. Results are descriptive hit-rates on historical
closes you already have (Yahoo/Binance). No look-ahead on the decision bar:
we decide on closes[:i] and mark the next bar's return.
"""

from __future__ import annotations

from typing import Any, Dict, List, Sequence

import numpy as np

from analysis.signals import build_asset_signal


def walk_forward(
    closes: Sequence[float],
    indicators,
    min_bars: int = 30,
    horizon: int = 1,
) -> Dict[str, Any]:
    closes = [float(c) for c in closes if c is not None]
    n = len(closes)
    if n < min_bars + horizon + 5:
        return {
            'available': False,
            'validated': False,
            'message': 'Historial insuficiente para backtest honesto.',
            'bars': n,
        }

    rows: List[Dict[str, Any]] = []
    for i in range(min_bars, n - horizon):
        window = closes[: i + 1]
        sig = build_asset_signal('BT', window, None, indicators)
        action = sig['action']
        if action == 'ESPERAR':
            continue
        entry = closes[i]
        future = closes[i + horizon]
        ret = (future - entry) / entry if entry else 0.0
        win = (ret > 0 and action == 'COMPRA') or (ret < 0 and action == 'VENTA')
        rows.append({
            'i': i,
            'action': action,
            'ret': ret,
            'win': bool(win),
        })

    if not rows:
        return {
            'available': True,
            'validated': False,
            'trades': 0,
            'message': 'Sin señales COMPRA/VENTA en la ventana (todo ESPERAR).',
            'bars': n,
        }

    wins = sum(1 for r in rows if r['win'])
    rets = [r['ret'] * (1 if r['action'] == 'COMPRA' else -1) for r in rows]
    # signed pnl if we always took the signal direction
    avg = float(np.mean(rets))
    hit = wins / len(rows)
    return {
        'available': True,
        'validated': False,
        'note': (
            'Hit-rate descriptivo sobre cierres históricos. '
            'Sin costos, slippage ni claim de edge futuro.'
        ),
        'bars': n,
        'horizon_bars': horizon,
        'trades': len(rows),
        'wins': wins,
        'hit_rate': round(hit, 4),
        'avg_signed_return': round(avg, 6),
        'compra_trades': sum(1 for r in rows if r['action'] == 'COMPRA'),
        'venta_trades': sum(1 for r in rows if r['action'] == 'VENTA'),
    }
