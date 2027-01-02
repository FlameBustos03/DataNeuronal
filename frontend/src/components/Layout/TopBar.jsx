import React from 'react';
import styled from 'styled-components';
import SearchBar from '../SearchBar';
import BrandLogo from '../Brand/BrandLogo';
import { Bell, Sun, Moon, Menu, X, Wifi, WifiOff, LogOut, Command } from 'lucide-react';
import { useThemeContext } from '../../context/ThemeContext';
import { getSuggestedSection } from '../../utils/navigation';
import { FAMILIES, isInFamily, familyHome } from '../../utils/deskMap';
import WorkspaceSwitcher from './WorkspaceSwitcher';
import { formatLocalTime } from '../../utils/localTime';

const TopBarContainer = styled.header`
  display: flex;
  align-items: center;
  height: var(--topbar-h);
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  padding: 0 10px;
  z-index: 100;
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  gap: 10px;
`;

const LeftSection = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
`;

const MenuButton = styled.button`
  display: none;
  background: transparent;
  border: 1px solid var(--border);
  color: var(--text-secondary);
  cursor: pointer;
  padding: 5px;
  border-radius: 4px;
  align-items: center;
  justify-content: center;

  svg { width: 16px; height: 16px; stroke-width: 1.75; }

  &:hover { color: var(--text); border-color: var(--primary); }

  @media (max-width: 768px) {
    display: flex;
  }
`;

const Logo = styled.button`
  display: flex;
  align-items: center;
  border: none;
  background: transparent;
  color: var(--text);
  cursor: pointer;
  padding: 2px 6px 2px 2px;
  border-radius: 4px;

  &:hover { background: var(--surface-light); }
`;

const WorkspaceTabs = styled.nav`
  display: flex;
  align-items: center;
  gap: 2px;
  margin-left: 8px;
  overflow-x: auto;

  &::-webkit-scrollbar { height: 0; }

  @media (max-width: 980px) {
    display: none;
  }
`;

const Tab = styled.button`
  position: relative;
  height: 28px;
  padding: 0 10px;
  border: none;
  border-radius: 4px;
  background: ${({ $active }) => ($active ? 'var(--surface-light)' : 'transparent')};
  color: ${({ $active }) => ($active ? 'var(--text)' : 'var(--text-muted)')};
  font-size: 11px;
  font-weight: ${({ $active }) => ($active ? 700 : 500)};
  white-space: nowrap;
  cursor: pointer;
  transition: color 120ms ease, background 120ms ease;

  &::after {
    content: '';
    position: absolute;
    left: 10px;
    right: 10px;
    bottom: 1px;
    height: 2px;
    border-radius: 1px;
    background: ${({ $active }) => ($active ? 'var(--primary)' : 'transparent')};
  }

  &:hover {
    color: var(--text);
    background: var(--surface-light);
  }
`;

const SearchContainer = styled.div`
  flex: 1;
  min-width: 0;
  max-width: 420px;

  @media (max-width: 640px) {
    display: none;
  }

  @media (max-width: 390px) {
    display: none;
  }
`;

const RightSection = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
`;

const GuestChip = styled.span`
  height: 22px;
  padding: 0 8px;
  border: 1px solid color-mix(in srgb, var(--warning) 45%, var(--border));
  border-radius: 3px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.3px;
  color: var(--warning);
  display: inline-flex;
  align-items: center;
  white-space: nowrap;

  @media (max-width: 640px) {
    display: none;
  }
`;

const Status = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 8px;
  border: 1px solid var(--border);
  border-radius: 4px;
  font-size: 10px;
  font-weight: 600;
  color: var(--text-secondary);

  svg {
    width: 12px;
    height: 12px;
    color: ${({ $status }) =>
      $status === 'online' ? 'var(--buy)' : $status === 'warn' ? 'var(--warning)' : 'var(--warning)'};
  }

  @media (max-width: 900px) {
    display: none;
  }
`;


const LiveFeedBadge = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  padding: 0 8px;
  border: 1px solid ${({ $live }) =>
    $live ? 'color-mix(in srgb, var(--buy) 45%, var(--border))' : 'var(--border)'};
  border-radius: 4px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.2px;
  color: ${({ $live }) => ($live ? 'var(--buy)' : 'var(--text-muted)')};
  background: ${({ $live }) =>
    $live ? 'color-mix(in srgb, var(--buy) 10%, transparent)' : 'transparent'};
  white-space: nowrap;
  max-width: 220px;

  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
    background: currentColor;
    ${({ $live }) => ($live ? 'animation: livePulse 1.8s ease-in-out infinite;' : 'opacity: 0.55;')}
  }

  .meta {
    font-family: var(--font-family-mono);
    font-weight: 500;
    color: var(--text-muted);
    font-size: 9px;
  }

  @keyframes livePulse {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.4; transform: scale(0.85); }
  }

  @media (max-width: 520px) {
    .meta { display: none; }
  }

  @media (max-width: 390px) {
    padding: 0 6px;
    font-size: 9px;
    height: 24px;
  }
`;


const IconButton = styled.button`
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 4px;
  color: var(--text-secondary);
  cursor: pointer;
  position: relative;

  svg { width: 16px; height: 16px; stroke-width: 1.75; }

  &:hover {
    color: var(--text);
    background: var(--surface-light);
    border-color: var(--border);
  }

  &.has-alerts::after {
    content: '';
    position: absolute;
    top: 5px;
    right: 5px;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--danger);
  }
`;


const statusCopy = {
  CHECKING: 'Connecting',
  checking: 'Connecting',
  LIVE: 'LIVE',
  live: 'LIVE',
  online: 'LIVE',
  DELAYED: 'DELAYED',
  delayed: 'DELAYED',
  RECONNECTING: 'RECONNECTING',
  DEGRADED: 'DEGRADED',
  OFFLINE: 'OFFLINE',
  offline: 'OFFLINE',
};

function formatClock(iso) {
  return formatLocalTime(iso, { withSeconds: true });
}

export const TopBar = ({
  onNavigate,
  onSearchSelect,
  onMenuToggle,
  mobileOpen = false,
  connectionStatus = 'CHECKING',
  activeSection = 'main',
  alertCount = 0,
  userEmail,
  isGuest = false,
  onLogout,
  onOpenPalette,
  analysisTab,
  intelTab,
  symbol,
  onApplyWorkspace,
  liveDataSource = 'unknown',
  liveDataUpdatedAt = null,
}) => {
  const { toggleTheme, isDark } = useThemeContext();

  const handleSearch = (asset) => {
    const suggestedSection = getSuggestedSection(asset);
    onNavigate?.(suggestedSection);
    onSearchSelect?.(asset, suggestedSection);
  };

  const liveish = ['LIVE', 'live', 'online', 'DELAYED', 'delayed', 'DEGRADED'].includes(connectionStatus);

  return (
    <TopBarContainer>
      <LeftSection>
        <MenuButton onClick={onMenuToggle} aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'}>
          {mobileOpen ? <X /> : <Menu />}
        </MenuButton>

        <Logo onClick={() => onNavigate?.('main')} aria-label="QuantBoard — Market desk">
          <BrandLogo size={26} tagline={false} />
        </Logo>

        <WorkspaceTabs aria-label="Familias del desk">
          {FAMILIES.map((fam) => {
            const active = isInFamily(activeSection, fam.id);
            return (
              <Tab
                key={fam.id}
                $active={active}
                title={fam.hint}
                onClick={() => onNavigate?.(familyHome(fam.id))}
              >
                {fam.label}
              </Tab>
            );
          })}
        </WorkspaceTabs>

        {onApplyWorkspace && (
          <WorkspaceSwitcher
            isGuest={isGuest}
            section={activeSection}
            analysisTab={analysisTab}
            intelTab={intelTab}
            symbol={symbol}
            onApply={onApplyWorkspace}
          />
        )}
      </LeftSection>

      <SearchContainer>
        <SearchBar onSearch={handleSearch} />
      </SearchContainer>

      <RightSection>
        <LiveFeedBadge
          role="status"
          $live={liveDataSource === 'live' || liveDataSource === 'mixed'}
          title={
            liveDataSource === 'live'
              ? 'Crypto Binance LIVE. Última actualización del feed del backend.'
              : liveDataSource === 'mixed'
              ? 'Binance LIVE para crypto. Yahoo DELAYED para WTI, DXY y ETFs.'
              : liveDataSource === 'delayed'
              ? 'Yahoo DELAYED. El tape LIVE de crypto no está en este snapshot.'
              : liveDataSource === 'empty'
              ? 'Sin snapshot de mercado. No se inventan precios.'
              : 'Estado del feed de mercado desconocido'
          }
          aria-label={
            liveDataSource === 'live'
              ? 'Fuente de datos: en vivo'
              : liveDataSource === 'mixed'
              ? 'Fuente de datos: mixto'
              : liveDataSource === 'delayed'
              ? 'Fuente de datos: delayed'
              : liveDataSource === 'empty'
              ? 'Fuente de datos: vacío'
              : 'Fuente de datos: desconocida'
          }
        >
          <span className="dot" aria-hidden />
          {liveDataSource === 'live'
            ? 'En vivo'
            : liveDataSource === 'mixed'
            ? 'Mixto'
            : liveDataSource === 'delayed'
            ? 'Delayed'
            : liveDataSource === 'empty'
            ? 'Vacío'
            : '…'}
          <span className="meta">{formatClock(liveDataUpdatedAt)}</span>
        </LiveFeedBadge>

        <Status
          $status={
            connectionStatus === 'LIVE' || connectionStatus === 'live' || connectionStatus === 'online'
              ? 'online'
              : connectionStatus === 'DELAYED' || connectionStatus === 'DEGRADED' || connectionStatus === 'delayed'
              ? 'warn'
              : 'offline'
          }
          title="Honestidad de data: LIVE / DELAYED / DEGRADED"
        >
          {liveish ? <Wifi /> : <WifiOff />}
          {statusCopy[connectionStatus] || connectionStatus}
        </Status>

        {onOpenPalette && (
          <IconButton title="Command palette (⌘K)" onClick={onOpenPalette} aria-label="Command palette">
            <Command />
          </IconButton>
        )}

        <IconButton
          className={alertCount > 0 ? 'has-alerts' : ''}
          title="Alertas · abre el menú en la gráfica (N)"
          onClick={() => onNavigate?.('notifications')}
        >
          <Bell />
        </IconButton>

        <IconButton title="Theme" onClick={toggleTheme}>
          {isDark ? <Sun /> : <Moon />}
        </IconButton>

        {isGuest && <GuestChip title="Guest session · this tab">Guest</GuestChip>}

        {onLogout && (
          <IconButton
            title={isGuest ? 'Cerrar sesión · Invitado' : userEmail ? `Cerrar sesión · ${userEmail}` : 'Cerrar sesión'}
            onClick={onLogout}
            aria-label="Cerrar sesión"
          >
            <LogOut />
          </IconButton>
        )}
      </RightSection>
    </TopBarContainer>
  );
};

export default TopBar;
