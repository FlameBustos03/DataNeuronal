"""
Main Flask Application - Neural Tree Market Prediction System
Handles market data, technical indicators, predictions, and neural tree correlations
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
from models.prediction_model import PredictionModel
from api.neural_tree import NeuralTreeAnalyzer

# Initialize Flask app
app = Flask(__name__)
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'dev-secret-key-change-in-production')
CORS(app)
socketio = SocketIO(app, cors_allowed_origins="*", async_mode='threading')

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
    'connections': []
}

streaming_clients = set()
update_thread = None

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

# ==================== Live Market Update Functions ====================

def simulate_market_movement():
    """
    Simula movimiento del mercado y emite actualizaciones en tiempo real
    """
    global market_state, update_thread
    
    base_price = 75.0
    price_trend = 0
    volume_trend = 0
    
    while len(streaming_clients) > 0:
        try:
            # Simular cambio de precio con tendencia
            price_change = np.random.uniform(-0.5, 0.5) + (price_trend * 0.1)
            market_state['price'] = max(50, market_state['price'] + price_change)
            
            # Actualizar tendencia
            price_trend += np.random.uniform(-0.2, 0.2)
            price_trend = np.clip(price_trend, -1, 1)
            
            # Simular volumen
            market_state['volume'] = max(1000000, market_state['volume'] + np.random.uniform(-500000, 500000))
            
            # Calcular RSI simulado
            market_state['rsi'] = 30 + (price_trend * 20) + np.random.uniform(-5, 5)
            market_state['rsi'] = np.clip(market_state['rsi'], 0, 100)
            
            # Ratio de EMAs
            market_state['ema_ratio'] = 1.0 + (price_trend * 0.02)
            
            # Generar nodes con movimiento basado en indicadores
            nodes = neural_tree.generate_nodes()
            updated_nodes = []
            
            for node in nodes:
                updated_node = node.copy()
                
                # Mover nodo basado en RSI (overbought/oversold)
                if market_state['rsi'] > 70:  # Overbought
                    updated_node['x'] += np.random.uniform(-5, 5)
                    updated_node['y'] -= 10  # Moverse arriba
                    updated_node['color'] = '#FF6B6B'  # Rojo
                elif market_state['rsi'] < 30:  # Oversold
                    updated_node['x'] += np.random.uniform(-5, 5)
                    updated_node['y'] += 10  # Moverse abajo
                    updated_node['color'] = '#98D8C8'  # Verde
                else:
                    updated_node['color'] = '#4ECDC4'  # Azul por defecto
                
                # Cambiar tamaño basado en volumen
                volume_factor = market_state['volume'] / 2500000  # Normalizar
                updated_node['size'] = node['size'] * (0.8 + (volume_factor * 0.4))
                
                updated_nodes.append(updated_node)
            
            market_state['nodes'] = updated_nodes
            market_state['connections'] = neural_tree.generate_connections(updated_nodes)
            market_state['timestamp'] = datetime.now().isoformat()
            
            # Emitir actualización a todos los clientes
            socketio.emit('market_update', {
                'price': float(market_state['price']),
                'volume': float(market_state['volume']),
                'rsi': float(market_state['rsi']),
                'ema_ratio': float(market_state['ema_ratio']),
                'nodes': market_state['nodes'],
                'connections': market_state['connections'],
                'timestamp': market_state['timestamp']
            }, room='USD/OIL')
            
            # Simular eventos de mercado ocasionales
            if np.random.random() > 0.98:
                event_type = np.random.choice(['news', 'volume_spike', 'volatility'])
                socketio.emit('market_event', {
                    'type': event_type,
                    'message': f'Evento de mercado: {event_type.upper()}',
                    'timestamp': datetime.now().isoformat()
                }, room='USD/OIL')
            
            time.sleep(2)  # Actualizar cada 2 segundos
        
        except Exception as e:
            print(f"Error en market simulation: {str(e)}")
            time.sleep(2)

def start_market_updates():
    """Inicia thread de actualizaciones de mercado"""
    global update_thread
    if update_thread is None or not update_thread.is_alive():
        update_thread = threading.Thread(target=simulate_market_movement, daemon=True)
        update_thread.start()
        print("🔄 Market update thread started")

# ==================== REST API Endpoints ====================

@app.route('/api/health', methods=['GET'])
def health():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'timestamp': datetime.now().isoformat(),
        'version': '1.0.0'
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


def _market_payload_from_df(df, source='live'):
    df = df.copy()
    df['RSI'] = indicators.calculate_rsi(df['Close'])
    df['EMA_9'] = indicators.calculate_ema(df['Close'], 9)
    df['EMA_21'] = indicators.calculate_ema(df['Close'], 21)
    df['Volume_SMA'] = df['Volume'].rolling(window=20).mean()
    latest = df.iloc[-1]
    return {
        'market': 'USD/OIL',
        'source': source,
        'timestamp': df.index[-1].isoformat(),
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
]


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
    for source_name, url in NEWS_FEEDS:
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (NeuralTree Terminal)'})
            with urllib.request.urlopen(req, timeout=8) as resp:
                root = ET.fromstring(resp.read())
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
            # Degraded mode: keep cockpit usable without inventing a silent success path
            print('⚠️ Yahoo Finance unavailable — serving synthetic USD/OIL series')
            df = _build_synthetic_ohlcv()
            source = 'synthetic'

        return jsonify(_market_payload_from_df(df, source=source)), 200

    except Exception as e:
        print(f"Error fetching USD/OIL data: {str(e)}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/market/predictions', methods=['GET'])
def get_predictions():
    """Get market predictions using deep learning model"""
    try:
        market = request.args.get('market', '')
        return jsonify({
            'market': market,
            'source': 'unavailable',
            'predictions': [],
            'reason': 'El modelo LSTM de petróleo no aplica a este desk. El Forecast del front usa velas LIVE del símbolo.',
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
    """Get fundamental analysis data"""
    try:
        market = request.args.get('market', 'USD/OIL')
        
        # Simulated fundamental data
        fundamentals = {
            'market': market,
            'peRatio': 16.5,
            'pbRatio': 2.3,
            'eps': 4.52,
            'eps12m': 18.3,
            'roe': 15.2,
            'debt': 35.8,
            'dividend': 2.8,
            'revenue': 285.4,
            'intrinsicValue': 1350.0,
            'upside': 15.2,
            'sentiment': {
                'bullish': 62,
                'neutral': 28,
                'bearish': 10
            },
            'analystRating': 3.8,
            'recommendation': 'BUY'
        }
        
        return jsonify(fundamentals), 200
    
    except Exception as e:
        print(f"Error getting fundamental analysis: {str(e)}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/analysis/advanced', methods=['POST'])
def get_advanced_analysis():
    """Advanced technical analysis with multiple indicators"""
    try:
        data = request.get_json()
        prices = data.get('prices', [])
        market = data.get('market', 'USD/OIL')
        
        if not prices or len(prices) < 50:
            return jsonify({'error': 'Insufficient data for analysis'}), 400
        
        # Calculate all indicators
        df_prices = np.array(prices)
        
        rsi = indicators.calculate_rsi(df_prices, 14)
        ema_9 = indicators.calculate_ema(df_prices, 9)
        ema_21 = indicators.calculate_ema(df_prices, 21)
        
        # Calculate MACD
        ema_12 = indicators.calculate_ema(df_prices, 12)
        ema_26 = indicators.calculate_ema(df_prices, 26)
        macd = ema_12 - ema_26 if len(ema_12) > 0 and len(ema_26) > 0 else []
        
        analysis = {
            'market': market,
            'timestamp': datetime.now().isoformat(),
            'indicators': {
                'rsi': float(rsi[-1]) if len(rsi) > 0 and not np.isnan(rsi[-1]) else None,
                'ema_9': float(ema_9[-1]) if len(ema_9) > 0 else None,
                'ema_21': float(ema_21[-1]) if len(ema_21) > 0 else None,
                'macd': float(macd[-1]) if len(macd) > 0 else None,
                'volatility': float(np.std(np.diff(df_prices) / df_prices[:-1]) * 100),
                'trend': 'BULLISH' if ema_9[-1] > ema_21[-1] else 'BEARISH',
                'signal_strength': 'STRONG' if abs(ema_9[-1] - ema_21[-1]) > 1 else 'WEAK'
            },
            'recommendation': 'BUY' if ema_9[-1] > ema_21[-1] and rsi[-1] < 70 else 'SELL'
        }
        
        return jsonify(analysis), 200
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/analysis/correlation', methods=['POST'])
def get_correlation_analysis():
    """Get correlation between multiple markets"""
    try:
        data = request.get_json()
        markets = data.get('markets', ['USD/OIL', 'USD/INDEX', 'DYDX'])
        
        # Simulated correlation matrix
        correlations = {
            'USD/OIL': {'USD/INDEX': 0.65, 'DYDX': 0.12},
            'USD/INDEX': {'USD/OIL': 0.65, 'DYDX': 0.08},
            'DYDX': {'USD/OIL': 0.12, 'USD/INDEX': 0.08}
        }
        
        return jsonify({
            'correlations': correlations,
            'timestamp': datetime.now().isoformat()
        }), 200
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/analysis/signals', methods=['GET'])
def get_trading_signals():
    """Get current trading signals across all markets"""
    try:
        # Generate trading signals
        signals = {
            'timestamp': datetime.now().isoformat(),
            'signals': {
                'USD/OIL': {
                    'signal': 'BUY',
                    'confidence': 0.78,
                    'reasons': ['RSI < 30 (Oversold)', 'EMA Crossover', 'Volume Increase'],
                    'target': 80.5,
                    'stopLoss': 72.0
                },
                'USD/INDEX': {
                    'signal': 'HOLD',
                    'confidence': 0.55,
                    'reasons': ['RSI Near 50', 'No Clear Trend'],
                    'target': 105.0,
                    'stopLoss': 102.0
                },
                'DYDX': {
                    'signal': 'SELL',
                    'confidence': 0.72,
                    'reasons': ['RSI > 70 (Overbought)', 'EMA Divergence'],
                    'target': 2.8,
                    'stopLoss': 4.0
                }
            }
        }
        
        return jsonify(signals), 200
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/performance/summary', methods=['GET'])
def get_performance_summary():
    """Get overall portfolio performance summary"""
    try:
        # Simulated performance data
        summary = {
            'totalValue': 15240.50,
            'totalGain': 5240.50,
            'gainPercent': 52.4,
            'daygain': 235.75,
            'dayPercent': 1.57,
            'winningTrades': 12,
            'losingTrades': 3,
            'winRate': 80.0,
            'bestTrade': 450.25,
            'worstTrade': -125.50,
            'totalFees': 45.30,
            'sharpeRatio': 1.85,
            'maxDrawdown': 12.3
        }
        
        return jsonify(summary), 200
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ==================== Main ====================

if __name__ == '__main__':
    print("🚀 Neural Tree Market Prediction System Starting...")
    print("📡 Backend running on http://localhost:5001")
    print("💡 News RSS + health. Tape crypto is Binance — no USD/OIL random walk.")

    socketio.run(app, host='0.0.0.0', port=5001, debug=False, allow_unsafe_werkzeug=True)
