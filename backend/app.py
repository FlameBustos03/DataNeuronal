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
from analysis.signals import build_asset_signal, build_signals_bundle, pearson_correlation
from analysis.backtest import walk_forward
from models.prediction_model import PredictionModel
from api.neural_tree import NeuralTreeAnalyzer
from fear.api import register_fear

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
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'dev-secret-key-change-in-production')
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
    'data_source': 'simulated',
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

def _build_synthetic_ohlcv(days=120, base_price=75.0):
    """Deterministic-ish synthetic OHLCV when Yahoo Finance is unavailable."""
    dates = pd.date_range(end=datetime.now(), periods=days, freq='D')
    prices = []
    price = base_price
    rng = np.random.default_rng(42)
    for i in range(days):
        price = max(50.0, price + float(rng.normal(0, 0.6)) + 0.02 * np.sin(i / 8))
        prices.append(price)
    closes = np.array(prices)
    highs = closes + rng.uniform(0.2, 1.2, size=days)
    lows = closes - rng.uniform(0.2, 1.2, size=days)
    opens = closes + rng.uniform(-0.5, 0.5, size=days)
    volumes = rng.uniform(1.5e6, 3.5e6, size=days)
    return pd.DataFrame(
        {'Open': opens, 'High': highs, 'Low': lows, 'Close': closes, 'Volume': volumes},
        index=dates,
    )


def _market_payload_from_df(df, source='live', market='USD/OIL'):
    df = df.copy()
    df['RSI'] = indicators.calculate_rsi(df['Close'])
    df['EMA_9'] = indicators.calculate_ema(df['Close'], 9)
    df['EMA_21'] = indicators.calculate_ema(df['Close'], 21)
    df['Volume_SMA'] = df['Volume'].rolling(window=20).mean()
    latest = df.iloc[-1]
    data_source = 'simulated' if source in ('synthetic', 'simulated') else 'live'
    return {
        'market': market,
        'source': data_source,
        'data_source': data_source,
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


@app.route('/api/news', methods=['GET'])
def get_news():
    """Market news proxy: parses RSS feeds server-side (no CORS issues),
    extracts real cover images from media:content. Cached 5 minutes."""
    import urllib.request
    from fear.ingest.xml_safe import parse_xml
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
            root = parse_xml(resp.content)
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
        period = request.args.get('period', '1y')

        df = market_fetcher.fetch_historical_data('CL=F', period)
        source = 'live'

        if df is None or df.empty:
            print('⚠️ Yahoo Finance unavailable — serving simulated USD/OIL series')
            df = _build_synthetic_ohlcv(base_price=float(market_state.get('price') or 75.0))
            source = 'simulated'

        return jsonify(_market_payload_from_df(df, source=source, market='USD/OIL')), 200

    except Exception as e:
        print(f"Error fetching USD/OIL data: {str(e)}")
        return jsonify({'error': str(e)}), 500


@app.route('/api/market/usd-index', methods=['GET'])
def get_usd_index_data():
    """USD index (DX-Y.NYB) via Yahoo Finance."""
    try:
        period = request.args.get('period', '1y')
        df = market_fetcher.fetch_historical_data('DX-Y.NYB', period)
        source = 'live'
        if df is None or df.empty:
            print('⚠️ Yahoo DXY unavailable — simulated series')
            df = _build_synthetic_ohlcv(base_price=104.0)
            source = 'simulated'
        return jsonify(_market_payload_from_df(df, source=source, market='USD/INDEX')), 200
    except Exception as e:
        print(f"Error fetching USD/INDEX: {e}")
        return jsonify({'error': str(e)}), 500


@app.route('/api/market/crypto/<symbol>', methods=['GET'])
def get_crypto_market(symbol):
    """Crypto OHLCV from Binance public REST (no API key)."""
    try:
        interval = request.args.get('interval', '1h')
        limit = int(request.args.get('limit', 120))
        df = market_fetcher.fetch_binance_klines(symbol, interval=interval, limit=limit)
        source = 'live'
        if df is None or df.empty:
            return jsonify({
                'market': symbol.upper(),
                'source': 'simulated',
                'data_source': 'simulated',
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
    except Exception as e:
        print(f"Error fetching crypto {symbol}: {e}")
        return jsonify({'error': str(e)}), 500



@app.route('/api/market/quotes', methods=['GET'])
def get_market_quotes():
    """Batch delayed Yahoo quotes for equities/ETFs (watchlist). Free, no key."""
    try:
        raw = request.args.get('symbols') or ''
        symbols = [s.strip().upper() for s in raw.split(',') if s.strip()]
        limit = int(request.args.get('limit') or 48)
        limit = max(1, min(limit, 64))
        if not symbols:
            return jsonify({'quotes': {}, 'data_source': 'empty', 'count': 0}), 200
        payload = market_fetcher.fetch_yahoo_quotes_batch(symbols, limit=limit)
        payload['timestamp'] = datetime.now().isoformat()
        return jsonify(payload), 200
    except Exception as e:
        return jsonify({'error': str(e), 'quotes': {}, 'data_source': 'error'}), 500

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
    except Exception as e:
        return jsonify({'error': str(e), 'data_source': 'simulated'}), 500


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

    except Exception as e:
        print(f"Error generating predictions: {str(e)}")
        return jsonify({'error': str(e)}), 500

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
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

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
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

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
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/tree/connections', methods=['GET'])
def get_neural_tree_connections():
    """Get correlation connections between nodes"""
    try:
        connections = neural_tree.generate_connections()
        
        return jsonify({
            'connections': connections,
            'timestamp': datetime.now().isoformat()
        }), 200
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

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

        if (not prices or len(prices) < 30) and not data.get('prices'):
            # Pull live closes for a known key
            bundle = market_fetcher.fetch_live_bundle()
            key = market.replace('/', '').upper()
            mapping = {
                'USDOIL': 'WTI', 'CL=F': 'WTI', 'WTI': 'WTI',
                'USDINDEX': 'DXY', 'DXY': 'DXY', 'DX-Y.NYB': 'DXY',
                'BTC': 'BTC', 'BTCUSD': 'BTC', 'ETH': 'ETH', 'DYDX': 'DYDX', 'SOL': 'SOL',
            }
            asset_key = mapping.get(key, key if key in (bundle.get('assets') or {}) else 'WTI')
            asset = (bundle.get('assets') or {}).get(asset_key) or {}
            prices = asset.get('closes') or []
            volumes = asset.get('volumes')
            market = asset_key

        if not prices or len(prices) < 20:
            return jsonify({
                'error': 'Insufficient live data for analysis',
                'data_source': 'simulated',
                'validated': False,
            }), 400

        sig = build_asset_signal(market, prices, volumes, indicators)
        return jsonify({
            'market': market,
            'timestamp': datetime.now().isoformat(),
            'data_source': sig.get('data_source', 'live'),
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
    except Exception as e:
        return jsonify({'error': str(e)}), 500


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
                'data_source': bundle.get('data_source', 'simulated'),
                'validated': False,
                'message': 'Necesitamos al menos 2 series live con historial para correlacion real.',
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
            'data_source': 'live',
            'validated': False,
            'note': 'Correlacion de cierres recientes (no garantiza co-movimiento futuro).',
            'timestamp': datetime.now().isoformat(),
        }), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500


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
    except Exception as e:
        return jsonify({'error': str(e), 'data_source': 'simulated'}), 500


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
        symbol = (request.args.get('symbol') or 'BTC').upper()
        horizon = int(request.args.get('horizon') or 1)
        bundle = market_fetcher.fetch_live_bundle()
        assets = bundle.get('assets') or {}
        # map aliases
        key = symbol
        aliases = {'BTCUSD': 'BTC', 'ETHUSD': 'ETH', 'CL=F': 'WTI', 'USDOIL': 'WTI', 'DXY': 'DXY'}
        key = aliases.get(symbol, symbol)
        asset = assets.get(key)
        closes = (asset or {}).get('closes') or []
        if len(closes) < 40:
            # try longer yahoo/binance pull
            if key in ('WTI', 'BRENT', 'DXY'):
                ticker = {'WTI': 'CL=F', 'BRENT': 'BZ=F', 'DXY': 'DX-Y.NYB'}[key]
                df = market_fetcher.fetch_historical_data(ticker, period='6mo')
                if df is not None and not df.empty:
                    closes = [float(x) for x in df['Close'].tolist()]
            else:
                df = market_fetcher.fetch_binance_klines(key, interval='1h', limit=500)
                if df is not None and not df.empty:
                    closes = [float(x) for x in df['Close'].tolist()]
        from input_validation import parse_finite_float
        try:
            cost_bps = parse_finite_float(request.args.get('cost_bps'), 10.0, min_val=0.0, max_val=10000.0, name='cost_bps')
            slippage_bps = parse_finite_float(request.args.get('slippage_bps'), 5.0, min_val=0.0, max_val=10000.0, name='slippage_bps')
            risk_free_rate = parse_finite_float(request.args.get('risk_free_rate'), 0.04, min_val=-1.0, max_val=1.0, name='risk_free_rate')
            periods_per_year = parse_finite_float(request.args.get('periods_per_year'), 8760.0, min_val=1.0, max_val=1_000_000.0, name='periods_per_year')
        except ValueError as ve:
            return jsonify({'error': str(ve), 'validated': False}), 400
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
        result['data_source'] = 'live' if closes else 'simulated'
        result['timestamp'] = datetime.now().isoformat()
        return jsonify(result), 200
    except Exception as e:
        return jsonify({'error': str(e), 'validated': False}), 500


# ==================== Main ====================

if __name__ == '__main__':
    print("🚀 QuantBoard desk backend starting...")
    print("📡 Backend running on http://localhost:5001")
    print("💡 Live market: Yahoo (WTI/Brent/DXY) + Binance public REST; sim fallback.")
    start_market_updates()

    socketio.run(app, host='0.0.0.0', port=5001, debug=False, allow_unsafe_werkzeug=True)
