import React, { useState, useEffect } from 'react';
import styled from 'styled-components';
import { theme } from '../styles/theme';
import { AlertManager } from '../utils/alerts';

const BacktestContainer = styled.div`
  padding: 20px;
  background: linear-gradient(135deg, ${theme.colors.surface} 0%, rgba(30, 144, 255, 0.05) 100%);
  border: 1px solid ${theme.colors.border};
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const Title = styled.h3`
  margin: 0;
  font-size: 16px;
  color: ${theme.colors.text};
  font-weight: 600;
`;

const ConfigSection = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 12px;
  padding: 12px;
  background: rgba(30, 144, 255, 0.05);
  border-radius: 8px;
  border: 1px solid ${theme.colors.border};
`;

const ConfigGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const Label = styled.label`
  font-size: 12px;
  color: ${theme.colors.textSecondary};
  font-weight: 600;
  text-transform: uppercase;
`;

const Input = styled.input`
  padding: 8px;
  background: ${theme.colors.background};
  border: 1px solid ${theme.colors.border};
  border-radius: 6px;
  color: ${theme.colors.text};
  font-size: 12px;

  &:focus {
    outline: none;
    border-color: #1e90ff;
    box-shadow: 0 0 8px rgba(30, 144, 255, 0.3);
  }
`;

const Select = styled.select`
  padding: 8px;
  background: ${theme.colors.background};
  border: 1px solid ${theme.colors.border};
  border-radius: 6px;
  color: ${theme.colors.text};
  font-size: 12px;
  cursor: pointer;
`;

const Button = styled.button`
  padding: 10px 16px;
  background: linear-gradient(135deg, #1e90ff, #00d4aa);
  color: #fff;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
  transition: all 0.3s;

  &:hover {
    transform: translateY(-2px);
    box-shadow: 0 8px 16px rgba(30, 144, 255, 0.3);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const ResultsContainer = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 12px;
`;

const ResultCard = styled.div`
  background: ${theme.colors.background};
  border: 1px solid ${theme.colors.border};
  border-radius: 8px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const ResultLabel = styled.div`
  font-size: 11px;
  color: ${theme.colors.textSecondary};
  text-transform: uppercase;
  font-weight: 600;
`;

const ResultValue = styled.div`
  font-size: 20px;
  font-weight: 700;
  color: ${props => {
    if (props.positive === true) return '#26a69a';
    if (props.positive === false) return '#ef5350';
    return ${theme.colors.text};
  }};
  font-family: 'JetBrains Mono', monospace;
`;

const ChartContainer = styled.div`
  background: ${theme.colors.background};
  border: 1px solid ${theme.colors.border};
  border-radius: 8px;
  padding: 16px;
  min-height: 300px;
  display: flex;
  align-items: flex-end;
  justify-content: space-around;
  gap: 4px;
`;

const Bar = styled.div`
  flex: 1;
  background: ${props => props.color || '#1e90ff'};
  border-radius: 4px 4px 0 0;
  min-height: ${props => `${Math.max(props.height, 5)}px`};
  transition: all 0.3s;
  cursor: pointer;
  position: relative;

  &:hover {
    opacity: 0.8;

    &:after {
      content: '${props => props.value}';
      position: absolute;
      bottom: 100%;
      left: 50%;
      transform: translateX(-50%);
      background: ${theme.colors.surface};
      padding: 4px 8px;
      border-radius: 4px;
      font-size: 10px;
      color: ${theme.colors.text};
      white-space: nowrap;
    }
  }
`;

export const BacktestingSimulator = ({ priceHistory = [] }) => {
  const [config, setConfig] = useState({
    strategy: 'sma_crossover',
    initialBalance: 10000,
    riskPerTrade: 2,
    period: 30,
    stopLoss: 2.5,
    takeProfit: 5.0
  });

  const [results, setResults] = useState(null);
  const [running, setRunning] = useState(false);
  const [equityCurve, setEquityCurve] = useState([]);

  const generatePriceHistory = (days = 60) => {
    const prices = [];
    let price = 75;
    
    for (let i = 0; i < days; i++) {
      price += (Math.random() - 0.5) * 2;
      prices.push(Math.max(price, 40));
    }
    
    return prices;
  };

  const calculateSMA = (prices, period) => {
    const sma = [];
    for (let i = period - 1; i < prices.length; i++) {
      const sum = prices.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0);
      sma.push(sum / period);
    }
    return sma;
  };

  const runBacktest = async () => {
    setRunning(true);
    
    try {
      // Generate price history if not provided
      const prices = priceHistory.length > 0 ? priceHistory : generatePriceHistory(config.period);

      // Calculate indicators for strategy
      const sma9 = calculateSMA(prices, 9);
      const sma21 = calculateSMA(prices, 21);

      let balance = config.initialBalance;
      let trades = 0;
      let wins = 0;
      let losses = 0;
      let totalProfit = 0;
      let totalLoss = 0;
      let maxEquity = balance;
      let minEquity = balance;
      const equityHistory = [balance];
      let position = null;

      // Simulate trading
      for (let i = 21; i < prices.length; i++) {
        const price = prices[i];
        const sma9Val = sma9[i - 9];
        const sma21Val = sma21[i - 21];

        // SMA Crossover Strategy
        const bullishSignal = sma9Val > sma21Val && i > 0 && sma9[i - 1] <= sma21[i - 1];
        const bearishSignal = sma9Val < sma21Val && i > 0 && sma9[i - 1] >= sma21[i - 1];

        if (bullishSignal && !position) {
          // Enter long position
          const shares = Math.floor((balance * config.riskPerTrade / 100) / price);
          if (shares > 0) {
            position = {
              type: 'long',
              entry: price,
              shares,
              cost: shares * price
            };
            balance -= position.cost;
          }
        } else if (bearishSignal && position) {
          // Exit position
          const exit = price * position.shares;
          const pnl = exit - position.cost;
          
          balance += exit;
          trades++;

          if (pnl > 0) {
            wins++;
            totalProfit += pnl;
          } else {
            losses++;
            totalLoss += Math.abs(pnl);
          }

          position = null;
        }

        // Check stop loss and take profit
        if (position) {
          const currentValue = position.shares * price;
          const change = ((price - position.entry) / position.entry) * 100;

          if (change <= -config.stopLoss || change >= config.takeProfit) {
            const exit = price * position.shares;
            const pnl = exit - position.cost;
            
            balance += exit;
            trades++;

            if (pnl > 0) {
              wins++;
              totalProfit += pnl;
            } else {
              losses++;
              totalLoss += Math.abs(pnl);
            }

            position = null;
          }
        }

        equityHistory.push(balance);
        maxEquity = Math.max(maxEquity, balance);
        minEquity = Math.min(minEquity, balance);
      }

      // Close any open position
      if (position) {
        const exit = prices[prices.length - 1] * position.shares;
        const pnl = exit - position.cost;
        
        balance += exit;
        trades++;

        if (pnl > 0) {
          wins++;
          totalProfit += pnl;
        } else {
          losses++;
          totalLoss += Math.abs(pnl);
        }
      }

      const netProfit = balance - config.initialBalance;
      const roi = (netProfit / config.initialBalance) * 100;
      const winRate = trades > 0 ? (wins / trades) * 100 : 0;
      const maxDrawdown = ((maxEquity - minEquity) / maxEquity) * 100;
      const profitFactor = totalLoss > 0 ? totalProfit / totalLoss : 0;

      setResults({
        netProfit: netProfit.toFixed(2),
        roi: roi.toFixed(2),
        trades,
        wins,
        losses,
        winRate: winRate.toFixed(1),
        profitFactor: profitFactor.toFixed(2),
        maxDrawdown: maxDrawdown.toFixed(2),
        finalBalance: balance.toFixed(2),
        totalProfit: totalProfit.toFixed(2),
        totalLoss: totalLoss.toFixed(2)
      });

      // Normalize equity curve for visualization
      const minEquityHistory = Math.min(...equityHistory);
      const maxEquityHistory = Math.max(...equityHistory);
      const range = maxEquityHistory - minEquityHistory || 1;

      const normalized = equityHistory.map(val => {
        return ((val - minEquityHistory) / range) * 250; // 250px max height
      });

      setEquityCurve(normalized);
      AlertManager.success('Backtest completado exitosamente');
    } catch (error) {
      console.error('Backtest error:', error);
      AlertManager.error('Error en backtesting: ' + error.message);
    } finally {
      setRunning(false);
    }
  };

  const handleConfigChange = (field, value) => {
    setConfig(prev => ({
      ...prev,
      [field]: field === 'strategy' ? value : parseFloat(value) || value
    }));
  };

  return (
    <BacktestContainer>
      <Title>🧪 Simulador de Backtesting</Title>

      <ConfigSection>
        <ConfigGroup>
          <Label>Estrategia</Label>
          <Select
            value={config.strategy}
            onChange={(e) => handleConfigChange('strategy', e.target.value)}
          >
            <option value="sma_crossover">SMA Crossover (9/21)</option>
            <option value="rsi_overbought">RSI Overbought/Oversold</option>
            <option value="macd">MACD Crossover</option>
          </Select>
        </ConfigGroup>

        <ConfigGroup>
          <Label>Capital Inicial</Label>
          <Input
            type="number"
            value={config.initialBalance}
            onChange={(e) => handleConfigChange('initialBalance', e.target.value)}
            min="1000"
            step="1000"
          />
        </ConfigGroup>

        <ConfigGroup>
          <Label>Período (días)</Label>
          <Input
            type="number"
            value={config.period}
            onChange={(e) => handleConfigChange('period', e.target.value)}
            min="10"
            max="365"
          />
        </ConfigGroup>

        <ConfigGroup>
          <Label>Stop Loss (%)</Label>
          <Input
            type="number"
            value={config.stopLoss}
            onChange={(e) => handleConfigChange('stopLoss', e.target.value)}
            step="0.1"
          />
        </ConfigGroup>

        <ConfigGroup>
          <Label>Take Profit (%)</Label>
          <Input
            type="number"
            value={config.takeProfit}
            onChange={(e) => handleConfigChange('takeProfit', e.target.value)}
            step="0.1"
          />
        </ConfigGroup>

        <ConfigGroup style={{ gridColumn: 'span 2' }}>
          <Button onClick={runBacktest} disabled={running}>
            {running ? '⏳ Ejecutando...' : '▶️ Ejecutar Backtest'}
          </Button>
        </ConfigGroup>
      </ConfigSection>

      {equityCurve.length > 0 && (
        <ChartContainer>
          {equityCurve.map((height, i) => (
            <Bar
              key={i}
              height={height}
              color={i > 0 && equityCurve[i] >= equityCurve[i - 1] ? '#26a69a' : '#ef5350'}
              value={i % 10 === 0 ? `D${i}` : ''}
            />
          ))}
        </ChartContainer>
      )}

      {results && (
        <ResultsContainer>
          <ResultCard>
            <ResultLabel>Ganancia Neta</ResultLabel>
            <ResultValue positive={parseFloat(results.netProfit) >= 0}>
              ${results.netProfit}
            </ResultValue>
          </ResultCard>

          <ResultCard>
            <ResultLabel>ROI (%)</ResultLabel>
            <ResultValue positive={parseFloat(results.roi) >= 0}>
              {results.roi}%
            </ResultValue>
          </ResultCard>

          <ResultCard>
            <ResultLabel>Total de Trades</ResultLabel>
            <ResultValue>{results.trades}</ResultValue>
          </ResultCard>

          <ResultCard>
            <ResultLabel>Win Rate</ResultLabel>
            <ResultValue positive={parseFloat(results.winRate) >= 50}>
              {results.winRate}%
            </ResultValue>
          </ResultCard>

          <ResultCard>
            <ResultLabel>Profit Factor</ResultLabel>
            <ResultValue positive={parseFloat(results.profitFactor) >= 1.5}>
              {results.profitFactor}
            </ResultValue>
          </ResultCard>

          <ResultCard>
            <ResultLabel>Max Drawdown</ResultLabel>
            <ResultValue positive={false}>
              {results.maxDrawdown}%
            </ResultValue>
          </ResultCard>

          <ResultCard>
            <ResultLabel>Ganancias Totales</ResultLabel>
            <ResultValue positive={true}>
              ${results.totalProfit}
            </ResultValue>
          </ResultCard>

          <ResultCard>
            <ResultLabel>Pérdidas Totales</ResultLabel>
            <ResultValue positive={false}>
              ${results.totalLoss}
            </ResultValue>
          </ResultCard>

          <ResultCard>
            <ResultLabel>Balance Final</ResultLabel>
            <ResultValue positive={parseFloat(results.finalBalance) >= config.initialBalance}>
              ${results.finalBalance}
            </ResultValue>
          </ResultCard>
        </ResultsContainer>
      )}
    </BacktestContainer>
  );
};

export default BacktestingSimulator;
