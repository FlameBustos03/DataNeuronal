import React, { useState, useEffect } from 'react';
import styled from 'styled-components';
import { IndicatorsEngine, SignalGenerator } from '../../utils/indicators';
import { useThemeContext } from '../../context/ThemeContext';

const Container = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 16px;
  padding: 20px;
  background: ${props => props.theme.background};
  border-radius: 12px;
  margin-top: 20px;
`;

const IndicatorCard = styled.div`
  background: linear-gradient(135deg, rgba(30, 144, 255, 0.12), rgba(0, 212, 170, 0.08));
  border: 1px solid rgba(30, 144, 255, 0.25);
  border-radius: 14px;
  padding: 18px;
  backdrop-filter: blur(10px);
  transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
  position: relative;
  overflow: hidden;

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(circle at top right, rgba(30, 144, 255, 0.1), transparent);
    opacity: 0;
    transition: opacity 0.3s;
    pointer-events: none;
  }

  &:hover {
    border-color: rgba(30, 144, 255, 0.4);
    box-shadow: 0 8px 24px rgba(30, 144, 255, 0.2), inset 0 1px 2px rgba(255, 255, 255, 0.1);
    transform: translateY(-2px);
    background: linear-gradient(135deg, rgba(30, 144, 255, 0.18), rgba(0, 212, 170, 0.12));

    &::before {
      opacity: 1;
    }
  }
`;

const IndicatorTitle = styled.h4`
  background: linear-gradient(135deg, #1e90ff 0%, #00d4aa 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  font-size: 13px;
  font-weight: 700;
  margin: 0 0 12px 0;
  text-transform: uppercase;
  letter-spacing: 1px;
`;

const IndicatorValue = styled.div`
  font-size: 24px;
  font-weight: 700;
  color: ${props => props.color || 'rgba(224, 227, 255, 0.95)'};
  margin-bottom: 10px;
`;

const IndicatorStatus = styled.span`
  display: inline-block;
  padding: 6px 14px;
  border-radius: 8px;
  font-size: 11px;
  font-weight: 700;
  background: ${props => {
    switch (props.$status) {
      case 'overbought': return 'rgba(239, 83, 80, 0.15)';
      case 'oversold': return 'rgba(38, 166, 154, 0.15)';
      case 'bullish': return 'rgba(76, 175, 80, 0.15)';
      case 'bearish': return 'rgba(255, 152, 0, 0.15)';
      default: return 'rgba(33, 150, 243, 0.15)';
    }
  }};
  color: ${props => {
    switch (props.$status) {
      case 'overbought': return '#ef5350';
      case 'oversold': return '#26a69a';
      case 'bullish': return '#4caf50';
      case 'bearish': return '#ff9800';
      default: return '#2196f3';
    }
  }};
  border: 1px solid ${props => {
    switch (props.$status) {
      case 'overbought': return 'rgba(239, 83, 80, 0.3)';
      case 'oversold': return 'rgba(38, 166, 154, 0.3)';
      case 'bullish': return 'rgba(76, 175, 80, 0.3)';
      case 'bearish': return 'rgba(255, 152, 0, 0.3)';
      default: return 'rgba(33, 150, 243, 0.3)';
    }
  }};
`;

const SignalsContainer = styled.div`
  margin-top: 24px;
  padding: 18px;
  background: linear-gradient(135deg, rgba(30, 144, 255, 0.08), rgba(0, 212, 170, 0.05));
  border-radius: 14px;
  border: 1px solid rgba(30, 144, 255, 0.2);
  backdrop-filter: blur(10px);
`;

const SignalItem = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px;
  margin: 8px 0;
  background: ${props => props.theme.card};
  border-left: 4px solid ${props => props.type === 'buy' ? '#26a69a' : '#ef5350'};
  border-radius: 6px;
  font-size: 13px;
`;

const SignalType = styled.span`
  font-weight: 600;
  color: ${props => props.type === 'buy' ? '#26a69a' : '#ef5350'};
  text-transform: uppercase;
`;

const SignalSource = styled.span`
  color: ${props => props.theme.textSecondary};
  font-size: 12px;
`;

const ConsensusBox = styled.div`
  margin-top: 16px;
  padding: 16px;
  background: ${props => {
    switch (props.$consensus) {
      case 'bullish': return 'rgba(76, 175, 80, 0.1)';
      case 'bearish': return 'rgba(239, 83, 80, 0.1)';
      default: return 'rgba(33, 150, 243, 0.1)';
    }
  }};
  border-left: 4px solid ${props => {
    switch (props.$consensus) {
      case 'bullish': return '#4caf50';
      case 'bearish': return '#ef5350';
      default: return '#2196f3';
    }
  }};
  border-radius: 6px;
  text-align: center;
`;

const ConsensusLabel = styled.div`
  color: ${props => props.theme.textSecondary};
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 1px;
  margin-bottom: 8px;
`;

const ConsensusValue = styled.div`
  font-size: 20px;
  font-weight: 700;
  color: ${props => {
    switch (props.$consensus) {
      case 'bullish': return '#4caf50';
      case 'bearish': return '#ef5350';
      default: return '#2196f3';
    }
  }};
  text-transform: uppercase;
`;

export default function AdvancedIndicatorsPanel({ prices = [], highs = [], lows = [], volumes = [] }) {
  const theme = useThemeContext();
  const [indicators, setIndicators] = useState({});
  const [tradingSignals, setTradingSignals] = useState(null);

  useEffect(() => {
    if (prices.length < 50) return;

    // Calculate all indicators
    const macd = IndicatorsEngine.calculateMACD(prices);
    const rsi = IndicatorsEngine.calculateRSI(prices);
    const stochastic = IndicatorsEngine.calculateStochastic(prices);
    const bollinger = IndicatorsEngine.calculateBollingerBands(prices);
    const atr = highs.length > 0 && lows.length > 0 
      ? IndicatorsEngine.calculateATR(highs, lows, prices) 
      : null;
    const vroc = volumes.length > 0 
      ? IndicatorsEngine.calculateVROC(volumes) 
      : null;

    setIndicators({ macd, rsi, stochastic, bollinger, atr, vroc });

    // Generate trading signals
    const signals = SignalGenerator.generateSignals(prices[prices.length - 1], {
      macd, rsi, stochastic, bollinger
    });
    setTradingSignals(signals);
  }, [prices, highs, lows, volumes]);

  const themedTheme = theme.colors;

  return (
    <div>
      <Container theme={themedTheme}>
        {/* RSI */}
        {indicators.rsi && (
          <IndicatorCard theme={themedTheme}>
            <IndicatorTitle>📊 RSI</IndicatorTitle>
            <IndicatorValue color={
              indicators.rsi.value > 70 ? '#ef5350' : 
              indicators.rsi.value < 30 ? '#26a69a' : 
              '#2196f3'
            }>
              {indicators.rsi.value.toFixed(2)}
            </IndicatorValue>
            <IndicatorStatus $status={indicators.rsi.status}>
              {indicators.rsi.status.toUpperCase()}
            </IndicatorStatus>
            <div style={{ marginTop: '8px', fontSize: '12px', color: themedTheme.textSecondary }}>
              Fuerza: {(indicators.rsi.strength * 100).toFixed(0)}%
            </div>
          </IndicatorCard>
        )}

        {/* MACD */}
        {indicators.macd && (
          <IndicatorCard theme={themedTheme}>
            <IndicatorTitle>📈 MACD</IndicatorTitle>
            <IndicatorValue color={indicators.macd.trend === 'bullish' ? '#26a69a' : '#ef5350'}>
              {indicators.macd.macd.toFixed(4)}
            </IndicatorValue>
            <IndicatorStatus $status={indicators.macd.trend}>
              {indicators.macd.trend.toUpperCase()}
            </IndicatorStatus>
            <div style={{ marginTop: '8px', fontSize: '12px', color: themedTheme.textSecondary }}>
              Signal: {indicators.macd.signal.toFixed(4)}
            </div>
          </IndicatorCard>
        )}

        {/* Bollinger Bands */}
        {indicators.bollinger && (
          <IndicatorCard theme={themedTheme}>
            <IndicatorTitle>🎯 Bollinger Bands</IndicatorTitle>
            <IndicatorValue>{indicators.bollinger.middle.toFixed(2)}</IndicatorValue>
            <div style={{ fontSize: '12px', color: themedTheme.textSecondary, marginTop: '8px' }}>
              Upper: {indicators.bollinger.upper.toFixed(2)}<br/>
              Lower: {indicators.bollinger.lower.toFixed(2)}
            </div>
            <IndicatorStatus $status={
              indicators.bollinger.position > 0 ? 'bullish' : 'bearish'
            } style={{ marginTop: '8px' }}>
              {Math.abs(indicators.bollinger.position).toFixed(1)}σ
            </IndicatorStatus>
          </IndicatorCard>
        )}

        {/* Stochastic */}
        {indicators.stochastic && (
          <IndicatorCard theme={themedTheme}>
            <IndicatorTitle>📊 Stochastic</IndicatorTitle>
            <IndicatorValue color={
              indicators.stochastic.k > 80 ? '#ef5350' : 
              indicators.stochastic.k < 20 ? '#26a69a' : 
              '#2196f3'
            }>
              {indicators.stochastic.k.toFixed(2)}
            </IndicatorValue>
            <IndicatorStatus $status={indicators.stochastic.status}>
              {indicators.stochastic.status.toUpperCase()}
            </IndicatorStatus>
          </IndicatorCard>
        )}

        {/* ATR */}
        {indicators.atr && (
          <IndicatorCard theme={themedTheme}>
            <IndicatorTitle>💨 ATR (Volatility)</IndicatorTitle>
            <IndicatorValue>{indicators.atr.atrPercent.toFixed(2)}%</IndicatorValue>
            <IndicatorStatus $status={
              indicators.atr.volatilityLevel === 'high' ? 'bearish' :
              indicators.atr.volatilityLevel === 'medium' ? 'neutral' :
              'bullish'
            }>
              {indicators.atr.volatilityLevel.toUpperCase()}
            </IndicatorStatus>
            <div style={{ marginTop: '8px', fontSize: '12px', color: themedTheme.textSecondary }}>
              ATR: {indicators.atr.atr.toFixed(2)}
            </div>
          </IndicatorCard>
        )}

        {/* VROC */}
        {indicators.vroc && (
          <IndicatorCard theme={themedTheme}>
            <IndicatorTitle>📊 Volume ROC</IndicatorTitle>
            <IndicatorValue color={indicators.vroc.value > 0 ? '#26a69a' : '#ef5350'}>
              {indicators.vroc.value.toFixed(2)}%
            </IndicatorValue>
            <IndicatorStatus $status={indicators.vroc.trend === 'increasing' ? 'bullish' : 'bearish'}>
              {indicators.vroc.trend.toUpperCase()}
            </IndicatorStatus>
          </IndicatorCard>
        )}
      </Container>

      {/* Trading Signals */}
      {tradingSignals && (
        <SignalsContainer theme={themedTheme}>
          <IndicatorTitle>🎯 Trading Signals Analysis</IndicatorTitle>

          {tradingSignals.signals.length > 0 ? (
            <>
              {tradingSignals.signals.map((signal, idx) => (
                <SignalItem key={idx} type={signal.type} theme={themedTheme}>
                  <div>
                    <SignalType type={signal.type}>{signal.type.toUpperCase()}</SignalType>
                    <SignalSource theme={themedTheme}>{signal.source}</SignalSource>
                  </div>
                  <span style={{ 
                    padding: '4px 8px', 
                    background: signal.strength === 'strong' ? '#26a69a44' : signal.strength === 'medium' ? '#2196f344' : '#76767644',
                    borderRadius: '4px',
                    fontSize: '11px',
                    textTransform: 'uppercase'
                  }}>
                    {signal.strength}
                  </span>
                </SignalItem>
              ))}
            </>
          ) : (
            <div style={{ color: themedTheme.textSecondary, fontSize: '14px', textAlign: 'center', padding: '20px' }}>
              No signals generated yet. Waiting for more data...
            </div>
          )}

          <ConsensusBox $consensus={tradingSignals.consensus} theme={themedTheme}>
            <ConsensusLabel theme={themedTheme}>Market Consensus</ConsensusLabel>
            <ConsensusValue $consensus={tradingSignals.consensus}>
              {tradingSignals.consensus}
            </ConsensusValue>
            <div style={{ marginTop: '8px', fontSize: '12px', color: themedTheme.textSecondary }}>
              Confidence: {tradingSignals.confidence.toFixed(0)}%
            </div>
          </ConsensusBox>
        </SignalsContainer>
      )}
    </div>
  );
}
