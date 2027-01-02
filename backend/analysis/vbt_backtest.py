"""VectorBT strategy backtests with strict parameter validation.

Paper research only. Signals are computed on closed bars and executed on the
next bar's close (one-bar shift), so no decision uses information from the bar
it trades on. Parameters are chosen on the training slice only; the metrics
that matter are reported on the later, out-of-sample slice.
"""

from __future__ import annotations

import math
import re
import threading
from typing import Any, Optional

import numpy as np
import pandas as pd

from data.panel_guard import InvalidPanelInput, normalize_symbol

STRATEGIES = ('sma_cross', 'rsi_reversion', 'buy_hold')
PERIODS = ('6mo', '1y', '2y', '5y')
INTERVALS = ('1d', '1h')
# Yahoo serves hourly bars only for the last 730 days.
HOURLY_PERIODS = ('6mo', '1y', '2y')

WINDOW_MIN, WINDOW_MAX = 2, 250
RSI_LEVEL_MIN, RSI_LEVEL_MAX = 1, 99
FEES_MIN, FEES_MAX = 0.0, 1.0  # percent per side
TRAIN_MIN, TRAIN_MAX = 0.5, 0.9
MAX_GRID_COMBOS = 200
MAX_GRID_VALUES = 40
MIN_SEGMENT_BARS = 20

DEFAULTS = {
    'symbol': 'BTC',
    'strategy': 'sma_cross',
    'period': '2y',
    'interval': '1d',
    'fees': 0.1,
    'train_pct': 0.7,
    'fast': 10,
    'slow': 30,
    'rsi_window': 14,
    'rsi_lower': 30.0,
    'rsi_upper': 70.0,
}

GRID_KEYS = {
    'sma_cross': ('fast_grid', 'slow_grid'),
    'rsi_reversion': ('rsi_window_grid', 'rsi_lower_grid', 'rsi_upper_grid'),
    'buy_hold': (),
}
SINGLE_KEYS = {
    'sma_cross': ('fast', 'slow'),
    'rsi_reversion': ('rsi_window', 'rsi_lower', 'rsi_upper'),
    'buy_hold': (),
}
COMMON_KEYS = ('symbol', 'strategy', 'period', 'interval', 'fees', 'train_pct')
ALL_KEYS = frozenset(
    COMMON_KEYS
    + tuple(k for keys in SINGLE_KEYS.values() for k in keys)
    + tuple(k for keys in GRID_KEYS.values() for k in keys)
)

_INT_RE = re.compile(r'[0-9]{1,6}')
_FLOAT_RE = re.compile(r'[0-9]{1,4}(\.[0-9]{1,6})?')

# One VectorBT job at a time keeps the memory peak bounded on small hosts.
_compute_slots = threading.BoundedSemaphore(1)
COMPUTE_WAIT_SECONDS = 20


class ComputeBusy(Exception):
    retry_after = 5


def _bad(message: str) -> InvalidPanelInput:
    return InvalidPanelInput(message)


def _parse_int(raw: str, name: str, lo: int, hi: int) -> int:
    text = str(raw).strip()
    if not text.isascii() or not _INT_RE.fullmatch(text):
        raise _bad(f'Parámetro {name} inválido: usa un número entero.')
    value = int(text)
    if value < lo or value > hi:
        raise _bad(f'Parámetro {name} fuera de rango ({lo}-{hi}).')
    return value


def _parse_float(raw: str, name: str, lo: float, hi: float) -> float:
    text = str(raw).strip()
    if not text.isascii() or not _FLOAT_RE.fullmatch(text):
        raise _bad(f'Parámetro {name} inválido: usa un número como 0.1.')
    value = float(text)
    if not math.isfinite(value) or value < lo or value > hi:
        raise _bad(f'Parámetro {name} fuera de rango ({lo:g}-{hi:g}).')
    return value


def _parse_choice(raw: str, name: str, allowed: tuple[str, ...]) -> str:
    value = str(raw).strip().lower()
    if value not in allowed:
        raise _bad(f'Parámetro {name} inválido. Opciones: {", ".join(allowed)}.')
    return value


def _parse_grid(raw: str, name: str, lo: float, hi: float, integer: bool) -> list:
    text = str(raw).strip()
    if not text:
        raise _bad(f'Parámetro {name} vacío.')
    parts = [p.strip() for p in text.split(',')]
    if len(parts) > MAX_GRID_VALUES:
        raise _bad(f'Parámetro {name}: máximo {MAX_GRID_VALUES} valores.')
    values = []
    for part in parts:
        if part == '':
            raise _bad(f'Parámetro {name} inválido: lista separada por comas.')
        value = _parse_int(part, name, int(lo), int(hi)) if integer else _parse_float(part, name, lo, hi)
        if value in values:
            raise _bad(f'Parámetro {name}: valor repetido {value:g}.')
        values.append(value)
    return sorted(values)


def collect_query(args) -> dict[str, str]:
    """Flatten query args, rejecting repeated and unknown parameters."""
    out: dict[str, str] = {}
    for name in args.keys():
        if name not in ALL_KEYS:
            raise _bad(f'Parámetro desconocido: {name[:32]}.')
        if len(args.getlist(name)) > 1:
            raise _bad(f'Parámetro repetido: {name}.')
        out[name] = args.get(name)
    return out


def parse_params(raw: dict[str, str]) -> dict[str, Any]:
    """Validate every parameter. Raises InvalidPanelInput with a clear message."""
    unknown = set(raw) - ALL_KEYS
    if unknown:
        raise _bad(f'Parámetro desconocido: {sorted(unknown)[0][:32]}.')

    def given(name: str) -> Optional[str]:
        value = raw.get(name)
        if value is None or str(value).strip() == '':
            return None
        return str(value)

    symbol = normalize_symbol(given('symbol') or '', default=DEFAULTS['symbol'])
    strategy = (
        _parse_choice(given('strategy'), 'strategy', STRATEGIES)
        if given('strategy') is not None else DEFAULTS['strategy']
    )
    period = (
        _parse_choice(given('period'), 'period', PERIODS)
        if given('period') is not None else DEFAULTS['period']
    )
    interval = (
        _parse_choice(given('interval'), 'interval', INTERVALS)
        if given('interval') is not None else DEFAULTS['interval']
    )
    if interval == '1h' and period not in HOURLY_PERIODS:
        raise _bad('Con interval=1h usa period 6mo, 1y o 2y.')
    fees = (
        _parse_float(given('fees'), 'fees', FEES_MIN, FEES_MAX)
        if given('fees') is not None else DEFAULTS['fees']
    )
    train_pct = (
        _parse_float(given('train_pct'), 'train_pct', TRAIN_MIN, TRAIN_MAX)
        if given('train_pct') is not None else DEFAULTS['train_pct']
    )

    # Strategy-specific parameters must belong to the chosen strategy.
    for other, keys in list(SINGLE_KEYS.items()) + list(GRID_KEYS.items()):
        if other == strategy:
            continue
        for key in keys:
            if given(key) is not None and key not in SINGLE_KEYS[strategy] and key not in GRID_KEYS[strategy]:
                raise _bad(f'Parámetro {key} no aplica a la estrategia {strategy}.')

    grid_given = [k for k in GRID_KEYS[strategy] if given(k) is not None]
    single_given = [k for k in SINGLE_KEYS[strategy] if given(k) is not None]
    if grid_given and single_given:
        raise _bad(f'Usa valores únicos ({", ".join(single_given)}) o rejilla ({", ".join(grid_given)}), no ambos.')

    params: dict[str, Any] = {
        'symbol': symbol,
        'strategy': strategy,
        'period': period,
        'interval': interval,
        'fees': fees,
        'train_pct': train_pct,
    }

    if strategy == 'sma_cross':
        if grid_given:
            fast = _parse_grid(given('fast_grid'), 'fast_grid', WINDOW_MIN, WINDOW_MAX, True) \
                if given('fast_grid') is not None else [DEFAULTS['fast']]
            slow = _parse_grid(given('slow_grid'), 'slow_grid', WINDOW_MIN, WINDOW_MAX, True) \
                if given('slow_grid') is not None else [DEFAULTS['slow']]
        else:
            fast = [_parse_int(given('fast'), 'fast', WINDOW_MIN, WINDOW_MAX)
                    if given('fast') is not None else DEFAULTS['fast']]
            slow = [_parse_int(given('slow'), 'slow', WINDOW_MIN, WINDOW_MAX)
                    if given('slow') is not None else DEFAULTS['slow']]
        combos = [{'fast': f, 'slow': s} for f in fast for s in slow]
        valid = [c for c in combos if c['fast'] < c['slow']]
        if not grid_given and not valid:
            raise _bad('Parámetro fast debe ser menor que slow.')
        if grid_given and not valid:
            raise _bad('Ninguna combinación cumple fast < slow.')
        params['grid'] = {'fast': fast, 'slow': slow}
        params['combos'] = valid
        params['skipped_combos'] = len(combos) - len(valid)
    elif strategy == 'rsi_reversion':
        if grid_given:
            windows = _parse_grid(given('rsi_window_grid'), 'rsi_window_grid', WINDOW_MIN, WINDOW_MAX, True) \
                if given('rsi_window_grid') is not None else [DEFAULTS['rsi_window']]
            lowers = _parse_grid(given('rsi_lower_grid'), 'rsi_lower_grid', RSI_LEVEL_MIN, RSI_LEVEL_MAX, False) \
                if given('rsi_lower_grid') is not None else [DEFAULTS['rsi_lower']]
            uppers = _parse_grid(given('rsi_upper_grid'), 'rsi_upper_grid', RSI_LEVEL_MIN, RSI_LEVEL_MAX, False) \
                if given('rsi_upper_grid') is not None else [DEFAULTS['rsi_upper']]
        else:
            windows = [_parse_int(given('rsi_window'), 'rsi_window', WINDOW_MIN, WINDOW_MAX)
                       if given('rsi_window') is not None else DEFAULTS['rsi_window']]
            lowers = [_parse_float(given('rsi_lower'), 'rsi_lower', RSI_LEVEL_MIN, RSI_LEVEL_MAX)
                      if given('rsi_lower') is not None else DEFAULTS['rsi_lower']]
            uppers = [_parse_float(given('rsi_upper'), 'rsi_upper', RSI_LEVEL_MIN, RSI_LEVEL_MAX)
                      if given('rsi_upper') is not None else DEFAULTS['rsi_upper']]
        combos = [
            {'rsi_window': w, 'rsi_lower': lo, 'rsi_upper': up}
            for w in windows for lo in lowers for up in uppers
        ]
        valid = [c for c in combos if c['rsi_lower'] < c['rsi_upper']]
        if not grid_given and not valid:
            raise _bad('Parámetro rsi_lower debe ser menor que rsi_upper.')
        if grid_given and not valid:
            raise _bad('Ninguna combinación cumple rsi_lower < rsi_upper.')
        params['grid'] = {'rsi_window': windows, 'rsi_lower': lowers, 'rsi_upper': uppers}
        params['combos'] = valid
        params['skipped_combos'] = len(combos) - len(valid)
    else:
        params['grid'] = {}
        params['combos'] = [{}]
        params['skipped_combos'] = 0

    if len(params['combos']) > MAX_GRID_COMBOS:
        raise _bad(
            f'Rejilla demasiado grande: {len(params["combos"])} combinaciones válidas '
            f'(máximo {MAX_GRID_COMBOS}).'
        )
    params['grid_mode'] = bool(grid_given)
    return params


# ---------------------------------------------------------------------------
# Data preparation
# ---------------------------------------------------------------------------

def closed_bars(frame: Optional[pd.DataFrame]) -> pd.Series:
    """Close prices of finished bars only: finite, positive, and without the last
    (possibly still-forming) bar."""
    if frame is None or len(frame) == 0 or 'Close' not in frame:
        return pd.Series(dtype=float)
    close = pd.to_numeric(frame['Close'], errors='coerce').astype(float)
    close = close.iloc[:-1]  # drop the last bar: it may still be open
    close = close[np.isfinite(close) & (close > 0)]
    close = close[~close.index.duplicated(keep='last')].sort_index()
    return close


def split_index(n: int, train_pct: float) -> int:
    return int(math.floor(n * train_pct))


# ---------------------------------------------------------------------------
# Signals (computed on bar t close, executed on bar t+1 close)
# ---------------------------------------------------------------------------

def _as_frame(obj, windows: list) -> pd.DataFrame:
    frame = obj.to_frame() if isinstance(obj, pd.Series) else obj.copy()
    frame.columns = windows
    return frame


def _shift_next_bar(sig: pd.DataFrame) -> pd.DataFrame:
    return sig.shift(1, fill_value=False).astype(bool)


def sma_signals(vbt, close: pd.Series, combos: list[dict]) -> tuple[pd.DataFrame, pd.DataFrame]:
    fasts = sorted({c['fast'] for c in combos})
    slows = sorted({c['slow'] for c in combos})
    fma = _as_frame(vbt.MA.run(close, fasts).ma, fasts)
    sma = _as_frame(vbt.MA.run(close, slows).ma, slows)
    cols = pd.MultiIndex.from_tuples([(c['fast'], c['slow']) for c in combos], names=['fast', 'slow'])
    fast = pd.concat([fma[c['fast']] for c in combos], axis=1)
    slow = pd.concat([sma[c['slow']] for c in combos], axis=1)
    fast.columns = cols
    slow.columns = cols
    # NaN comparisons are False, so warm-up bars never trigger a cross.
    entries = (fast > slow) & (fast.shift(1) <= slow.shift(1)) & slow.shift(1).notna()
    exits = (fast < slow) & (fast.shift(1) >= slow.shift(1)) & slow.shift(1).notna()
    return _shift_next_bar(entries), _shift_next_bar(exits)


def rsi_signals(vbt, close: pd.Series, combos: list[dict]) -> tuple[pd.DataFrame, pd.DataFrame]:
    windows = sorted({c['rsi_window'] for c in combos})
    rsi = _as_frame(vbt.RSI.run(close, windows).rsi, windows)
    cols = pd.MultiIndex.from_tuples(
        [(c['rsi_window'], c['rsi_lower'], c['rsi_upper']) for c in combos],
        names=['rsi_window', 'rsi_lower', 'rsi_upper'],
    )
    r = pd.concat([rsi[c['rsi_window']] for c in combos], axis=1)
    r.columns = cols
    prev = r.shift(1)
    entries = pd.DataFrame(
        {i: (r.iloc[:, i] < c['rsi_lower']) & (prev.iloc[:, i] >= c['rsi_lower']) for i, c in enumerate(combos)},
        index=close.index,
    )
    exits = pd.DataFrame(
        {i: (r.iloc[:, i] > c['rsi_upper']) & (prev.iloc[:, i] <= c['rsi_upper']) for i, c in enumerate(combos)},
        index=close.index,
    )
    entries.columns = cols
    exits.columns = cols
    return _shift_next_bar(entries), _shift_next_bar(exits)


def buy_hold_signals(close: pd.Series) -> tuple[pd.DataFrame, pd.DataFrame]:
    entries = pd.DataFrame({'buy_hold': [True] + [False] * (len(close) - 1)}, index=close.index)
    exits = pd.DataFrame({'buy_hold': [False] * len(close)}, index=close.index)
    return entries, exits


# ---------------------------------------------------------------------------
# Metrics
# ---------------------------------------------------------------------------

def _finite(value) -> Optional[float]:
    try:
        v = float(value)
    except (TypeError, ValueError):
        return None
    return v if math.isfinite(v) else None


def _round(value, nd=6) -> Optional[float]:
    v = _finite(value)
    return None if v is None else round(v, nd)


def max_drawdown(equity: np.ndarray) -> float:
    if len(equity) == 0:
        return 0.0
    peak = np.maximum.accumulate(equity)
    return float(np.min(equity / peak - 1.0))


def sharpe_ratio(equity: np.ndarray, periods_per_year: float) -> Optional[float]:
    if len(equity) < 3:
        return None
    rets = equity[1:] / equity[:-1] - 1.0
    rets = rets[np.isfinite(rets)]
    if len(rets) < 2:
        return None
    sd = float(np.std(rets, ddof=1))
    if sd == 0:
        return None
    return float(np.mean(rets) / sd * math.sqrt(periods_per_year))


def periods_per_year(interval: str, crypto: bool) -> float:
    if interval == '1h':
        return 8760.0 if crypto else 252.0 * 7
    return 365.0 if crypto else 252.0


def _column_records(records: pd.DataFrame, columns, j: int) -> pd.DataFrame:
    if columns is None or not len(records) or 'Column' not in records.columns:
        return records
    return records[records['Column'] == columns[j]]


def segment_metrics(pf, j: int, start: int, end: int, ppy: float) -> tuple[dict, np.ndarray]:
    """Metrics for bars [start, end) of column j.

    Equity is rebased to 1 at the close of bar start-1 (or at initial cash when
    start is 0), so the segment includes the move of its first bar and a
    position opened earlier carries in. Drawdown is measured from the segment's
    own starting value.
    """
    value = pf.value()
    columns = list(value.columns) if isinstance(value, pd.DataFrame) else None
    series = value.iloc[:, j] if columns is not None else value
    series_close = pf.close
    if isinstance(series_close, pd.DataFrame):
        series_close = series_close.iloc[:, j]
    series_close = np.asarray(series_close, dtype=float)
    values = series.to_numpy(dtype=float)
    base = float(values[start - 1]) if start > 0 else 1.0
    equity = values[start:end] / base
    path = np.concatenate([[1.0], equity])

    index = series.index
    seg_start_label = index[start]
    seg_end_label = index[end - 1]
    trades = _column_records(pf.trades.records_readable, columns, j)
    orders = _column_records(pf.orders.records_readable, columns, j)

    # Closed trades count in the segment where they exit. A position still open
    # at the end of the segment (e.g. buy & hold) counts once, marked to market.
    n_trades = 0
    wins = 0
    open_trades = 0
    if len(trades):
        closed = trades[
            (trades['Exit Timestamp'] >= seg_start_label)
            & (trades['Exit Timestamp'] <= seg_end_label)
            & (trades['Status'] == 'Closed')
        ]
        still_open = trades[
            (trades['Entry Timestamp'] <= seg_end_label)
            & ((trades['Status'] == 'Open') | (trades['Exit Timestamp'] > seg_end_label))
        ]
        n_trades = int(len(closed))
        wins = int((closed['Return'] > 0).sum())
        open_trades = int(len(still_open))
        if open_trades:
            end_price = float(series_close[end - 1])
            marked = still_open['Size'] * (end_price - still_open['Avg Entry Price']) - still_open['Entry Fees']
            wins += int((marked > 0).sum())
    fees_paid = 0.0
    if len(orders):
        in_seg = orders[(orders['Timestamp'] >= seg_start_label) & (orders['Timestamp'] <= seg_end_label)]
        fees_paid = float(in_seg['Fees'].sum()) / base if base else 0.0

    metrics = {
        'total_return': _round(equity[-1] - 1.0) if len(equity) else None,
        'max_drawdown': _round(max_drawdown(path)),
        'sharpe': _round(sharpe_ratio(path, ppy), 4),
        'trades': n_trades + open_trades,
        'open_trades': open_trades,
        'win_rate': _round(wins / (n_trades + open_trades), 4) if (n_trades + open_trades) else None,
        'fees_paid': _round(fees_paid),
        'bars': int(end - start),
    }
    return metrics, equity


def _downsample_curve(index, equity, buy_hold, split, limit=240) -> list[dict]:
    n = len(equity)
    step = max(1, math.ceil(n / limit))
    picks = list(range(0, n, step))
    if picks[-1] != n - 1:
        picks.append(n - 1)
    if 0 < split < n and split not in picks:
        picks = sorted(picks + [split])
    peak = np.maximum.accumulate(equity)
    dd = equity / peak - 1.0
    out = []
    for i in picks:
        ts = index[i]
        out.append({
            'i': int(i),
            't': ts.isoformat() if hasattr(ts, 'isoformat') else str(ts),
            'equity': round(float(equity[i]), 6),
            'buy_hold': round(float(buy_hold[i]), 6),
            'drawdown': round(float(dd[i]), 6),
            'segment': 'train' if i < split else 'test',
        })
    return out


def _combo_label(strategy: str, combo: dict) -> dict:
    return dict(combo)


def run_vbt_backtest(close: pd.Series, params: dict, crypto: bool = True) -> dict:
    """Run the validated request on a series of closed-bar closes."""
    import vectorbt as vbt  # lazy: keeps idle memory unchanged

    n = len(close)
    strategy = params['strategy']
    split = split_index(n, params['train_pct'])
    longest = 1
    for c in params['combos']:
        longest = max(longest, c.get('slow', 1), c.get('rsi_window', 1))
    if split < MIN_SEGMENT_BARS or n - split < MIN_SEGMENT_BARS or n < longest + 2:
        return {
            'available': False,
            'message': (
                f'Historial insuficiente: {n} velas cerradas. Se necesitan al menos '
                f'{MIN_SEGMENT_BARS} en entrenamiento y {MIN_SEGMENT_BARS} en prueba.'
            ),
            'bars': n,
        }

    fees = params['fees'] / 100.0
    ppy = periods_per_year(params['interval'], crypto)
    freq = '1D' if params['interval'] == '1d' else '1h'

    if strategy == 'sma_cross':
        entries, exits = sma_signals(vbt, close, params['combos'])
    elif strategy == 'rsi_reversion':
        entries, exits = rsi_signals(vbt, close, params['combos'])
    else:
        entries, exits = buy_hold_signals(close)

    pf = vbt.Portfolio.from_signals(
        close, entries, exits, fees=fees, freq=freq, init_cash=1.0,
    )
    bh_entries, bh_exits = buy_hold_signals(close)
    bh = vbt.Portfolio.from_signals(
        close, bh_entries['buy_hold'], bh_exits['buy_hold'], fees=fees, freq=freq, init_cash=1.0,
    )

    ncols = entries.shape[1]
    rows = []
    for j in range(ncols):
        train_m, _ = segment_metrics(pf, j, 0, split, ppy)
        test_m, _ = segment_metrics(pf, j, split, n, ppy)
        rows.append({'params': _combo_label(strategy, params['combos'][j]), 'train': train_m, 'test': test_m})

    def rank(row):
        s = row['train']['sharpe']
        return (s is not None, s if s is not None else -math.inf, row['train']['total_return'] or -math.inf)

    best = max(range(ncols), key=lambda j: rank(rows[j]))
    _, sel_equity = segment_metrics(pf, best, 0, n, ppy)
    _, bh_equity = segment_metrics(bh, 0, 0, n, ppy)

    bh_train, _ = segment_metrics(bh, 0, 0, split, ppy)
    bh_test, _ = segment_metrics(bh, 0, split, n, ppy)
    bh_full, _ = segment_metrics(bh, 0, 0, n, ppy)

    grid_rows = sorted(rows, key=rank, reverse=True)
    return {
        'available': True,
        'engine': 'vectorbt',
        'vectorbt_version': getattr(vbt, '__version__', None),
        'bars': n,
        'split': {
            'train_pct': params['train_pct'],
            'train_bars': split,
            'test_bars': n - split,
            'test_start': close.index[split].isoformat() if hasattr(close.index[split], 'isoformat') else str(close.index[split]),
        },
        'selected': rows[best],
        'buy_hold': {'train': bh_train, 'test': bh_test, 'full': bh_full},
        'grid': {
            'mode': params['grid_mode'],
            'combos': ncols,
            'skipped_invalid': params['skipped_combos'],
            'selection': 'Mayor Sharpe en entrenamiento; empates por retorno en entrenamiento.',
            'results': grid_rows,
        },
        'equity_curve': _downsample_curve(close.index, sel_equity, bh_equity, split),
        'periods_per_year': ppy,
        'execution': 'Señal al cierre de la vela t, ejecutada al cierre de la vela t+1. Solo velas cerradas.',
    }


class compute_slot:
    def __enter__(self):
        if not _compute_slots.acquire(timeout=COMPUTE_WAIT_SECONDS):
            raise ComputeBusy('Hay otro backtest en curso.')
        return self

    def __exit__(self, *exc):
        _compute_slots.release()
        return False
