import React, { useState } from 'react';
import styled from 'styled-components';
import { theme } from '../../styles/theme';
import { TrendingUp, TrendingDown, Volume2 } from 'lucide-react';

const DashboardContainer = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: ${theme.spacing.md};
  padding: ${theme.spacing.lg};
  overflow-y: auto;
  margin: 0 auto;
  max-width: 1600px;
  width: 100%;
`;

const Card = styled.div`
  background: linear-gradient(135deg, rgba(30, 144, 255, 0.08), rgba(0, 212, 170, 0.05));
  border: 1px solid rgba(30, 144, 255, 0.2);
  border-radius: 14px;
  padding: 20px;
  transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
  cursor: pointer;
  backdrop-filter: blur(10px);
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
    box-shadow: 0 12px 32px rgba(30, 144, 255, 0.2), inset 0 1px 2px rgba(255, 255, 255, 0.1);
    transform: translateY(-4px);
    background: linear-gradient(135deg, rgba(30, 144, 255, 0.12), rgba(0, 212, 170, 0.08));

    &::before {
      opacity: 1;
    }
  }
`;

const Badge = styled.span`
  background: ${({ $type }) => {
    switch ($type) {
      case 'oil':
        return 'rgba(255, 167, 38, 0.2)';
      case 'usd':
        return 'rgba(30, 144, 255, 0.2)';
      case 'trending':
        return 'rgba(38, 166, 154, 0.2)';
      default:
        return 'rgba(30, 144, 255, 0.15)';
    }
  }};
  color: ${({ $type }) => {
    switch ($type) {
      case 'oil':
        return theme.colors.warning;
      case 'usd':
        return theme.colors.primary;
      case 'trending':
        return theme.colors.success;
      default:
        return theme.colors.textSecondary;
    }
  }};
  padding: ${theme.spacing.sm} ${theme.spacing.md};
  border-radius: ${theme.radius.sm};
  font-size: ${theme.fonts.size.xs};
  font-weight: ${theme.fonts.weight.semibold};
  text-transform: uppercase;
`;

const CardHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${theme.spacing.sm};
  margin-bottom: ${theme.spacing.md};
`;

const AssetName = styled.div`
  font-size: ${theme.fonts.size.md};
  font-weight: ${theme.fonts.weight.bold};
  color: ${theme.colors.text};
`;

const PriceSection = styled.div`
  display: flex;
  align-items: baseline;
  gap: ${theme.spacing.md};
  margin: ${theme.spacing.lg} 0;
`;

const Price = styled.div`
  font-size: ${theme.fonts.size['4xl']};
  font-weight: ${theme.fonts.weight.bold};
  color: ${theme.colors.text};
  font-family: ${theme.fonts.family.mono};
`;

const PriceChange = styled.div`
  display: flex;
  align-items: center;
  gap: ${theme.spacing.sm};
  font-size: ${theme.fonts.size.lg};
  font-weight: ${theme.fonts.weight.semibold};
  color: ${({ $direction }) => ($direction === 'up' ? theme.colors.success : theme.colors.danger)};

  svg {
    width: 20px;
    height: 20px;
  }
`;

const Stats = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: ${theme.spacing.md};
  margin-top: ${theme.spacing.lg};
  padding-top: ${theme.spacing.lg};
  border-top: 1px solid ${theme.colors.border};
`;

const Stat = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${theme.spacing.sm};
`;

const StatLabel = styled.div`
  font-size: ${theme.fonts.size.sm};
  color: ${theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.5px;
`;

const StatValue = styled.div`
  font-size: ${theme.fonts.size.lg};
  font-weight: ${theme.fonts.weight.semibold};
  color: ${theme.colors.text};
  font-family: ${theme.fonts.family.mono};
`;

const Indicator = styled.div`
  display: inline-flex;
  align-items: center;
  gap: ${theme.spacing.sm};
  padding: ${theme.spacing.sm} ${theme.spacing.md};
  background: ${({ $status }) => {
    if ($status === 'overbought') return 'rgba(239, 83, 80, 0.1)';
    if ($status === 'oversold') return 'rgba(38, 166, 154, 0.1)';
    return 'rgba(66, 165, 245, 0.1)';
  }};
  border-radius: ${theme.radius.sm};
  font-size: ${theme.fonts.size.sm};
  font-weight: ${theme.fonts.weight.semibold};
  color: ${({ $status }) => {
    if ($status === 'overbought') return theme.colors.danger;
    if ($status === 'oversold') return theme.colors.success;
    return theme.colors.info;
  }};
  margin-top: ${theme.spacing.md};
`;

export const TradingDashboard = ({ marketData }) => {
  const [assets] = useState([
    {
      id: 'oil',
      name: 'OIL',
      symbol: 'CL=F',
      price: 78.45,
      change: 2.35,
      changePercent: 3.09,
      volume: '125.3M',
      rsi: 68,
      status: 'neutral',
    },
    {
      id: 'usd',
      name: 'USD/INDEX',
      symbol: 'USDX',
      price: 102.34,
      change: -0.56,
      changePercent: -0.54,
      volume: '89.2M',
      rsi: 42,
      status: 'neutral',
    },
    {
      id: 'dydx',
      name: 'DYDX',
      symbol: 'DYDX/USD',
      price: 5.89,
      change: 1.23,
      changePercent: 26.45,
      volume: '45.6M',
      rsi: 75,
      status: 'overbought',
    },
  ]);

  const getRsiStatus = (rsi) => {
    if (rsi > 70) return 'overbought';
    if (rsi < 30) return 'oversold';
    return 'neutral';
  };

  return (
    <DashboardContainer>
      {assets.map((asset) => (
        <Card key={asset.id}>
          <CardHeader>
            <AssetName>{asset.name}</AssetName>
            <Badge $type={asset.id}>{asset.symbol}</Badge>
          </CardHeader>

          <PriceSection>
            <Price>${asset.price.toFixed(2)}</Price>
            <PriceChange $direction={asset.change >= 0 ? 'up' : 'down'}>
              {asset.change >= 0 ? <TrendingUp /> : <TrendingDown />}
              {Math.abs(asset.change).toFixed(2)} ({asset.changePercent.toFixed(2)}%)
            </PriceChange>
          </PriceSection>

          <Stats>
            <Stat>
              <StatLabel>
                <Volume2 style={{ display: 'inline', marginRight: '4px' }} />
                Volumen
              </StatLabel>
              <StatValue>{asset.volume}</StatValue>
            </Stat>
            <Stat>
              <StatLabel>RSI</StatLabel>
              <StatValue>{asset.rsi.toFixed(0)}</StatValue>
            </Stat>
          </Stats>

          <Indicator $status={getRsiStatus(asset.rsi)}>
            {getRsiStatus(asset.rsi) === 'overbought' && '🔴 Sobrecomprado'}
            {getRsiStatus(asset.rsi) === 'oversold' && '🟢 Sobrevendido'}
            {getRsiStatus(asset.rsi) === 'neutral' && '🔵 Neutral'}
          </Indicator>
        </Card>
      ))}
    </DashboardContainer>
  );
};

export default TradingDashboard;
