import React, { useCallback, useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import {
  Globe,
  Map as MapIcon,
  Table2,
  RefreshCw,
  Clock,
  FileText,
  Tag,
  AlertTriangle,
  Info,
} from 'lucide-react';
import {
  FEAR_TOPICS,
  classifyFearLevel,
  fetchFearCountry,
  fetchFearTopics,
  fetchFearWorld,
  formatAsOf,
  formatFreshness,
  getRegionForIso,
} from '../../../utils/fearApi';
import { ErrorCenter, LoadingCenter } from '../../common/LoadState';

export { Globe as WorldFearIcon };

const Wrap = styled.section`
  display: flex;
  flex-direction: column;
  gap: 12px;
  color: var(--text);
`;

const MetaStrip = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 14px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  font-size: 11px;
  color: var(--text-secondary);
`;

const MetaGroup = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
`;

const Badge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 4px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.2px;
  border: 1px solid
    ${({ $tone }) =>
      $tone === 'sell'
        ? 'color-mix(in srgb, var(--sell) 45%, var(--border))'
        : $tone === 'buy'
        ? 'color-mix(in srgb, var(--buy) 45%, var(--border))'
        : $tone === 'warning'
        ? 'color-mix(in srgb, var(--warning) 45%, var(--border))'
        : $tone === 'primary'
        ? 'color-mix(in srgb, var(--primary) 45%, var(--border))'
        : 'var(--border)'};
  background: ${({ $tone }) =>
    $tone === 'sell'
      ? 'color-mix(in srgb, var(--sell) 14%, transparent)'
      : $tone === 'buy'
      ? 'color-mix(in srgb, var(--buy) 14%, transparent)'
      : $tone === 'warning'
      ? 'color-mix(in srgb, var(--warning) 14%, transparent)'
      : $tone === 'primary'
      ? 'color-mix(in srgb, var(--primary) 14%, transparent)'
      : 'var(--surface-light)'};
  color: ${({ $tone }) =>
    $tone === 'sell'
      ? 'var(--sell)'
      : $tone === 'buy'
      ? 'var(--buy)'
      : $tone === 'warning'
      ? 'var(--warning)'
      : $tone === 'primary'
      ? 'var(--primary)'
      : 'var(--text-secondary)'};
`;

const ControlsBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--panel-header);
`;

const ControlGroup = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;

  label {
    font-size: 11px;
    font-weight: 600;
    color: var(--text-muted);
  }
`;

const Select = styled.select`
  height: 28px;
  padding: 0 8px;
  border-radius: 4px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  font-size: 11.5px;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: 1px;
  }
`;

const ToggleBtn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 10px;
  border-radius: 4px;
  border: 1px solid ${({ $active }) => ($active ? 'var(--primary)' : 'var(--border)')};
  background: ${({ $active }) =>
    $active ? 'color-mix(in srgb, var(--primary) 16%, transparent)' : 'var(--surface)'};
  color: ${({ $active }) => ($active ? 'var(--primary)' : 'var(--text-secondary)')};
  font-size: 11px;
  font-weight: ${({ $active }) => ($active ? 700 : 600)};
  cursor: pointer;

  &:hover {
    color: var(--text);
    border-color: var(--primary);
  }

  &:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: 1px;
  }
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 12px;
  align-items: start;

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
  }
`;

const Card = styled.div`
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  overflow: hidden;
`;

const CardHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--border);
  background: var(--panel-header);

  h2,
  h3 {
    font-size: 12.5px;
    font-weight: 700;
    color: var(--text);
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .sub {
    font-size: 10.5px;
    color: var(--text-muted);
  }
`;

const CardBody = styled.div`
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const RegionBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;

  .region-title {
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.7px;
    color: var(--text-muted);
  }
`;

const TileGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(145px, 1fr));
  gap: 8px;
`;

const CountryTile = styled.button`
  text-align: left;
  padding: 9px 10px;
  border-radius: 5px;
  border: 1px solid ${({ $selected }) => ($selected ? 'var(--primary)' : 'var(--border)')};
  background: ${({ $selected }) =>
    $selected
      ? 'color-mix(in srgb, var(--primary) 12%, var(--surface-light))'
      : 'var(--surface-light)'};
  color: var(--text);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 5px;
  transition: border-color 120ms ease, background 120ms ease;

  &:hover {
    border-color: var(--primary);
  }

  &:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: 2px;
  }

  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  .iso {
    font-family: var(--font-family-mono, monospace);
    font-size: 11px;
    font-weight: 800;
    color: var(--text);
  }

  .score {
    font-family: var(--font-family-mono, monospace);
    font-size: 12.5px;
    font-weight: 700;
  }

  .name {
    font-size: 11px;
    color: var(--text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
    font-size: 10px;
    color: var(--text-muted);
  }
`;

const TableWrap = styled.div`
  width: 100%;
  overflow-x: auto;
`;

const DataTable = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 11.5px;

  caption {
    text-align: left;
    padding: 0 0 8px;
    font-size: 11px;
    color: var(--text-muted);
  }

  th,
  td {
    padding: 7px 8px;
    border-bottom: 1px solid var(--border);
    text-align: left;
    white-space: nowrap;
  }

  th {
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.4px;
    color: var(--text-muted);
    background: var(--panel-header);
  }

  tr[data-selected='true'] {
    background: color-mix(in srgb, var(--primary) 10%, transparent);
  }

  tbody tr:hover {
    background: var(--surface-light);
  }

  .mono {
    font-family: var(--font-family-mono, monospace);
  }
`;

const RowSelectBtn = styled.button`
  border: none;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  padding: 2px 4px;
  border-radius: 3px;
  text-align: left;

  &:hover {
    color: var(--primary);
    text-decoration: underline;
  }

  &:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: 1px;
  }
`;

const ChartBox = styled.div`
  border: 1px solid var(--border);
  border-radius: 5px;
  background: var(--surface-light);
  padding: 10px;
`;

const TopicList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 7px;
`;

const TopicRow = styled.button`
  width: 100%;
  text-align: left;
  padding: 8px 10px;
  border-radius: 5px;
  border: 1px solid ${({ $active }) => ($active ? 'var(--primary)' : 'var(--border)')};
  background: ${({ $active }) =>
    $active
      ? 'color-mix(in srgb, var(--primary) 12%, var(--surface-light))'
      : 'var(--surface-light)'};
  color: var(--text);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 5px;

  &:hover {
    border-color: var(--primary);
  }

  &:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: 1px;
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 6px;
  }

  .title {
    font-size: 11.5px;
    font-weight: 700;
    text-transform: capitalize;
  }

  .kw-list {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .kw {
    font-size: 10px;
    padding: 1px 6px;
    border-radius: 3px;
    border: 1px solid var(--border);
    color: var(--text-muted);
    background: var(--surface);
  }
`;

const EmptyBox = styled.div`
  padding: 28px 16px;
  text-align: center;
  color: var(--text-muted);
  font-size: 12px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
`;

function formatZ(val) {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
  const num = Number(val);
  return (num >= 0 ? '+' : '') + num.toFixed(2) + 'z';
}

function FearSeriesChart({ series, countryName }) {
  const numericPoints = useMemo(
    () =>
      (series || [])
        .map((pt, idx) => ({ ...pt, idx }))
        .filter((pt) => pt.fear_index !== null && Number.isFinite(Number(pt.fear_index))),
    [series]
  );

  if (numericPoints.length < 2) {
    return (
      <ChartBox role="status">
        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
          Se necesitan al menos 2 días con índice numérico para trazar la serie histórica de{' '}
          {countryName}. Los valores con baja confianza o sin historial previo se listan abajo.
        </div>
      </ChartBox>
    );
  }

  const width = 420;
  const height = 140;
  const padX = 28;
  const padY = 18;
  const vals = numericPoints.map((p) => Number(p.fear_index));
  const minVal = Math.min(-0.5, ...vals);
  const maxVal = Math.max(0.5, ...vals);
  const span = maxVal - minVal || 1;

  const toX = (i) =>
    padX + (i / Math.max(1, numericPoints.length - 1)) * (width - padX * 2);
  const toY = (v) => padY + ((maxVal - v) / span) * (height - padY * 2);

  const pathD = numericPoints
    .map((p, i) => (i === 0 ? 'M ' : 'L ') + toX(i).toFixed(1) + ' ' + toY(Number(p.fear_index)).toFixed(1))
    .join(' ');
  const zeroY = toY(0);
  const firstDate = numericPoints[0].date;
  const lastDate = numericPoints[numericPoints.length - 1].date;

  return (
    <ChartBox>
      <svg
        viewBox={'0 0 ' + width + ' ' + height}
        width="100%"
        height="140"
        role="img"
        aria-label={'Serie histórica del índice diario de miedo para ' + countryName + ' de ' + firstDate + ' a ' + lastDate}
      >
        <line
          x1={padX}
          y1={zeroY}
          x2={width - padX}
          y2={zeroY}
          stroke="var(--border)"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        <text x={4} y={zeroY + 3} fontSize="9" fill="var(--text-muted)">
          0z
        </text>
        <path d={pathD} fill="none" stroke="var(--primary)" strokeWidth="2" />
        {numericPoints.map((p, i) => (
          <circle
            key={p.date + '-' + i}
            cx={toX(i)}
            cy={toY(Number(p.fear_index))}
            r="3"
            fill="var(--primary)"
          >
            <title>{p.date + ': ' + formatZ(p.fear_index) + ' (' + p.n_docs + ' docs)'}</title>
          </circle>
        ))}
        <text x={padX} y={height - 3} fontSize="9" fill="var(--text-muted)">
          {firstDate}
        </text>
        <text
          x={width - padX}
          y={height - 3}
          fontSize="9"
          fill="var(--text-muted)"
          textAnchor="end"
        >
          {lastDate}
        </text>
      </svg>
    </ChartBox>
  );
}

const DEFAULT_API = {
  fetchFearWorld,
  fetchFearCountry,
  fetchFearTopics,
};

export default function WorldFearPanel({ api = DEFAULT_API }) {
  const [topic, setTopic] = useState('ALL');
  const [viewMode, setViewMode] = useState('map');
  const [sortBy, setSortBy] = useState('fear_desc');
  const [selectedIso, setSelectedIso] = useState('');
  const [reloadSeq, setReloadSeq] = useState(0);

  const [worldState, setWorldState] = useState({ status: 'loading', data: null, error: null });
  const [detailState, setDetailState] = useState({
    status: 'idle',
    country: null,
    topics: null,
    error: null,
  });

  const handleRetry = useCallback(() => {
    setReloadSeq((n) => n + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setWorldState({ status: 'loading', data: null, error: null });

    api
      .fetchFearWorld({ topic, signal: controller.signal })
      .then((data) => {
        if (!active) return;
        setWorldState({ status: 'ready', data, error: null });
        const list = data.countries || [];
        setSelectedIso((prev) => {
          if (prev && list.some((c) => c.iso === prev)) return prev;
          return list[0]?.iso || '';
        });
      })
      .catch((err) => {
        if (!active || err?.name === 'AbortError') return;
        setWorldState({
          status: 'error',
          data: null,
          error: err?.message || 'No se pudo cargar el mapa mundial de miedo',
        });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [api, topic, reloadSeq]);

  useEffect(() => {
    if (!selectedIso) {
      setDetailState({ status: 'idle', country: null, topics: null, error: null });
      return undefined;
    }
    const controller = new AbortController();
    let active = true;
    setDetailState((prev) => ({ ...prev, status: 'loading', error: null }));

    Promise.all([
      api.fetchFearCountry(selectedIso, { topic, signal: controller.signal }),
      api.fetchFearTopics(selectedIso, { signal: controller.signal }),
    ])
      .then(([country, topics]) => {
        if (!active) return;
        setDetailState({ status: 'ready', country, topics, error: null });
      })
      .catch((err) => {
        if (!active || err?.name === 'AbortError') return;
        setDetailState({
          status: 'error',
          country: null,
          topics: null,
          error: err?.message || 'No se pudo cargar el detalle del país',
        });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [api, selectedIso, topic, reloadSeq]);

  const countries = worldState.data?.countries || [];

  const sortedCountries = useMemo(() => {
    const copy = [...countries];
    if (sortBy === 'iso_asc') {
      copy.sort((a, b) => a.iso.localeCompare(b.iso));
    } else if (sortBy === 'docs_desc') {
      copy.sort((a, b) => b.n_docs - a.n_docs || a.iso.localeCompare(b.iso));
    } else {
      copy.sort((a, b) => {
        const av = a.fear_index === null ? -Infinity : a.fear_index;
        const bv = b.fear_index === null ? -Infinity : b.fear_index;
        return bv - av || b.n_docs - a.n_docs || a.iso.localeCompare(b.iso);
      });
    }
    return copy;
  }, [countries, sortBy]);

  const groupedByRegion = useMemo(() => {
    const map = new Map();
    sortedCountries.forEach((c) => {
      const reg = getRegionForIso(c.iso);
      if (!map.has(reg.id)) {
        map.set(reg.id, { id: reg.id, label: reg.label, items: [] });
      }
      map.get(reg.id).items.push(c);
    });
    return Array.from(map.values());
  }, [sortedCountries]);

  const totalDocs = useMemo(
    () => countries.reduce((acc, c) => acc + (c.n_docs || 0), 0),
    [countries]
  );

  const selectedSummary = useMemo(
    () => countries.find((c) => c.iso === selectedIso) || null,
    [countries, selectedIso]
  );

  const worldMeta = worldState.data;

  return (
    <Wrap aria-label="World Fear — Índice diario de miedo mundial">
      <MetaStrip>
        <MetaGroup>
          <Badge $tone="primary">
            <Tag size={11} aria-hidden="true" />
            {worldMeta ? worldMeta.index_label + ' / ' + worldMeta.label : 'DAILY / CONTEXT'}
          </Badge>
          <span>
            <Info size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} aria-hidden="true" />
            Contexto diario de noticias — no es señal de entrada.
          </span>
        </MetaGroup>
        {worldMeta && (
          <MetaGroup>
            <span>
              <Clock size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} aria-hidden="true" />
              as_of: <strong>{formatAsOf(worldMeta.as_of)}</strong>
            </span>
            <span>
              Frescura: <strong>{formatFreshness(worldMeta.freshness_s)}</strong>
            </span>
            <span>
              <FileText size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} aria-hidden="true" />
              Docs: <strong>{totalDocs}</strong>
            </span>
            {worldMeta.sources?.length > 0 && (
              <span>
                Fuente: <strong>{worldMeta.sources.join(', ')}</strong>
              </span>
            )}
          </MetaGroup>
        )}
      </MetaStrip>

      <ControlsBar>
        <ControlGroup>
          <label htmlFor="wf-topic-select">Tema</label>
          <Select
            id="wf-topic-select"
            aria-label="Filtrar por tema"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          >
            {FEAR_TOPICS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </Select>

          <label htmlFor="wf-sort-select">Orden</label>
          <Select
            id="wf-sort-select"
            aria-label="Ordenar países"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="fear_desc">Mayor miedo (z)</option>
            <option value="docs_desc">Más documentos</option>
            <option value="iso_asc">Código ISO (A–Z)</option>
          </Select>
        </ControlGroup>

        <ControlGroup role="group" aria-label="Modo de visualización">
          <ToggleBtn
            type="button"
            $active={viewMode === 'map'}
            aria-pressed={viewMode === 'map'}
            onClick={() => setViewMode('map')}
          >
            <MapIcon size={12} aria-hidden="true" /> Mapa
          </ToggleBtn>
          <ToggleBtn
            type="button"
            $active={viewMode === 'table'}
            aria-pressed={viewMode === 'table'}
            onClick={() => setViewMode('table')}
          >
            <Table2 size={12} aria-hidden="true" /> Tabla
          </ToggleBtn>
          <ToggleBtn type="button" onClick={handleRetry} aria-label="Actualizar datos de World Fear">
            <RefreshCw size={12} aria-hidden="true" /> Actualizar
          </ToggleBtn>
        </ControlGroup>
      </ControlsBar>

      {worldState.status === 'loading' && (
        <LoadingCenter message="Cargando índice mundial de miedo (DAILY / CONTEXT)…" />
      )}

      {worldState.status === 'error' && (
        <ErrorCenter message={worldState.error} onRetry={handleRetry} />
      )}

      {worldState.status === 'ready' && countries.length === 0 && (
        <Card>
          <EmptyBox role="status">
            <Globe size={24} aria-hidden="true" />
            <div>
              No hay registros diarios de miedo disponibles para el tema <strong>{topic}</strong>.
            </div>
            <div style={{ fontSize: 11 }}>
              Ejecuta la ingesta GDELT en el backend para poblar el almacén point-in-time.
            </div>
            <ToggleBtn type="button" onClick={handleRetry}>
              <RefreshCw size={12} aria-hidden="true" /> Reintentar
            </ToggleBtn>
          </EmptyBox>
        </Card>
      )}

      {worldState.status === 'ready' && countries.length > 0 && (
        <Grid>
          <Card>
            <CardHead>
              <h2>
                <Globe size={14} aria-hidden="true" />
                {viewMode === 'map' ? 'Mapa regional por país' : 'Tabla accesible por país'}
              </h2>
              <span className="sub">
                {countries.length} países · Fecha {worldMeta?.date || '—'}
              </span>
            </CardHead>
            <CardBody>
              {viewMode === 'map' ? (
                <>
                  {groupedByRegion.map((reg) => (
                    <RegionBlock key={reg.id}>
                      <div className="region-title">{reg.label}</div>
                      <TileGrid>
                        {reg.items.map((c) => {
                          const lvl = classifyFearLevel(c.fear_index, c.low_confidence);
                          const isSelected = c.iso === selectedIso;
                          return (
                            <CountryTile
                              key={c.iso}
                              type="button"
                              $selected={isSelected}
                              aria-pressed={isSelected}
                              aria-label={
                                c.name +
                                ' (' +
                                c.iso +
                                '): ' +
                                formatZ(c.fear_index) +
                                ', ' +
                                lvl.label +
                                ', ' +
                                c.n_docs +
                                ' documentos, etiqueta ' +
                                c.label
                              }
                              onClick={() => setSelectedIso(c.iso)}
                            >
                              <div className="top">
                                <span className="iso">{c.iso}</span>
                                <span className="score">{formatZ(c.fear_index)}</span>
                              </div>
                              <div className="name" title={c.name}>
                                {c.name}
                              </div>
                              <Badge $tone={lvl.tone}>
                                <span aria-hidden="true">{lvl.symbol}</span> {lvl.label}
                              </Badge>
                              <div className="foot">
                                <span>{c.n_docs} docs</span>
                                <span>{c.label}</span>
                              </div>
                            </CountryTile>
                          );
                        })}
                      </TileGrid>
                    </RegionBlock>
                  ))}
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <ToggleBtn type="button" onClick={() => setViewMode('table')}>
                      <Table2 size={12} aria-hidden="true" /> Ver alternativa en tabla
                    </ToggleBtn>
                  </div>
                </>
              ) : (
                <TableWrap>
                  <DataTable>
                    <caption>
                      Índice diario de miedo por país ({worldMeta?.label || 'CONTEXT'} · as_of{' '}
                      {formatAsOf(worldMeta?.as_of)})
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">País</th>
                        <th scope="col">Índice (z)</th>
                        <th scope="col">Nivel</th>
                        <th scope="col">Docs</th>
                        <th scope="col">Etiqueta</th>
                        <th scope="col">Confianza</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedCountries.map((c) => {
                        const lvl = classifyFearLevel(c.fear_index, c.low_confidence);
                        const isSelected = c.iso === selectedIso;
                        return (
                          <tr key={c.iso} data-selected={isSelected ? 'true' : 'false'}>
                            <th scope="row">
                              <RowSelectBtn
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() => setSelectedIso(c.iso)}
                              >
                                {c.iso} · {c.name}
                              </RowSelectBtn>
                            </th>
                            <td className="mono">{formatZ(c.fear_index)}</td>
                            <td>
                              <Badge $tone={lvl.tone}>
                                <span aria-hidden="true">{lvl.symbol}</span> {lvl.label}
                              </Badge>
                            </td>
                            <td className="mono">{c.n_docs}</td>
                            <td>
                              <Badge $tone="muted">{c.label}</Badge>
                            </td>
                            <td>{c.low_confidence ? 'Baja confianza' : 'Normal'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </DataTable>
                </TableWrap>
              )}
            </CardBody>
          </Card>

          <Card aria-live="polite">
            <CardHead>
              <h3>
                Detalle:{' '}
                {selectedSummary ? selectedSummary.name + ' (' + selectedSummary.iso + ')' : 'Selecciona un país'}
              </h3>
              {detailState.country && (
                <span className="sub">
                  {detailState.country.label} · as_of {formatAsOf(detailState.country.as_of)} ·{' '}
                  {formatFreshness(detailState.country.freshness_s)}
                </span>
              )}
            </CardHead>
            <CardBody>
              {detailState.status === 'loading' && (
                <LoadingCenter message="Cargando serie histórica y temas…" minH="160px" />
              )}

              {detailState.status === 'error' && (
                <ErrorCenter message={detailState.error} onRetry={handleRetry} minH="160px" />
              )}

              {detailState.status === 'ready' && detailState.country && (
                <>
                  {selectedSummary?.low_confidence && (
                    <Badge $tone="warning" role="status">
                      <AlertTriangle size={11} aria-hidden="true" />
                      Baja confianza: se requieren al menos 3 días previos del mismo país para un z-score estable.
                    </Badge>
                  )}

                  <FearSeriesChart
                    series={detailState.country.series}
                    countryName={detailState.country.name}
                  />

                  <TableWrap>
                    <DataTable>
                      <caption>
                        Serie histórica ({detailState.country.from} a {detailState.country.to}, tema{' '}
                        {detailState.country.topic})
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col">Fecha</th>
                          <th scope="col">Índice (z)</th>
                          <th scope="col">Nivel</th>
                          <th scope="col">Docs</th>
                          <th scope="col">Etiqueta</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(detailState.country.series || []).length === 0 ? (
                          <tr>
                            <td colSpan={5} style={{ color: 'var(--text-muted)' }}>
                              Sin serie histórica para este rango.
                            </td>
                          </tr>
                        ) : (
                          detailState.country.series.map((pt) => {
                            const lvl = classifyFearLevel(pt.fear_index, pt.low_confidence);
                            return (
                              <tr key={pt.date + '-' + pt.topic}>
                                <td className="mono">{pt.date}</td>
                                <td className="mono">{formatZ(pt.fear_index)}</td>
                                <td>
                                  <Badge $tone={lvl.tone}>
                                    <span aria-hidden="true">{lvl.symbol}</span> {lvl.label}
                                  </Badge>
                                </td>
                                <td className="mono">{pt.n_docs}</td>
                                <td>{pt.label}</td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </DataTable>
                  </TableWrap>

                  <div>
                    <h3 style={{ fontSize: 12, fontWeight: 700, marginBottom: 8 }}>
                      Desglose por tema ({detailState.topics?.iso || selectedIso})
                    </h3>
                    {(detailState.topics?.topics || []).length === 0 ? (
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        Sin desglose de temas disponible para esta fecha.
                      </div>
                    ) : (
                      <TopicList>
                        {detailState.topics.topics.map((t) => {
                          const lvl = classifyFearLevel(t.fear_index, t.low_confidence);
                          const active = topic === t.topic;
                          return (
                            <TopicRow
                              key={t.topic}
                              type="button"
                              $active={active}
                              aria-pressed={active}
                              onClick={() => setTopic(active ? 'ALL' : t.topic)}
                            >
                              <div className="head">
                                <span className="title">{t.topic}</span>
                                <MetaGroup>
                                  <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>
                                    {formatZ(t.fear_index)}
                                  </span>
                                  <Badge $tone={lvl.tone}>
                                    <span aria-hidden="true">{lvl.symbol}</span> {lvl.label}
                                  </Badge>
                                  <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                                    {t.n_docs} docs · {t.label}
                                  </span>
                                </MetaGroup>
                              </div>
                              {t.keywords.length > 0 && (
                                <div className="kw-list">
                                  {t.keywords.map((kw) => (
                                    <span key={kw} className="kw">
                                      {kw}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </TopicRow>
                          );
                        })}
                      </TopicList>
                    )}
                  </div>
                </>
              )}
            </CardBody>
          </Card>
        </Grid>
      )}
    </Wrap>
  );
}
