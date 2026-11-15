"""
Honest walk-forward evaluation of the same rules as build_asset_signal.

This is NOT a validated edge. Results are descriptive on historical closes
you already have (Yahoo/Binance). No look-ahead on the decision bar:
we decide on closes[:i] and mark the next bar's return.

Commission and slippage are applied per side on entry and exit. Gross (before
costs) and net (after costs) metrics are both returned. Buy & hold uses the
same bar window as the strategy for return, drawdown, Sharpe, and equity.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np

from analysis.signals import build_asset_signal

# Binance-like spot taker ~0.1% per side; slippage separate and configurable.
DEFAULT_COST_BPS = 10.0
DEFAULT_SLIPPAGE_BPS = 5.0
DEFAULT_RISK_FREE_RATE = 0.04
# Hourly crypto bars ≈ 24 * 365.
DEFAULT_PERIODS_PER_YEAR = 8760.0


def _max_drawdown(equity: Sequence[float]) -> float:
    peak = equity[0] if equity else 1.0
    max_dd = 0.0
    for e in equity:
        if e > peak:
            peak = e
        dd = (e - peak) / peak if peak else 0.0
        if dd < max_dd:
            max_dd = dd
    return float(max_dd)


def _compound(returns: Sequence[float]) -> List[float]:
    equity = [1.0]
    for r in returns:
        equity.append(equity[-1] * (1.0 + float(r)))
    return equity


def _period_rf(risk_free_rate: float, periods_per_year: float) -> float:
    if periods_per_year <= 0:
        return 0.0
    return float((1.0 + risk_free_rate) ** (1.0 / periods_per_year) - 1.0)


def annualized_sharpe(
    returns: Sequence[float],
    periods_per_year: float = DEFAULT_PERIODS_PER_YEAR,
    risk_free_rate: float = DEFAULT_RISK_FREE_RATE,
) -> Optional[float]:
    """Sharpe from per-period returns, annualized, excess over rf."""
    rets = [float(r) for r in returns]
    if len(rets) < 2:
        return None
    rf = _period_rf(risk_free_rate, periods_per_year)
    excess = [r - rf for r in rets]
    std = float(np.std(excess, ddof=1))
    mean = float(np.mean(excess))
    # Constant excess return → undefined Sharpe; treat tiny noise as flat.
    if std <= 1e-12:
        return 0.0 if abs(mean) <= 1e-12 else None
    return float(mean / std * np.sqrt(periods_per_year))


def _downsample(
    equity: Sequence[float],
    buy_hold: Sequence[float],
    equity_gross: Sequence[float],
    cap: int = 80,
) -> List[Dict[str, Any]]:
    n = len(equity)
    step = max(1, n // cap)
    out: List[Dict[str, Any]] = []
    for idx in range(n):
        if idx % step == 0 or idx == n - 1:
            row = {
                'i': idx,
                'equity': round(float(equity[idx]), 6),
                'equity_gross': round(float(equity_gross[min(idx, len(equity_gross) - 1)]), 6),
                'buy_hold': round(float(buy_hold[min(idx, len(buy_hold) - 1)]), 6),
            }
            out.append(row)
    return out


def _bar_aligned_curves(
    closes: Sequence[float],
    rows: List[Dict[str, Any]],
    horizon: int,
) -> Tuple[List[float], List[float], List[float], List[float], List[float], List[float]]:
    """
    Align strategy (gross/net) and buy & hold on the same bar window.

    Returns bh_bar_returns, strategy_gross_bar_returns, strategy_net_bar_returns,
    equity_gross, equity_net, equity_bh.
    """
    start_i = int(rows[0]['i'])
    end_i = int(rows[-1]['i']) + horizon
    end_i = min(end_i, len(closes) - 1)

    exit_gross = {int(r['i']) + horizon: float(r['signed_gross']) for r in rows}
    exit_net = {int(r['i']) + horizon: float(r['signed']) for r in rows}

    bh_rets: List[float] = []
    gross_rets: List[float] = []
    net_rets: List[float] = []

    for t in range(start_i, end_i):
        c0 = float(closes[t])
        c1 = float(closes[t + 1])
        bh_rets.append((c1 - c0) / c0 if c0 else 0.0)
        # Strategy return is booked on the exit bar (t+1 == exit index).
        exit_bar = t + 1
        gross_rets.append(exit_gross.get(exit_bar, 0.0))
        net_rets.append(exit_net.get(exit_bar, 0.0))

    equity_gross = _compound(gross_rets)
    equity_net = _compound(net_rets)
    equity_bh = _compound(bh_rets)
    return bh_rets, gross_rets, net_rets, equity_gross, equity_net, equity_bh


def _trade_sharpe(
    trade_returns: Sequence[float],
    window_bars: int,
    periods_per_year: float,
    risk_free_rate: float,
) -> Optional[float]:
    """Annualize per-trade Sharpe using observed trade frequency in the window."""
    rets = [float(r) for r in trade_returns]
    if len(rets) < 2 or window_bars <= 0:
        return None
    trades_per_year = len(rets) / float(window_bars) * periods_per_year
    rf_per_trade = _period_rf(risk_free_rate, max(trades_per_year, 1.0))
    excess = [r - rf_per_trade for r in rets]
    std = float(np.std(excess, ddof=1))
    if std <= 1e-12:
        return None
    return float(np.mean(excess) / std * np.sqrt(trades_per_year))


def walk_forward(
    closes: Sequence[float],
    indicators,
    min_bars: int = 30,
    horizon: int = 1,
    cost_bps: float = DEFAULT_COST_BPS,
    slippage_bps: float = DEFAULT_SLIPPAGE_BPS,
    risk_free_rate: float = DEFAULT_RISK_FREE_RATE,
    periods_per_year: float = DEFAULT_PERIODS_PER_YEAR,
) -> Dict[str, Any]:
    closes = [float(c) for c in closes if c is not None]
    n = len(closes)
    cost_bps = max(0.0, float(cost_bps))
    slippage_bps = max(0.0, float(slippage_bps))
    risk_free_rate = float(risk_free_rate)
    periods_per_year = max(1.0, float(periods_per_year))
    # Entry + exit each pay commission and slippage.
    side_cost = (cost_bps + slippage_bps) / 10000.0
    round_trip_cost = 2.0 * side_cost

    base_costs = {
        'cost_bps': cost_bps,
        'slippage_bps': slippage_bps,
        'round_trip_cost_bps': round(round_trip_cost * 10000.0, 4),
        'commission_pct_per_side': round(cost_bps / 100.0, 6),
        'risk_free_rate': risk_free_rate,
        'periods_per_year': periods_per_year,
    }

    if n < min_bars + horizon + 5:
        return {
            'available': False,
            'validated': False,
            'message': 'Historial insuficiente para backtest honesto.',
            'bars': n,
            **base_costs,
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
            **base_costs,
        }

    wins = sum(1 for r in rows if r['win'])
    hit = wins / len(rows)

    bh_rets, _gross_bar, _net_bar, equity_gross, equity_net, equity_bh = _bar_aligned_curves(
        closes, rows, horizon
    )
    window_bars = max(1, len(bh_rets))

    strategy_return_gross = equity_gross[-1] - 1.0
    strategy_return = equity_net[-1] - 1.0
    buy_hold_return = equity_bh[-1] - 1.0

    max_dd_gross = _max_drawdown(equity_gross)
    max_dd = _max_drawdown(equity_net)
    buy_hold_max_drawdown = _max_drawdown(equity_bh)

    trade_gross = [float(r['signed_gross']) for r in rows]
    trade_net = [float(r['signed']) for r in rows]
    # Strategy Sharpe from trade returns (annualized by trade frequency).
    # Buy & hold Sharpe from bar returns in the same window.
    sharpe_gross = _trade_sharpe(trade_gross, window_bars, periods_per_year, risk_free_rate)
    sharpe = _trade_sharpe(trade_net, window_bars, periods_per_year, risk_free_rate)
    buy_hold_sharpe = annualized_sharpe(bh_rets, periods_per_year, risk_free_rate)

    equity_curve = _downsample(equity_net, equity_bh, equity_gross)

    def _round_opt(v: Optional[float], nd: int = 4) -> Optional[float]:
        return None if v is None else round(float(v), nd)

    return {
        'available': True,
        'validated': False,
        'note': (
            'Walk-forward descriptivo sobre cierres históricos. '
            f'Comisión {cost_bps:g} bps ({cost_bps / 100:g}%) + slippage {slippage_bps:g} bps '
            f'por lado ({round_trip_cost * 10000:g} bps round-trip). '
            'Tabla: bruto vs neto, y estrategia vs buy & hold en la misma ventana. '
            f'Sharpe anualizado con rf={risk_free_rate:g}, '
            f'{periods_per_year:g} periodos/año. Sin claim de edge futuro.'
        ),
        'bars': n,
        'horizon_bars': horizon,
        'trades': len(rows),
        'wins': wins,
        'hit_rate': round(hit, 4),
        'avg_signed_return': round(float(np.mean([r['signed'] for r in rows])), 6),
        'compra_trades': sum(1 for r in rows if r['action'] == 'COMPRA'),
        'venta_trades': sum(1 for r in rows if r['action'] == 'VENTA'),
        # Before / after costs
        'strategy_return_gross': round(float(strategy_return_gross), 6),
        'strategy_return': round(float(strategy_return), 6),
        'max_drawdown_gross': round(float(max_dd_gross), 6),
        'max_drawdown': round(float(max_dd), 6),
        'sharpe_gross': _round_opt(sharpe_gross),
        'sharpe': _round_opt(sharpe),
        # Buy & hold (same window)
        'buy_hold_return': round(float(buy_hold_return), 6),
        'buy_hold_max_drawdown': round(float(buy_hold_max_drawdown), 6),
        'buy_hold_sharpe': _round_opt(buy_hold_sharpe),
        'equity_curve': equity_curve,
        'final_equity': round(float(equity_net[-1]), 6),
        'final_equity_gross': round(float(equity_gross[-1]), 6),
        **base_costs,
    }
