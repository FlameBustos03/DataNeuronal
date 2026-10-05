import React from 'react';
import styled from 'styled-components';
import { Shield, UserPlus, LogIn, X } from 'lucide-react';
import { useDeskAuth } from '../../context/DeskAuth';

const Scrim = styled.div`
  position: fixed;
  inset: 0;
  z-index: 420;
  background: rgba(0, 0, 0, 0.58);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
`;

const Card = styled.div`
  width: min(420px, 100%);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 22px 22px 18px;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.5);
`;

const Head = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 10px;

  h2 {
    font-size: 15px;
    font-weight: 800;
    letter-spacing: -0.2px;
    margin: 0;
  }
  p {
    margin: 6px 0 0;
    font-size: 12px;
    color: var(--text-secondary);
    line-height: 1.45;
  }
  svg {
    width: 18px;
    height: 18px;
    color: var(--primary);
    flex-shrink: 0;
    margin-top: 2px;
  }
`;

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 16px;
`;

const Btn = styled.button`
  height: 34px;
  padding: 0 12px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 1px solid ${({ $primary }) => ($primary ? 'var(--primary)' : 'var(--border)')};
  background: ${({ $primary }) => ($primary ? 'var(--primary)' : 'transparent')};
  color: ${({ $primary }) => ($primary ? '#fff' : 'var(--text-secondary)')};

  &:hover {
    color: ${({ $primary }) => ($primary ? '#fff' : 'var(--text)')};
  }
  svg { width: 13px; height: 13px; }
`;

const Close = styled.button`
  margin-left: auto;
  width: 28px;
  height: 28px;
  border: none;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  svg { width: 14px; height: 14px; }
`;

export default function UpgradeModal() {
  const { isGuest, upgrade, closeUpgrade, onCreateAccount, reasons } = useDeskAuth();
  if (!isGuest || !upgrade) return null;
  const copy = reasons[upgrade] || reasons.default;

  return (
    <Scrim onMouseDown={(e) => e.target === e.currentTarget && closeUpgrade()} role="dialog" aria-modal="true" aria-labelledby="qnv-upgrade-title">
      <Card>
        <Head>
          <Shield />
          <div>
            <h2 id="qnv-upgrade-title">{copy.title}</h2>
            <p>{copy.body}</p>
          </div>
          <Close type="button" onClick={closeUpgrade} aria-label="Cerrar">
            <X />
          </Close>
        </Head>
        <Actions>
          <Btn type="button" $primary onClick={() => onCreateAccount?.('register')}>
            <UserPlus /> Crear cuenta
          </Btn>
          <Btn type="button" onClick={() => onCreateAccount?.('login')}>
            <LogIn /> Iniciar sesión
          </Btn>
          <Btn type="button" onClick={closeUpgrade}>
            Seguir explorando
          </Btn>
        </Actions>
      </Card>
    </Scrim>
  );
}
