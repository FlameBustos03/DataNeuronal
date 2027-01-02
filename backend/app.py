"""
Main Flask Application - Neural Tree Market Prediction System
Handles market data, technical indicators, and neural tree correlations
"""

import os
import sys
import json
import threading
import time
from flask import Flask, jsonify, request
from flask_cors import CORS
from flask_socketio import SocketIO, emit, join_room, leave_room
from datetime import datetime, timedelta
import numpy as np
import pandas as pd

# Add backend directory to path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

# Import custom modules
from indicators.technical_indicators import TechnicalIndicators
from data.market_data import MarketDataFetcher
from data.live_updates import LiveMarketUpdater
from data.openbb_macro import build_macro_panel
from data.openbb_derivatives import build_derivatives_panel
from data.openbb_equities import build_equities_panel
from data.openbb_cot import build_cot_panel
from data.openbb_news import build_news_panel
from data.openbb_equity_options import build_equity_options_panel
from data.quant_context import build_quant_panel
from data.desk_assistant import answer_command
from data.openbb_client import section_error
from data.panel_guard import (
    InvalidPanelInput, RefreshLimiter, RefreshThrottled, UpstreamBusy, normalize_int,
    normalize_interval, normalize_period, normalize_symbol, normalize_symbol_list,
    resolve_bind_host, sanitize_command,
)
from analysis.signals import build_asset_signal, build_signals_bundle, pearson_correlation
from analysis.backtest import walk_forward
from analysis import vbt_backtest
from models.prediction_model import PredictionModel
from api.neural_tree import NeuralTreeAnalyzer
from fear.api import register_fear
from security_config import load_secret_key
from finnhub_proxy import finnhub_bp

_DEFAULT_CORS_ORIGINS = (
    'http://localhost:3000',
    'http://127.0.0.1:3000',
)


def _parse_cors_origins(raw: str | None) -> list[str]:
    """Parse comma-separated CORS origins; never allow wildcard '*'."""
    if not raw:
        return list(_DEFAULT_CORS_ORIGINS)
    origins = [o.strip().rstrip('/') for o in raw.split(',') if o.strip()]
    origins = [o for o in origins if o != '*']
    return origins or list(_DEFAULT_CORS_ORIGINS)


ALLOWED_ORIGINS = _parse_cors_origins(os.environ.get('CORS_ALLOWED_ORIGINS'))

# Initialize Flask app
app = Flask(__name__)
app.config['SECRET_KEY'] = load_secret_key()
# /api/fear/* is excluded: the fear blueprint sets its own CORS headers from
# FEAR_CORS_ORIGINS (backend/fear/security.py). Letting Flask-CORS also run there
# would grant origins listed only in CORS_ALLOWED_ORIGINS (union of both lists).
CORS(
    app,
    resources={r'/api/(?!fear(?:/|$))': {'origins': ALLOWED_ORIGINS}},
    supports_credentials=False,
)
socketio = SocketIO(app, cors_allowed_origins=ALLOWED_ORIGINS, async_mode='threading')
register_fear(app)  # DN-17 fear map: /api/fear/*
app.register_blueprint(finnhub_bp)

# Initialize components
market_fetcher = MarketDataFetcher()
indicators = TechnicalIndicators()
predictor = PredictionModel()
neural_tree = NeuralTreeAnalyzer()

# Global state for live updates
market_state = {
    'price': 75.0,
    'volume': 2500000,
    'rsi': 50,
    'ema_ratio': 1.0,
    'timestamp': datetime.now().isoformat(),
    'nodes': [],
    'connections': [],
    'data_source': 'unknown',
}

streaming_clients = set()
update_thread = None
live_updater = None

# ==================== WebSocket Events ====================

@socketio.on('connect')
def handle_connect():
    print(f'🔗 Client connected: {request.sid}')
    streaming_clients.add(request.sid)
    emit('response', {'data': 'Connected to Neural Tree Server', 'status': 'ready'})

@socketio.on('disconnect')
def handle_disconnect():
    print(f'🔌 Client disconnected: {request.sid}')
    streaming_clients.discard(request.sid)

@socketio.on('subscribe_market')
def handle_subscribe(data):
    market = data.get('market', 'USD/OIL')
    join_room(market)
    emit('subscribed', {'market': market, 'timestamp': datetime.now().isoformat()})
    print(f'📊 Client {request.sid} subscribed to {market}')

@socketio.on('join')
def handle_join(data):
    market = (data or {}).get('room') or (data or {}).get('market') or 'USD/OIL'
    join_room(market)
    emit('subscribed', {'market': market, 'timestamp': datetime.now().isoformat()})
    print(f'📊 Client {request.sid} joined {market}')

@socketio.on('leave')
def handle_leave(data):
    market = (data or {}).get('room') or (data or {}).get('market') or 'USD/OIL'
    leave_room(market)
    print(f'📊 Client {request.sid} left {market}')


# ==================== Live Market Update Functions ====================

def simulate_market_movement():
    """Deprecated name kept for compatibility; delegates to LiveMarketUpdater."""
    start_market_updates()


def start_market_updates():
    """Start background live (Binance+Yahoo) market broadcaster with sim fallback."""
    global live_updater, update_thread
    if live_updater is None:
        live_updater = LiveMarketUpdater(
            socketio=socketio,
            market_fetcher=market_fetcher,
            indicators=indicators,
            neural_tree=neural_tree,
            market_state=market_state,
            streaming_clients=streaming_clients,
            poll_seconds=5.0,
            room='USD/OIL',
        )
    live_updater.start()
    update_thread = live_updater._thread
    print("🔄 Market update thread started")

# ==================== REST API Endpoints ====================

@app.route('/api/health', methods=['GET'])
def health():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'timestamp': datetime.now().isoformat(),
        'version': '1.1.0',
        'market_data_source': market_state.get('data_source', 'unknown'),
        'market_price': market_state.get('price'),
    }), 200

def _empty_market_payload(market, reason):
    """Honest empty payload. Never invents WTI, DXY, or crypto bars."""
    return {
        'market': market,
        'source': 'empty',
        'data_source': 'empty',
        'feed': 'DELAYED' if market in ('USD/OIL', 'USD/INDEX') else 'LIVE',
        'error': reason,
        'timestamp': datetime.now().isoformat(),
        'current_price': None,
        'high': None,
        'low': None,
        'volume': None,
        'indicators': {},
        'historical': {'dates': [], 'prices': [], 'rsi': [], 'ema_9': [], 'ema_21': [], 'volume': []},
    }


def _market_payload_from_df(df, source='live', market='USD/OIL'):
    df = df.copy()
    df['RSI'] = indicators.calculate_rsi(df['Close'])
    df['EMA_9'] = indicators.calculate_ema(df['Close'], 9)
    df['EMA_21'] = indicators.calculate_ema(df['Close'], 21)
    df['Volume_SMA'] = df['Volume'].rolling(window=20).mean()
    latest = df.iloc[-1]
    if source in ('synthetic', 'simulated'):
        data_source = 'simulated'
    elif source in ('delayed', 'yahoo'):
        data_source = 'delayed'
    elif source == 'live':
        data_source = 'live'
    else:
        data_source = source or 'empty'
    return {
        'market': market,
        'source': data_source,
        'data_source': data_source,
        'feed': 'DELAYED' if data_source == 'delayed' else 'LIVE' if data_source == 'live' else data_source.upper(),
        'timestamp': df.index[-1].isoformat() if hasattr(df.index[-1], 'isoformat') else str(df.index[-1]),
        'current_price': float(latest['Close']),
        'high': float(latest['High']),
        'low': float(latest['Low']),
        'volume': float(latest['Volume']),
        'indicators': {
            'rsi': float(latest['RSI']) if not np.isnan(latest['RSI']) else None,
            'ema_9': float(latest['EMA_9']) if not np.isnan(latest['EMA_9']) else None,
            'ema_21': float(latest['EMA_21']) if not np.isnan(latest['EMA_21']) else None,
            'volume_flow': float(latest['Volume_SMA']) if not np.isnan(latest['Volume_SMA']) else None,
        },
        'historical': {
            'dates': df.index.strftime('%Y-%m-%d').tolist()[-60:],
            'prices': [float(x) for x in df['Close'].tail(60).tolist()],
            'rsi': [None if np.isnan(x) else float(x) for x in df['RSI'].tail(60).tolist()],
            'ema_9': [None if np.isnan(x) else float(x) for x in df['EMA_9'].tail(60).tolist()],
            'ema_21': [None if np.isnan(x) else float(x) for x in df['EMA_21'].tail(60).tolist()],
            'volume': [float(x) for x in df['Volume'].tail(60).tolist()],
        },
    }


_news_cache = {'ts': 0, 'items': []}
NEWS_FEEDS = [
    ('Cointelegraph', 'https://cointelegraph.com/rss'),
    ('Decrypt', 'https://decrypt.co/feed'),
    ('CoinDesk', 'https://www.coindesk.com/arc/outboundfeeds/rss/?outputType=xml'),
    ('BBC Business', 'https://feeds.bbci.co.uk/news/business/rss.xml'),
    ('CNBC', 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664'),
]


def _safe_panel_error(exc):
    app.logger.error('Error en %s', request.path, exc_info=(type(exc), exc, exc.__traceback__))
    return section_error(exc)


GENERIC_ERROR = 'No se pudo completar la solicitud.'


def _log_internal_error(exc):
    """Log the real exception server-side; clients only get a generic message."""
    app.logger.error('Error en %s', request.path, exc_info=(type(exc), exc, exc.__traceback__))
    return GENERIC_ERROR


refresh_limiter = RefreshLimiter(limit=20, window=60)
assistant_limiter = RefreshLimiter(limit=60, window=60)
# VectorBT backtests are CPU-heavy: stricter per-IP limit than the general API.
vbt_limiter = RefreshLimiter(limit=30, window=60)
# General per-IP limit for every /api request (all methods). Generous enough for
# the desk UI, which polls a few endpoints every 30-60 s.
api_limiter = RefreshLimiter(limit=300, window=60)

_CONTEXT_PATHS = {
    '/api/macro/panel', '/api/derivatives/panel', '/api/equities/panel',
    '/api/cot/panel', '/api/quant/context', '/api/news/openbb',
    '/api/equity-options/panel', '/api/assistant/command', '/api/market/candles',
}


@app.errorhandler(InvalidPanelInput)
def _invalid_panel_input(exc):
    return jsonify({'ok': False, 'orders': False, 'error': str(exc), 'text': str(exc)}), 400


@app.errorhandler(UpstreamBusy)
def _upstream_busy(exc):
    response = jsonify({'ok': False, 'error': 'Servicio ocupado. Intenta de nuevo en unos segundos.', 'data_source': 'empty'})
    response.headers['Retry-After'] = str(exc.retry_after)
    return response, 503


@app.errorhandler(RefreshThrottled)
def _refresh_throttled(exc):
    response = jsonify({'ok': False, 'orders': False, 'error': str(exc), 'text': str(exc)})
    response.headers['Retry-After'] = str(exc.retry_after)
    return response, 429


@app.before_request
def _validate_context_request():
    # Flask serves HEAD with the GET handlers, so every method except the CORS
    # preflight goes through the same checks.
    if request.method == 'OPTIONS':
        return None
    if request.path.startswith('/api/'):
        api_limiter.check(request.remote_addr or 'unknown')
    if request.path not in _CONTEXT_PATHS:
        return None
    for name in ('symbol', 'refresh', 'q'):
        if len(request.args.getlist(name)) > 1:
            raise InvalidPanelInput(f'Parámetro repetido: {name}.')
    if 'symbol' in request.args:
        default = None if request.path == '/api/market/candles' else 'SPY'
        normalize_symbol(request.args['symbol'], default=default)
    refresh = str(request.args.get('refresh') or '').lower()
    if refresh not in ('', '0', '1', 'true', 'false', 'yes', 'no'):
        raise InvalidPanelInput('Parámetro refresh inválido.')
    # Use the socket peer; X-Forwarded-For is not trusted.
    client = request.remote_addr or 'unknown'
    if request.path == '/api/assistant/command':
        sanitize_command(request.args.get('q') or '')
        assistant_limiter.check(client)
    elif refresh in ('1', 'true', 'yes'):
        refresh_limiter.check(client)
    return None


@app.route('/api/macro/panel', methods=['GET'])
def macro_panel():
    """Yield curve, CPI and Fed calendar from local OpenBB. Cached. Never LIVE."""
    force = str(request.args.get('refresh') or '').lower() in ('1', 'true', 'yes')
    try:
        return jsonify(build_macro_panel(force=force)), 200
    except RefreshThrottled as exc:
        return _refresh_throttled(exc)
    except Exception as exc:  # noqa: BLE001
        detail = _safe_panel_error(exc)
        return jsonify({
            'status': 'empty',
            'badge': 'CONTEXT',
            'feed': 'DELAYED',
            'source': 'openbb',
            'error': 'No se pudo armar el panel macro.',
            'detail': detail,
            'yield_curve': {'points': []},
            'cpi': {'series': []},
            'calendar': [],
            'errors': {'panel': 'No se pudo armar el panel macro.'},
        }), 200


@app.route('/api/derivatives/panel', methods=['GET'])
def derivatives_panel():
    """Deribit funding, DVOL and option open interest. Cached. Context only."""
    force = str(request.args.get('refresh') or '').lower() in ('1', 'true', 'yes')
    try:
        return jsonify(build_derivatives_panel(force=force)), 200
    except RefreshThrottled as exc:
        return _refresh_throttled(exc)
    except Exception as exc:  # noqa: BLE001
        detail = _safe_panel_error(exc)
        return jsonify({
            'status': 'empty',
            'badge': 'CONTEXT',
            'feed': 'CONTEXT',
            'source': 'openbb',
            'provider': 'deribit',
            'error': 'No se pudo armar el panel de derivados.',
            'detail': detail,
            'assets': [],
            'errors': {'panel': 'No se pudo armar el panel de derivados.'},
        }), 200


def _force_refresh():
    return str(request.args.get('refresh') or '').lower() in ('1', 'true', 'yes')


@app.route('/api/equities/panel', methods=['GET'])
def equities_panel():
    """Delayed Nasdaq quotes, ETF holdings and SEC financials. Never LIVE."""
    symbol = normalize_symbol(request.args.get('symbol', 'SPY'))
    try:
        return jsonify(build_equities_panel(symbol=symbol, force=_force_refresh())), 200
    except RefreshThrottled as exc:
        return _refresh_throttled(exc)
    except Exception as exc:  # noqa: BLE001
        detail = _safe_panel_error(exc)
        return jsonify({
            'status': 'empty',
            'badge': 'DELAYED',
            'feed': 'DELAYED',
            'source': 'openbb',
            'error': 'No se pudo armar el panel de equities.',
            'detail': detail,
            'quotes': [],
            'holdings': [],
            'financials': [],
        }), 200


@app.route('/api/cot/panel', methods=['GET'])
def cot_panel():
    """Weekly CFTC positioning and EIA oil context. EIA needs a key."""
    try:
        return jsonify(build_cot_panel(force=_force_refresh())), 200
    except RefreshThrottled as exc:
        return _refresh_throttled(exc)
    except Exception as exc:  # noqa: BLE001
        detail = _safe_panel_error(exc)
        return jsonify({
            'status': 'empty',
            'badge': 'CONTEXT',
            'feed': 'DELAYED',
            'source': 'openbb',
            'error': 'No se pudo armar el panel COT.',
            'detail': detail,
            'markets': [],
            'eia': {'status': 'empty'},
        }), 200


@app.route('/api/quant/context', methods=['GET'])
def quant_context():
    """Descriptive Sortino, beta, factors, cointegration, GARCH and ECB FX."""
    symbol = normalize_symbol(request.args.get('symbol', 'SPY'))
    try:
        return jsonify(build_quant_panel(symbol=symbol, fetcher=market_fetcher, force=_force_refresh())), 200
    except RefreshThrottled as exc:
        return _refresh_throttled(exc)
    except Exception as exc:  # noqa: BLE001
        detail = _safe_panel_error(exc)
        return jsonify({
            'status': 'empty',
            'badge': 'CONTEXT',
            'error': 'No se pudieron calcular las métricas.',
            'detail': detail,
            'metrics': {},
            'fx': [],
        }), 200


@app.route('/api/news/openbb', methods=['GET'])
def openbb_news():
    """OpenBB RSS plus the daily SF Fed news sentiment index."""
    try:
        return jsonify(build_news_panel(force=_force_refresh())), 200
    except RefreshThrottled as exc:
        return _refresh_throttled(exc)
    except Exception as exc:  # noqa: BLE001
        detail = _safe_panel_error(exc)
        return jsonify({
            'status': 'empty',
            'badge': 'CONTEXT',
            'error': 'No se pudo leer el RSS de OpenBB.',
            'detail': detail,
            'headlines': [],
            'sentiment': {'latest': None, 'series': []},
        }), 200


@app.route('/api/equity-options/panel', methods=['GET'])
def equity_options_panel():
    """Delayed Nasdaq equity option chain. Analysis and paper only."""
    symbol = normalize_symbol(request.args.get('symbol', 'SPY'))
    try:
        return jsonify(build_equity_options_panel(symbol=symbol, force=_force_refresh())), 200
    except RefreshThrottled as exc:
        return _refresh_throttled(exc)
    except Exception as exc:  # noqa: BLE001
        detail = _safe_panel_error(exc)
        return jsonify({
            'status': 'empty',
            'badge': 'DELAYED',
            'error': 'No se pudo armar la cadena de opciones.',
            'detail': detail,
            'chain': {'strikes': []},
        }), 200


@app.route('/api/assistant/command', methods=['GET'])
def assistant_command():
    """Read-only Bloomberg-style command. Never places an order."""
    try:
        return jsonify(answer_command(request.args.get('q') or '', fetcher=market_fetcher)), 200
    except RefreshThrottled as exc:
        return _refresh_throttled(exc)
    except Exception as exc:  # noqa: BLE001
        detail = _safe_panel_error(exc)
        return jsonify({
            'ok': False,
            'orders': False,
            'text': 'El asistente no pudo leer el desk.',
            'detail': detail,
        }), 200


@app.route('/api/news', methods=['GET'])
def get_news():
    """Market news proxy: parses RSS feeds server-side (no CORS issues),
    extracts real cover images from media:content. Cached 5 minutes."""
    import urllib.request
    import xml.etree.ElementTree as ET
    from email.utils import parsedate_to_datetime

    now = time.time()
    if _news_cache['items'] and now - _news_cache['ts'] < 300:
        return jsonify({'source': 'rss', 'cached': True, 'articles': _news_cache['items']}), 200

    ns = {'media': 'http://search.yahoo.com/mrss/'}
    articles = []
    import requests as _req
    for source_name, url in NEWS_FEEDS:
        try:
            resp = _req.get(
                url,
                headers={'User-Agent': 'Mozilla/5.0 (NeuralTree Terminal)'},
                timeout=10,
                allow_redirects=True,
            )
            resp.raise_for_status()
            root = ET.fromstring(resp.content)
            for item in root.iter('item'):
                title = item.findtext('title', '')
                link = item.findtext('link', '')
                desc = item.findtext('description', '') or ''
                pub = item.findtext('pubDate', '')
                image = None
                media_el = item.find('media:content', ns) or item.find('media:thumbnail', ns)
                if media_el is not None:
                    image = media_el.get('url')
                if not image:
                    enclosure = item.find('enclosure')
                    if enclosure is not None and 'image' in (enclosure.get('type') or ''):
                        image = enclosure.get('url')
                try:
                    published = int(parsedate_to_datetime(pub).timestamp())
                except Exception:
                    published = int(now)
                # Strip HTML tags from description
                import re as _re
                body = _re.sub(r'<[^>]+>', '', desc).strip()
                articles.append({
                    'id': link or title,
                    'title': title,
                    'body': body[:280],
                    'url': link,
                    'image': image,
                    'source': source_name,
                    'published': published,
                })
        except Exception as e:
            print(f"⚠️ News feed {source_name} failed: {e}")

    articles.sort(key=lambda a: a['published'], reverse=True)
    articles = articles[:30]
    if articles:
        _news_cache['ts'] = now
        _news_cache['items'] = articles
    return jsonify({'source': 'rss', 'cached': False, 'articles': articles}), 200


@app.route('/api/market/usd-oil', methods=['GET'])
def get_usd_oil_data():
    """Get USD/OIL market data with technical indicators"""
    try:
        period = normalize_period(request.args.get('period'), default='1y')

        df = market_fetcher.fetch_historical_data('CL=F', period)
        if df is None or df.empty:
            print('⚠️ Yahoo WTI unavailable — empty delayed payload, no synthetic series')
            return jsonify(_empty_market_payload('USD/OIL', 'Yahoo WTI delayed no disponible')), 200

        return jsonify(_market_payload_from_df(df, source='delayed', market='USD/OIL')), 200

    except (InvalidPanelInput, RefreshThrottled, UpstreamBusy):
        raise
    except Exception as e:
        print(f"Error fetching USD/OIL data: {str(e)}")
        return jsonify({'error': _log_internal_error(e)}), 500


@app.route('/api/market/usd-index', methods=['GET'])
def get_usd_index_data():
    """USD index (DX-Y.NYB) via Yahoo Finance."""
    try:
        period = normalize_period(request.args.get('period'), default='1y')
        df = market_fetcher.fetch_historical_data('DX-Y.NYB', period)
        if df is None or df.empty:
            print('⚠️ Yahoo DXY unavailable — empty delayed payload, no synthetic series')
            return jsonify(_empty_market_payload('USD/INDEX', 'Yahoo DXY delayed no disponible')), 200
        return jsonify(_market_payload_from_df(df, source='delayed', market='USD/INDEX')), 200
    except (InvalidPanelInput, RefreshThrottled, UpstreamBusy):
        raise
    except Exception as e:
        print(f"Error fetching USD/INDEX: {e}")
        return jsonify({'error': _log_internal_error(e)}), 500


@app.route('/api/market/crypto/<symbol>', methods=['GET'])
def get_crypto_market(symbol):
    """Crypto OHLCV from Binance public REST (no API key)."""
    symbol = normalize_symbol(symbol, default=None)
    interval = normalize_interval(request.args.get('interval'), default='1h')
    limit = normalize_int(request.args.get('limit'), 120, 1, 1000, 'limit')
    try:
        df = market_fetcher.fetch_binance_klines(symbol, interval=interval, limit=limit)
        source = 'live'
        if df is None or df.empty:
            return jsonify({
                'market': symbol.upper(),
                'source': 'empty',
                'data_source': 'empty',
                'error': 'Binance unavailable',
                'timestamp': datetime.now().isoformat(),
            }), 503
        payload = _market_payload_from_df(df, source=source, market=symbol.upper())
        ticker = market_fetcher.fetch_binance_ticker(symbol)
        if ticker:
            payload['current_price'] = ticker['price']
            payload['high'] = ticker['high']
            payload['low'] = ticker['low']
            payload['volume'] = ticker['volume']
            payload['change_pct'] = ticker.get('change_pct')
        return jsonify(payload), 200
    except (InvalidPanelInput, RefreshThrottled, UpstreamBusy):
        raise
    except Exception as e:
        print(f"Error fetching crypto {symbol}: {e}")
        return jsonify({'error': _log_internal_error(e)}), 500



@app.route('/api/market/candles', methods=['GET'])
def get_market_candles():
    """Binance LIVE candles for desk crypto; Yahoo DELAYED candles for equities and ETFs."""
    if not str(request.args.get('symbol') or '').strip():
        return jsonify({'error': 'symbol requerido', 'candles': [], 'feed': 'DELAYED', 'data_source': 'empty'}), 400
    symbol = normalize_symbol(request.args.get('symbol'), default=None)
    interval = str(request.args.get('interval') or '1d').strip().lower()
    try:
        limit = int(request.args.get('limit') or 120)
    except (TypeError, ValueError):
        limit = 120
    limit = max(1, min(limit, 800))
    if not symbol:
        return jsonify({'error': 'symbol requerido', 'candles': [], 'feed': 'DELAYED', 'data_source': 'empty'}), 400
    try:
        payload = market_fetcher.fetch_chart_candles(symbol, interval=interval, limit=limit)
        payload['timestamp'] = datetime.now().isoformat()
        return jsonify(payload), 200
    except (InvalidPanelInput, RefreshThrottled, UpstreamBusy):
        raise
    except Exception as e:
        return jsonify({
            'error': _safe_panel_error(e),
            'symbol': symbol,
            'candles': [],
            'feed': 'DELAYED',
            'data_source': 'error',
        }), 500


@app.route('/api/market/quotes', methods=['GET'])
def get_market_quotes():
    """Batch delayed Yahoo quotes for equities/ETFs (watchlist). Free, no key."""
    try:
        symbols = normalize_symbol_list(request.args.get('symbols'))
        limit = normalize_int(request.args.get('limit'), 64, 1, 80, 'limit')
        if not symbols:
            return jsonify({'quotes': {}, 'data_source': 'empty', 'count': 0}), 200
        payload = market_fetcher.fetch_yahoo_quotes_batch(symbols, limit=limit)
        payload['timestamp'] = datetime.now().isoformat()
        return jsonify(payload), 200
    except (InvalidPanelInput, RefreshThrottled, UpstreamBusy):
        raise
    except Exception as e:
        return jsonify({'error': _log_internal_error(e), 'quotes': {}, 'data_source': 'error'}), 500

@app.route('/api/market/live', methods=['GET'])
def get_live_bundle():
    """Snapshot of oil/DXY (Yahoo) + crypto (Binance) with data_source flag."""
    try:
        bundle = market_fetcher.fetch_live_bundle()
        bundle['websocket'] = {
            'price': market_state.get('price'),
            'volume': market_state.get('volume'),
            'rsi': market_state.get('rsi'),
            'data_source': market_state.get('data_source'),
            'timestamp': market_state.get('timestamp'),
        }
        return jsonify(bundle), 200
    except (InvalidPanelInput, RefreshThrottled, UpstreamBusy):
        raise
    except Exception as e:
        return jsonify({'error': _log_internal_error(e), 'data_source': 'empty'}), 500


@app.route('/api/market/predictions', methods=['GET'])
def get_predictions():
    """Experimental research stub — not a live forecast endpoint."""
    try:
        market = request.args.get('market', '')
        return jsonify({
            'market': market,
            'source': 'unavailable',
            'predictions': [],
            'reason': (
                'El LSTM de petróleo es un modelo experimental de investigación y no está '
                'conectado a este desk. El Forecast del front usa velas LIVE + indicadores '
                'del símbolo activo — sin claim de predicción.'
            ),
            'generated_at': datetime.now().isoformat(),
        }), 200

    except (InvalidPanelInput, RefreshThrottled, UpstreamBusy):
        raise
    except Exception as e:
        print(f"Error generating predictions: {str(e)}")
        return jsonify({'error': _log_internal_error(e)}), 500

@app.route('/api/indicators/rsi', methods=['POST'])
def calculate_rsi():
    """Calculate RSI for given price data"""
    try:
        data = request.get_json()
        prices = data.get('prices', [])
        period = data.get('period', 14)
        
        if not prices or len(prices) < period:
            return jsonify({'error': 'Insufficient data'}), 400
        
        rsi_values = indicators.calculate_rsi(np.array(prices), period)
        
        return jsonify({
            'rsi': rsi_values.tolist(),
            'last_rsi': float(rsi_values[-1]) if not np.isnan(rsi_values[-1]) else None,
            'overbought': float(rsi_values[-1]) > 70,
            'oversold': float(rsi_values[-1]) < 30
        }), 200
    
    except (InvalidPanelInput, RefreshThrottled, UpstreamBusy):
        raise
    except Exception as e:
        return jsonify({'error': _log_internal_error(e)}), 500

@app.route('/api/indicators/ema', methods=['POST'])
def calculate_ema():
    """Calculate EMA for given price data"""
    try:
        data = request.get_json()
        prices = data.get('prices', [])
        period = data.get('period', 12)
        
        if not prices or len(prices) < period:
            return jsonify({'error': 'Insufficient data'}), 400
        
        ema_values = indicators.calculate_ema(np.array(prices), period)
        
        return jsonify({
            'ema': ema_values.tolist(),
            'last_ema': float(ema_values[-1])
        }), 200
    
    except (InvalidPanelInput, RefreshThrottled, UpstreamBusy):
        raise
    except Exception as e:
        return jsonify({'error': _log_internal_error(e)}), 500

@app.route('/api/tree/nodes', methods=['GET'])
def get_neural_tree_nodes():
    """Get neural tree nodes representing market assets and correlations"""
    try:
        market = request.args.get('market', 'USD/OIL')
        
        nodes = neural_tree.generate_nodes()
        
        return jsonify({
            'market': market,
            'nodes': nodes,
            'timestamp': datetime.now().isoformat()
        }), 200
    
    except (InvalidPanelInput, RefreshThrottled, UpstreamBusy):
        raise
    except Exception as e:
        return jsonify({'error': _log_internal_error(e)}), 500

@app.route('/api/tree/connections', methods=['GET'])
def get_neural_tree_connections():
    """Get correlation connections between nodes"""
    try:
        connections = neural_tree.generate_connections()
        
        return jsonify({
            'connections': connections,
            'timestamp': datetime.now().isoformat()
        }), 200
    
    except (InvalidPanelInput, RefreshThrottled, UpstreamBusy):
        raise
    except Exception as e:
        return jsonify({'error': _log_internal_error(e)}), 500

# ==================== Error Handlers ====================

@app.errorhandler(404)
def not_found(error):
    return jsonify({'error': 'Endpoint not found'}), 404

@app.errorhandler(500)
def internal_error(error):
    return jsonify({'error': 'Internal server error'}), 500

# ==================== Advanced Analytics Endpoints ====================

@app.route('/api/analysis/fundamental', methods=['GET'])
def get_fundamental_analysis():
    """Fundamentals are NOT available from free public feeds used here."""
    market = request.args.get('market', 'USD/OIL')
    return jsonify({
        'market': market,
        'available': False,
        'data_source': 'unavailable',
        'validated': False,
        'message': (
            'No ofrecemos fundamentales inventados. '
            'Este desk usa tape tecnico gratuito (Binance/Yahoo), no filings ni consensus de analistas.'
        ),
        'timestamp': datetime.now().isoformat(),
    }), 200


@app.route('/api/analysis/advanced', methods=['POST'])
def get_advanced_analysis():
    """Technical analysis from provided closes (or live bundle if omitted)."""
    try:
        data = request.get_json(silent=True) or {}
        prices = data.get('prices') or []
        market = data.get('market', 'USD/OIL')
        volumes = data.get('volumes')
        asset = {}

        if (not prices or len(prices) < 30) and not data.get('prices'):
            # Pull live closes for a known key
            bundle = market_fetcher.fetch_live_bundle()
            key = market.replace('/', '').upper()
            mapping = {
                'USDOIL': 'WTI', 'CL=F': 'WTI', 'WTI': 'WTI',
                'USDINDEX': 'DXY', 'DXY': 'DXY', 'DX-Y.NYB': 'DXY',
                'BTC': 'BTC', 'BTCUSD': 'BTC', 'ETH': 'ETH', 'ETHUSD': 'ETH',
                'DYDX': 'DYDX', 'SOL': 'SOL', 'SOLUSD': 'SOL',
            }
            assets = bundle.get('assets') or {}
            asset_key = mapping.get(key) or (key if key in assets else None)
            asset = assets.get(asset_key) or {} if asset_key else {}
            prices = asset.get('closes') or []
            volumes = asset.get('volumes')
            if asset_key:
                market = asset_key
            if (not prices or len(prices) < 20) and market_fetcher.resolve_binance_symbol(key):
                df = market_fetcher.fetch_binance_klines(key, interval='1h', limit=120)
                if df is not None and not df.empty:
                    prices = [float(x) for x in df['Close'].tolist()]
                    volumes = [float(x) for x in df['Volume'].tolist()]
                    asset = {'source': 'binance'}
                    market = key
            elif not prices or len(prices) < 20:
                yahoo_key = {'WTI': 'CL=F', 'BRENT': 'BZ=F', 'DXY': 'DX-Y.NYB'}.get(key, key)
                df = market_fetcher.fetch_historical_data(yahoo_key, period='6mo', interval='1d')
                if df is not None and not df.empty:
                    prices = [float(x) for x in df['Close'].tolist()]
                    volumes = [float(x) for x in df['Volume'].tolist()] if 'Volume' in df.columns else None
                    asset = {'source': 'yahoo'}
                    market = key

        if not prices or len(prices) < 20:
            return jsonify({
                'error': 'Insufficient live data for analysis',
                'data_source': 'empty',
                'validated': False,
            }), 400

        if data.get('prices'):
            asset_source = data.get('data_source') or 'client'
        else:
            asset_source = 'live' if (asset.get('source') == 'binance') else 'delayed'
        sig = build_asset_signal(market, prices, volumes, indicators, data_source=asset_source)
        return jsonify({
            'market': market,
            'timestamp': datetime.now().isoformat(),
            'data_source': sig.get('data_source', asset_source),
            'validated': False,
            'action': sig['action'],
            'recommendation': sig['signal'],
            'explanation': sig.get('explanation'),
            'reasons': sig.get('reasons'),
            'indicators': {
                **(sig.get('indicators') or {}),
                'trend': 'BULLISH' if sig['action'] == 'COMPRA' else 'BEARISH' if sig['action'] == 'VENTA' else 'NEUTRAL',
                'signal_strength': 'STRONG' if abs(sig.get('score') or 0) >= 4 else 'MODERATE' if abs(sig.get('score') or 0) >= 2 else 'WEAK',
            },
            'note': sig.get('note'),
        }), 200
    except (InvalidPanelInput, RefreshThrottled, UpstreamBusy):
        raise
    except Exception as e:
        return jsonify({'error': _log_internal_error(e)}), 500


@app.route('/api/analysis/correlation', methods=['GET', 'POST'])
def get_correlation_analysis():
    """Pearson correlation of recent closes across live assets."""
    try:
        data = request.get_json(silent=True) or {}
        requested = data.get('markets') or request.args.getlist('markets') or None
        bundle = market_fetcher.fetch_live_bundle()
        assets = bundle.get('assets') or {}
        keys = list(requested) if requested else [k for k, v in assets.items() if len(v.get('closes') or []) >= 10]
        keys = [k for k in keys if k in assets and len(assets[k].get('closes') or []) >= 10]
        if len(keys) < 2:
            return jsonify({
                'correlations': {},
                'symbols': keys,
                'data_source': bundle.get('data_source', 'empty'),
                'validated': False,
                'message': 'Necesitamos al menos 2 series con historial para correlacion real.',
                'timestamp': datetime.now().isoformat(),
            }), 200

        matrix = {}
        for a in keys:
            matrix[a] = {}
            for b in keys:
                if a == b:
                    matrix[a][b] = 1.0
                else:
                    matrix[a][b] = pearson_correlation(assets[a]['closes'], assets[b]['closes'])

        return jsonify({
            'correlations': matrix,
            'symbols': keys,
            'method': 'pearson_closes',
            'data_source': bundle.get('data_source', 'mixed'),
            'validated': False,
            'note': 'Correlacion de cierres recientes (no garantiza co-movimiento futuro).',
            'timestamp': datetime.now().isoformat(),
        }), 200
    except (InvalidPanelInput, RefreshThrottled, UpstreamBusy):
        raise
    except Exception as e:
        return jsonify({'error': _log_internal_error(e)}), 500


@app.route('/api/analysis/signals', methods=['GET'])
def get_trading_signals():
    """COMPRA/VENTA/ESPERAR from live RSI/MACD/Bollinger/EMA with Spanish reasons."""
    try:
        bundle = market_fetcher.fetch_live_bundle()
        payload = build_signals_bundle(bundle.get('assets') or {}, indicators)
        # Also expose a friendly map with signal/confidence omitted as fake precision
        friendly = {}
        for sym, sig in (payload.get('signals') or {}).items():
            friendly[sym] = {
                'signal': sig['signal'],
                'action': sig['action'],
                'score': sig['score'],
                'reasons': sig['reasons'],
                'explanation': sig.get('explanation'),
                'target': sig.get('target'),
                'stopLoss': sig.get('stopLoss'),
                'price': sig.get('price'),
                'indicators': sig.get('indicators'),
                'validated': False,
            }
        return jsonify({
            'timestamp': payload['timestamp'],
            'data_source': payload['data_source'],
            'validated': False,
            'note': payload.get('note'),
            'signals': friendly,
        }), 200
    except (InvalidPanelInput, RefreshThrottled, UpstreamBusy):
        raise
    except Exception as e:
        return jsonify({'error': _log_internal_error(e), 'data_source': 'empty'}), 500


@app.route('/api/performance/summary', methods=['GET'])
def get_performance_summary():
    """Paper performance is client-side (localStorage). Do not invent broker stats."""
    return jsonify({
        'available': False,
        'data_source': 'client_paper',
        'validated': False,
        'message': (
            'El P&L de paper trading vive en el navegador (localStorage qnv_paper_v1). '
            'Este endpoint ya no inventa win-rate ni Sharpe. Abre el panel Simulacion en el desk.'
        ),
        'totalValue': None,
        'totalGain': None,
        'gainPercent': None,
        'winRate': None,
        'sharpeRatio': None,
        'note': 'Sin cifras de precision validadas.',
        'timestamp': datetime.now().isoformat(),
    }), 200



@app.route('/api/analysis/backtest', methods=['GET'])
def get_signal_backtest():
    """Honest walk-forward of signal rules on live historical closes."""
    try:
        symbol = normalize_symbol(request.args.get('symbol'), default='BTC')
        horizon = normalize_int(request.args.get('horizon'), 1, 1, 5, 'horizon')
        bundle = market_fetcher.fetch_live_bundle()
        assets = bundle.get('assets') or {}
        # map aliases
        key = symbol
        aliases = {
            'BTCUSD': 'BTC', 'ETHUSD': 'ETH', 'SOLUSD': 'SOL',
            'CL=F': 'WTI', 'USDOIL': 'WTI', 'DXY': 'DXY',
        }
        key = aliases.get(symbol, symbol)
        asset = assets.get(key)
        closes = (asset or {}).get('closes') or []
        source = 'live'
        periods_override = None
        if len(closes) < 40:
            # try longer yahoo/binance pull
            if key in ('WTI', 'BRENT', 'DXY'):
                ticker = {'WTI': 'CL=F', 'BRENT': 'BZ=F', 'DXY': 'DX-Y.NYB'}[key]
                df = market_fetcher.fetch_historical_data(ticker, period='6mo')
                if df is not None and not df.empty:
                    closes = [float(x) for x in df['Close'].tolist()]
                    source = 'delayed'
                    periods_override = 252
            elif market_fetcher.resolve_binance_symbol(key) or market_fetcher.resolve_binance_symbol(symbol):
                df = market_fetcher.fetch_binance_klines(key, interval='1h', limit=500)
                if df is not None and not df.empty:
                    closes = [float(x) for x in df['Close'].tolist()]
            else:
                df = market_fetcher.fetch_historical_data(symbol, period='2y', interval='1d')
                if df is not None and not df.empty:
                    closes = [float(x) for x in df['Close'].tolist()]
                    source = 'delayed'
                    periods_override = 252
        cost_bps = float(request.args.get('cost_bps') or 10)
        slippage_bps = float(request.args.get('slippage_bps') or 5)
        risk_free_rate = float(request.args.get('risk_free_rate') or 0.04)
        periods_per_year = float(periods_override or request.args.get('periods_per_year') or 8760)
        result = walk_forward(
            closes,
            indicators,
            horizon=max(1, min(horizon, 5)),
            cost_bps=max(0.0, cost_bps),
            slippage_bps=max(0.0, slippage_bps),
            risk_free_rate=risk_free_rate,
            periods_per_year=max(1.0, periods_per_year),
        )
        result['symbol'] = key
        result['data_source'] = source if closes else 'empty'
        if source == 'delayed':
            result['feed'] = 'DELAYED'
            result['note'] = (result.get('note') or '') + ' Serie Yahoo delayed, no el tape LIVE de Binance.'
        result['timestamp'] = datetime.now().isoformat()
        return jsonify(result), 200
    except (InvalidPanelInput, RefreshThrottled, UpstreamBusy):
        raise
    except Exception as e:
        return jsonify({'error': _log_internal_error(e), 'validated': False}), 500



@app.errorhandler(vbt_backtest.ComputeBusy)
def _vbt_busy(exc):
    response = jsonify({'ok': False, 'error': 'Hay otro backtest en curso. Intenta de nuevo en unos segundos.'})
    response.headers['Retry-After'] = str(exc.retry_after)
    return response, 503


_VBT_PERIOD_BARS = {'6mo': 183, '1y': 366, '2y': 731, '5y': 1000}


def _vbt_load_closes(symbol, period, interval):
    """Closed-bar closes for the VectorBT panel. Binance crypto is LIVE; everything else Yahoo DELAYED."""
    pair = market_fetcher.resolve_binance_symbol(symbol)
    if pair:
        limit = _VBT_PERIOD_BARS[period] * (24 if interval == '1h' else 1)
        df = market_fetcher.fetch_binance_klines(pair, interval=interval, limit=min(limit + 1, 1000))
        return vbt_backtest.closed_bars(df), 'binance', 'LIVE', True
    df = market_fetcher.fetch_historical_data(symbol, period=period, interval=interval)
    return vbt_backtest.closed_bars(df), 'yahoo', 'DELAYED', False


@app.route('/api/analysis/vbt-backtest', methods=['GET'])
def get_vbt_backtest():
    """VectorBT strategy backtest with a train/test split. Paper research only."""
    try:
        params = vbt_backtest.parse_params(vbt_backtest.collect_query(request.args))
        vbt_limiter.check(request.remote_addr or 'unknown')
        close, source, feed, crypto = _vbt_load_closes(params['symbol'], params['period'], params['interval'])
        with vbt_backtest.compute_slot():
            result = vbt_backtest.run_vbt_backtest(close, params, crypto=crypto)
        result.update({
            'ok': True,
            'symbol': params['symbol'],
            'strategy': params['strategy'],
            'period': params['period'],
            'interval': params['interval'],
            'fees_pct': params['fees'],
            'data_source': source if len(close) else 'empty',
            'feed': feed,
            'bars_closed': int(len(close)),
            'timestamp': datetime.now().isoformat(),
        })
        return jsonify(result), 200
    except (InvalidPanelInput, RefreshThrottled, UpstreamBusy, vbt_backtest.ComputeBusy):
        raise
    except Exception as e:
        return jsonify({'ok': False, 'error': _log_internal_error(e), 'available': False}), 500

# ==================== Main ====================

def _flask_bind_host():
    return resolve_bind_host(os.environ.get('FLASK_HOST'))


def run_dev_server():
    host = _flask_bind_host()
    port = int(os.environ.get('PORT', '5001'))
    print("🚀 QuantBoard desk backend starting...")
    print("💡 Market feeds: Binance LIVE crypto + Yahoo DELAYED WTI/Brent/DXY. No synthetic fallback.")
    start_market_updates()

    print(f"📡 Backend running on http://{host}:{port}")
    if host == '0.0.0.0':
        print("⚠️ FLASK_HOST=0.0.0.0: el backend es accesible desde otras máquinas de la red.")
    socketio.run(app, host=host, port=port, debug=False, allow_unsafe_werkzeug=True)


if __name__ == '__main__':
    run_dev_server()
