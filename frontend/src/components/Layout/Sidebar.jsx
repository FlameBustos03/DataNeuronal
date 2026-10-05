import React from 'react';
import styled from 'styled-components';
import { BrandIcon } from '../Brand/BrandLogo';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { NAV_SECTIONS } from '../../utils/deskMap';

export { NAV_SECTIONS };

const SidebarContainer = styled.aside`
  width: ${({ $collapsed }) =>
    $collapsed ? 'var(--sidebar-collapsed-w)' : 'var(--sidebar-w)'};
  height: calc(100vh - var(--topbar-h));
  background: var(--surface);
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  padding: 6px 0 0;
  transition: width 160ms ease;
  overflow-y: auto;
  overflow-x: hidden;
  position: fixed;
  left: 0;
  top: var(--topbar-h);
  z-index: 99;

  &::-webkit-scrollbar { width: 4px; }
  &::-webkit-scrollbar-thumb { background: var(--border); }

  @media (max-width: 768px) {
    transform: ${({ $mobileOpen }) => ($mobileOpen ? 'translateX(0)' : 'translateX(-100%)')};
    width: var(--sidebar-w);
    box-shadow: ${({ $mobileOpen }) => ($mobileOpen ? '0 0 0 9999px rgba(0,0,0,0.45)' : 'none')};
    transition: transform 180ms ease;
  }
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: ${({ $collapsed }) => ($collapsed ? 'center' : 'space-between')};
  padding: 4px 8px 8px;
  gap: 6px;
`;

const Conn = styled.div`
  display: ${({ $collapsed }) => ($collapsed ? 'none' : 'inline-flex')};
  align-items: center;
  gap: 6px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.3px;
  color: ${({ $online }) => ($online ? 'var(--buy)' : 'var(--warning)')};

  .dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
    box-shadow: 0 0 0 2px color-mix(in srgb, currentColor 28%, transparent);
  }
`;

const CollapseBtn = styled.button`
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-secondary);
  border-radius: 4px;
  cursor: pointer;
  transition: color 120ms ease, background 120ms ease;

  svg { width: 14px; height: 14px; stroke-width: 1.75; }

  &:hover {
    color: var(--text);
    background: var(--surface-light);
  }
`;

const Section = styled.div`
  padding: 2px 0 6px;

  & + & {
    border-top: 1px solid color-mix(in srgb, var(--border) 70%, transparent);
    margin-top: 4px;
    padding-top: 6px;
  }
`;

const Label = styled.div`
  font-size: 9px;
  font-weight: 800;
  color: var(--text-muted);
  padding: 4px 12px 4px;
  text-transform: uppercase;
  letter-spacing: 0.9px;
  display: ${({ $collapsed }) => ($collapsed ? 'none' : 'block')};
`;

const NavCopy = styled.div`
  display: ${({ $collapsed }) => ($collapsed ? 'none' : 'flex')};
  flex-direction: column;
  min-width: 0;
  line-height: 1.2;
  white-space: nowrap;

  .sub {
    font-size: 9px;
    font-weight: 600;
    letter-spacing: 0.2px;
    color: var(--text-muted);
    text-transform: none;
  }
`;

const Hint = styled.span`
  display: ${({ $collapsed }) => ($collapsed ? 'none' : 'inline-flex')};
  margin-left: auto;
  font-size: 9px;
  font-weight: 700;
  font-family: var(--font-family-mono);
  color: var(--text-muted);
  border: 1px solid var(--border);
  border-radius: 3px;
  padding: 0 4px;
  line-height: 14px;
  opacity: 0;
  transition: opacity 120ms ease;
`;

const NavItem = styled.button`
  display: flex;
  align-items: center;
  gap: 9px;
  width: calc(100% - 8px);
  margin: 1px 4px;
  min-height: ${({ $tall }) => ($tall ? '38px' : '31px')};
  padding: 0 ${({ $collapsed }) => ($collapsed ? '0' : '10px')};
  justify-content: ${({ $collapsed }) => ($collapsed ? 'center' : 'flex-start')};
  border: none;
  border-radius: 4px;
  background: ${({ $active }) =>
    $active ? 'color-mix(in srgb, var(--primary) 14%, transparent)' : 'transparent'};
  color: ${({ $active }) => ($active ? 'var(--primary)' : 'var(--text-secondary)')};
  font-size: 12px;
  font-weight: ${({ $active }) => ($active ? 700 : 500)};
  cursor: pointer;
  position: relative;
  text-align: left;
  transition: background 120ms ease, color 120ms ease, box-shadow 120ms ease;
  box-shadow: ${({ $active }) =>
    $active ? '0 0 0 1px color-mix(in srgb, var(--primary) 40%, transparent)' : 'none'};

  svg {
    width: 16px;
    height: 16px;
    flex-shrink: 0;
    stroke-width: 1.75;
  }

  &:hover {
    background: var(--surface-light);
    color: var(--text);

    ${Hint} { opacity: 1; }
  }

  ${({ $active }) =>
    $active
      ? `
    &::before {
      content: '';
      position: absolute;
      left: 0;
      top: 6px;
      bottom: 6px;
      width: 2px;
      background: var(--primary);
      border-radius: 0 1px 1px 0;
    }
  `
      : ''}
`;

const Foot = styled.div`
  margin-top: auto;
  padding: 9px 10px;
  border-top: 1px solid var(--border);
  font-size: 10px;
  color: var(--text-muted);
  line-height: 1.4;
  display: ${({ $collapsed }) => ($collapsed ? 'none' : 'flex')};
  align-items: center;
  gap: 7px;

  b { color: var(--text-secondary); font-weight: 700; }
`;

const LIVEISH = ['LIVE', 'live', 'online', 'DELAYED', 'delayed', 'DEGRADED'];

export const Sidebar = ({
  activeSection,
  onSectionChange,
  collapsed,
  onToggleCollapse,
  mobileOpen = false,
  connectionStatus = 'checking',
  alertCount = 0,
}) => {
  const online = LIVEISH.includes(connectionStatus);

  return (
    <SidebarContainer $collapsed={collapsed} $mobileOpen={mobileOpen} aria-label="Terminal navigation">
      <Header $collapsed={collapsed}>
        <Conn $collapsed={collapsed} $online={online}>
          <span className="dot" />
          {online ? 'Live desk' : 'Demo desk'}
        </Conn>
        <CollapseBtn
          onClick={onToggleCollapse}
          title={collapsed ? 'Expandir' : 'Colapsar'}
          aria-label="Toggle sidebar"
        >
          {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
        </CollapseBtn>
      </Header>

      {NAV_SECTIONS.map((section) => (
        <Section key={section.id}>
          <Label $collapsed={collapsed}>{section.label}</Label>
          {section.items.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            const badge = item.id === 'notifications' && alertCount > 0 ? ` · ${alertCount}` : '';
            return (
              <NavItem
                key={item.id}
                $active={active}
                $collapsed={collapsed}
                $tall={Boolean(item.sub)}
                onClick={() => onSectionChange(item.id)}
                title={`${item.label}${item.sub ? ` — ${item.sub}` : ''}${item.hint ? ` (${item.hint})` : ''}`}
                aria-current={active ? 'page' : undefined}
              >
                <Icon />
                <NavCopy $collapsed={collapsed}>
                  {item.label}
                  {badge}
                  {item.sub && <span className="sub">{item.sub}</span>}
                </NavCopy>
                {item.hint && <Hint $collapsed={collapsed}>{item.hint}</Hint>}
              </NavItem>
            );
          })}
        </Section>
      ))}

      <Foot $collapsed={collapsed}>
        <BrandIcon size={16} />
        <span>
          <b>QuantumNeuronalView</b>
          <br />
          Trade → Analyze → Desk · paper
        </span>
      </Foot>
    </SidebarContainer>
  );
};

export default Sidebar;
