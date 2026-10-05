# Live Market Updates - Dynamic Bubble Movement

## Overview

The Neural Tree system now includes real-time market data streaming with dynamic bubble movement. The bubble positions, sizes, and colors change based on live market indicators.

## How It Works

### Backend (Python/Flask)

The backend continuously simulates market movement and broadcasts updates to all connected clients via WebSocket:

1. **Market Simulation** (`simulate_market_movement()`):
   - Generates realistic price movements with trends
   - Calculates RSI (Relative Strength Index)
   - Simulates volume changes
   - Detects market events (news, volume spikes, volatility)

2. **Node Positioning**:
   - Nodes move vertically based on RSI:
     - **Overbought (RSI > 70)**: Nodes move UP (red color) ⬆️
     - **Oversold (RSI < 30)**: Nodes move DOWN (green color) ⬇️
     - **Normal**: Nodes stay neutral (cyan color) ➡️

3. **Node Sizing**:
   - Node size changes based on trading volume
   - Higher volume = larger nodes
   - This visualizes market activity intensity

4. **Event Broadcasting**:
   - WebSocket emits `market_update` every 2 seconds
   - Includes price, volume, RSI, nodes, and connections
   - Occasional `market_event` notifications for major movements

### Frontend (React/D3.js)

The frontend receives live updates and animates the visualization:

1. **WebSocket Connection** (`useNeuralTree.js`):
   - Connects to backend at `http://localhost:5000`
   - Subscribes to 'USD/OIL' market updates
   - Receives real-time data stream

2. **Animation** (`NeuralTreeVisualization.jsx`):
   - D3.js transitions smoothly animate node positions
   - Color changes happen gradually (500-1000ms transitions)
   - Size updates reflect volume changes
   - Hover effects for interactivity

3. **Real-time Display**:
   - Market stats shown in control panel:
     - Current price
     - RSI value
     - Trading volume

## Visual Indicators

### Color Coding

| Color | Meaning | RSI | Action |
|-------|---------|-----|--------|
| 🔴 Red | Overbought | > 70 | Sell signal |
| 🔵 Cyan | Neutral | 30-70 | Hold |
| 🟢 Green | Oversold | < 30 | Buy signal |

### Node Size

- **Larger bubbles** = High trading volume
- **Smaller bubbles** = Low trading volume

### Node Movement

- **Vertical movement** reflects RSI changes
- **Connection strength** shows market correlations
- **Connection colors** indicate relationship strength

## Technical Implementation

### Backend Updates (`backend/app.py`)

```python
def simulate_market_movement():
    """
    Continuously simulates market movement and broadcasts updates
    - Updates price with momentum
    - Calculates RSI from price
    - Adjusts volume
    - Moves nodes based on indicators
    - Emits market events
    """
```

### Frontend Receiving (`frontend/src/hooks/useNeuralTree.js`)

```javascript
socketConnection.on('market_update', (data) => {
  // Receives: price, volume, rsi, nodes, connections
  setNodes(data.nodes);
  setConnections(data.connections);
  setMarketData({...});
});
```

### Animation Mechanism (`NeuralTreeVisualization.jsx`)

```javascript
// Smooth transitions for node positions
svg.selectAll('circle')
  .transition()
  .duration(1000)
  .attr('r', d => node.size)
  .attr('fill', d => node.color);
```

## Configuration

### Environment Variables

Create or update `.env` in the root directory:

```
REACT_APP_SOCKET_URL=http://localhost:5001
REACT_APP_API_URL=http://localhost:5001/api
```

### Update Frequency

- **Backend**: Updates every 2 seconds
- **Frontend**: Smooth animations over 1 second
- **Events**: Random market events every ~100 updates (200 seconds)

## Running the System

### Terminal 1 - Backend

```bash
source venv/bin/activate
python3 backend/app.py
```

**Output:**
```
🚀 Neural Tree Market Prediction System Starting...
📡 Backend running on http://localhost:5000
💡 Live market updates enabled via WebSocket
🔄 Market update thread started
```

### Terminal 2 - Frontend

```bash
cd frontend
npm start
```

**Output:**
```
Compiled successfully!
You can now view neural-tree-frontend in the browser.
```

## Visualization Features

### Interactive Elements

1. **Hover over bubbles**: Enlarges and glows
2. **Double-click**: Resets zoom
3. **Drag to pan**: Move the view
4. **Scroll to zoom**: Zoom in/out
5. **Toggle labels**: Show/hide node labels

### Real-time Stats Panel

Shows live:
- 💰 Current price
- 📊 RSI level
- 📈 Trading volume

## Extending the System

### Add Custom Market Events

Edit `backend/app.py` in `simulate_market_movement()`:

```python
if some_condition:
    socketio.emit('market_event', {
        'type': 'custom_event',
        'message': 'Your custom message',
        'timestamp': datetime.now().isoformat()
    }, room='USD/OIL')
```

### Add News Integration

Connect to a news API and emit events:

```python
# Fetch from news API
news = fetch_market_news()
for article in news:
    socketio.emit('market_news', {
        'title': article['title'],
        'impact': 'high/medium/low',
        'timestamp': article['published_at']
    }, room='USD/OIL')
```

### Custom Indicator-Based Movement

Modify node position calculation based on any indicator:

```python
# Example: MACD-based movement
macd = calculate_macd(prices)
if macd > signal_line:
    node['y'] += 5  # Move up on bullish MACD
else:
    node['y'] -= 5  # Move down on bearish MACD
```

## Performance Considerations

- Update frequency: 2 seconds (adjust in `time.sleep(2)`)
- Node count: ~40 nodes (adjustable in `neural_tree.py`)
- Connection count: ~30 connections
- Recommended: 60+ fps for smooth animations

## Troubleshooting

### Bubbles not moving

1. Check WebSocket connection:
   - Open browser DevTools → Network → WS
   - Should show connection to `localhost:5000`

2. Verify backend is running:
   ```bash
   lsof -ti:5000
   ```

3. Check console for errors:
   - Frontend: Check browser console (F12)
   - Backend: Check terminal output

### Connection refused

1. Ensure backend is running on port 5000
2. Check firewall settings
3. Verify CORS is enabled (it is by default)

### Animations are jerky

1. Reduce node/connection count
2. Increase update interval (`time.sleep(3)` instead of 2)
3. Check system CPU usage

## Future Enhancements

- [ ] Real market data integration (Yahoo Finance API)
- [ ] Multiple asset pairs simultaneously
- [ ] Machine learning predictions
- [ ] Historical playback
- [ ] Export visualization as PNG/video
- [ ] Custom indicator selection
- [ ] Multi-timeframe analysis
