import React, { useState, useEffect, useRef } from 'react';
import styled from 'styled-components';
import { theme } from '../styles/theme';

const ContainerWrapper = styled.div`
  width: 100%;
  height: 600px;
  background: linear-gradient(135deg, rgba(30, 144, 255, 0.08), rgba(0, 212, 170, 0.05));
  border: 1px solid rgba(30, 144, 255, 0.2);
  border-radius: 16px;
  position: relative;
  overflow: hidden;
  margin-bottom: 32px;
  backdrop-filter: blur(10px);

  canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
`;

const Legend = styled.div`
  position: absolute;
  bottom: 20px;
  left: 20px;
  background: rgba(15, 23, 42, 0.95);
  border: 1px solid rgba(30, 144, 255, 0.3);
  border-radius: 14px;
  padding: 18px;
  max-width: 300px;
  z-index: 10;
  backdrop-filter: blur(20px);
  box-shadow: 0 8px 32px rgba(30, 144, 255, 0.2), inset 0 1px 1px rgba(255, 255, 255, 0.1);

  h4 {
    background: linear-gradient(135deg, #1e90ff 0%, #00d4aa 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    font-size: 12px;
    font-weight: 700;
    margin-bottom: 12px;
    text-transform: uppercase;
    letter-spacing: 1px;
  }
`;

const LegendItem = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12px;
  color: rgba(224, 227, 255, 0.8);
  margin-bottom: 8px;
  padding: 6px;
  border-radius: 8px;
  transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);

  &:hover {
    background: rgba(30, 144, 255, 0.1);
    color: rgba(224, 227, 255, 1);
  }

  .dot {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    flex-shrink: 0;
    background: ${props => props.color};
    box-shadow: 0 0 12px ${props => props.color}, inset 0 1px 2px rgba(255, 255, 255, 0.3);
  }
`;

const Stats = styled.div`
  position: absolute;
  top: 20px;
  right: 20px;
  background: rgba(15, 23, 42, 0.95);
  border: 1px solid rgba(30, 144, 255, 0.3);
  border-radius: 14px;
  padding: 18px;
  z-index: 10;
  backdrop-filter: blur(20px);
  box-shadow: 0 8px 32px rgba(30, 144, 255, 0.2), inset 0 1px 1px rgba(255, 255, 255, 0.1);
`;

const StatItem = styled.div`
  color: rgba(224, 227, 255, 0.8);
  font-size: 13px;
  margin-bottom: 10px;
  padding: 8px;
  border-radius: 8px;
  transition: all 0.3s;

  &:hover {
    background: rgba(30, 144, 255, 0.1);
    color: rgba(224, 227, 255, 1);
  }

  .label {
    color: rgba(154, 165, 193, 0.7);
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .value {
    color: ${theme.colors.primary};
    font-weight: 600;
    margin-top: 4px;
  }
`;

export const BubbleMap = ({ title = 'Neural Network Visualization' }) => {
  const canvasRef = useRef(null);
  const [stats, setStats] = useState({ nodes: 0, connections: 0, clusters: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;

    const nodes = generateNodes(80, canvas.width, canvas.height);
    const connections = generateConnections(nodes);
    
    setStats({
      nodes: nodes.length,
      connections: connections.length,
      clusters: Math.floor(nodes.length / 12),
    });

    let animationFrame = null;
    let time = 0;

    const animate = () => {
      // Clear canvas with fade effect
      ctx.fillStyle = 'rgba(15, 20, 35, 0.1)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      time += 0.005;

      // Draw connections
      drawConnections(ctx, nodes, connections, time);

      // Draw nodes
      drawNodes(ctx, nodes, time);

      // Update node positions
      updateNodes(nodes, canvas.width, canvas.height, time);

      animationFrame = requestAnimationFrame(animate);
    };

    animate();

    const handleResize = () => {
      canvas.width = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
    };

    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animationFrame);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <ContainerWrapper>
      <canvas ref={canvasRef} />

      <Stats>
        <StatItem>
          <div className="label">🔵 Nodos</div>
          <div className="value">{stats.nodes}</div>
        </StatItem>
        <StatItem>
          <div className="label">🔗 Conexiones</div>
          <div className="value">{stats.connections}</div>
        </StatItem>
        <StatItem>
          <div className="label">📊 Clusters</div>
          <div className="value">{stats.clusters}</div>
        </StatItem>
      </Stats>

      <Legend>
        <h4>Leyenda</h4>
        <LegendItem color="#1E90FF">
          <div className="dot" />
          Nodo Entrada
        </LegendItem>
        <LegendItem color="#00D4AA">
          <div className="dot" />
          Nodo Oculto
        </LegendItem>
        <LegendItem color="#FFA726">
          <div className="dot" />
          Nodo Salida
        </LegendItem>
        <LegendItem color="#26A69A">
          <div className="dot" />
          Nodo Crítico
        </LegendItem>
      </Legend>
    </ContainerWrapper>
  );
};

function generateNodes(count, width, height) {
  const nodes = [];
  for (let i = 0; i < count; i++) {
    nodes.push({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 2,
      vy: (Math.random() - 0.5) * 2,
      radius: 4 + Math.random() * 6,
      type: i < 8 ? 'input' : i < 68 ? 'hidden' : 'output',
      activity: Math.random(),
      originalX: 0,
      originalY: 0,
    });
  }
  return nodes;
}

function generateConnections(nodes) {
  const connections = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    const connectCount = 2 + Math.floor(Math.random() * 4);
    for (let j = 0; j < connectCount; j++) {
      const targetIdx = Math.min(i + 1 + Math.floor(Math.random() * 15), nodes.length - 1);
      if (targetIdx !== i) {
        connections.push({
          from: i,
          to: targetIdx,
          strength: Math.random(),
          active: Math.random() > 0.5,
        });
      }
    }
  }
  return connections;
}

function drawConnections(ctx, nodes, connections, time) {
  connections.forEach((conn) => {
    const fromNode = nodes[conn.from];
    const toNode = nodes[conn.to];

    const opacity = conn.active ? 0.3 + Math.sin(time * 2 + conn.from) * 0.2 : 0.1;

    ctx.strokeStyle = `rgba(30, 144, 255, ${opacity})`;
    ctx.lineWidth = conn.strength * 2;
    ctx.beginPath();
    ctx.moveTo(fromNode.x, fromNode.y);
    ctx.lineTo(toNode.x, toNode.y);
    ctx.stroke();
  });
}

function drawNodes(ctx, nodes, time) {
  nodes.forEach((node, idx) => {
    // Glow effect
    const glowOpacity = 0.3 + Math.sin(time * 3 + idx) * 0.2;
    ctx.fillStyle = getNodeColor(node.type, glowOpacity);
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.radius * 2, 0, Math.PI * 2);
    ctx.fill();

    // Main node
    ctx.fillStyle = getNodeColor(node.type, 1);
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
    ctx.fill();

    // Activity ring
    if (node.activity > 0.5) {
      ctx.strokeStyle = `rgba(0, 212, 170, ${node.activity * 0.8})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
}

function updateNodes(nodes, width, height, time) {
  nodes.forEach((node, idx) => {
    // Brownian motion
    node.x += node.vx * 0.5;
    node.y += node.vy * 0.5;

    // Boundaries
    if (node.x < 0 || node.x > width) node.vx *= -1;
    if (node.y < 0 || node.y > height) node.vy *= -1;

    node.x = Math.max(0, Math.min(width, node.x));
    node.y = Math.max(0, Math.min(height, node.y));

    // Activity update
    node.activity = Math.max(0, node.activity - 0.02);
    if (Math.random() > 0.95) {
      node.activity = Math.random();
    }
  });
}

function getNodeColor(type, opacity) {
  const colors = {
    input: `rgba(30, 144, 255, ${opacity})`,
    hidden: `rgba(0, 212, 170, ${opacity})`,
    output: `rgba(255, 167, 38, ${opacity})`,
  };
  return colors[type] || colors.hidden;
}

export default BubbleMap;
