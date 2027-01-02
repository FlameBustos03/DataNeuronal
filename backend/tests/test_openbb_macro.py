from data.openbb_macro import (
    attach_cpi,
    describe_regime,
    normalize_bls_cpi,
    normalize_calendar,
    normalize_cleveland_cpi,
    normalize_cpi,
    normalize_effr,
    normalize_yield_curve,
    rate_to_percent,
)


def test_decimal_fed_rates_become_percent():
    assert rate_to_percent(0.0434) == 4.34
    assert rate_to_percent(4.34) == 4.34
    assert rate_to_percent(None) is None


def test_yield_curve_sorts_and_marks_inversion_without_inventing_points():
    curve = normalize_yield_curve([
        {'date': '2026-12-30', 'maturity': 'year_10', 'rate': 0.039},
        {'date': '2026-12-30', 'maturity': 'year_2', 'rate': 0.042},
        {'date': '2026-12-30', 'maturity': 'month_3', 'rate': None},
        {'maturity': 'year_5'},
    ])
    assert [p['maturity'] for p in curve['points']] == ['2Y', '10Y']
    assert curve['points'][0]['rate'] == 4.2
    assert curve['spread_10y_2y'] == -0.3
    assert curve['shape'] == 'invertida'
    assert curve['as_of'] == '2026-12-30'


def test_cpi_keeps_only_published_values():
    cpi = normalize_cpi([
        {'date': '2026-10-01', 'value': 2.4, 'country': 'united_states'},
        {'date': '2026-11-01', 'value': None},
        {'date': '2026-12-01', 'value': 2.7, 'country': 'united_states'},
    ])
    assert cpi['latest']['value'] == 2.7
    assert cpi['change'] == 0.3
    assert len(cpi['series']) == 2


def test_bls_and_cleveland_cpi_stay_labeled_by_source():
    latest = normalize_bls_cpi([
        {'date': '2026-11-01', 'label': 'All items', 'pct_change_12m': 3.7},
        {'date': '2026-11-01', 'label': 'Food', 'pct_change_12m': 2.1},
    ])
    series = normalize_cleveland_cpi([
        {'date': '2026-10-01', 'CPI': 3.5},
        {'date': '2026-11-01', 'CPI': None},
    ])
    panel = attach_cpi(latest, series)
    assert latest['source'] == 'bls'
    assert panel['latest']['value'] == 3.7
    assert panel['series'][0]['source'] == 'federal_reserve'


def test_calendar_keeps_fed_events_and_drops_unrelated_prints():
    events = normalize_calendar([
        {'date': '2026-01-28', 'event': 'FOMC Rate Decision', 'category': 'central_bank'},
        {'date': '2026-01-15', 'event': 'Retail Sales', 'category': 'consumer'},
        {'date': '2026-01-10', 'event': 'CPI'},
    ])
    assert [e['event'] for e in events] == ['FOMC Rate Decision']


def test_regime_text_is_context_not_a_trade_verdict():
    curve = normalize_yield_curve([
        {'date': '2026-12-30', 'maturity': '2Y', 'rate': 3.5},
        {'date': '2026-12-30', 'maturity': '10Y', 'rate': 4.1},
    ])
    cpi = normalize_cpi([{'date': '2026-11-01', 'value': 2.6}])
    effr = normalize_effr([
        {'date': '2026-12-30', 'rate': 0.0364, 'target_range_lower': 0.035, 'target_range_upper': 0.0375},
    ])
    text = describe_regime(curve, cpi, effr)
    assert 'positiva' in text
    assert 'no una señal' in text
    assert 'COMPRA' not in text
    assert 'VENTA' not in text
