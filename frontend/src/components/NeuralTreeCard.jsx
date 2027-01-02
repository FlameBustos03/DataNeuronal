import React from 'react';
import styled from 'styled-components';
import { Network } from 'lucide-react';
import { useNeuralTree } from '../hooks/useNeuralTree';
import { subtreeAggregateInsight } from '../utils/treeGraph';

const PREVIEW = [
  { id: 'crypto', label: 'Crypto' },
  { id: 'forex', label: 'Forex' },
  { id: 'commodities', label: 'Commodities' },
  { id: 'indices', label: 'Indices' },
  { id: 'momentum', label: 'Momentum' },
  { id: 'risk', label: 'Risk' },
];

const Card = styled.section`
  flex: 1;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  background: var(--surface);
  color: var(--text);

  header {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 32px;
    padding: 3px 10px;
    background: var(--panel-header);
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
  }
  h3 {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    font-weight: 700;
    white-space: nowrap;
  }
  p {
    flex: 1;
    min-width: 0;
    color: var(--text-secondary);
    font-size: 11px;
  }
  .tiles {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    grid-template-rows: minmax(0, 1fr);
    gap: 6px;
    padding: 6px 8px 8px;
  }
  button {
    font-family: inherit;
    cursor: pointer;
    transition: background-color 120ms ease, border-color 120ms ease;
  }
  button:focus-visible {
    outline: 2px solid var(--primary-light, var(--primary));
    outline-offset: -2px;
  }
  .cta {
    margin-left: auto;
    flex-shrink: 0;
    padding: 3px 10px;
    border: 1px solid color-mix(in srgb, var(--primary) 60%, var(--border));
    border-radius: 4px;
    background: color-mix(in srgb, var(--primary) 18%, var(--surface));
    color: var(--text);
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
    &:hover {
      background: color-mix(in srgb, var(--primary) 32%, var(--surface));
    }
  }
  @container (max-width: 679px) {
    @media (min-width: 769px) {
      flex-direction: row;
      header {
        width: 146px;
        flex-direction: column;
        align-items: flex-start;
        justify-content: center;
        gap: 6px;
        padding: 8px 10px;
        border-bottom: none;
        border-right: 1px solid var(--border);
      }
      p { flex: none; }
      .cta { margin-left: 0; padding: 3px 6px; white-space: normal; text-align: left; }
      .tiles {
        grid-template-columns: repeat(3, minmax(0, 1fr));
        grid-template-rows: repeat(2, minmax(0, 1fr));
        gap: 5px;
        padding: 5px;
      }
      .tiles > button {
        justify-content: center;
        padding: 2px 6px;
      }
      .tiles svg { display: none; }
    }
    @media (max-width: 768px) {
      header { flex-wrap: wrap; row-gap: 3px; }
      p { order: 3; flex-basis: 100%; padding-bottom: 2px; }
    }
  }
  @media (max-width: 768px) {
    header { padding: 6px 10px; }
    .tiles {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      grid-template-rows: repeat(2, minmax(84px, 1fr));
      gap: 6px;
      padding: 8px;
    }
    .tiles > button {
      justify-content: space-between;
      padding: 5px 8px;
    }
    .tiles svg { display: block; height: 24px; }
    .cta { min-height: 32px; }
  }
  @container (max-width: 359px) {
    @media (max-width: 768px) {
      .tiles {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        grid-template-rows: repeat(3, minmax(84px, 1fr));
      }
    }
  }
  @media (prefers-reduced-motion: reduce) {
    button { transition: none !important; }
  }
`;

const Tile = styled.button`
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: space-between;
  gap: 2px;
  min-width: 0;
  min-height: 0;
  padding: 5px 8px;
  border: 1px solid var(--border);
  border-top: 2px solid ${({ $color }) => $color};
  border-radius: 4px;
  background: color-mix(in srgb, ${({ $color }) => $color} 8%, var(--surface-light));
  color: var(--text);
  text-align: left;

  &:hover {
    border-color: ${({ $color }) => $color};
    background: color-mix(in srgb, ${({ $color }) => $color} 16%, var(--surface-light));
  }

  .name, .signal, .assets {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .name { font-size: 11px; font-weight: 600; }
  svg {
    display: block;
    width: 100%;
    flex: 1 1 24px;
    min-height: 12px;
  }
  .signal {
    font-family: var(--font-family-mono);
    font-size: 10px;
    font-weight: 600;
  }
  .assets {
    font-family: var(--font-family-mono);
    font-size: 9px;
    color: var(--text-muted);
  }
`;

const short = (symbol) => {
  const clean = symbol.replace('THEME:', '');
  if (!/^[A-Z]{6}$/.test(clean)) return clean;
  return clean.endsWith('USD') ? clean.slice(0, 3) : clean.slice(0, 3) + '/' + clean.slice(3);
};

export default function NeuralTreeCard({ onOpenTree, onOpenSubtree }) {
  const { nodes, subtrees, liveStats, loading } = useNeuralTree();

  return (
    <Card aria-label="Neural Tree preview" data-neural-tree-card>
      <header>
        <h3>
          <Network size={15} color="var(--primary)" aria-hidden="true" />
          Neural Tree
        </h3>
        <p>Choose a subtree, then click a node for COMPRA / VENTA insight.</p>
        <button type="button" className="cta" onClick={() => onOpenTree?.()}>
          Open Neural Tree →
        </button>
      </header>
      <div className="tiles">
        {PREVIEW.map(({ id, label }) => {
          const st = subtrees.find((s) => s.id === id);
          const node = nodes.find((n) => n.id === 'sub:' + id);
          const insight = subtreeAggregateInsight(node, liveStats);
          const shown = nodes.filter((n) => n.subtree === id && n.type !== 'subtree').slice(0, 4);
          return (
            <Tile
              key={id}
              type="button"
              $color={st.color}
              title={'Open ' + label + ' in Neural Tree'}
              onClick={() => (onOpenSubtree ? onOpenSubtree(id) : onOpenTree?.())}
            >
              <span className="name">{label}</span>
              <svg viewBox="0 0 96 30" aria-hidden="true">
                {shown.map((child, i) => {
                  const x = 12 + (i * 72) / Math.max(1, shown.length - 1);
                  const color =
                    st.assets[i].live && Number.isFinite(child.changePct)
                      ? child.changePct > 0.15
                        ? 'var(--buy)'
                        : child.changePct < -0.15
                        ? 'var(--sell)'
                        : st.color
                      : st.color;
                  return (
                    <g key={child.id}>
                      <path
                        d={['M48 6 C48 17,', x, '12,', x, '24'].join(' ')}
                        fill="none"
                        stroke={st.color}
                        strokeOpacity="0.65"
                        strokeWidth="1.2"
                      />
                      <circle cx={x} cy="24" r="3.5" fill={color} />
                    </g>
                  );
                })}
                <circle cx="48" cy="6" r="4.5" fill={st.color} />
              </svg>
              <span
                className="signal"
                style={{
                  color:
                    insight.tone === 'up'
                      ? 'var(--buy)'
                      : insight.tone === 'down'
                      ? 'var(--sell)'
                      : 'var(--text-secondary)',
                }}
              >
                {insight.insufficient
                  ? st.kind === 'theme'
                    ? 'Indicators'
                    : loading
                    ? 'Loading…'
                    : 'No signal'
                  : insight.action + ' ' + (node.changePct >= 0 ? '+' : '') + node.changePct.toFixed(1) + '%'}
              </span>
              <span className="assets">
                {st.assets.slice(0, 3).map((a) => short(a.symbol)).join(' · ')}
              </span>
            </Tile>
          );
        })}
      </div>
    </Card>
  );
}
