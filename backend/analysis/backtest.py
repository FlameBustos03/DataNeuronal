"""
Honest walk-forward evaluation of the same rules as build_asset_signal.

This is NOT a validated edge. Results are descriptive on historical closes
you already have (Yahoo/Binance). No look-ahead on the decision bar:
we decide on closes[:i] and mark the next bar's return.

Costs and slippage are subtracted per trade (round-trip) before compounding.
"""

from __future__ import annotations

from typing import Any, Dict, List, Sequence

import numpy as np

from analysis.signals import build_asset_signal

# Defaults: 5 bps commission + 5 bps slippage per side → 20 bps round-trip.
DEFAULT_COST_BPS = 5.0
DEFAULT_SLIPPAGE_BPS = 5.0


def walk_forward(
    closes: Sequence[float],
    indicators,
    min_bars: int = 30,
    horizon: int = 1,
    cost_bps: float = DEFAULT_COST_BPS,
    slippage_bps: float = DEFAULT_SLIPPAGE_BPS,
) -> Dict[str, Any]:
    closes = [float(c) for c in closes if c is not None]
    n = len(closes)
    cost_bps = max(0.0, float(cost_bps))
    slippage_bps = max(0.0, float(slippage_bps))
    # Entry + exit each pay cost and slippage.
    round_trip_cost = 2.0 * (cost_bps + slippage_bps) / 10000.0

    if n < min_bars + horizon + 5:
        return {
            'available': False,
            'validated': False,
            'message': 'Historial insuficiente para backtest honesto.',
            'bars': n,
            'cost_bps': cost_bps,
            'slippage_bps': slippage_bps,
            'round_trip_cost_bps': round(round_trip_cost * 10000.0, 4),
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
        signed_gross = ret if action == 'COMPRA' else -ret
        signed = signed_gross - round_trip_cost
        rows.append({
            'i': i,
            'action': action,
            'ret': ret,
            'signed_gross': signed_gross,
            'signed': signed,
            'win': bool(win),
            'entry': entry,
            'exit': future,
        })

    if not rows:
        return {
            'available': True,
            'validated': False,
            'trades': 0,
            'message': 'Sin señales COMPRA/VENTA en la ventana (todo ESPERAR).',
            'bars': n,
            'cost_bps': cost_bps,
            'slippage_bps': slippage_bps,
            'round_trip_cost_bps': round(round_trip_cost * 10000.0, 4),
        }

    wins = sum(1 for r in rows if r['win'])
    rets = [r['signed'] for r in rows]
    avg = float(np.mean(rets))
    hit = wins / len(rows)

    # Equity curve: compound net signed returns starting at 1.0
    equity = [1.0]
    for s in rets:
        equity.append(equity[-1] * (1.0 + float(s)))
    peak = equity[0]
    max_dd = 0.0
    for e in equity:
        if e > peak:
            peak = e
        dd = (e - peak) / peak if peak else 0.0
        if dd < max_dd:
            max_dd = dd

    # Buy & hold over the traded window (first entry → last exit), no trade costs
    bh_start = rows[0]['entry']
    bh_end = rows[-1]['exit']
    buy_hold_return = ((bh_end - bh_start) / bh_start) if bh_start else 0.0
    strategy_return = equity[-1] - 1.0

    # Per-trade Sharpe (not annualized): mean / std of net signed returns.
    std = float(np.std(rets, ddof=1)) if len(rets) > 1 else 0.0
    sharpe = (avg / std) if std > 1e-12 else None

    # Downsample equity for UI (cap ~80 points)
    step = max(1, len(equity) // 80)
    equity_curve = [
        {'i': idx, 'equity': round(float(v), 6)}
        for idx, v in enumerate(equity)
        if idx % step == 0 or idx == len(equity) - 1
    ]

    return {
        'available': True,
        'validated': False,
        'note': (
            'Walk-forward descriptivo sobre cierres históricos. '
            f'Costo {cost_bps:g} bps + slippage {slippage_bps:g} bps por lado '
            f'({round_trip_cost * 10000:g} bps round-trip) restados a cada operación. '
            'Sharpe = media/σ de retornos netos por trade (no anualizado). '
            'Sin claim de edge futuro.'
        ),
        'bars': n,
        'horizon_bars': horizon,
        'trades': len(rows),
        'wins': wins,
        'hit_rate': round(hit, 4),
        'avg_signed_return': round(avg, 6),
        'compra_trades': sum(1 for r in rows if r['action'] == 'COMPRA'),
        'venta_trades': sum(1 for r in rows if r['action'] == 'VENTA'),
        'strategy_return': round(float(strategy_return), 6),
        'buy_hold_return': round(float(buy_hold_return), 6),
        'max_drawdown': round(float(max_dd), 6),
        'sharpe': None if sharpe is None else round(float(sharpe), 4),
        'cost_bps': cost_bps,
        'slippage_bps': slippage_bps,
        'round_trip_cost_bps': round(round_trip_cost * 10000.0, 4),
        'equity_curve': equity_curve,
        'final_equity': round(float(equity[-1]), 6),
    }
