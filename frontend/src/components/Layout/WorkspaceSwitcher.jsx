import React, { useEffect, useState } from 'react';
import styled from 'styled-components';
import { LayoutGrid } from 'lucide-react';
import {
  WORKSPACE_PRESETS,
  loadWorkspaces,
  saveWorkspaces,
  snapshotWorkspace,
  resolveWorkspace,
  resetWorkspaces,
} from '../../utils/workspaces';

const Wrap = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  margin-left: 6px;
  @media (max-width: 1100px) {
    display: none;
  }
`;

const Btn = styled.button`
  height: 26px;
  padding: 0 8px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--surface-light);
  color: var(--text-secondary);
  font-size: 10px;
  font-weight: 700;
  cursor: pointer;
  svg { width: 12px; height: 12px; }
  &:hover { color: var(--text); border-color: var(--primary); }
`;

const Menu = styled.div`
  position: absolute;
  top: 30px;
  left: 0;
  z-index: 80;
  min-width: 240px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 6px;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.4);
  padding: 4px;
`;

const Item = styled.button`
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1px;
  padding: 7px 8px;
  border: none;
  border-radius: 4px;
  background: ${({ $on }) => ($on ? 'color-mix(in srgb, var(--primary) 14%, transparent)' : 'transparent')};
  color: var(--text);
  cursor: pointer;
  text-align: left;
  .t { font-size: 11px; font-weight: 700; }
  .d { font-size: 10px; color: var(--text-muted); }
  &:hover { background: var(--surface-light); }
`;

export default function WorkspaceSwitcher({
  isGuest = false,
  section,
  analysisTab,
  intelTab,
  symbol,
  onApply,
}) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(() => loadWorkspaces(isGuest));

  useEffect(() => {
    setSaved(loadWorkspaces(isGuest));
  }, [isGuest]);

  const active = resolveWorkspace(saved.active, saved);

  const apply = (id) => {
    const next = { ...loadWorkspaces(isGuest), active: id };
    saveWorkspaces(next, isGuest);
    setSaved(next);
    setOpen(false);
    onApply?.(resolveWorkspace(id, next));
  };

  const saveCustom = () => {
    const custom = snapshotWorkspace({ section, analysisTab, intelTab, symbol });
    const next = { active: 'custom', custom };
    saveWorkspaces(next, isGuest);
    setSaved(next);
    setOpen(false);
    onApply?.(custom);
  };

  return (
    <Wrap>
      <Btn type="button" onClick={() => setOpen((v) => !v)} title="Layouts del desk">
        <LayoutGrid />
        {active.label || 'Layout'}
      </Btn>
      {open && (
        <Menu>
          {WORKSPACE_PRESETS.map((p) => (
            <Item key={p.id} type="button" $on={saved.active === p.id} onClick={() => apply(p.id)}>
              <span className="t">{p.label}</span>
              <span className="d">{p.hint}</span>
            </Item>
          ))}
          {saved.custom && (
            <Item type="button" $on={saved.active === 'custom'} onClick={() => apply('custom')}>
              <span className="t">Custom</span>
              <span className="d">{saved.custom.section} · {saved.custom.symbol || '—'}</span>
            </Item>
          )}
          <Item type="button" onClick={saveCustom}>
            <span className="t">Save current</span>
            <span className="d">{isGuest ? 'Esta pestaña (guest)' : 'localStorage'}</span>
          </Item>
          <Item
            type="button"
            onClick={() => {
              const next = resetWorkspaces(isGuest);
              setSaved(next);
              setOpen(false);
              onApply?.(resolveWorkspace('scalping', next));
            }}
          >
            <span className="t">Reset default</span>
            <span className="d">Scalping · FLOW</span>
          </Item>
        </Menu>
      )}
    </Wrap>
  );
}
