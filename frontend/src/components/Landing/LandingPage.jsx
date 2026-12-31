import React, { useEffect, useRef, useState } from 'react';
import styled, { keyframes, css } from 'styled-components';
import {
  ArrowRight,
  BookOpen,
  CandlestickChart,
  Network,
  Radio,
  Shield,
  Waves,
  Atom,
  LayoutGrid,
  Video,
  Newspaper,
  User,
  UserPlus,
  LogIn,
} from 'lucide-react';
import BrandLogo, { LogoMark } from '../Brand/BrandLogo';
import DeskPreview from '../Brand/DeskPreview';
import TickerTape from '../Brand/TickerTape';
import { startGuestSession } from '../../utils/session';

const fadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

const fadeUp = keyframes`
  from { opacity: 0; transform: translateY(18px); }
  to { opacity: 1; transform: translateY(0); }
`;

const bootPulse = keyframes`
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.06); opacity: 0.8; }
`;

const Page = styled.div`
  position: fixed;
  inset: 0;
  z-index: 1000;
  overflow-y: auto;
  overflow-x: hidden;
  background: var(--background);
  color: var(--text);
  animation: ${fadeIn} 380ms ease both;
`;

const GridBg = styled.div`
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image:
    linear-gradient(color-mix(in srgb, var(--border) 50%, transparent) 1px, transparent 1px),
    linear-gradient(90deg, color-mix(in srgb, var(--border) 50%, transparent) 1px, transparent 1px);
  background-size: 56px 56px;
  mask-image: radial-gradient(ellipse at 50% 0%, black 10%, transparent 70%);
  opacity: 0.4;
`;

const Glow = styled.div`
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    radial-gradient(ellipse at 18% 12%, color-mix(in srgb, var(--primary) 14%, transparent), transparent 42%),
    radial-gradient(ellipse at 88% 18%, color-mix(in srgb, var(--buy) 8%, transparent), transparent 36%);
`;

const Nav = styled.header`
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 16px;
  min-height: 56px;
  padding: 0 28px;
  background: color-mix(in srgb, var(--background) 86%, transparent);
  border-bottom: 1px solid var(--border);
  backdrop-filter: blur(12px);

  nav {
    display: flex;
    gap: 4px;
    margin-left: 12px;
  }

  @media (max-width: 860px) {
    padding: 0 16px;
    nav { display: none; }
  }

  @media (max-width: 420px) {
    .wordmark { display: none; }
  }
`;

const NavLink = styled.a`
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
  text-decoration: none;
  padding: 6px 10px;
  border-radius: 4px;
  &:hover { color: var(--text); background: var(--surface-light); }
`;

const NavCtas = styled.div`
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
`;

const Btn = styled.button`
  height: ${({ $lg }) => ($lg ? '44px' : '32px')};
  padding: 0 ${({ $lg }) => ($lg ? '18px' : '12px')};
  border-radius: 4px;
  font-size: ${({ $lg }) => ($lg ? '14px' : '12px')};
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: 1px solid
    ${({ $ghost, $text }) => ($text ? 'transparent' : $ghost ? 'var(--border)' : 'var(--primary)')};
  background: ${({ $ghost, $text }) => ($ghost || $text ? 'transparent' : 'var(--primary)')};
  color: ${({ $ghost, $text }) => ($text ? 'var(--text-secondary)' : $ghost ? 'var(--text)' : '#fff')};

  svg { width: ${({ $lg }) => ($lg ? '16px' : '13px')}; height: ${({ $lg }) => ($lg ? '16px' : '13px')}; }

  &:hover:not(:disabled) {
    background: ${({ $ghost, $text }) =>
      $text ? 'transparent' : $ghost ? 'var(--surface-light)' : 'var(--primary-light, #5B8CFF)'};
    color: ${({ $text }) => ($text ? 'var(--text)' : undefined)};
  }
  &:disabled { opacity: 0.65; cursor: wait; }
  &:focus-visible {
    outline: 2px solid var(--primary-light, #5B8CFF);
    outline-offset: 2px;
  }
`;

const Hero = styled.section`
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(280px, 0.95fr);
  gap: 48px;
  align-items: center;
  max-width: 1180px;
  margin: 0 auto;
  padding: 64px 28px 56px;
  min-height: calc(100vh - 56px);

  @media (max-width: 960px) {
    grid-template-columns: 1fr;
    padding: 36px 18px 40px;
    gap: 28px;
    min-height: unset;
  }
`;

const Copy = styled.div`
  animation: ${fadeUp} 560ms ease both;
  min-width: 0;

  .kicker {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 1.2px;
    text-transform: uppercase;
    color: var(--buy);
    margin-bottom: 16px;
  }
  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--buy);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--buy) 18%, transparent);
  }

  h1 {
    font-size: clamp(32px, 4.8vw, 56px);
    font-weight: 700;
    letter-spacing: -1.5px;
    line-height: 1.06;
    margin: 0 0 16px;
    max-width: 18ch;
  }

  .sub {
    font-size: 16px;
    line-height: 1.45;
    color: var(--text-secondary);
    max-width: 42ch;
    margin-bottom: 28px;
  }
`;

const CtaRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 22px;
`;

const Trust = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

const Badge = styled.span`
  height: 24px;
  padding: 0 9px;
  border: 1px solid var(--border);
  border-radius: 3px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.3px;
  color: var(--text-muted);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  svg { width: 11px; height: 11px; color: var(--primary); }
`;

const VisualCol = styled.div`
  animation: ${fadeUp} 640ms ease 80ms both;
  min-width: 0;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 12px 0;

  .caption {
    margin-top: 18px;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.8px;
    text-transform: uppercase;
    color: var(--text-muted);
    font-family: var(--font-family-mono);
  }

  svg {
    width: min(220px, 58vw);
    height: auto;
  }
`;

const Strip = styled.section`
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  display: grid;
  grid-template-columns: repeat(5, 1fr);

  @media (max-width: 900px) {
    grid-template-columns: 1fr 1fr;
  }
`;

const Stat = styled.div`
  padding: 18px 20px;
  border-right: 1px solid var(--border);
  &:last-child { border-right: none; }
  b {
    display: block;
    font-size: 13px;
    font-weight: 800;
    letter-spacing: -0.2px;
  }
  span {
    font-size: 11px;
    color: var(--text-muted);
  }
  @media (max-width: 900px) {
    &:nth-child(odd) { border-right: 1px solid var(--border); }
    &:nth-child(1), &:nth-child(2), &:nth-child(3), &:nth-child(4) { border-bottom: 1px solid var(--border); }
    &:nth-child(5) { grid-column: 1 / -1; border-right: none; }
  }
`;

const Block = styled.section`
  scroll-margin-top: 72px;
  max-width: 1180px;
  margin: 0 auto;
  padding: 88px 28px;
  display: grid;
  grid-template-columns: ${({ $flip }) => ($flip ? '1.05fr 0.95fr' : '0.95fr 1.05fr')};
  gap: 48px;
  align-items: center;

  ${({ $on }) =>
    $on
      ? css`
          animation: ${fadeUp} 640ms ease both;
        `
      : css`
          opacity: 0;
          transform: translateY(18px);
        `}

  @media (prefers-reduced-motion: reduce) {
    opacity: 1;
    transform: none;
    animation: none;
  }

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
    padding: 56px 18px;
    gap: 22px;
  }
`;

const BlockCopy = styled.div`
  order: ${({ $flip }) => ($flip ? 2 : 1)};
  @media (max-width: 900px) { order: 1; }

  .eyebrow {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 1.1px;
    text-transform: uppercase;
    color: var(--primary);
    margin-bottom: 10px;
    svg { width: 13px; height: 13px; }
  }
  h2 {
    font-size: clamp(24px, 3vw, 36px);
    font-weight: 700;
    letter-spacing: -0.7px;
    line-height: 1.12;
    margin: 0 0 12px;
    max-width: 18ch;
  }
  p {
    font-size: 14.5px;
    line-height: 1.5;
    color: var(--text-secondary);
    max-width: 46ch;
    margin: 0;
  }
`;

const Mock = styled.div`
  order: ${({ $flip }) => ($flip ? 1 : 2)};
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  overflow: hidden;
  min-height: 220px;
  @media (max-width: 900px) { order: 2; }

  .bar {
    height: 28px;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 10px;
    border-bottom: 1px solid var(--border);
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.4px;
    text-transform: uppercase;
    color: var(--text-muted);
  }
`;

const TreeMock = styled.div`
  height: 228px;
  background:
    radial-gradient(circle at 50% 42%, color-mix(in srgb, var(--primary) 18%, transparent), transparent 58%);
  display: flex;
  align-items: center;
  justify-content: center;
`;

const QuantMock = styled.div`
  padding: 22px 20px 18px;
  .verdict {
    font-size: 28px;
    font-weight: 800;
    letter-spacing: -0.6px;
    color: var(--buy);
  }
  .pct {
    font-family: var(--font-family-mono);
    font-size: 12px;
    color: var(--text-muted);
    margin: 4px 0 14px;
  }
  li {
    list-style: none;
    font-size: 12.5px;
    color: var(--text-secondary);
    padding: 6px 0 6px 12px;
    border-left: 2px solid var(--primary);
    margin-bottom: 6px;
  }
`;

const ToolsGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1px;
  background: var(--border);
  .cell {
    background: var(--surface);
    padding: 16px 14px;
    min-height: 108px;
  }
  .lab {
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.8px;
    text-transform: uppercase;
    color: var(--text-muted);
    display: flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 8px;
    svg { width: 13px; height: 13px; color: var(--primary); }
  }
  p {
    font-size: 12px;
    color: var(--text-secondary);
    line-height: 1.4;
    margin: 0;
  }
`;

const Band = styled.section`
  max-width: 1180px;
  margin: 0 auto 24px;
  padding: 36px 28px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background:
    radial-gradient(ellipse at 0% 50%, color-mix(in srgb, var(--primary) 12%, transparent), transparent 55%),
    var(--surface);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;

  h2 {
    font-size: 24px;
    font-weight: 800;
    letter-spacing: -0.5px;
    margin: 0 0 4px;
  }
  p {
    margin: 0;
    font-size: 13px;
    color: var(--text-secondary);
  }
  .actions {
    margin-left: auto;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  @media (max-width: 800px) {
    margin: 0 18px 24px;
    padding: 24px 18px;
    .actions { margin-left: 0; }
  }
`;

const Foot = styled.footer`
  border-top: 1px solid var(--border);
  padding: 28px 28px 40px;
  max-width: 1180px;
  margin: 0 auto;
  display: flex;
  flex-wrap: wrap;
  gap: 12px 24px;
  align-items: flex-start;
  font-size: 11px;
  color: var(--text-muted);
  line-height: 1.5;

  a, button {
    color: var(--text-secondary);
    text-decoration: none;
    margin-right: 12px;
    background: none;
    border: none;
    padding: 0;
    font: inherit;
    cursor: pointer;
    &:hover { color: var(--text); }
  }
  .legal { flex: 1; min-width: 240px; max-width: 62ch; }
`;

const LEGAL = {
  terms: {
    title: 'Terms',
    body: 'QuantBoard es un desk de práctica (paper) en este navegador. No abre órdenes en un broker, no custodia dinero y no es una oferta de servicios de inversión.',
  },
  privacy: {
    title: 'Privacy',
    body: 'La cuenta, la watchlist y el journal se guardan en localStorage de este navegador. No hay sesión cifrada en un servidor. No subas contraseñas que uses en otro sitio.',
  },
  risk: {
    title: 'Risk Disclosure',
    body: 'Operar implica riesgo de pérdida. Los datos se etiquetan LIVE, DELAYED o EJEMPLO. El tape de esta página de inicio es de muestra. Nada aquí es consejo financiero.',
  },
};

const LegalSheet = styled.div`
  position: fixed;
  inset: 0;
  z-index: 40;
  background: rgba(0, 0, 0, 0.55);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 24px;

  article {
    width: min(560px, 100%);
    background: var(--surface);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 18px 18px 16px;
  }
  h2 { margin: 0 0 8px; font-size: 16px; }
  p { margin: 0 0 14px; font-size: 13px; line-height: 1.5; color: var(--text-secondary); }
  button { margin: 0; }
`;

const Boot = styled.div`
  position: fixed;
  inset: 0;
  z-index: 40;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  background: color-mix(in srgb, var(--background) 88%, transparent);
  backdrop-filter: blur(8px);
  .mark { animation: ${bootPulse} 1.1s ease-in-out infinite; }
  .line {
    font-family: var(--font-family-mono);
    font-size: 12px;
    color: var(--text-secondary);
  }
`;

function useReveal() {
  const ref = useRef(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setOn(true);
      return undefined;
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setOn(true);
          io.disconnect();
        }
      },
      { threshold: 0.16 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, on];
}

function RevealedBlock({ flip, id, children }) {
  const [ref, on] = useReveal();
  return (
    <Block ref={ref} $on={on} $flip={flip} id={id}>
      {children}
    </Block>
  );
}

export default function LandingPage({ onEnter, onRegister, onSuccess }) {
  const [busy, setBusy] = useState(false);
  const [doc, setDoc] = useState(null);
  const scroller = useRef(null);

  const jump = (id) => (e) => {
    e.preventDefault();
    const node = document.getElementById(id);
    const root = scroller.current;
    if (!node || !root) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const y = node.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop - 56;
    root.scrollTo({ top: Math.max(0, y), behavior: reduced ? 'auto' : 'smooth' });
  };

  const guest = () => {
    if (busy) return;
    setBusy(true);
    try {
      startGuestSession();
      window.setTimeout(() => onSuccess?.(), 720);
    } catch {
      setBusy(false);
    }
  };

  return (
    <Page ref={scroller}>
      <GridBg aria-hidden="true" />
      <Glow aria-hidden="true" />

      <Nav>
        <BrandLogo size={32} tagline={false} />
        <nav aria-label="Product">
          <NavLink href="#tree" onClick={jump('tree')}>
            Product
          </NavLink>
          <NavLink href="#desk" onClick={jump('desk')}>
            Markets
          </NavLink>
        </nav>
        <NavCtas>
          <Btn type="button" onClick={onEnter} disabled={busy}>
            Entrar
            <ArrowRight />
          </Btn>
        </NavCtas>
      </Nav>

      <TickerTape />

      <Hero>
        <Copy>
          <div className="kicker">
            <span className="dot" />
            LIVE markets · paper desk
          </div>
          <h1>The market, collapsed into a decision.</h1>
          <p className="sub">
            Neural Tree · Quant · Order Flow · Live data — one terminal, one verdict.
          </p>
          <CtaRow>
            <Btn type="button" $lg $ghost onClick={guest} disabled={busy}>
              <User />
              Continue as Guest
            </Btn>
            <Btn type="button" $lg $text onClick={onRegister} disabled={busy}>
              <UserPlus />
              Create account
            </Btn>
          </CtaRow>
          <Trust>
            <Badge>
              <Radio /> Live Market Data
            </Badge>
            <Badge>
              <LayoutGrid /> Multi-Asset
            </Badge>
            <Badge>
              <Waves /> Order Flow
            </Badge>
            <Badge>
              <Shield /> Sesión en este navegador
            </Badge>
          </Trust>
        </Copy>
        <VisualCol>
          <LogoMark size={220} animated />
          <span className="caption">Orbit · Lattice · Impulse</span>
        </VisualCol>
      </Hero>

      <Strip>
        <Stat>
          <b>Live Market Data</b>
          <span>LIVE / DELAYED labelled — never faked</span>
        </Stat>
        <Stat>
          <b>Multi-Asset</b>
          <span>Crypto tape plus equity / ETF overlay</span>
        </Stat>
        <Stat>
          <b>Order Flow</b>
          <span>FLOW L2 and prints on the same symbol</span>
        </Stat>
        <Stat>
          <b>Quant Signals</b>
          <span>One verdict. The reasons underneath.</span>
        </Stat>
        <Stat>
          <b>Desk Tools</b>
          <span>Notebook, Stream, Intel, Heatmap</span>
        </Stat>
      </Strip>

      <RevealedBlock id="tree">
        <BlockCopy>
          <div className="eyebrow">
            <Network /> Diferenciador
          </div>
          <h2>El Neural Tree es la columna vertebral.</h2>
          <p>
            Cada nodo es un activo. Cada rama, una correlación que se mueve con el tape.
            No es un grafo decorativo: es cómo QuantBoard ve el mercado como sistema vivo.
          </p>
        </BlockCopy>
        <Mock>
          <div className="bar">
            <Network size={12} /> Tree · BTC cluster
          </div>
          <TreeMock>
            <svg viewBox="0 0 280 200" width="86%" height="86%" aria-hidden="true">
              <line x1="140" y1="16" x2="140" y2="184" stroke="var(--primary)" strokeWidth="1.6" />
              <line x1="140" y1="48" x2="52" y2="28" stroke="var(--primary)" strokeWidth="1.3" />
              <line x1="140" y1="48" x2="232" y2="36" stroke="var(--primary)" strokeWidth="1.3" />
              <line x1="140" y1="110" x2="48" y2="150" stroke="var(--buy)" strokeWidth="1.3" />
              <line x1="140" y1="110" x2="236" y2="158" stroke="var(--sell)" strokeWidth="1.3" />
              <rect x="124" y="72" width="32" height="52" rx="4" fill="var(--primary)" />
              <circle cx="52" cy="28" r="7" fill="var(--buy)" />
              <circle cx="232" cy="36" r="6" fill="var(--primary-light, #5B8CFF)" />
              <circle cx="48" cy="150" r="7" fill="var(--buy)" />
              <circle cx="236" cy="158" r="7" fill="var(--sell)" />
            </svg>
          </TreeMock>
        </Mock>
      </RevealedBlock>

      <RevealedBlock id="desk" flip>
        <BlockCopy $flip>
          <div className="eyebrow">
            <CandlestickChart /> Live Trading Desk
          </div>
          <h2>Chart, FLOW, Markets y alerts en un solo tape.</h2>
          <p>
            El workstation no es una galería de widgets. El símbolo del chart alimenta FLOW,
            la watchlist y las alertas. Entras, operas paper, y el desk recuerda el contexto.
          </p>
        </BlockCopy>
        <DeskPreview caption="Chart · FLOW · Markets — one symbol, one tape" />
      </RevealedBlock>

      <RevealedBlock id="quant">
        <BlockCopy>
          <div className="eyebrow">
            <Atom /> Quant Intelligence
          </div>
          <h2>Un veredicto. El porqué debajo.</h2>
          <p>
            COMPRA, VENTA o ESPERAR — con confianza y razones leíbles. Quant no es un oscilador
            más: es la frase que el desk puede defender frente a la mesa.
          </p>
        </BlockCopy>
        <Mock>
          <div className="bar">
            <Atom size={12} /> Quant · BTCUSD 1h
          </div>
          <QuantMock>
            <div className="verdict">COMPRA</div>
            <div className="pct">confianza 68% · paper</div>
            <ul>
              <li>Momentum alineado con el régimen del tree</li>
              <li>Flujo neto bid en el book visible</li>
              <li>Sin divergencia en el heatmap 5×5</li>
            </ul>
          </QuantMock>
        </Mock>
      </RevealedBlock>

      <RevealedBlock id="tools" flip>
        <BlockCopy $flip>
          <div className="eyebrow">
            <BookOpen /> Desk Tools
          </div>
          <h2>Notebook, Stream, Intel, Heatmap.</h2>
          <p>
            Cierra el loop: anota el R, mira el live, lee el intel, siente el mapa de calor.
            Herramientas de mesa — no una app de noticias con velas pegadas.
          </p>
        </BlockCopy>
        <Mock $flip>
          <ToolsGrid>
            <div className="cell">
              <div className="lab">
                <BookOpen /> Notebook
              </div>
              <p>Journal con % , R y el porqué. PDF cuando hay cuenta.</p>
            </div>
            <div className="cell">
              <div className="lab">
                <Video /> Stream
              </div>
              <p>Traders y clips ≤ 30s. Ver es libre. Hostear pide perfil.</p>
            </div>
            <div className="cell">
              <div className="lab">
                <Newspaper /> Intel
              </div>
              <p>News y régimen, anclados al símbolo del desk.</p>
            </div>
            <div className="cell">
              <div className="lab">
                <LayoutGrid /> Heatmap
              </div>
              <p>5×5 de intensidad. El tape en un vistazo, no un collage.</p>
            </div>
          </ToolsGrid>
        </Mock>
      </RevealedBlock>

      <Band>
        <div>
          <h2>Enter the terminal. The tape is already live.</h2>
          <p>Sign in, create a local account, or continue as guest.</p>
        </div>
        <div className="actions">
          <Btn type="button" $lg $ghost onClick={guest} disabled={busy}>
            <User /> Continue as Guest
          </Btn>
        </div>
      </Band>

      <Foot>
        <BrandLogo size={28} tagline />
        <div className="legal">
          <button type="button" onClick={() => setDoc('terms')}>
            Terms
          </button>
          <button type="button" onClick={() => setDoc('privacy')}>
            Privacy
          </button>
          <button type="button" onClick={() => setDoc('risk')}>
            Risk Disclosure
          </button>
          <div>
            © QuantBoard. Paper desk only. Not investment advice. Trading involves
            risk of loss. Market data is labelled LIVE or DELAYED. Tape on this page is
            indicative.
          </div>
        </div>
      </Foot>

      {doc && LEGAL[doc] && (
        <LegalSheet role="dialog" aria-modal="true" aria-label={LEGAL[doc].title} onClick={() => setDoc(null)}>
          <article onClick={(e) => e.stopPropagation()}>
            <h2>{LEGAL[doc].title}</h2>
            <p>{LEGAL[doc].body}</p>
            <button type="button" onClick={() => setDoc(null)}>Cerrar</button>
          </article>
        </LegalSheet>
      )}

      {busy && (
        <Boot>
          <span className="mark">
            <BrandLogo size={48} variant="icon" animated />
          </span>
          <span className="line">Opening desk · guest mode</span>
        </Boot>
      )}
    </Page>
  );
}
