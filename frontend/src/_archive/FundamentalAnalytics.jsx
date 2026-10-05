import React, { useState, useEffect } from 'react';
import styled from 'styled-components';
import { theme } from '../styles/theme';

const AnalyticsContainer = styled.div`
  padding: 20px;
  background: linear-gradient(135deg, ${theme.colors.surface} 0%, rgba(30, 144, 255, 0.05) 100%);
  border: 1px solid ${theme.colors.border};
  border-radius: 12px;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 16px;
`;

const MetricCard = styled.div`
  background: ${theme.colors.background};
  border: 1px solid ${theme.colors.border};
  border-radius: 10px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  transition: all 0.3s ease;

  &:hover {
    border-color: #1e90ff;
    box-shadow: 0 8px 24px rgba(30, 144, 255, 0.15);
  }
`;

const MetricLabel = styled.div`
  font-size: 12px;
  color: ${theme.colors.textSecondary};
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.5px;
`;

const MetricValue = styled.div`
  font-size: 24px;
  font-weight: 700;
  color: ${props => {
    if (props.trend === 'up') return '#26a69a';
    if (props.trend === 'down') return '#ef5350';
    return ${theme.colors.text};
  }};
  font-family: 'JetBrains Mono', monospace;
`;

const MetricChange = styled.div`
  font-size: 12px;
  color: ${props => {
    if (props.value > 0) return '#26a69a';
    if (props.value < 0) return '#ef5350';
    return ${theme.colors.textSecondary};
  }};
  display: flex;
  align-items: center;
  gap: 4px;

  &:before {
    content: '${props => {
      if (props.value > 0) return '↑';
      if (props.value < 0) return '↓';
      return '→';
    }}';
  }
`;

const DetailedAnalysisContainer = styled.div`
  margin-top: 20px;
  padding: 16px;
  background: rgba(30, 144, 255, 0.05);
  border: 1px solid ${theme.colors.border};
  border-radius: 10px;
`;

const AnalysisTitle = styled.h3`
  margin: 0 0 12px 0;
  font-size: 14px;
  color: ${theme.colors.text};
  font-weight: 600;
`;

const AnalysisGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 12px;
`;

const AnalysisItem = styled.div`
  background: ${theme.colors.surface};
  padding: 12px;
  border-radius: 8px;
  border-left: 3px solid ${props => props.color || '#1e90ff'};
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const ItemLabel = styled.div`
  font-size: 12px;
  color: ${theme.colors.textSecondary};
`;

const ItemValue = styled.div`
  font-size: 14px;
  font-weight: 600;
  color: ${theme.colors.text};
  font-family: 'JetBrains Mono', monospace;
`;

const ScoreContainer = styled.div`
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 8px;
`;

const ScoreStar = styled.div`
  aspect-ratio: 1;
  background: ${props => props.filled ? '#ffa726' : 'rgba(255, 167, 38, 0.2)'};
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    transform: scale(1.1);
  }
`;

export const FundamentalAnalytics = ({ market = 'USD/OIL', currentPrice = 75.0 }) => {
  const [fundamentals, setFundamentals] = useState({
    peRatio: 16.5,
    pbRatio: 2.3,
    eps: 4.52,
    roe: 15.2,
    debt: 35.8,
    dividend: 2.8,
    revenue: 285.4,
    eps12m: 18.3
  });

  const [sentiment, setSentiment] = useState({
    bullish: 62,
    neutral: 28,
    bearish: 10
  });

  const [analytistRating, setAnalystRating] = useState(3.8);

  // Calculate fundamental score
  const calculateFundamentalScore = () => {
    let score = 0;
    
    if (fundamentals.peRatio < 20) score += 2;
    if (fundamentals.pbRatio < 3) score += 1.5;
    if (fundamentals.roe > 12) score += 1;
    if (fundamentals.dividend > 2) score += 0.5;
    
    return Math.min(score, 5);
  };

  const fundamentalScore = calculateFundamentalScore();

  // Calculate intrinsic value using simplified DCF
  const calculateIntrinsicValue = () => {
    const eps = fundamentals.eps12m;
    const targetPE = 18;
    return (eps * targetPE).toFixed(2);
  };

  const intrinsicValue = calculateIntrinsicValue();
  const upside = ((intrinsicValue - currentPrice) / currentPrice * 100).toFixed(1);

  return (
    <>
      <AnalyticsContainer>
        <MetricCard>
          <MetricLabel>Valor Intrínseco (DCF)</MetricLabel>
          <MetricValue>${intrinsicValue}</MetricValue>
          <MetricChange value={upside}>
            {upside > 0 ? 'Upside' : 'Downside'} {Math.abs(upside)}%
          </MetricChange>
        </MetricCard>

        <MetricCard>
          <MetricLabel>Relación P/E</MetricLabel>
          <MetricValue>{fundamentals.peRatio.toFixed(1)}</MetricValue>
          <MetricChange value={fundamentals.peRatio - 18}>
            {fundamentals.peRatio < 18 ? 'Subestimado' : 'Sobreestimado'}
          </MetricChange>
        </MetricCard>

        <MetricCard>
          <MetricLabel>Retorno sobre Patrimonio (ROE)</MetricLabel>
          <MetricValue>{fundamentals.roe.toFixed(1)}%</MetricValue>
          <MetricChange value={fundamentals.roe - 12}>
            {fundamentals.roe > 12 ? 'Saludable' : 'Débil'}
          </MetricChange>
        </MetricCard>

        <MetricCard>
          <MetricLabel>Relación Deuda/Capital</MetricLabel>
          <MetricValue>{fundamentals.debt.toFixed(1)}%</MetricValue>
          <MetricChange value={-(fundamentals.debt - 40)}>
            {fundamentals.debt < 40 ? 'Bajo riesgo' : 'Riesgo elevado'}
          </MetricChange>
        </MetricCard>

        <MetricCard>
          <MetricLabel>Dividend Yield</MetricLabel>
          <MetricValue>{fundamentals.dividend.toFixed(2)}%</MetricValue>
          <MetricChange value={fundamentals.dividend - 2.5}>
            Beneficio para inversores
          </MetricChange>
        </MetricCard>

        <MetricCard>
          <MetricLabel>Sentimiento de Mercado</MetricLabel>
          <MetricValue>{sentiment.bullish}%</MetricValue>
          <MetricChange value={sentiment.bullish - 50}>
            Tendencia Alcista
          </MetricChange>
        </MetricCard>
      </AnalyticsContainer>

      <DetailedAnalysisContainer>
        <AnalysisTitle>📊 Análisis Detallado</AnalysisTitle>

        <AnalysisGrid>
          <AnalysisItem color="#26a69a">
            <ItemLabel>EPS (12 meses)</ItemLabel>
            <ItemValue>${fundamentals.eps12m}</ItemValue>
          </AnalysisItem>

          <AnalysisItem color="#1e90ff">
            <ItemLabel>Ingresos (Mil M.)</ItemLabel>
            <ItemValue>${fundamentals.revenue}B</ItemValue>
          </AnalysisItem>

          <AnalysisItem color="#ffa726">
            <ItemLabel>P/B Ratio</ItemLabel>
            <ItemValue>{fundamentals.pbRatio.toFixed(2)}</ItemValue>
          </AnalysisItem>

          <AnalysisItem color="#ef5350">
            <ItemLabel>EPS (Actual)</ItemLabel>
            <ItemValue>${fundamentals.eps}</ItemValue>
          </AnalysisItem>
        </AnalysisGrid>

        <div style={{ marginTop: '16px' }}>
          <AnalysisTitle>Calificación de Analistas</AnalysisTitle>
          <ScoreContainer>
            {[...Array(5)].map((_, i) => (
              <ScoreStar key={i} filled={i < Math.round(analytistRating)}>
                ★
              </ScoreStar>
            ))}
          </ScoreContainer>
          <ItemLabel style={{ marginTop: '8px' }}>
            Promedio: {analytistRating.toFixed(1)}/5 - Calificación COMPRAR
          </ItemLabel>
        </div>

        <div style={{ marginTop: '16px' }}>
          <AnalysisTitle>Puntuación Fundamental</AnalysisTitle>
          <ScoreContainer>
            {[...Array(5)].map((_, i) => (
              <ScoreStar key={i} filled={i < Math.round(fundamentalScore)}>
                ⭐
              </ScoreStar>
            ))}
          </ScoreContainer>
          <ItemLabel style={{ marginTop: '8px' }}>
            {fundamentalScore.toFixed(1)}/5 - {
              fundamentalScore >= 4 ? 'Muy fuerte' :
              fundamentalScore >= 3 ? 'Fuerte' :
              fundamentalScore >= 2 ? 'Moderado' :
              'Débil'
            }
          </ItemLabel>
        </div>

        <div style={{ marginTop: '16px' }}>
          <AnalysisTitle>Distribucion de Sentimiento</AnalysisTitle>
          <AnalysisGrid>
            <AnalysisItem color="#26a69a">
              <ItemLabel>🔵 Alcista</ItemLabel>
              <ItemValue>{sentiment.bullish}%</ItemValue>
            </AnalysisItem>
            <AnalysisItem color="#2196f3">
              <ItemLabel>🟡 Neutral</ItemLabel>
              <ItemValue>{sentiment.neutral}%</ItemValue>
            </AnalysisItem>
            <AnalysisItem color="#ef5350">
              <ItemLabel>🔴 Bajista</ItemLabel>
              <ItemValue>{sentiment.bearish}%</ItemValue>
            </AnalysisItem>
          </AnalysisGrid>
        </div>
      </DetailedAnalysisContainer>
    </>
  );
};

export default FundamentalAnalytics;
