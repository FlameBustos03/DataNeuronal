import React, { useState, useEffect } from 'react';
import styled from 'styled-components';
import Chart from 'react-apexcharts';

const DashboardContainer = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr));
  gap: 20px;
  padding: 24px;
  overflow-y: auto;
  flex: 1;
  animation: fadeIn 0.35s ease-out;
  margin: 0 auto;
  max-width: 1700px;
  width: 100%;
  position: relative;

  @keyframes fadeIn {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @media (max-width: 1200px) {
    grid-template-columns: 1fr;
    padding: 20px;
    gap: 16px;
  }

  @media (max-width: 600px) {
    padding: 12px;
    gap: 12px;
  }
`;

const ChartCard = styled.div`
  background: linear-gradient(135deg, rgba(15, 23, 42, 0.95) 0%, rgba(26, 42, 71, 0.95) 100%);
  border: 1px solid rgba(30, 144, 255, 0.3);
  border-radius: 20px;
  padding: 28px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4), inset 0 1px 1px rgba(255, 255, 255, 0.05);
  transition: all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
  position: relative;
  overflow: hidden;
  backdrop-filter: blur(10px);

  &::before {
    content: '';
    position: absolute;
    top: -50%;
    right: -50%;
    width: 300px;
    height: 300px;
    background: radial-gradient(circle, rgba(30, 144, 255, 0.15), transparent);
    opacity: 0;
    transition: opacity 0.4s;
  }

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(135deg, rgba(0, 212, 170, 0.05), transparent);
    opacity: 0;
    transition: opacity 0.4s;
    border-radius: 20px;
    pointer-events: none;
  }

  &:hover {
    border-color: rgba(30, 144, 255, 0.6);
    box-shadow: 0 20px 80px rgba(30, 144, 255, 0.35), inset 0 1px 1px rgba(255, 255, 255, 0.1);
    transform: translateY(-8px);

    &::before {
      opacity: 1;
    }

    &::after {
      opacity: 1;
    }
  }
`;

const ChartTitle = styled.h3`
  color: #e0e3ff;
  font-size: 20px;
  font-weight: 700;
  margin-bottom: 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  letter-spacing: -0.5px;
`;

const DashboardHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 20px;
  padding: 14px 16px;
  border-radius: 14px;
  background: rgba(30, 144, 255, 0.08);
  border: 1px solid rgba(30, 144, 255, 0.2);

  .title {
    font-size: 14px;
    font-weight: 700;
    color: #e0e3ff;
    text-transform: uppercase;
    letter-spacing: 0.6px;
  }

  .subtitle {
    font-size: 12px;
    color: #7a8aac;
    margin-top: 2px;
  }
`;

const HeaderChip = styled.span`
  padding: 6px 10px;
  border-radius: 6px;
  background: ${({ $demo }) =>
    $demo ? 'rgba(255, 167, 38, 0.16)' : 'rgba(0, 212, 170, 0.14)'};
  color: ${({ $demo }) => ($demo ? '#FFA726' : '#5fe3c8')};
  border: 1px solid
    ${({ $demo }) => ($demo ? 'rgba(255, 167, 38, 0.35)' : 'rgba(0, 212, 170, 0.3)')};
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.4px;
  text-transform: uppercase;
  white-space: nowrap;
`;

const StatsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px;
  margin-bottom: 24px;
  
  @media (max-width: 600px) {
    grid-template-columns: repeat(2, 1fr);
  }
`;

const StatCard = styled.div`
  background: linear-gradient(135deg, rgba(30, 144, 255, 0.12), rgba(0, 212, 170, 0.06));
  border: 1px solid rgba(30, 144, 255, 0.3);
  border-radius: 14px;
  padding: 16px;
  text-align: center;
  transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
  cursor: pointer;
  backdrop-filter: blur(8px);
  position: relative;
  overflow: hidden;

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(circle at top right, rgba(30, 144, 255, 0.1), transparent);
    opacity: 0;
    transition: opacity 0.3s;
  }

  &:hover {
    border-color: rgba(30, 144, 255, 0.6);
    box-shadow: 0 8px 24px rgba(30, 144, 255, 0.2);
    transform: translateY(-3px);
    background: linear-gradient(135deg, rgba(30, 144, 255, 0.18), rgba(0, 212, 170, 0.1));

    &::before {
      opacity: 1;
    }
  }

  & > div:first-child {
    font-size: 11px;
    color: #7a8aac;
    text-transform: uppercase;
    font-weight: 700;
    margin-bottom: 8px;
    letter-spacing: 0.6px;
    text-shadow: 0 2px 4px rgba(0, 0, 0, 0.3);
  }
  
  & > div:nth-child(2) {
    font-size: 22px;
    color: #e0e3ff;
    font-weight: 800;
    font-family: 'JetBrains Mono', 'Courier New', monospace;
    letter-spacing: -1px;
  }

  & > div:last-child {
    font-size: 10px;
    color: #7a8aac;
    margin-top: 8px;
    font-weight: 600;
  }
`;

const generateCandleData = (basePrice = 75) => {
  const data = [];
  let price = basePrice;
  for (let i = 0; i < 50; i++) {
    const change = (Math.random() - 0.5) * 2;
    price = Math.max(50, price + change);
    const open = price + (Math.random() - 0.5);
    const high = price + Math.abs(Math.random());
    const low = Math.max(price - Math.abs(Math.random()), price * 0.95);
    const close = price + (Math.random() - 0.5);
    
    data.push([new Date(Date.now() - (50 - i) * 3600000).getTime(), open, high, low, close]);
  }
  return data;
};

export default function MarketDashboard() {
  const [oilData] = useState(generateCandleData(78));
  const [usdData] = useState(generateCandleData(102));
  const [cryptoData] = useState(generateCandleData(5.8));
  const [stats, setStats] = useState({
    oil: { price: 78.45, change: 2.35, rsi: 68.5, volume: '125.3M', high: 80.2, low: 76.8 },
    usd: { price: 102.34, change: -0.56, rsi: 42.1, volume: '89.2M', high: 103.1, low: 101.2 },
    dydx: { price: 5.89, change: 1.23, rsi: 75.3, volume: '45.6M', high: 6.2, low: 5.4 }
  });

  useEffect(() => {
    const interval = setInterval(() => {
      setStats(prev => ({
        oil: {
          price: Math.max(75, Math.min(85, prev.oil.price + (Math.random() - 0.5) * 0.8)),
          change: prev.oil.change + (Math.random() - 0.5) * 0.15,
          rsi: Math.max(20, Math.min(80, prev.oil.rsi + (Math.random() - 0.5) * 2.5)),
          volume: (120 + Math.random() * 60).toFixed(1) + 'M',
          high: 80.5,
          low: 76.5
        },
        usd: {
          price: Math.max(100, Math.min(105, prev.usd.price + (Math.random() - 0.5) * 0.5)),
          change: prev.usd.change + (Math.random() - 0.5) * 0.12,
          rsi: Math.max(20, Math.min(80, prev.usd.rsi + (Math.random() - 0.5) * 2)),
          volume: (85 + Math.random() * 40).toFixed(1) + 'M',
          high: 103.2,
          low: 101.0
        },
        dydx: {
          price: Math.max(5, Math.min(6.5, prev.dydx.price + (Math.random() - 0.5) * 0.15)),
          change: prev.dydx.change + (Math.random() - 0.5) * 0.6,
          rsi: Math.max(20, Math.min(80, prev.dydx.rsi + (Math.random() - 0.5) * 3.5)),
          volume: (40 + Math.random() * 30).toFixed(1) + 'M',
          high: 6.3,
          low: 5.3
        }
      }));
    }, 2500);

    return () => clearInterval(interval);
  }, []);

  const candleOptions = {
    chart: {
      type: 'candlestick',
      toolbar: { show: false },
      background: 'transparent',
      sparkline: { enabled: false },
      animations: { enabled: true, speed: 800 }
    },
    xaxis: { 
      type: 'datetime',
      labels: { style: { colors: '#9aa5c1', fontSize: '12px' } }
    },
    yaxis: {
      labels: { style: { colors: '#9aa5c1', fontSize: '12px' } },
      tooltip: { enabled: true }
    },
    plotOptions: {
      candlestick: {
        colors: {
          upward: '#26a69a',
          downward: '#ef5350'
        },
        wick: { useFillColor: true }
      }
    },
    grid: { borderColor: '#2a3f5f', show: true, strokeDasharray: 4 },
    theme: { mode: 'dark' }
  };

  const areaOptions = {
    chart: {
      type: 'area',
      toolbar: { show: false },
      background: 'transparent',
      sparkline: { enabled: false },
      animations: { enabled: true, speed: 800 }
    },
    xaxis: {
      type: 'datetime',
      labels: { style: { colors: '#9aa5c1', fontSize: '12px' } }
    },
    yaxis: {
      labels: { style: { colors: '#9aa5c1', fontSize: '12px' } }
    },
    fill: {
      type: 'gradient',
      gradient: {
        shadeIntensity: 1,
        opacityFrom: 0.65,
        opacityTo: 0.05
      }
    },
    stroke: { curve: 'smooth', width: 2.5 },
    colors: ['#1e90ff'],
    grid: { borderColor: '#2a3f5f', strokeDasharray: 4 },
    theme: { mode: 'dark' }
  };

  const rsiOptions = {
    chart: {
      type: 'line',
      toolbar: { show: false },
      background: 'transparent',
      animations: { enabled: true, speed: 800 }
    },
    xaxis: {
      categories: ['OIL', 'USD', 'DYDX'],
      labels: { style: { colors: '#9aa5c1', fontSize: '12px' } }
    },
    yaxis: {
      min: 0,
      max: 100,
      labels: { style: { colors: '#9aa5c1', fontSize: '12px' } }
    },
    stroke: { curve: 'smooth', width: 3 },
    colors: ['#1e90ff'],
    grid: { borderColor: '#2a3f5f', strokeDasharray: 4 },
    theme: { mode: 'dark' },
    markers: { size: 8, hover: { size: 10 } },
    plotOptions: { line: { dataLabels: { enabled: false } } }
  };

  return (
    <DashboardContainer>
      <DashboardHeader>
        <div>
          <div className="title">Pulse de mercado</div>
          <div className="subtitle">
            Vista demo local: series sintetizadas mientras Yahoo Finance no entrega CL=F.
          </div>
        </div>
        <HeaderChip $demo>Demo data</HeaderChip>
      </DashboardHeader>

      {/* OIL Chart */}
      <ChartCard>
        <StatsGrid>
          <StatCard>
            <div>Precio</div>
            <div>${stats.oil.price.toFixed(2)}</div>
          </StatCard>
          <StatCard>
            <div>Cambio</div>
            <div style={{ color: stats.oil.change >= 0 ? '#26a69a' : '#ef5350' }}>
              {stats.oil.change > 0 ? '+' : ''}{stats.oil.change.toFixed(2)}%
            </div>
          </StatCard>
          <StatCard>
            <div>RSI(14)</div>
            <div>{stats.oil.rsi.toFixed(1)}</div>
          </StatCard>
          <StatCard>
            <div>Volumen</div>
            <div>{stats.oil.volume}</div>
          </StatCard>
        </StatsGrid>
        <ChartTitle>OIL — Crude</ChartTitle>
        <Chart
          options={candleOptions}
          series={[{ data: oilData }]}
          type="candlestick"
          height={320}
        />
      </ChartCard>

      {/* USD/INDEX Chart */}
      <ChartCard>
        <StatsGrid>
          <StatCard>
            <div>Precio</div>
            <div>${stats.usd.price.toFixed(2)}</div>
          </StatCard>
          <StatCard>
            <div>Cambio</div>
            <div style={{ color: stats.usd.change >= 0 ? '#26a69a' : '#ef5350' }}>
              {stats.usd.change > 0 ? '+' : ''}{stats.usd.change.toFixed(2)}%
            </div>
          </StatCard>
          <StatCard>
            <div>RSI(14)</div>
            <div>{stats.usd.rsi.toFixed(1)}</div>
          </StatCard>
          <StatCard>
            <div>Volumen</div>
            <div>{stats.usd.volume}</div>
          </StatCard>
        </StatsGrid>
        <ChartTitle>USD INDEX</ChartTitle>
        <Chart
          options={areaOptions}
          series={[{ name: 'Precio USD', data: usdData.map(d => ({ x: d[0], y: parseFloat(d[4].toFixed(2)) })) }]}
          type="area"
          height={320}
        />
      </ChartCard>

      {/* DYDX Chart */}
      <ChartCard>
        <StatsGrid>
          <StatCard>
            <div>Precio</div>
            <div>${stats.dydx.price.toFixed(2)}</div>
          </StatCard>
          <StatCard>
            <div>Cambio</div>
            <div style={{ color: stats.dydx.change >= 0 ? '#26a69a' : '#ef5350' }}>
              {stats.dydx.change > 0 ? '+' : ''}{stats.dydx.change.toFixed(2)}%
            </div>
          </StatCard>
          <StatCard>
            <div>RSI(14)</div>
            <div>{stats.dydx.rsi.toFixed(1)}</div>
          </StatCard>
          <StatCard>
            <div>Volumen</div>
            <div>{stats.dydx.volume}</div>
          </StatCard>
        </StatsGrid>
        <ChartTitle>DYDX</ChartTitle>
        <Chart
          options={areaOptions}
          series={[{ name: 'Precio DYDX', data: cryptoData.map(d => ({ x: d[0], y: parseFloat(d[4].toFixed(2)) })) }]}
          type="area"
          height={320}
        />
      </ChartCard>

      {/* RSI Comparison */}
      <ChartCard>
        <ChartTitle>RSI comparativo</ChartTitle>
        <Chart
          options={rsiOptions}
          series={[
            { name: 'RSI', data: [stats.oil.rsi, stats.usd.rsi, stats.dydx.rsi] }
          ]}
          type="line"
          height={320}
        />
      </ChartCard>
    </DashboardContainer>
  );
}
