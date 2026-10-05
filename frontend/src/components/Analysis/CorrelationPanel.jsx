import React, { useMemo, useState } from 'react';
import styled from 'styled-components';
import { Grid3x3 } from 'lucide-react';
import { correlationMatrix, sectorRotation, PERIODS } from '../../utils/correlation';
import { LIVE_SYMBOLS } from '../../utils/universe';
import { Card, CardHead, CardBody, Chip, GhostBtn, Empty, Note, fmtPct } from '../common/PageShell';

const Grid = styled.div`
  display: grid;
  grid-template-columns: 52px repeat(${({ $n }) => $n}, minmax(22px, 1fr));
  gap: 2px;
  padding: 8px 12px 12px;
  overflow-x: auto;
`;

const Cell = styled.button`
  height: 22px;
  border: none;
  border-radius: 2px;
  cursor: pointer;
  background: ${({ $v }) => {
    if ($v == null) return 'var(--border)';
    if ($v >= 0) return `color-mix(in srgb, var(--buy) ${Math.round($v * 80)}%, var(--surface-light))`;
    return `color-mix(in srgb, var(--sell) ${Math.round(Math.abs($v) * 80)}%, var(--surface-light))`;
  }};
  color: var(--text);
  font-size: 8px;
  font-family: var(--font-family-mono);
`;

const Lab = styled.span`
  font-size: 8px;
  font-family: var(--font-family-mono);
  color: var(--text-muted);
  align-self: center;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const Sector = styled.button`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 64px;
  gap: 8px;
  width: 100%;
  padding: 8px 12px;
  border: none;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 55%, transparent);
  &:hover { background: var(--surface-light); }
  .n { font-weight: 700; }
  .d { font-size: 10px; color: var(--text-muted); }
`;

export default function CorrelationPanel({ stats = {}, onPickSymbol, onOpenTree }) {
  const [period, setPeriod] = useState('1D');
  const matrix = useMemo(() => correlationMatrix(stats, LIVE_SYMBOLS.slice(0, 8)), [stats]);
  const sectors = useMemo(() => sectorRotation(stats), [stats]);
  const periodMeta = PERIODS.find((p) => p.id === period) || PERIODS[0];

  const open = (sym) => {
    if (!sym) return;
    onPickSymbol?.(sym);
    onOpenTree?.(sym);
  };

  if (!matrix.symbols.length) {
    return (
      <Empty $minH="180px">
        <strong>Sin book 24h para la matriz</strong>
        El heatmap de co-movimiento usa el tape live, no una correlacion Pearson inventada.
      </Empty>
    );
  }

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <Card>
        <CardHead>
          <span className="h">
            <Grid3x3 /> Co-move 24h
          </span>
          {PERIODS.map((p) => (
            <GhostBtn key={p.id} type="button" $active={period === p.id} onClick={() => setPeriod(p.id)} title={p.hint}>
              {p.label}
            </GhostBtn>
          ))}
          <Chip $tone="warn">PROXY</Chip>
        </CardHead>
        <Grid $n={matrix.symbols.length}>
          <Lab />
          {matrix.symbols.map((s) => (
            <Lab key={`c-${s}`}>{s.replace('USD', '').slice(0, 4)}</Lab>
          ))}
          {matrix.cells.map((row, i) => (
            <React.Fragment key={matrix.symbols[i]}>
              <Lab>{matrix.symbols[i].replace('USD', '').slice(0, 4)}</Lab>
              {row.map((cell) => (
                <Cell
                  key={`${cell.row}-${cell.col}`}
                  type="button"
                  $v={cell.value}
                  title={`${cell.row} × ${cell.col}`}
                  onClick={() => open(cell.row)}
                />
              ))}
            </React.Fragment>
          ))}
        </Grid>
        <CardBody>
          <Note>{periodMeta.hint}. Click en una celda abre el subárbol / símbolo en Neural Tree.</Note>
        </CardBody>
      </Card>

      <Card>
        <CardHead>
          <span className="h">Sector rotation</span>
          <Chip $tone="muted">{sectors.length} temas</Chip>
        </CardHead>
        {sectors.map((s) => (
          <Sector
            key={s.id}
            type="button"
            onClick={() => open(s.leaders[0]?.symbol)}
            title="Abre el líder del tema en Tree"
          >
            <div>
              <div className="n">{s.label}</div>
              <div className="d">
                {s.leaders.map((l) => l.symbol.replace('USD', '')).join(' · ') || '—'}
              </div>
            </div>
            <span
              style={{
                fontFamily: 'var(--font-family-mono)',
                fontWeight: 800,
                color: (s.avg || 0) >= 0 ? 'var(--buy)' : 'var(--sell)',
              }}
            >
              {s.avg == null ? '—' : fmtPct(s.avg)}
            </span>
          </Sector>
        ))}
      </Card>
    </div>
  );
}
