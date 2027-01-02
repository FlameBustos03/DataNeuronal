import React, { useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import { Search, CornerDownLeft } from 'lucide-react';
import { FAMILIES, MODULES, moduleOf, familyOf } from '../../utils/deskMap';
import { loadDeskWatchlist } from '../../utils/deskWatchlist';
import { commandLooksLikeDesk } from '../../utils/contextPanel';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

const Scrim = styled.div`
  position: fixed;
  inset: 0;
  z-index: 400;
  background: rgba(0, 0, 0, 0.55);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 12vh 16px 24px;
`;

const Panel = styled.div`
  width: min(560px, 100%);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.45);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  max-height: 68vh;
`;

const Field = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--border);

  svg {
    width: 16px;
    height: 16px;
    color: var(--text-muted);
    flex-shrink: 0;
  }

  input {
    flex: 1;
    min-width: 0;
    border: none;
    background: transparent;
    color: var(--text);
    font-size: 14px;
    outline: none;
  }
`;

const List = styled.div`
  overflow-y: auto;
  padding: 6px;
`;

const Group = styled.div`
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.8px;
  text-transform: uppercase;
  color: var(--text-muted);
  padding: 8px 8px 4px;
`;

const Row = styled.button`
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: none;
  border-radius: 5px;
  background: ${({ $active }) => ($active ? 'color-mix(in srgb, var(--primary) 16%, transparent)' : 'transparent')};
  color: var(--text);
  cursor: pointer;
  text-align: left;
  min-width: 0;

  svg {
    width: 15px;
    height: 15px;
    flex-shrink: 0;
    color: ${({ $active }) => ($active ? 'var(--primary)' : 'var(--text-muted)')};
  }

  .copy {
    min-width: 0;
    flex: 1;
  }
  .t {
    font-size: 12px;
    font-weight: 700;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .d {
    font-size: 10px;
    color: var(--text-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  kbd {
    margin-left: auto;
    font-size: 9px;
    font-family: var(--font-family-mono);
    color: var(--text-muted);
    border: 1px solid var(--border);
    border-radius: 3px;
    padding: 0 5px;
    line-height: 16px;
    flex-shrink: 0;
  }
`;

const Foot = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  border-top: 1px solid var(--border);
  font-size: 10px;
  color: var(--text-muted);

  span {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
`;

function guessSymbol(query, fallback) {
  const raw = String(query || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (raw.length >= 2 && raw.length <= 12) {
    if (raw.endsWith('USD') || raw.length >= 6) return raw;
    return `${raw}USD`;
  }
  return fallback;
}

export default function CommandPalette({
  open,
  onClose,
  symbol = 'BTCUSD',
  onNavigate,
  onOpenChart,
  onOpenFlow,
  onOpenQuant,
  onOpenTree,
  onOpenAnalysis,
  onAddToNotebook,
}) {
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const [answer, setAnswer] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setQ('');
    setHi(0);
    setAnswer('');
    const t = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(t);
  }, [open]);

  const items = useMemo(() => {
    const query = q.trim().toLowerCase();
    const watch = loadDeskWatchlist().map((w) => w.symbol);
    const guessed = guessSymbol(q, symbol);
    const rows = [];

    const match = (text) => !query || String(text).toLowerCase().includes(query);

    FAMILIES.forEach((fam) => {
      MODULES.filter((m) => m.family === fam.id).forEach((m) => {
        if (match(`${fam.label} ${m.label} ${m.sub} ${m.what}`)) {
          rows.push({
            key: `mod-${m.id}`,
            group: fam.label,
            icon: m.icon,
            title: m.label,
            detail: m.sub,
            hint: m.hint,
            run: () => onNavigate?.(m.id),
          });
        }
      });
    });

    const dest = [
      { key: 'chart', title: `Abrir ${guessed} en Chart`, detail: 'Trade · Market', run: () => onOpenChart?.(guessed), icon: moduleOf('main').icon },
      { key: 'flow', title: `Abrir ${guessed} en FLOW`, detail: 'Trade · paper ticket', run: () => onOpenFlow?.(guessed), icon: moduleOf('flow').icon },
      { key: 'quant', title: `Veredicto QUANT · ${guessed}`, detail: 'Analyze', run: () => onOpenQuant?.(guessed), icon: moduleOf('quant').icon },
      { key: 'tree', title: `Resaltar ${guessed} en Neural Tree`, detail: 'Intelligence', run: () => onOpenTree?.(guessed), icon: moduleOf('bubbles').icon },
      { key: 'analysis', title: `Analysis · ${guessed}`, detail: 'Forecast / confluence', run: () => onOpenAnalysis?.(guessed), icon: moduleOf('analysis').icon },
      { key: 'screener', title: `Screener · ${guessed}`, detail: 'Setups + confluence', run: () => onNavigate?.('screener'), icon: moduleOf('screener').icon },
      { key: 'note', title: `Anotar ${guessed} en Notebook`, detail: 'Desk · journal', run: () => onAddToNotebook?.({ symbol: guessed, source: 'palette' }), icon: moduleOf('notebook').icon },
    ];

    const showDest =
      !query ||
      query.length >= 2 ||
      dest.some((d) => match(d.title));
    if (showDest) {
      dest.forEach((d) => {
        if (match(d.title) || match(guessed) || !query) {
          rows.push({ ...d, group: `Símbolo · ${guessed}` });
        }
      });
    }

    watch.slice(0, 8).forEach((sym) => {
      if (query && !sym.toLowerCase().includes(query) && !query.includes(sym.toLowerCase())) return;
      rows.push({
        key: `wl-${sym}`,
        group: 'Watchlist',
        icon: moduleOf('main').icon,
        title: sym,
        detail: 'Focus + Chart',
        run: () => onOpenChart?.(sym),
      });
    });

    return rows;
  }, [q, symbol, onNavigate, onOpenChart, onOpenFlow, onOpenQuant, onOpenTree, onOpenAnalysis, onAddToNotebook]);

  useEffect(() => {
    setHi(0);
  }, [q]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHi((i) => Math.min(items.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHi((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (commandLooksLikeDesk(q)) {
          const command = q.trim().replace(/^\//, '');
          setAnswer('Leyendo el desk…');
          fetch(`${API}/assistant/command?q=${encodeURIComponent(command)}`)
            .then((response) => response.json())
            .then((body) => setAnswer(body.text || 'Sin respuesta.'))
            .catch(() => setAnswer('El asistente no respondió.'));
          return;
        }
        const row = items[hi];
        if (row) {
          row.run();
          onClose?.();
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, items, hi, onClose, q]);

  if (!open) return null;

  const groups = [];
  items.forEach((row) => {
    const last = groups[groups.length - 1];
    if (!last || last.label !== row.group) groups.push({ label: row.group, rows: [row] });
    else last.rows.push(row);
  });

  let idx = -1;

  return (
    <Scrim onMouseDown={(e) => e.target === e.currentTarget && onClose?.()} role="dialog" aria-label="Command palette">
      <Panel>
        <Field>
          <Search />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={`Ir a un módulo, abrir ${symbol}, o MACRO / HOLDINGS SPY…`}
            aria-label="Command palette"
          />
        </Field>
        {answer ? (
          <div style={{ padding: '10px 14px', fontSize: 12, borderBottom: '1px solid var(--border)' }}>
            {answer}
          </div>
        ) : null}
        <List>
          {groups.length === 0 && !answer && (
            <div style={{ padding: 16, fontSize: 12, color: 'var(--text-muted)' }}>Sin coincidencias.</div>
          )}
          {groups.map((g) => (
            <div key={g.label}>
              <Group>{g.label}</Group>
              {g.rows.map((row) => {
                idx += 1;
                const i = idx;
                const Icon = row.icon;
                return (
                  <Row
                    key={row.key}
                    $active={i === hi}
                    onMouseEnter={() => setHi(i)}
                    onClick={() => {
                      row.run();
                      onClose?.();
                    }}
                  >
                    {Icon && <Icon />}
                    <div className="copy">
                      <div className="t">{row.title}</div>
                      {row.detail && <div className="d">{row.detail}</div>}
                    </div>
                    {row.hint && <kbd>{row.hint}</kbd>}
                  </Row>
                );
              })}
            </div>
          ))}
        </List>
        <Foot>
          <span>
            <CornerDownLeft size={11} /> Enter
          </span>
          <span>↑↓ mover</span>
          <span>Esc cerrar</span>
          <span style={{ marginLeft: 'auto' }}>{familyOf('main').label} → {moduleOf('quant').label} → Notebook</span>
        </Foot>
      </Panel>
    </Scrim>
  );
}
