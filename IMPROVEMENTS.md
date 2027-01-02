# 🌳 Neural Tree - Advanced Trading Platform

## 🚀 Mejoras Realizadas - v2.0

### ✨ Frontend Enhancements

#### 1. **Gráficos Interactivos Avanzados**
- ApexCharts integrado con gráficos de velas (Candlestick) en tiempo real
- Gráficos de área con gradientes para USD/INDEX
- Comparativas de RSI entre múltiples activos
- Actualización dinámica cada 2.5 segundos

#### 2. **Visualización 3D del Árbol Neural**
- Three.js para renderizado 3D de red neuronal
- 5 capas de nodos con conexiones dinámicas
- Animaciones suaves con rotación y pulso
- Indicadores de estado en tiempo real

#### 3. **Panel de Trading Profesional**
- Interfaz de órdenes (Compra/Venta)
- Gestión de balance en vivo
- Historial de órdenes activas
- Soporte para órdenes de límite, mercado y stop
- Notificaciones de estado con toast

#### 4. **WebSocket - Datos en Vivo**
- Conexión bidireccional con backend
- Actualizaciones de mercado en tiempo real
- Eventos de mercado (noticias, picos de volumen, volatilidad)
- Reconexión automática

#### 5. **UI/UX Mejorada**
- Gradientes y sombras profesionales
- Animaciones suaves (fade-in, slide-in, hover effects)
- Responsive design optimizado
- Scrollbar personalizada con gradientes
- Dark mode perfecto para trading

#### 6. **Indicadores Técnicos Integrados**
- RSI en tiempo real con overbought/oversold detection
- EMA (Exponential Moving Average)
- SMA (Simple Moving Average)
- MACD calculado en cliente
- Volatility analysis

### 🔧 Backend Enhancements

#### 1. **APIs Mejoradas**
```
GET  /api/market/usd-oil - Datos de mercado históricos
GET  /api/market/predictions - Predicciones con Deep Learning
POST /api/indicators/rsi - Cálculo de RSI
POST /api/indicators/ema - Cálculo de EMA
GET  /api/tree/nodes - Nodos del árbol neural
GET  /api/tree/connections - Conexiones del árbol
```

#### 2. **WebSocket Events**
- `market_update` - Actualización de precios en vivo
- `market_event` - Eventos de mercado importantes
- `join` - Suscribirse a sala específica
- `leave` - Desuscribirse

#### 3. **Deep Learning Model**
- LSTM para predicciones de series temporales
- Indicadores técnicos como features
- Validación en tiempo real

### 🎨 Componentes Nuevos

#### MarketDashboard.jsx
- Gráficos profesionales con ApexCharts
- Grid responsivo
- Estadísticas en tiempo real
- Animaciones suaves

#### TradingPanel.jsx
- Formulario de órdenes
- Gestión de balance
- Historial de órdenes
- Validaciones en tiempo real

#### NeuralTree3D.jsx
- Visualización 3D del árbol neural
- 125 nodos conectados dinámicamente
- Glow effects y animaciones
- Controles de interacción

### 📊 Analytics Utilities

```javascript
// Funciones avanzadas de análisis
AnalyticsUtils.calculateTrendStrength(rsi)
AnalyticsUtils.calculateVolatility(prices)
AnalyticsUtils.calculateSMA(prices, period)
AnalyticsUtils.calculateEMA(prices, period)
AnalyticsUtils.calculateMACD(prices)
```

### 🔐 Integración API

```javascript
// Uso simplificado
import { MarketAPI, wsManager, AnalyticsUtils } from './utils/api'

// Datos de mercado
MarketAPI.getUSDOilData('1y')

// WebSocket
wsManager.connect()
wsManager.subscribe('USD/OIL')
wsManager.on('marketUpdate', (data) => {...})

// Analytics
const volatility = AnalyticsUtils.calculateVolatility(prices)
```

## 📈 Características Principales

### Dashboard Principal
- **Gráficos en Velas (Candlestick)** para OIL
- **Gráficos de Área** para USD/INDEX y DYDX
- **Estadísticas en Tiempo Real** (Precio, Cambio %, RSI, Volumen)
- **Indicadores Técnicos** calculados en vivo

### Panel de Trading
- **Balance** actualizado en tiempo real
- **Crear Órdenes** de compra/venta
- **Historial** de órdenes activas
- **Cancelación** de órdenes inmediata

### Árbol Neural 3D
- **125 Nodos** organizados en 5 capas
- **Conexiones Dinámicas** basadas en correlaciones
- **Animaciones** de pulso y brillo
- **Interacción** con botones de reinicio

## 🛠️ Tech Stack

### Frontend
- React 18.2
- Styled Components
- ApexCharts
- Three.js
- Socket.io-client
- React Hot Toast

### Backend
- Python 3.9 (matches venv)
- Flask + Flask-SocketIO
- TensorFlow/Keras
- Pandas & NumPy
- WebSocket

## 🚀 Deployment

```bash
# Frontend (npm)
cd frontend
npm install
npm start  # http://localhost:3000

# Backend (Python)
source venv/bin/activate
python backend/app.py  # http://localhost:5001
```

## 📊 Live Features

✅ **Gráficos Interactivos** - ApexCharts con actualización en vivo
✅ **WebSocket Real-Time** - Conexión bidireccional
✅ **3D Visualization** - Árbol neural dinámico
✅ **Panel de Trading** - Órdenes con balance
✅ **Indicadores Técnicos** - RSI, EMA, SMA, MACD
✅ **Predicciones** - Deep Learning LSTM
✅ **Responsive Design** - Funciona en todos los dispositivos

## 🎯 Próximas Mejoras

- [ ] Integración con APIs reales (Binance, IB)
- [ ] Dark/Light theme toggle persistente
- [ ] Backtesting de estrategias
- [ ] Análisis fundamental
- [ ] Social trading features
- [ ] Mobile app nativa

## 📝 Notas de Desarrollo

- Se usa **npm** (un solo lockfile: package-lock.json)
- Backend escucha en **127.0.0.1:5001** por defecto (FLASK_HOST=0.0.0.0 para exponerlo)
- Frontend en **localhost:3000**
- WebSocket automático en reconexión
- Datos simulados en tiempo real (reemplazar con API real)

## 🔗 APIs Disponibles

### Market Data
- `GET /api/market/usd-oil` - Historial de precios
- `GET /api/market/predictions` - Predicciones ML

### Indicators
- `POST /api/indicators/rsi` - RSI calculation
- `POST /api/indicators/ema` - EMA calculation

### Neural Tree
- `GET /api/tree/nodes` - Nodos activos
- `GET /api/tree/connections` - Conexiones

---

**Versión**: 2.0  
**Actualizado**: 22 de Mayo 2026  
**Status**: 🟢 Producción
