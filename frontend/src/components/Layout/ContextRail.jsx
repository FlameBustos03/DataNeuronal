import React, { useEffect, useState } from 'react';
import styled from 'styled-components';
import { X, Command } from 'lucide-react';
import {
  familyOf,
  moduleOf,
  nextModules,
  loadOnboardDismissed,
  dismissOnboard,
} from '../../utils/deskMap';
import { useMarketRegime } from '../../hooks/useMarketRegime';

const Wrap = styled.div`
  flex-shrink: 0;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
`;

const Rail = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 28px;
  padding: 0 12px;
  font-size: 11px;
  min-width: 0;
  overflow: hidden;
`;

const Crumb = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-weight: 700;
  color: var(--text);
  flex-shrink: 0;

  .fam {
    color: var(--primary);
    font-size: 9px;
    letter-spacing: 0.7px;
    text-transform: uppercase;
  }
  .sep {
    color: var(--text-muted);
    font-weight: 500;
  }
`;

const Why = styled.span`
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;

  b {
    color: var(--text-muted);
    font-weight: 700;
    font-size: 9px;
    letter-spacing: 0.4px;
    text-transform: uppercase;
    margin-right: 6px;
  }
`;

const Next = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  flex-shrink: 0;

  .lbl {
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.6px;
    text-transform: uppercase;
    color: var(--text-muted);
  }

  @media (max-width: 820px) {
    display: none;
  }
`;

const Chip = styled.button`
  height: 20px;
  padding: 0 8px;
  border: 1px solid var(--border);
  border-radius: 3px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 10px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;

  &:hover {
    color: var(--primary);
    border-color: var(--primary);
  }
`;

const Kbd = styled.button`
  height: 20px;
  padding: 0 7px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1px solid var(--border);
  border-radius: 3px;
  background: transparent;
  color: var(--text-muted);
  font-size: 10px;
  font-family: var(--font-family-mono);
  cursor: pointer;
  flex-shrink: 0;

  svg { width: 11px; height: 11px; }

  &:hover { color: var(--text); }
`;

const Coach = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 12px 8px;
  background: color-mix(in srgb, var(--primary) 8%, var(--surface));
  border-top: 1px solid color-mix(in srgb, var(--primary) 22%, var(--border));
  font-size: 11px;
  color: var(--text-secondary);
  min-width: 0;

  b { color: var(--text); }
  span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  button {
    margin-left: auto;
    height: 22px;
    padding: 0 10px;
    border: 1px solid var(--primary);
    border-radius: 3px;
    background: color-mix(in srgb, var(--primary) 16%, transparent);
    color: var(--primary);
    font-size: 10px;
    font-weight: 700;
    cursor: pointer;
    flex-shrink: 0;
  }
`;

const Close = styled.button`
  width: 22px;
  height: 22px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  flex-shrink: 0;
  svg { width: 13px; height: 13px; }
`;

export default function ContextRail({
  section = 'main',
  symbol = 'BTCUSD',
  onNavigate,
  onOpenPalette,
}) {
  const fam = familyOf(section);
  const mod = moduleOf(section);
  const next = nextModules(section);
  const { regime } = useMarketRegime();
  const [coach, setCoach] = useState(() => !loadOnboardDismissed());

  useEffect(() => {
    setCoach(!loadOnboardDismissed());
  }, []);

  const dismiss = () => {
    dismissOnboard();
    setCoach(false);
  };

  return (
    <Wrap>
      <Rail aria-label="Dónde estoy">
        <Crumb title={`${fam.hint} · ${mod.why}`}>
          <span className="fam">{fam.label}</span>
          <span className="sep">/</span>
          <span>{mod.label}</span>
        </Crumb>
        <span style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-family-mono)', flexShrink: 0 }}>
          {symbol}
        </span>
        <span
          style={{ color: regime.color, fontWeight: 700, flexShrink: 0, fontSize: 10 }}
          title={regime.story}
        >
          {regime.label}
        </span>
        <Why title={mod.why}>
          <b>Qué</b>
          {mod.what}
        </Why>
        <Next>
          <span className="lbl">Siguiente</span>
          {next.map((n) => (
            <Chip key={n.id} type="button" onClick={() => onNavigate?.(n.id)} title={n.why}>
              {n.label}
            </Chip>
          ))}
        </Next>
        <Kbd type="button" onClick={onOpenPalette} title="Command palette">
          <Command />K
        </Kbd>
      </Rail>
      {coach && (
        <Coach>
          <span>
            <b>Cómo se usa · 10s.</b> 1 Market (ver) → 2 Neural Tree / QUANT (decidir) → 3 FLOW paper (actuar) → 4 Notebook PDF (registrar). ⌘K salta a cualquier módulo.
          </span>
          <button type="button" onClick={() => onNavigate?.('main')}>
            Empezar en Market
          </button>
          <Close type="button" aria-label="Cerrar guía" onClick={dismiss}>
            <X />
          </Close>
        </Coach>
      )}
    </Wrap>
  );
}
