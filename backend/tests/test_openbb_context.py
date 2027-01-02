from data.desk_assistant import answer_command
from data.openbb_cot import describe_cot, normalize_cot_row
from data.openbb_equities import change_to_percent, normalize_holdings, normalize_income, normalize_quote, weight_to_percent
from data.openbb_equity_options import summarize_equity_chain
from data.openbb_news import normalize_headline, normalize_sentiment
from data.quant_context import beta_against, garch11, normalize_fx, sortino_ratio


def test_nasdaq_change_decimal_becomes_percent():
    assert change_to_percent(-0.0085) == -0.85
    quote = normalize_quote({
        'symbol': 'SPY',
        'last_price': 723.41,
        'change_percent': -0.0085,
        'volume': 10,
    })
    assert quote['change_pct'] == -0.85
    assert quote['feed'] == 'DELAYED'
    assert normalize_quote({'symbol': 'SPY', 'last_price': 0}) is None


def test_holdings_weights_become_percent_and_sort():
    assert weight_to_percent(0.0782) == 7.82
    rows = normalize_holdings([
        {'symbol': 'MSFT', 'name': 'Microsoft', 'weight': 0.06},
        {'symbol': 'AAPL', 'name': 'Apple', 'weight': 0.0782},
        {'name': 'Missing weight'},
    ])
    assert rows[0]['symbol'] == 'AAPL'
    assert rows[0]['weight'] == 7.82


def test_income_keeps_published_sec_figures():
    statements = normalize_income([
        {'period_ending': '2026-09-26', 'fiscal_year': 2026, 'total_revenue': 478834000000, 'net_income': 132175000000},
        {'period_ending': '2025-09-27', 'fiscal_year': 2025},
    ])
    assert statements[0]['revenue'] == 478834000000
    assert len(statements) == 1


def test_cot_net_is_long_minus_short_and_read_is_not_a_signal():
    row = normalize_cot_row({
        'date': '2026-12-28',
        'non_commercial_positions_long_all': 281759,
        'non_commercial_positions_short_all': 164482,
        'open_interest_all': 2294417,
        'contract_market_name': 'WTI-PHYSICAL',
    })
    assert row['noncommercial_net'] == 117277
    text = describe_cot(row)
    assert 'COMPRA' not in text
    assert 'VENTA' not in text


def test_equity_chain_omits_zero_iv_and_uses_nearest_expiry():
    summary = summarize_equity_chain([
        {
            'expiration': '2027-01-08',
            'underlying_price': 100,
            'strike': 100,
            'option_type': 'call',
            'open_interest': 9,
            'implied_volatility': 0,
            'bid': 1,
            'ask': 1.2,
        },
        {
            'expiration': '2027-01-04',
            'underlying_price': 100,
            'strike': 100,
            'option_type': 'call',
            'open_interest': 4,
            'implied_volatility': 0,
            'bid': 2,
            'ask': 2.2,
        },
        {
            'expiration': '2027-01-04',
            'underlying_price': 100,
            'strike': 100,
            'option_type': 'put',
            'open_interest': 6,
            'implied_volatility': 0,
            'bid': 1.5,
            'ask': 1.7,
        },
    ])
    assert summary['expiry'] == '2027-01-04'
    assert summary['iv_available'] is False
    assert summary['atm_iv'] is None
    assert summary['put_call_oi'] == 1.5


def test_fx_keeps_latest_fixing_not_the_oldest_row():
    latest = normalize_fx([
        {'date': '1999-01-04', 'symbol': 'EUR', 'close': 1.17},
        {'date': '2026-12-31', 'symbol': 'USD', 'close': 1.0585},
        {'date': '2026-12-30', 'symbol': 'JPY', 'close': 170.1},
    ])
    dollar = next(item for item in latest if item['symbol'] == 'USD')
    assert dollar['date'] == '2026-12-31'
    assert dollar['close'] == 1.0585


def test_sortino_and_garch_need_a_real_sample():
    assert sortino_ratio([0.01, -0.02]) is None
    series = [0.01, -0.02, 0.005, -0.01, 0.002, -0.004, 0.003, -0.001, 0.006, -0.003]
    assert sortino_ratio(series) is not None
    assert beta_against(series, series) == 1.0
    assert garch11(series) is None
    long = series * 5
    garch = garch11(long)
    assert garch['last_vol_annual'] > 0
    assert 'pronóstico' in garch['note']


def test_news_and_sentiment_drop_empty_rows():
    assert normalize_headline({'title': ''}, 'bbc') is None
    headline = normalize_headline({'title': 'Fed holds', 'url': 'https://example.test'}, 'bbc')
    assert headline['outlet'] == 'bbc'
    sentiment = normalize_sentiment([
        {'date': '2026-12-30', 'news_sentiment': -0.02},
        {'date': '2026-12-31', 'news_sentiment': 0.01},
    ])
    assert sentiment['latest']['value'] == 0.01


def test_assistant_refuses_orders_and_explains_help():
    blocked = answer_command('BUY SPY')
    assert blocked['ok'] is False
    assert blocked['orders'] is False
    help_row = answer_command('HELP')
    assert 'Sin órdenes' in help_row['text']
