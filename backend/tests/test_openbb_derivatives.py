from data.openbb_derivatives import (
    describe_positioning,
    funding_to_percent,
    normalize_dvol,
    normalize_funding,
    summarize_chain,
)


def test_funding_decimal_becomes_percent_and_keeps_sign():
    assert funding_to_percent(0.0001) == 0.01
    assert funding_to_percent(-0.0002) == -0.02
    panel = normalize_funding([
        {'date': '2027-01-01T20:00:00Z', 'interest_8h': 0.0001, 'index_price': 48000},
        {'date': '2027-01-01T21:00:00Z', 'interest_8h': None},
    ])
    assert panel['latest']['rate_8h'] == 0.01
    assert len(panel['series']) == 1


def test_chain_summary_uses_nearest_expiry_and_does_not_invent_iv():
    summary = summarize_chain([
        {
            'expiration': '2027-01-08',
            'underlying_price': 100,
            'strike': 100,
            'option_type': 'call',
            'open_interest': 9,
            'implied_volatility': 40,
        },
        {
            'expiration': '2027-01-02',
            'underlying_price': 100,
            'strike': 100,
            'option_type': 'call',
            'open_interest': 4,
            'implied_volatility': 50,
        },
        {
            'expiration': '2027-01-02',
            'underlying_price': 100,
            'strike': 100,
            'option_type': 'put',
            'open_interest': 6,
            'implied_volatility': None,
        },
        {
            'expiration': '2027-01-02',
            'underlying_price': 100,
            'strike': 110,
            'option_type': 'put',
            'open_interest': 2,
            'implied_volatility': 55,
        },
    ])
    assert summary['expiration'] == '2027-01-02'
    assert summary['call_oi'] == 4
    assert summary['put_oi'] == 8
    assert summary['put_call_oi'] == 2
    assert summary['atm_iv'] == 50


def test_positioning_text_is_context_not_a_trade_verdict():
    text = describe_positioning({
        'currency': 'BTC',
        'funding': {'latest': {'rate_8h': 0.08}},
        'options': {'put_call_oi': 1.4},
        'dvol': {'latest': {'close': 58.2}},
    })
    assert 'largos' in text
    assert 'puts' in text
    assert 'COMPRA' not in text
    assert 'VENTA' not in text


def test_dvol_skips_empty_closes():
    panel = normalize_dvol([
        {'date': '2026-12-31', 'close': None},
        {'date': '2027-01-01', 'close': 58.77},
    ])
    assert panel['latest']['close'] == 58.77
