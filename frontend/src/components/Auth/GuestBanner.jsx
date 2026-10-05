import React from 'react';
import styled from 'styled-components';
import { UserPlus } from 'lucide-react';
import { useDeskAuth } from '../../context/DeskAuth';

const Bar = styled.div`
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 26px;
  padding: 0 12px;
  background: color-mix(in srgb, var(--warning) 10%, var(--surface));
  border-bottom: 1px solid color-mix(in srgb, var(--warning) 28%, var(--border));
  font-size: 11px;
  color: var(--text-secondary);
  min-width: 0;

  b { color: var(--text); }
  span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

const Cta = styled.button`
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
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
  svg { width: 11px; height: 11px; }
`;

export default function GuestBanner() {
  const { isGuest, onCreateAccount } = useDeskAuth();
  if (!isGuest) return null;
  return (
    <Bar role="status">
      <span>
        <b>Guest Mode</b>
        {' · '}
        Create account to save your desk
      </span>
      <Cta type="button" onClick={() => onCreateAccount?.('register')}>
        <UserPlus /> Create account
      </Cta>
    </Bar>
  );
}
