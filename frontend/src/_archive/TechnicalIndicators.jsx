import React from 'react';
import styled from 'styled-components';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const PanelContainer = styled.div`
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  height: 100%;
  background: linear-gradient(135deg, rgba(30, 144, 255, 0.08), rgba(0, 212, 170, 0.05));
  border-radius: 14px;
  border: 1px solid rgba(30, 144, 255, 0.15);
  backdrop-filter: blur(10px);
`;

const PanelTitle = styled.h3`
  font-size: 16px;
  font-weight: 700;
  background: linear-gradient(135deg, #1e90ff 0%, #00d4aa 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  margin: 0;
  display: flex;
  align-items: center;
  gap: 10px;

  &::before {
    content: '📈';
    font-size: 18px;
    -webkit-text-fill-color: initial;
  }
`;

const IndicatorItem = styled.div`
  background: linear-gradient(135deg, rgba(30, 144, 255, 0.12), rgba(0, 212, 170, 0.08));
  border-left: 3px solid ${props => props.borderColor || 'rgba(30, 144, 255, 1)'};
  padding: 14px;
  border-radius: 10px;
  font-size: 13px;
  transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
  border: 1px solid rgba(30, 144, 255, 0.25);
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
    transform: translateY(-2px);
    background: linear-gradient(135deg, rgba(30, 144, 255, 0.18), rgba(0, 212, 170, 0.12));
    box-shadow: 0 8px 20px rgba(30, 144, 255, 0.15);
    border-color: rgba(30, 144, 255, 0.4);

    &::before {
      opacity: 1;
    }
  }
`;

const IndicatorLabel = styled.div`
  color: rgba(154, 165, 193, 0.7);
  font-size: 11px;
  text-transform: uppercase;
  margin-bottom: 6px;
  font-weight: 600;
  letter-spacing: 0.5px;
`;

const IndicatorValue = styled.div`
  font-size: 15px;
  font-weight: 700;
  color: ${props => props.color || 'rgba(224, 227, 255, 0.95)'};
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const StatusBadge = styled.span`
  font-size: 11px;
  padding: 4px 10px;
  border-radius: 6px;
  background: ${props => {
    if (props.type === 'overbought') return 'rgba(239, 83, 80, 0.2)';
    if (props.type === 'oversold') return 'rgba(38, 166, 154, 0.2)';
    return 'rgba(30, 144, 255, 0.2)';
  }};
  color: ${props => {
    if (props.type === 'overbought') return 'rgba(239, 83, 80, 1)';
    if (props.type === 'oversold') return 'rgba(38, 166, 154, 1)';
    return 'rgba(30, 144, 255, 1)';
  }};
  border: 1px solid ${props => {
    if (props.type === 'overbought') return 'rgba(239, 83, 80, 0.3)';
    if (props.type === 'oversold') return 'rgba(38, 166, 154, 0.3)';
    return 'rgba(30, 144, 255, 0.3)';
  }};
  font-weight: 600;
`;

function TechnicalIndicators({ data, activeAsset }) {
  const marketData = data?.[activeAsset];
  const indicators = marketData?.indicators || {};

  if (!indicators || Object.keys(indicators).length === 0) {
    return (
      <PanelContainer>
        <PanelTitle>Technical Indicators</PanelTitle>
        <div style={{ color: '#aaa', fontSize: '12px' }}>No indicators available</div>
      </PanelContainer>
    );
  }

  // Prepare chart data for RSI
  const rsiChartData = marketData?.historical?.dates?.map((date, idx) => ({
    date,
    rsi: marketData.historical.rsi[idx]
  })) || [];

  const getStatus = (rsi) => {
    if (!rsi) return 'neutral';
    if (rsi > 70) return 'overbought';
    if (rsi < 30) return 'oversold';
    return 'neutral';
  };

  return (
    <PanelContainer>
      <PanelTitle>Technical Indicators</PanelTitle>

      <IndicatorItem borderColor="#FF6B6B">
        <IndicatorLabel>RSI (14)</IndicatorLabel>
        <IndicatorValue color="#FF6B6B">
          <span>{indicators.rsi?.toFixed(2) || 'N/A'}</span>
          <StatusBadge type={getStatus(indicators.rsi)}>
            {getStatus(indicators.rsi) === 'overbought' ? '↑ OB' :
             getStatus(indicators.rsi) === 'oversold' ? '↓ OS' : '→ Neutral'}
          </StatusBadge>
        </IndicatorValue>
      </IndicatorItem>

      <IndicatorItem borderColor="#45B7D1">
        <IndicatorLabel>EMA (9/21)</IndicatorLabel>
        <IndicatorValue color="#45B7D1">
          <span>{indicators.ema_9?.toFixed(2) || 'N/A'}</span>
          <span style={{ fontSize: '10px', color: '#aaa' }}>/ {indicators.ema_21?.toFixed(2) || 'N/A'}</span>
        </IndicatorValue>
      </IndicatorItem>

      <IndicatorItem borderColor="#FFA07A">
        <IndicatorLabel>Volume Flow</IndicatorLabel>
        <IndicatorValue color="#FFA07A">
          {(indicators.volume_flow / 1000000).toFixed(2)}M
        </IndicatorValue>
      </IndicatorItem>

      <div style={{ fontSize: '11px', color: '#aaa', marginTop: '8px' }}>
        📊 RSI Levels: Overbought &gt;70 | Oversold &lt;30
      </div>
    </PanelContainer>
  );
}

export default TechnicalIndicators;
