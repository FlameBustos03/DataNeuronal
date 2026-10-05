import React, { useState, useEffect, useRef } from 'react';
import styled from 'styled-components';
import { theme } from '../styles/theme';
import { X, TrendingUp, TrendingDown } from 'lucide-react';

const PageContainer = styled.div`
  padding: ${theme.spacing.lg};
  height: calc(100vh - 125px);
  overflow-y: auto;
`;

const Header = styled.div`
  margin-bottom: ${theme.spacing.xl};
  
  h1 {
    font-size: ${theme.fonts.size['3xl']};
    font-weight: ${theme.fonts.weight.bold};
    background: linear-gradient(135deg, #1e90ff 0%, #00d4aa 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    margin-bottom: ${theme.spacing.md};
  }

  p {
    color: ${theme.colors.textSecondary};
    font-size: ${theme.fonts.size.md};
  }
`;

const GridContainer = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(500px, 1fr));
  gap: ${theme.spacing.lg};
  margin-bottom: ${theme.spacing.xl};

  @media (max-width: 1100px) {
    grid-template-columns: 1fr;
  }
`;

const AssetVisualization = styled.div`
  background: linear-gradient(135deg, rgba(15, 20, 35, 0.8), rgba(15, 25, 50, 0.8));
  border: 2px solid ${props => 
    props.$sentiment === 'bullish' 
      ? 'rgba(38, 166, 154, 0.5)' 
      : 'rgba(239, 83, 80, 0.5)'
  };
  border-radius: ${theme.radius.lg};
  padding: ${theme.spacing.lg};
  backdrop-filter: blur(10px);
  position: relative;
  overflow: hidden;

  &::before {
    content: '';
    position: absolute;
    top: -50%;
    right: -50%;
    width: 100%;
    height: 100%;
    background: radial-gradient(circle, ${props => 
      props.$sentiment === 'bullish' 
        ? 'rgba(38, 166, 154, 0.1)' 
        : 'rgba(239, 83, 80, 0.1)'
    }, transparent);
    pointer-events: none;
  }
`;

const AssetHeader = styled.div`
  display: flex;
  align-items: center;
  gap: ${theme.spacing.md};
  margin-bottom: ${theme.spacing.lg};
  position: relative;
  z-index: 1;

  h2 {
    font-size: ${theme.fonts.size.xl};
    font-weight: ${theme.fonts.weight.bold};
    color: ${theme.colors.text};
    display: flex;
    align-items: center;
    gap: ${theme.spacing.sm};

    svg {
      width: 24px;
      height: 24px;
      color: ${props => props.$color};
    }
  }

  .price {
    font-size: ${theme.fonts.size.lg};
    font-weight: ${theme.fonts.weight.bold};
    color: ${theme.colors.primary};
    margin-left: auto;
  }
`;

const CanvasWrapper = styled.div`
  position: relative;
  width: 100%;
  height: 300px;
  background: rgba(0, 0, 0, 0.3);
  border-radius: ${theme.radius.md};
  overflow: hidden;
  margin-bottom: ${theme.spacing.lg};

  canvas {
    display: block;
    width: 100%;
    height: 100%;
    cursor: pointer;
    pointer-events: auto;
  }
`;

const Stats = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: ${theme.spacing.md};
  position: relative;
  z-index: 1;

  .stat {
    background: rgba(30, 144, 255, 0.1);
    border: 1px solid rgba(30, 144, 255, 0.3);
    border-radius: ${theme.radius.md};
    padding: ${theme.spacing.md};

    .label {
      font-size: ${theme.fonts.size.xs};
      color: ${theme.colors.textMuted};
      margin-bottom: ${theme.spacing.xs};
      text-transform: uppercase;
    }

    .value {
      font-size: ${theme.fonts.size.lg};
      font-weight: ${theme.fonts.weight.bold};
      color: ${props => props.$color || theme.colors.primary};
    }
  }
`;

const DetailModal = styled.div`
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.85);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  animation: fadeIn 0.3s ease-out;

  @keyframes fadeIn {
    from { opacity: 0; transform: scale(0.95); }
    to { opacity: 1; transform: scale(1); }
  }
`;

const ModalContent = styled.div`
  background: linear-gradient(135deg, ${theme.colors.surface}, rgba(15, 25, 50, 0.95));
  border: 1px solid ${theme.colors.border};
  border-radius: ${theme.radius.lg};
  padding: ${theme.spacing.xl};
  max-width: 600px;
  width: 90%;
  max-height: 80vh;
  overflow-y: auto;
  position: relative;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.8);

  button {
    position: absolute;
    top: ${theme.spacing.lg};
    right: ${theme.spacing.lg};
    background: none;
    border: none;
    color: ${theme.colors.textMuted};
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all ${theme.transitions.fast};

    &:hover {
      color: ${theme.colors.danger};
      transform: rotate(90deg);
    }
  }
`;

const ModalTitle = styled.h3`
  font-size: ${theme.fonts.size['2xl']};
  font-weight: ${theme.fonts.weight.bold};
  color: ${theme.colors.text};
  display: flex;
  align-items: center;
  gap: ${theme.spacing.md};
  margin-bottom: ${theme.spacing.lg};
  margin-top: ${theme.spacing.lg};

  svg {
    width: 28px;
    height: 28px;
  }
`;

const Section = styled.div`
  margin-bottom: ${theme.spacing.lg};
  padding-bottom: ${theme.spacing.lg};
  border-bottom: 1px solid ${theme.colors.border};

  &:last-child {
    border-bottom: none;
    margin-bottom: 0;
    padding-bottom: 0;
  }

  h4 {
    font-size: ${theme.fonts.size.md};
    font-weight: ${theme.fonts.weight.semibold};
    color: ${theme.colors.text};
    margin-bottom: ${theme.spacing.md};
  }

  p {
    color: ${theme.colors.textSecondary};
    line-height: 1.6;
  }
`;

const StatGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: ${theme.spacing.md};

  .stat-item {
    background: rgba(30, 144, 255, 0.1);
    border-left: 3px solid ${props => props.$color || theme.colors.primary};
    padding: ${theme.spacing.md};
    border-radius: ${theme.radius.sm};

    .label {
      font-size: ${theme.fonts.size.sm};
      color: ${theme.colors.textSecondary};
      margin-bottom: ${theme.spacing.xs};
    }

    .value {
      font-size: ${theme.fonts.size.lg};
      font-weight: ${theme.fonts.weight.bold};
      color: ${theme.colors.text};
    }
  }
`;

const Button = styled.button`
  background: linear-gradient(135deg, #1e90ff, #00d4aa);
  border: none;
  color: white;
  padding: ${theme.spacing.md} ${theme.spacing.lg};
  border-radius: ${theme.radius.md};
  font-weight: ${theme.fonts.weight.semibold};
  cursor: pointer;
  width: 100%;
  margin-top: ${theme.spacing.lg};
  transition: all ${theme.transitions.fast};

  &:hover {
    transform: translateY(-2px);
    box-shadow: 0 8px 20px rgba(30, 144, 255, 0.4);
  }
`;

// Datos de activos
const ASSETS = [
  {
    id: 'oil',
    name: 'Petróleo',
    symbol: 'OIL',
    rsi: 65,
    price: 78.45,
    change: 2.43,
    volume: 2500000,
    sentiment: 'bullish',
    reason: 'Tensiones geopolíticas aumentan demanda',
    description: 'El mercado del petróleo está mostrando fortaleza debido a reportes de reducción de producción y tensiones geopolíticas.',
    color: '#26A69A'
  },
  {
    id: 'usd',
    name: 'USD Index',
    symbol: 'DXY',
    rsi: 55,
    price: 104.32,
    change: -1.12,
    volume: 1800000,
    sentiment: 'neutral',
    reason: 'Consolidación en nivel técnico',
    description: 'El dólar mantiene consolidación en los 104 puntos con expectativas de decisiones de tasas.',
    color: '#1E90FF'
  },
  {
    id: 'gold',
    name: 'Oro',
    symbol: 'GOLD',
    rsi: 35,
    price: 1920.50,
    change: -2.87,
    volume: 1200000,
    sentiment: 'bearish',
    reason: 'Presión por tasas más altas',
    description: 'El oro está bajista por las expectativas de tasas de interés más altas que reducen demanda de activos refugio.',
    color: '#EF5350'
  },
  {
    id: 'btc',
    name: 'Bitcoin',
    symbol: 'BTC',
    rsi: 72,
    price: 42150.00,
    change: 5.32,
    volume: 3200000,
    sentiment: 'bullish',
    reason: 'Adopción institucional y reducción de oferta',
    description: 'Bitcoin se fortalece con creciente adopción institucional y próximo halving.',
    color: '#FFB800'
  }
];

// Componente para cada visualización de activo
const AssetBubbleVisualization = ({ asset, onSelectAsset }) => {
  const canvasRef = useRef(null);
  const [selectedNode, setSelectedNode] = useState(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;

    // Crear nodos en una disposición circular fija
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    const radius = Math.min(canvas.width, canvas.height) * 0.3;
    
    const nodes = [];
    const nodeCount = 6; // 6 nodos por activo para mejor visibilidad
    
    for (let i = 0; i < nodeCount; i++) {
      const angle = (i / nodeCount) * Math.PI * 2;
      const x = centerX + Math.cos(angle) * radius;
      const y = centerY + Math.sin(angle) * radius;
      
      nodes.push({
        x,
        y,
        baseX: x,
        baseY: y,
        radius: 12,
        asset: asset,
        id: i,
        vx: (Math.random() - 0.5) * 0.3,
        vy: (Math.random() - 0.5) * 0.3
      });
    }

    // Nodo central
    const centerNode = {
      x: centerX,
      y: centerY,
      baseX: centerX,
      baseY: centerY,
      radius: 16,
      asset: asset,
      id: 'center',
      isCenter: true
    };

    let animationFrame;
    let time = 0;
    void time;

    const drawConnections = () => {
      ctx.strokeStyle = `rgba(${asset.sentiment === 'bullish' ? '38, 166, 154' : asset.sentiment === 'bearish' ? '239, 83, 80' : '30, 144, 255'}, 0.3)`;
      ctx.lineWidth = 1;

      // Conectar cada nodo con el centro
      nodes.forEach(node => {
        ctx.beginPath();
        ctx.moveTo(centerNode.x, centerNode.y);
        ctx.lineTo(node.x, node.y);
        ctx.stroke();
      });

      // Conectar nodos adyacentes
      for (let i = 0; i < nodes.length; i++) {
        const current = nodes[i];
        const next = nodes[(i + 1) % nodes.length];
        ctx.beginPath();
        ctx.moveTo(current.x, current.y);
        ctx.lineTo(next.x, next.y);
        ctx.stroke();
      }
    };

    const drawNode = (node, isHovered = false) => {
      const gradient = ctx.createRadialGradient(node.x, node.y, 0, node.x, node.y, node.radius * 2);
      
      if (node.isCenter) {
        gradient.addColorStop(0, asset.sentiment === 'bullish' ? '#26A69A' : asset.sentiment === 'bearish' ? '#EF5350' : '#1E90FF');
        gradient.addColorStop(1, `rgba(${asset.sentiment === 'bullish' ? '38, 166, 154' : asset.sentiment === 'bearish' ? '239, 83, 80' : '30, 144, 255'}, 0.3)`);
      } else {
        gradient.addColorStop(0, isHovered ? '#FFD700' : (asset.sentiment === 'bullish' ? '#26A69A' : asset.sentiment === 'bearish' ? '#EF5350' : '#1E90FF'));
        gradient.addColorStop(1, `rgba(${asset.sentiment === 'bullish' ? '38, 166, 154' : asset.sentiment === 'bearish' ? '239, 83, 80' : '30, 144, 255'}, 0.2)`);
      }

      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
      ctx.fill();

      // Borde
      ctx.strokeStyle = isHovered ? '#FFD700' : (asset.sentiment === 'bullish' ? '#26A69A' : asset.sentiment === 'bearish' ? '#EF5350' : '#1E90FF');
      ctx.lineWidth = isHovered ? 3 : 2;
      ctx.stroke();

      // Glow effect
      if (isHovered) {
        ctx.strokeStyle = `rgba(255, 215, 0, 0.5)`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius + 8, 0, Math.PI * 2);
        ctx.stroke();
      }
    };

    const animate = () => {
      // Limpiar canvas
      ctx.fillStyle = 'rgba(15, 20, 35, 0.1)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      time += 0.005;

      // Actualizar posiciones de nodos con movimiento suave
      nodes.forEach(node => {
        node.vx += (Math.random() - 0.5) * 0.05;
        node.vy += (Math.random() - 0.5) * 0.05;
        node.vx *= 0.95;
        node.vy *= 0.95;

        node.x += node.vx;
        node.y += node.vy;

        // Mantener dentro de limites
        const dx = node.x - centerNode.x;
        const dy = node.y - centerNode.y;
        const dist = Math.hypot(dx, dy);

        if (dist > radius + 20) {
          const angle = Math.atan2(dy, dx);
          node.x = centerNode.x + Math.cos(angle) * (radius + 15);
          node.y = centerNode.y + Math.sin(angle) * (radius + 15);
          node.vx *= -0.5;
          node.vy *= -0.5;
        }
      });

      // Dibujar conexiones
      drawConnections();

      // Dibujar nodos
      nodes.forEach(node => {
        drawNode(node, selectedNode && selectedNode.id === node.id);
      });
      drawNode(centerNode);

      animationFrame = requestAnimationFrame(animate);
    };

    animate();

    const handleCanvasClick = (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      // Chequear click en nodos
      for (let node of [...nodes, centerNode]) {
        const dist = Math.hypot(node.x - x, node.y - y);
        if (dist < node.radius + 5) {
          setSelectedNode(node);
          onSelectAsset(asset);
          console.log('Nodo seleccionado:', node);
          break;
        }
      }
    };

    canvas.addEventListener('click', handleCanvasClick);

    return () => {
      cancelAnimationFrame(animationFrame);
      canvas.removeEventListener('click', handleCanvasClick);
    };
  }, [asset, selectedNode, onSelectAsset]);

  return (
    <CanvasWrapper>
      <canvas ref={canvasRef} />
    </CanvasWrapper>
  );
};

export const ImprovedBubbleMap = () => {
  const [selectedAsset, setSelectedAsset] = useState(ASSETS[0]);

  return (
    <PageContainer>
      <Header>
        <h1>🌳 Mapa Neural de Activos</h1>
        <p>Selecciona cualquier burbuja para ver información detallada del activo</p>
      </Header>

      <GridContainer>
        {ASSETS.map(asset => (
          <AssetVisualization key={asset.id} $sentiment={asset.sentiment}>
            <AssetHeader $color={asset.color}>
              <h2>
                {asset.sentiment === 'bullish' ? <TrendingUp /> : <TrendingDown />}
                {asset.name}
              </h2>
              <div className="price">${asset.price.toFixed(2)}</div>
            </AssetHeader>

            <AssetBubbleVisualization 
              asset={asset}
              onSelectAsset={setSelectedAsset}
            />

            <Stats>
              <div className="stat">
                <div className="label">RSI</div>
                <div className="value" style={{ color: asset.rsi > 70 ? '#26A69A' : asset.rsi < 30 ? '#EF5350' : '#1E90FF' }}>
                  {asset.rsi}
                </div>
              </div>
              <div className="stat">
                <div className="label">Cambio 24h</div>
                <div className="value" style={{ color: asset.change > 0 ? '#26A69A' : '#EF5350' }}>
                  {asset.change > 0 ? '+' : ''}{asset.change}%
                </div>
              </div>
              <div className="stat">
                <div className="label">Volumen</div>
                <div className="value">{(asset.volume / 1000000).toFixed(1)}M</div>
              </div>
              <div className="stat">
                <div className="label">Sentimiento</div>
                <div className="value" style={{ color: asset.color }}>
                  {asset.sentiment === 'bullish' ? '📈' : asset.sentiment === 'bearish' ? '📉' : '➡️'} {asset.sentiment === 'bullish' ? 'Alcista' : asset.sentiment === 'bearish' ? 'Bajista' : 'Neutral'}
                </div>
              </div>
            </Stats>
          </AssetVisualization>
        ))}
      </GridContainer>

      {selectedAsset && (
        <DetailModal onClick={() => setSelectedAsset(null)}>
          <ModalContent onClick={e => e.stopPropagation()}>
            <button onClick={() => setSelectedAsset(null)}>
              <X size={24} />
            </button>

            <ModalTitle>
              {selectedAsset.sentiment === 'bullish' ? <TrendingUp color="#26A69A" /> : <TrendingDown color="#EF5350" />}
              {selectedAsset.name} ({selectedAsset.symbol})
            </ModalTitle>

            <Section>
              <h4>📊 Datos Actuales</h4>
              <StatGrid $color={selectedAsset.color}>
                <div className="stat-item">
                  <div className="label">Precio</div>
                  <div className="value">${selectedAsset.price.toFixed(2)}</div>
                </div>
                <div className="stat-item">
                  <div className="label">Cambio 24h</div>
                  <div className="value" style={{ color: selectedAsset.change > 0 ? '#26A69A' : '#EF5350' }}>
                    {selectedAsset.change > 0 ? '+' : ''}{selectedAsset.change}%
                  </div>
                </div>
                <div className="stat-item">
                  <div className="label">RSI</div>
                  <div className="value">{selectedAsset.rsi}</div>
                </div>
                <div className="stat-item">
                  <div className="label">Volumen</div>
                  <div className="value">{(selectedAsset.volume / 1000000).toFixed(2)}M</div>
                </div>
              </StatGrid>
            </Section>

            <Section>
              <h4>💡 Análisis</h4>
              <p><strong>Razón:</strong> {selectedAsset.reason}</p>
              <p style={{ marginTop: theme.spacing.md }}>{selectedAsset.description}</p>
            </Section>

            <Section>
              <h4>📈 Recomendación</h4>
              <p>
                {selectedAsset.sentiment === 'bullish' 
                  ? '✅ Tendencia alcista detectada. Considera posiciones de compra si el momentum continúa.'
                  : selectedAsset.sentiment === 'bearish'
                  ? '⚠️ Tendencia bajista detectada. Recomienda precaución antes de nuevas posiciones.'
                  : '➡️ Consolidación en curso. Espera confirmación antes de tomar posiciones.'}
              </p>
            </Section>

            <Button onClick={() => setSelectedAsset(null)}>
              Ver Gráfico Completo
            </Button>
          </ModalContent>
        </DetailModal>
      )}
    </PageContainer>
  );
};

export const generateAssetNodes = (assets, width, height) => {
  const nodes = [];
  const nodesByAsset = 12; // Nodos por activo
  
  assets.forEach((asset, idx) => {
    const sectorAngle = (idx / assets.length) * Math.PI * 2;
    const sectorRadius = 150;
    const centerX = width / 2 + Math.cos(sectorAngle) * sectorRadius;
    const centerY = height / 2 + Math.sin(sectorAngle) * sectorRadius;

    for (let i = 0; i < nodesByAsset; i++) {
      const angle = Math.random() * Math.PI * 2;
      const distance = Math.random() * 100;
      
      nodes.push({
        x: centerX + Math.cos(angle) * distance,
        y: centerY + Math.sin(angle) * distance,
        vx: (Math.random() - 0.5) * 2,
        vy: (Math.random() - 0.5) * 2,
        radius: 5 + Math.random() * 6,
        asset: asset,
        color: asset.sentiment === 'bullish' ? '#26A69A' : asset.sentiment === 'bearish' ? '#EF5350' : '#1E90FF',
        activity: Math.random(),
      });
    }
  });

  return nodes;
};

export const generateConnections = (nodes) => {
  const connections = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    const connectCount = 1 + Math.floor(Math.random() * 3);
    for (let j = 0; j < connectCount; j++) {
      const targetIdx = Math.min(i + 1 + Math.floor(Math.random() * 10), nodes.length - 1);
      if (targetIdx !== i && nodes[i].asset.id === nodes[targetIdx].asset.id) {
        connections.push({
          from: i,
          to: targetIdx,
          strength: Math.random() * 0.8,
          active: Math.random() > 0.3,
        });
      }
    }
  }
  return connections;
};

export const drawConnections = (ctx, nodes, connections, timeValue = 0) => {
  connections.forEach((conn) => {
    const fromNode = nodes[conn.from];
    const toNode = nodes[conn.to];

    const opacity = conn.active ? 0.3 + Math.sin(timeValue * 2 + conn.from) * 0.2 : 0.05;
    ctx.strokeStyle = `rgba(${fromNode.color === '#26A69A' ? '38, 166, 154' : fromNode.color === '#EF5350' ? '239, 83, 80' : '30, 144, 255'}, ${opacity})`;
    ctx.lineWidth = conn.strength * 2;
    ctx.beginPath();
    ctx.moveTo(fromNode.x, fromNode.y);
    ctx.lineTo(toNode.x, toNode.y);
    ctx.stroke();
  });
};

export const drawNodes = (ctx, nodes, timeValue = 0) => {
  nodes.forEach((node, idx) => {
    const rgb = node.color === '#26A69A' ? '38, 166, 154' : node.color === '#EF5350' ? '239, 83, 80' : '30, 144, 255';
    
    const glowOpacity = 0.3 + Math.sin(timeValue * 3 + idx) * 0.2;
    ctx.fillStyle = `rgba(${rgb}, ${glowOpacity * 0.5})`;
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.radius * 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgb(${rgb})`;
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
    ctx.fill();

    if (node.activity > 0.5) {
      ctx.strokeStyle = `rgba(${rgb}, ${node.activity * 0.6})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
};

export const updateNodes = (nodes, width, height) => {
  nodes.forEach((node) => {
    node.x += node.vx * 0.5;
    node.y += node.vy * 0.5;

    if (node.x < 0 || node.x > width) node.vx *= -1;
    if (node.y < 0 || node.y > height) node.vy *= -1;

    node.x = Math.max(0, Math.min(width, node.x));
    node.y = Math.max(0, Math.min(height, node.y));

    node.activity = Math.max(0, node.activity - 0.02);
    if (Math.random() > 0.95) {
      node.activity = Math.random();
    }
  });
}

export default ImprovedBubbleMap;
