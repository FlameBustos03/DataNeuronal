import React, { useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import { BookOpen, Download, Plus, Search } from 'lucide-react';
import {
  snapshotNotebook,
  subscribeNotebook,
  consumePendingDraft,
  upsertEntry,
  removeEntry,
  duplicateEntry,
  saveProfile,
  emptyEntry,
  filterEntries,
  computePerformance,
  impliedPnlPct,
  outcomeOf,
  SETUP_TAGS,
} from '../../utils/notebookStore';
import { exportNotebookPdf } from '../../utils/notebookPdf';
import { AlertManager } from '../../utils/alerts';
import { loadSession } from '../../utils/session';
import { useDeskAuth } from '../../context/DeskAuth';
import {
  Page,
  PageHead,
  Body,
  GhostBtn,
  Empty,
  Note,
  Tile,
} from '../common/PageShell';
import NotebookEditor from './NotebookEditor';

const Toolbar = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
`;

const Input = styled.input`
  height: 28px;
  padding: 0 8px;
  border: 1px solid var(--border);
  border-radius: 3px;
  background: var(--background);
  color: var(--text);
  font-size: 12px;
  min-width: 0;
  &:focus { outline: none; border-color: var(--primary); }
`;

const Select = styled.select`
  height: 28px;
  padding: 0 8px;
  border: 1px solid var(--border);
  border-radius: 3px;
  background: var(--background);
  color: var(--text);
  font-size: 11px;
`;

const Dash = styled.div`
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
  @media (max-width: 1100px) { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  @media (max-width: 640px) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
`;

const Stage = styled.div`
  display: grid;
  grid-template-columns: ${({ $open }) => ($open ? 'minmax(0, 1fr) minmax(320px, 420px)' : '1fr')};
  gap: 12px;
  min-height: 0;
  flex: 1;
  @media (max-width: 900px) {
    grid-template-columns: 1fr;
  }
`;

const List = styled.div`
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  overflow: auto;
  min-height: 220px;
`;

const Line = styled.button`
  display: grid;
  grid-template-columns: 78px 72px 52px 1fr 72px 56px;
  gap: 8px;
  width: 100%;
  text-align: left;
  border: none;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 70%, transparent);
  background: ${({ $on }) => ($on ? 'color-mix(in srgb, var(--primary) 10%, transparent)' : 'transparent')};
  color: var(--text);
  padding: 8px 10px;
  cursor: pointer;
  font-size: 11px;
  &:hover { background: color-mix(in srgb, var(--primary) 8%, transparent); }
  .sym { font-weight: 800; font-family: var(--font-family-mono); }
  .side { font-weight: 800; color: ${({ $side }) => ($side === 'BUY' ? 'var(--buy)' : $side === 'SELL' ? 'var(--sell)' : 'var(--text-muted)')}; }
  .pct { font-family: var(--font-family-mono); font-weight: 700; color: ${({ $oc }) => ($oc === 'win' ? 'var(--buy)' : $oc === 'loss' ? 'var(--sell)' : 'var(--text-muted)')}; }
  .muted { color: var(--text-muted); }
  @media (max-width: 640px) {
    grid-template-columns: 70px 1fr 64px;
    .hide { display: none; }
  }
`;

const EditorPane = styled.div`
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
`;

const Meta = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  @media (max-width: 720px) { grid-template-columns: 1fr; }
`;

const Field = styled.label`
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.4px;
  text-transform: uppercase;
  color: var(--text-muted);
  input, textarea {
    border: 1px solid var(--border);
    border-radius: 3px;
    background: var(--background);
    color: var(--text);
    font-size: 12px;
    padding: 6px 8px;
    &:focus { outline: none; border-color: var(--primary); }
  }
  input { height: 28px; padding: 0 8px; }
  textarea { min-height: 52px; resize: vertical; }
`;

const Go = styled.button`
  height: 28px;
  padding: 0 12px;
  border: none;
  border-radius: 3px;
  background: var(--primary);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  &:disabled { opacity: 0.45; cursor: not-allowed; }
`;

function fmtPct(n) {
  if (!Number.isFinite(n)) return '—';
  return `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
}

export default function NotebookDesk({
  onOpenChart,
  onOpenFlow,
  sessionName,
}) {
  const { isGuest, requestUpgrade } = useDeskAuth();
  const [book, setBook] = useState(() => snapshotNotebook());
  const [period, setPeriod] = useState('month');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [query, setQuery] = useState('');
  const [symbol, setSymbol] = useState('');
  const [side, setSide] = useState('');
  const [result, setResult] = useState('');
  const [setup, setSetup] = useState('');
  const [finalsOnly, setFinalsOnly] = useState(false);
  const [presentableOnly, setPresentableOnly] = useState(false);
  const [pdfFinals, setPdfFinals] = useState(true);
  const [busy, setBusy] = useState(false);
  const [activeId, setActiveId] = useState(null);
  const [draft, setDraft] = useState(null);
  const abortRef = useRef({ cancelled: false });

  useEffect(() => subscribeNotebook(setBook), []);

  useEffect(() => {
    const token = { cancelled: false };
    abortRef.current = token;
    return () => {
      token.cancelled = true;
    };
  }, []);

  useEffect(() => {
    const take = () => {
      const pending = consumePendingDraft();
      if (pending) {
        setBook(snapshotNotebook());
        setActiveId(pending.id);
        setDraft(pending);
        AlertManager.success('Borrador precargado en Notebook');
      }
    };
    take();
    window.addEventListener('qnv:notebook-pending', take);
    return () => window.removeEventListener('qnv:notebook-pending', take);
  }, []);

  useEffect(() => {
    if (!book.profile.traderName && sessionName) {
      saveProfile({ traderName: sessionName });
    }
  }, [book.profile.traderName, sessionName]);

  const filtered = useMemo(
    () =>
      filterEntries(book.entries, {
        period,
        customFrom,
        customTo,
        symbol,
        side,
        result,
        setup,
        query,
        finalsOnly,
        presentableOnly,
      }).sort((a, b) => (b.sessionDate || '').localeCompare(a.sessionDate || '') || b.createdAt - a.createdAt),
    [book.entries, period, customFrom, customTo, symbol, side, result, setup, query, finalsOnly, presentableOnly]
  );

  const stats = useMemo(() => computePerformance(filtered), [filtered]);
  const symbols = useMemo(
    () => [...new Set(book.entries.map((e) => e.symbol).filter(Boolean))].sort(),
    [book.entries]
  );

  const openNew = () => {
    const e = emptyEntry({ title: '', symbol: symbol || '' });
    setDraft(e);
    setActiveId(e.id);
  };

  const openRow = (e) => {
    setActiveId(e.id);
    setDraft({ ...e });
  };

  const persist = (next) => {
    const saved = upsertEntry(next);
    setDraft(saved);
    setActiveId(saved.id);
    setBook(snapshotNotebook());
    AlertManager.success(saved.status === 'final' ? 'Anotación Final guardada' : 'Anotación guardada');
  };

  const exportPdf = async () => {
    if (requestUpgrade('pdf')) return;
    const rows = filterEntries(book.entries, {
      period,
      customFrom,
      customTo,
      symbol,
      side,
      result,
      setup,
      query: '',
      finalsOnly: pdfFinals,
      presentableOnly: pdfFinals ? false : presentableOnly,
    }).sort((a, b) => (a.sessionDate || '').localeCompare(b.sessionDate || '') || a.createdAt - b.createdAt);

    if (!rows.length) {
      AlertManager.warning('No hay trades en el periodo para el PDF');
      return;
    }
    abortRef.current.cancelled = false;
    setBusy(true);
    try {
      const name = await exportNotebookPdf({
        profile: book.profile,
        entries: rows,
        period,
        customFrom,
        customTo,
        abort: abortRef.current,
      });
      AlertManager.success(`PDF listo · ${name}`);
    } catch (err) {
      if (err?.aborted) return;
      AlertManager.error(err?.message || 'No se pudo generar el PDF');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page>
      <PageHead
        icon={BookOpen}
        kicker="Desk"
        title="NOTEBOOK · Trade Journal"
        subtitle="Cierre del flujo: anota el % , el R y el porqué. Exporta el PDF del desk para la mesa."
      >
        <GhostBtn type="button" onClick={openNew}>
          <Plus size={12} /> Nueva anotación
        </GhostBtn>
        <Go type="button" disabled={busy} onClick={exportPdf}>
          <Download size={12} /> {busy ? 'Generando…' : 'Export Desk Report'}
        </Go>
      </PageHead>

      {isGuest && (
        <Note style={{ padding: '8px 14px 0' }}>
          Invitado: el journal queda en este navegador. Export PDF y sync multi-device requieren cuenta — tu watchlist no se borra al registrarte.
        </Note>
      )}

      <Body>
        <Meta>
          <Field>
            Trader
            <Input
              value={book.profile.traderName}
              onChange={(e) => saveProfile({ traderName: e.target.value })}
              placeholder="Nombre para el PDF"
            />
          </Field>
          <Field>
            Desk
            <Input
              value={book.profile.desk}
              onChange={(e) => saveProfile({ desk: e.target.value })}
              placeholder="Prop / mesa"
            />
          </Field>
          <Field>
            Empresa
            <Input
              value={book.profile.firm}
              onChange={(e) => saveProfile({ firm: e.target.value })}
              placeholder="Firma"
            />
          </Field>
          <Field>
            Executive summary (PDF)
            <textarea
              value={book.profile.executiveSummary}
              onChange={(e) => saveProfile({ executiveSummary: e.target.value })}
              placeholder="3–5 líneas: por qué el % del periodo es el que es"
            />
          </Field>
          <Field>
            Lecciones clave (cierre PDF)
            <textarea
              value={book.profile.lessons}
              onChange={(e) => saveProfile({ lessons: e.target.value })}
              placeholder="Qué se lleva el desk de este periodo"
            />
          </Field>
          <Field>
            PDF: solo Final
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', height: 28, textTransform: 'none', fontWeight: 600, color: 'var(--text-secondary)', fontSize: 12, letterSpacing: 0 }}>
              <input type="checkbox" checked={pdfFinals} onChange={(e) => setPdfFinals(e.target.checked)} />
              Excluir drafts del reporte
            </label>
          </Field>
        </Meta>

        <Toolbar>
          <Select value={period} onChange={(e) => setPeriod(e.target.value)}>
            <option value="today">Hoy</option>
            <option value="week">7 días</option>
            <option value="month">Mes</option>
            <option value="custom">Custom</option>
          </Select>
          {period === 'custom' && (
            <>
              <Input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
              <Input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
            </>
          )}
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Search size={12} color="var(--text-muted)" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar título, why, símbolo…" style={{ width: 180 }} />
          </span>
          <Select value={symbol} onChange={(e) => setSymbol(e.target.value)}>
            <option value="">Símbolo</option>
            {symbols.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>
          <Select value={side} onChange={(e) => setSide(e.target.value)}>
            <option value="">Side</option>
            <option value="BUY">BUY</option>
            <option value="SELL">SELL</option>
          </Select>
          <Select value={result} onChange={(e) => setResult(e.target.value)}>
            <option value="">Resultado</option>
            <option value="win">Win</option>
            <option value="loss">Loss</option>
            <option value="be">BE</option>
            <option value="open">Open</option>
          </Select>
          <Select value={setup} onChange={(e) => setSetup(e.target.value)}>
            <option value="">Setup</option>
            {SETUP_TAGS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>
          <GhostBtn type="button" $active={finalsOnly} onClick={() => setFinalsOnly((v) => !v)}>Solo Final</GhostBtn>
          <GhostBtn type="button" $active={presentableOnly} onClick={() => setPresentableOnly((v) => !v)}>Presentable</GhostBtn>
        </Toolbar>

        <Dash>
          <Tile
            label="Net PnL %"
            value={stats.scored ? fmtPct(stats.netPct) : '—'}
            hint={stats.scored ? `${stats.scored} trades con %` : 'Sin PnL % aún'}
            tone={stats.netPct > 0 ? 'up' : stats.netPct < 0 ? 'down' : undefined}
          />
          <Tile label="Win rate" value={stats.winRate != null ? `${stats.winRate.toFixed(1)}%` : '—'} hint={`${stats.wins}W / ${stats.losses}L`} />
          <Tile label="Avg win %" value={stats.avgWinPct != null ? fmtPct(stats.avgWinPct) : '—'} tone="up" />
          <Tile label="Avg loss %" value={stats.avgLossPct != null ? fmtPct(stats.avgLossPct) : '—'} tone="down" />
          <Tile
            label="Profit factor"
            value={stats.profitFactor == null ? '—' : stats.profitFactor === Infinity ? '∞' : stats.profitFactor.toFixed(2)}
            hint="Ganancia / pérdida"
          />
          <Tile
            label="Mejor / peor"
            value={stats.best ? fmtPct(stats.best.pct) : '—'}
            hint={stats.best ? `${stats.best.symbol || '—'} · peor ${stats.worst ? fmtPct(stats.worst.pct) : '—'}` : 'Sin scored trades'}
            tone="up"
          />
        </Dash>

        {stats.bySetup.length > 0 && (
          <Note>
            Setup líder: <b>{stats.bySetup[0][0]}</b> {fmtPct(stats.bySetup[0][1])}
            {stats.bySymbol[0] ? ` · Símbolo: ${stats.bySymbol[0][0]} ${fmtPct(stats.bySymbol[0][1])}` : ''}
          </Note>
        )}

        <Stage $open={Boolean(draft)}>
          <List>
            {filtered.length === 0 ? (
              <Empty $minH="200px">
                <strong>Sin anotaciones en este filtro</strong>
                Crea una nota, usa “Add to Notebook” desde Chart / FLOW / Tree / QUANT, o amplia el periodo.
                El dashboard no inventa % vacíos.
              </Empty>
            ) : (
              filtered.map((e) => {
                const oc = outcomeOf(e);
                const pct = impliedPnlPct(e);
                return (
                  <Line
                    key={e.id}
                    type="button"
                    $on={activeId === e.id}
                    $side={e.side}
                    $oc={oc}
                    onClick={() => openRow(e)}
                  >
                    <span className="muted">{e.sessionDate || '—'}</span>
                    <span className="sym">{e.symbol || '—'}</span>
                    <span className="side hide">{e.side || '—'}</span>
                    <span>{e.title || e.setup || 'Sin título'}</span>
                    <span className="pct">{pct == null ? '—' : fmtPct(pct)}</span>
                    <span className="muted hide">{e.status === 'final' ? 'Final' : 'Draft'}</span>
                  </Line>
                );
              })
            )}
          </List>

          {draft && (
            <EditorPane>
              <NotebookEditor
                entry={draft}
                onChange={setDraft}
                onSave={persist}
                onCancel={() => { setDraft(null); setActiveId(null); }}
                onDuplicate={() => {
                  const saved = upsertEntry(draft);
                  const copy = duplicateEntry(saved.id);
                  if (copy) {
                    setDraft(copy);
                    setActiveId(copy.id);
                    setBook(snapshotNotebook());
                    AlertManager.success('Copia creada');
                  }
                }}
                onDelete={() => {
                  if (!window.confirm('Eliminar esta anotación?')) return;
                  removeEntry(draft.id);
                  setDraft(null);
                  setActiveId(null);
                  setBook(snapshotNotebook());
                }}
                onOpenChart={onOpenChart}
                onOpenFlow={onOpenFlow}
              />
            </EditorPane>
          )}
        </Stage>
      </Body>
    </Page>
  );
}

export function defaultTraderName() {
  return loadSession()?.name || '';
}
