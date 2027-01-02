import React, { useCallback, useEffect, useState } from 'react';
import { Toaster } from 'react-hot-toast';
import { AlertManager } from './utils/alerts';
import styled, { createGlobalStyle, keyframes, css, ThemeProvider as StyledThemeProvider } from 'styled-components';
import { GlobalStyles, getTheme } from './styles/theme';
import { ThemeProvider, useThemeContext } from './context/ThemeContext';
import { useConnectionStatus } from './hooks/useConnectionStatus';
import { useLiveDataStatus } from './hooks/useLiveDataStatus';
import NotificationManager from './utils/notificationManager';
import { requestAlertMenu } from './utils/alertRules';
import { useAlertEngine } from './hooks/useAlertEngine';

import TopBar from './components/Layout/TopBar';
import Sidebar from './components/Layout/Sidebar';
import StatusLine from './components/Layout/StatusLine';
import ContextRail from './components/Layout/ContextRail';
import CommandPalette from './components/Layout/CommandPalette';
import MarketWorkstation from './components/MarketWorkstation';
import Heatmap from './components/Trading/Heatmap';
import NeuralTreeVisualization from './components/NeuralTreeVisualization';
import ExploreSection from './components/Explore/ExploreSection';
import MarketBrowser from './components/Markets/MarketBrowser';
import AnalysisWorkspace from './components/Analysis/AnalysisWorkspace';
import IntelHub from './components/Intel/IntelHub';
import ChatsSection from './components/Chats/ChatsSection';
import ErrorBoundary from './components/common/ErrorBoundary';
import LoginGate from './components/Auth/LoginGate';
import LandingPage from './components/Landing/LandingPage';
import GuestBanner from './components/Auth/GuestBanner';
import UpgradeModal from './components/Auth/UpgradeModal';
import { DeskAuthProvider } from './context/DeskAuth';
import QuantDesk from './components/Quant/QuantDesk';
import FlowDesk from './components/Flow/FlowDesk';
import NotebookDesk from './components/Notebook/NotebookDesk';
import StreamDesk from './components/Stream/StreamDesk';
import DataDesk from './components/Desk/DataDesk';
import ScreenerDesk from './components/Screener/ScreenerDesk';
import GlossaryDesk from './components/Glossary/GlossaryDesk';
import { upsertWatchSymbol } from './utils/deskWatchlist';
import { loadSession, clearSession, isGuestSession } from './utils/session';
import { isLiveSymbol } from './hooks/useLiveMarket';
import { linkSymbol, subscribeLink } from './utils/linkBus';
import { queueNotebookDraft, draftFromPaperFill } from './utils/notebookStore';
import { queueWatchLive } from './utils/streamStore';
import { subscribePaper } from './utils/paperEngine';
import { HOTKEY_MAP } from './utils/deskMap';

const GlobalStyle = createGlobalStyle`${GlobalStyles}`;

const appEnter = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

const AppContainer = styled.div`
  display: flex;
  height: 100vh;
  background: var(--background);
  color: var(--text);
  font-family: var(--font-family-primary);
  overflow: hidden;

  ${({ $enter }) =>
    $enter
      ? css`
          animation: ${appEnter} 380ms ease both;
        `
      : ''}

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

const MainContent = styled.div`
  display: flex;
  flex-direction: column;
  flex: 1;
  margin-left: ${({ $sidebarCollapsed }) =>
    $sidebarCollapsed ? 'var(--sidebar-collapsed-w)' : 'var(--sidebar-w)'};
  margin-top: var(--topbar-h);
  height: calc(100vh - var(--topbar-h));
  overflow: hidden;
  background: var(--background);
  transition: margin 160ms ease;

  @media (max-width: 768px) {
    margin-left: 0;
  }
`;

const ContentArea = styled.div`
  flex: 1;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--background);

  &::-webkit-scrollbar {
    width: 6px;
  }
`;

const SidebarWrapper = styled.div`
  position: fixed;
  left: 0;
  top: var(--topbar-h);
  z-index: 99;
`;

const MobileOverlay = styled.button`
  display: none;
  position: fixed;
  inset: var(--topbar-h) 0 0 0;
  border: none;
  background: rgba(0, 0, 0, 0.45);
  z-index: 98;
  cursor: pointer;

  @media (max-width: 768px) {
    display: ${({ $open }) => ($open ? 'block' : 'none')};
  }
`;

const PageContainer = styled.div`
  width: 100%;
  height: 100%;
  overflow: auto;
  display: flex;
  flex-direction: column;
`;

const TreePage = styled.div`
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  min-height: 0;
`;

export default function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}

/** Legacy section ids keep working: they resolve into the new workspaces. */
const SECTION_ALIASES = {
  indicators: { section: 'analysis', analysisTab: 'indicators' },
  predictions: { section: 'analysis', analysisTab: 'forecast' },
  news: { section: 'intel', intelTab: 'news' },
  calendar: { section: 'intel', intelTab: 'catalysts' },
  macro: { section: 'intel', intelTab: 'macro' },
  derivatives: { section: 'intel', intelTab: 'derivatives' },
  equities: { section: 'intel', intelTab: 'equities' },
  cot: { section: 'intel', intelTab: 'cot' },
  eqopt: { section: 'intel', intelTab: 'eqopt' },
  brief: { section: 'intel', intelTab: 'brief' },
  replay: { section: 'analysis', analysisTab: 'replay' },
  rotation: { section: 'analysis', analysisTab: 'rotation' },
  backtest: { section: 'analysis', analysisTab: 'backtest' },
  bubbles: { section: 'bubbles' },
  notifications: { section: 'main', openAlerts: true },
  alerts: { section: 'main', openAlerts: true },
};

function AppContent() {
  const [activeSection, setActiveSection] = useState('main');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [focusedSymbol, setFocusedSymbol] = useState('BTCUSD');
  const [alertCount, setAlertCount] = useState(0);
  const [deskStatus, setDeskStatus] = useState({ signal: 'ESPERAR', tone: 'neutral' });
  const [session, setSession] = useState(() => loadSession());
  const [authMode, setAuthMode] = useState('login');
  const [gate, setGate] = useState(() =>
    typeof window !== 'undefined' && window.location.pathname === '/login' ? 'login' : 'landing'
  );
  const [justEntered, setJustEntered] = useState(false);
  const [treeFocusSymbol, setTreeFocusSymbol] = useState(null);
  const [treeFocusSubtree, setTreeFocusSubtree] = useState(null);
  const [analysisTab, setAnalysisTab] = useState('forecast');
  const [intelTab, setIntelTab] = useState('news');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const { isDark } = useThemeContext();
  const currentTheme = getTheme(isDark);
  const feed = useConnectionStatus();
  const connectionStatus = feed.status;
  const liveFeed = useLiveDataStatus(8000);

  useEffect(() => {
    if (session) {
      document.title = 'QuantBoard · Desk';
    } else if (gate === 'login') {
      document.title = 'Sign in · QuantBoard';
    } else {
      document.title = 'QuantBoard · Neural Tree · Quant';
    }
  }, [session, gate]);

  useAlertEngine({ onTrigger: () => setAlertCount(NotificationManager.getRecent().length) });

  useEffect(() => {
    const syncAlerts = () => setAlertCount(NotificationManager.getRecent().length);
    syncAlerts();
    const id = setInterval(syncAlerts, 8000);
    return () => clearInterval(id);
  }, [activeSection]);

  useEffect(() => {
    const root = document.documentElement;
    const body = document.body;
    const c = currentTheme.colors;
    root.style.setProperty('--background', c.background);
    root.style.setProperty('--surface', c.surface);
    root.style.setProperty('--surface-light', c.surfaceLight);
    root.style.setProperty('--border', c.border);
    root.style.setProperty('--text', c.text);
    root.style.setProperty('--text-secondary', c.textSecondary);
    root.style.setProperty('--text-muted', c.textMuted);
    root.style.setProperty('--primary', c.primary);
    root.style.setProperty('--primary-light', c.primaryLight);
    root.style.setProperty('--secondary', c.secondary);
    root.style.setProperty('--success', c.success);
    root.style.setProperty('--danger', c.danger);
    root.style.setProperty('--warning', c.warning);
    root.style.setProperty('--panel-header', c.panelHeader || c.surfaceLight);
    root.style.setProperty('--buy', c.buy || c.success);
    root.style.setProperty('--sell', c.sell || c.danger);
    root.style.setProperty('--font-family-primary', currentTheme.fonts.family.primary);
    root.style.setProperty('--font-family-mono', currentTheme.fonts.family.mono);
    root.style.setProperty('--topbar-h', currentTheme.layout.topbar);
    root.style.setProperty('--statusline-h', currentTheme.layout.statusline);
    root.style.setProperty('--sidebar-w', currentTheme.layout.sidebar);
    root.style.setProperty('--sidebar-collapsed-w', currentTheme.layout.sidebarCollapsed);

    body.style.backgroundColor = c.background;
    body.style.color = c.text;
    body.style.fontFamily = currentTheme.fonts.family.primary;
  }, [isDark, currentTheme]);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth > 768) setMobileOpen(false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (session) {
      if (window.location.pathname === '/login') {
        window.history.replaceState({ app: true }, '', '/');
      }
      return undefined;
    }
    const path = gate === 'login' ? '/login' : '/';
    if (window.location.pathname !== path) {
      window.history.pushState({ gate }, '', path);
    }
    return undefined;
  }, [gate, session]);

  useEffect(() => {
    const onPop = () => {
      if (loadSession()) return;
      setGate(window.location.pathname === '/login' ? 'login' : 'landing');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const handleNavigate = (section) => {
    const alias = SECTION_ALIASES[section];
    if (alias) {
      if (alias.analysisTab) setAnalysisTab(alias.analysisTab);
      if (alias.intelTab) setIntelTab(alias.intelTab);
      if (alias.openAlerts) requestAlertMenu();
      setActiveSection(alias.section);
    } else {
      setActiveSection(section);
    }
    setMobileOpen(false);
  };

  const handleSearchSelect = (asset, suggestedSection = 'main') => {
    if (asset?.symbol) {
      setFocusedSymbol(asset.symbol);
      linkSymbol(asset.symbol, 'search');
      upsertWatchSymbol({ symbol: asset.symbol, name: asset.name || asset.symbol, price: 0, change: 0, pinned: true });
    }
    handleNavigate(suggestedSection || 'main');
    AlertManager.success(`Focused: ${asset.name || asset.symbol}`);
  };

  const handleLoginSuccess = () => {
    const next = loadSession();
    if (!next?.email) return;
    setSession(next);
    setAuthMode('login');
    setGate('landing');
    setJustEntered(true);
    setTimeout(() => setJustEntered(false), 420);
  };

  const handleLogout = () => {
    clearSession();
    setAuthMode('login');
    setGate('landing');
    setSession(null);
  };

  const handleUpgrade = useCallback((mode = 'register') => {
    clearSession();
    setAuthMode(mode === 'login' ? 'login' : 'register');
    setGate('login');
    setSession(null);
  }, []);

  const openLogin = (mode = 'login') => {
    setAuthMode(mode === 'register' ? 'register' : 'login');
    setGate('login');
  };

  const handleTradeFromTree = (sym) => {
    if (sym) {
      setFocusedSymbol(sym);
      linkSymbol(sym, 'tree');
    }
    setActiveSection('main');
    AlertManager.success(`Tree → Market: ${sym}`);
  };

  const handleOpenInQuant = (sym) => {
    if (sym) {
      setFocusedSymbol(sym);
      linkSymbol(sym, 'quant');
    }
    setActiveSection('quant');
  };

  useEffect(() => {
    if (activeSection !== 'bubbles') setTreeFocusSubtree(null);
  }, [activeSection]);

  const handleOpenTreeSubtree = (id) => {
    setTreeFocusSubtree(id);
    handleNavigate('bubbles');
  };

  const handleOpenInTree = (sym) => {
    setTreeFocusSubtree(null);
    if (sym) {
      setTreeFocusSymbol(sym);
      linkSymbol(sym, 'tree');
    }
    setActiveSection('bubbles');
  };

  const handleOpenInChart = (sym) => {
    if (sym) {
      setFocusedSymbol(sym);
      linkSymbol(sym, 'chart');
    }
    setActiveSection('main');
  };

  const handleOpenInFlow = (sym, extra = {}) => {
    if (sym) {
      setFocusedSymbol(sym);
      linkSymbol(sym, 'flow', extra);
    }
    setActiveSection('flow');
  };

  const handleAddToNotebook = (partial = {}) => {
    const symbol = partial.symbol || focusedSymbol;
    if (symbol) setFocusedSymbol(symbol);
    queueNotebookDraft({
      ...partial,
      symbol,
      source: partial.source || 'desk',
    });
    setActiveSection('notebook');
  };

  const handleOpenInAnalysis = (sym, tab = 'confluence') => {
    if (sym) {
      setFocusedSymbol(sym);
      linkSymbol(sym, 'analysis');
    }
    setAnalysisTab(tab);
    setActiveSection('analysis');
  };

  const handleOpenStream = (partial = {}) => {
    queueWatchLive(partial);
    setActiveSection('stream');
  };

  const handleOpenIntel = (sym, tab = 'news') => {
    if (sym) {
      setFocusedSymbol(sym);
      linkSymbol(sym, 'intel');
    }
    if (tab) setIntelTab(tab);
    setActiveSection('intel');
  };

  const handleApplyWorkspace = (ws) => {
    if (!ws) return;
    if (ws.symbol) {
      setFocusedSymbol(ws.symbol);
      linkSymbol(ws.symbol, 'workspace');
    }
    if (ws.analysisTab) setAnalysisTab(ws.analysisTab);
    if (ws.intelTab) setIntelTab(ws.intelTab);
    handleNavigate(ws.section || 'main');
  };

  const handleScreenerPick = (sym) => {
    if (sym) {
      setFocusedSymbol(sym);
      setTreeFocusSymbol(sym);
      setTreeFocusSubtree(null);
      linkSymbol(sym, 'screener');
    }
    setActiveSection('main');
  };

  const handleOpenMarkets = (sym) => {
    if (sym) {
      setFocusedSymbol(sym);
      linkSymbol(sym, 'markets');
    }
    setActiveSection('markets');
  };

  // Any module can link a symbol; the shell follows so the whole desk agrees.
  useEffect(
    () =>
      subscribeLink(({ symbol }) => {
        if (symbol) setFocusedSymbol(symbol);
      }),
    []
  );

  useEffect(() => {
    const seen = new Set();
    return subscribePaper((book) => {
      const fill = (book.fills || []).find((f) => f.reason === 'flatten' && !seen.has(f.id));
      if (!fill) return;
      seen.add(fill.id);
      draftFromPaperFill(fill);
    });
  }, []);

  useEffect(() => {
    const onPalette = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key?.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onPalette);
    return () => window.removeEventListener('keydown', onPalette);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.target?.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const next = HOTKEY_MAP[e.key?.toLowerCase()];
      if (next) {
        e.preventDefault();
        handleNavigate(next);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const renderContent = (section) => {
    const wrap = (name, node) => (
      <ErrorBoundary key={section} name={name}>
        {node}
      </ErrorBoundary>
    );

    switch (section) {
      case 'main':
        return wrap(
          'Market',
          <MarketWorkstation
            onOpenTree={() => handleNavigate('bubbles')}
            onOpenTreeSubtree={handleOpenTreeSubtree}
            onOpenQuant={() => handleOpenInQuant(focusedSymbol)}
            onOpenFlow={() => handleOpenInFlow(focusedSymbol)}
            onSymbolFocus={setFocusedSymbol}
            onDeskStatus={setDeskStatus}
            initialSymbol={focusedSymbol}
            onAddToNotebook={handleAddToNotebook}
            onOpenReplay={(sym) => handleOpenInAnalysis(sym || focusedSymbol, 'replay')}
          />
        );
      case 'flow':
        return wrap(
          'FLOW',
          <TreePage>
            <FlowDesk
              symbol={focusedSymbol}
              onOpenChart={handleOpenInChart}
              onOpenTree={handleOpenInTree}
              onOpenQuant={handleOpenInQuant}
              onAddToNotebook={handleAddToNotebook}
            />
          </TreePage>
        );
      case 'bubbles':
        return wrap(
          'Neural Tree',
          <TreePage>
            <NeuralTreeVisualization
              onTradeSymbol={handleTradeFromTree}
              onQuantSymbol={handleOpenInQuant}
              onSymbolFocus={setFocusedSymbol}
              focusSymbol={treeFocusSymbol}
              focusSubtree={treeFocusSubtree}
              onOpenHeatmap={() => handleNavigate('heatmaps')}
              onOpenChats={() => handleNavigate('chats')}
              onOpenFlow={handleOpenInFlow}
              onAddToNotebook={handleAddToNotebook}
              onOpenStream={handleOpenStream}
            />
          </TreePage>
        );
      case 'quant':
        return wrap(
          'QUANT',
          <PageContainer>
            <QuantDesk
              symbol={focusedSymbol}
              onOpenTree={() => handleNavigate('bubbles')}
              onFocusSymbol={(sym) => {
                setFocusedSymbol(sym);
                linkSymbol(sym, 'quant');
              }}
              onOpenChart={handleOpenInChart}
              onOpenChats={() => handleNavigate('chats')}
              onOpenAnalysis={(sym) => handleOpenInAnalysis(sym, 'confluence')}
              onOpenFlow={handleOpenInFlow}
              onAddToNotebook={handleAddToNotebook}
            />
          </PageContainer>
        );
      case 'heatmaps':
        return wrap(
          'Heatmap',
          <TreePage>
            <Heatmap
              onOpenInTree={handleOpenInTree}
              onOpenInChart={handleOpenInChart}
              onOpenInQuant={handleOpenInQuant}
              onOpenInFlow={handleOpenInFlow}
              onAddToNotebook={handleAddToNotebook}
              onOpenRotation={() => handleNavigate('rotation')}
              onOpenScreener={() => handleNavigate('screener')}
            />
          </TreePage>
        );
      case 'markets':
        return wrap(
          'Markets',
          <TreePage>
            <MarketBrowser
              onOpenChart={handleOpenInChart}
              onOpenTree={handleOpenInTree}
              onOpenQuant={handleOpenInQuant}
              onOpenHeatmap={() => handleNavigate('heatmaps')}
              onOpenFlow={handleOpenInFlow}
              onOpenStream={handleOpenStream}
            />
          </TreePage>
        );
      case 'screener':
        return wrap(
          'Screener',
          <TreePage>
            <ScreenerDesk
              onOpenChart={handleScreenerPick}
              onOpenTree={handleOpenInTree}
              onOpenQuant={handleOpenInQuant}
              onOpenFlow={handleOpenInFlow}
              onAddToNotebook={handleAddToNotebook}
            />
          </TreePage>
        );
      case 'analysis':
        return wrap(
          'Analysis',
          <TreePage>
            <AnalysisWorkspace
              initialSymbol={focusedSymbol}
              initialTab={analysisTab}
              onOpenChart={handleOpenInChart}
              onOpenFlow={handleOpenInFlow}
              onOpenQuant={handleOpenInQuant}
              onAddToNotebook={handleAddToNotebook}
              onOpenTree={handleOpenInTree}
            />
          </TreePage>
        );
      case 'glossary':
        return wrap(
          'Glosario',
          <PageContainer>
            <GlossaryDesk />
          </PageContainer>
        );
      case 'intel':
        return wrap(
          'Intel',
          <TreePage>
            <IntelHub
              initialTab={intelTab}
              onOpenAnalysis={(sym) => handleOpenInAnalysis(sym, 'confluence')}
              onOpenChats={() => handleNavigate('chats')}
              onOpenStream={handleOpenStream}
              onOpenChart={handleOpenInChart}
              onOpenFlow={handleOpenInFlow}
              onOpenQuant={handleOpenInQuant}
              onAddToNotebook={handleAddToNotebook}
            />
          </TreePage>
        );
      case 'chats':
        return wrap(
          'Chats',
          <TreePage>
            <ChatsSection
              onOpenChart={handleOpenInChart}
              onOpenQuant={handleOpenInQuant}
              onOpenFlow={handleOpenInFlow}
              onAddToNotebook={handleAddToNotebook}
            />
          </TreePage>
        );
      case 'notebook':
        return wrap(
          'Notebook',
          <TreePage>
            <NotebookDesk
              onOpenChart={handleOpenInChart}
              onOpenFlow={handleOpenInFlow}
              sessionName={session?.name || ''}
            />
          </TreePage>
        );
      case 'stream':
        return wrap(
          'Stream',
          <TreePage>
            <StreamDesk
              onOpenChart={handleOpenInChart}
              onOpenFlow={handleOpenInFlow}
              onOpenQuant={handleOpenInQuant}
              onOpenIntel={handleOpenIntel}
              onOpenMarkets={handleOpenMarkets}
              onAddToNotebook={handleAddToNotebook}
            />
          </TreePage>
        );
      case 'explore':
        return wrap(
          'Explore',
          <PageContainer>
            <ExploreSection
              onNavigate={handleNavigate}
              onOpenChart={handleOpenInChart}
              onOpenFlow={handleOpenInFlow}
              onOpenQuant={handleOpenInQuant}
            />
          </PageContainer>
        );
      case 'data':
        return wrap(
          'Data',
          <PageContainer>
            <DataDesk />
          </PageContainer>
        );
      default:
        return wrap(
          'Market',
          <MarketWorkstation
            onOpenTree={() => handleNavigate('bubbles')}
            onOpenTreeSubtree={handleOpenTreeSubtree}
            onOpenQuant={() => handleOpenInQuant(focusedSymbol)}
            onOpenFlow={() => handleOpenInFlow(focusedSymbol)}
            onSymbolFocus={setFocusedSymbol}
            onDeskStatus={setDeskStatus}
            initialSymbol={focusedSymbol}
            onAddToNotebook={handleAddToNotebook}
            onOpenReplay={(sym) => handleOpenInAnalysis(sym || focusedSymbol, 'replay')}
          />
        );
    }
  };

  if (!session) {
    return (
      <StyledThemeProvider theme={currentTheme}>
        <>
          <GlobalStyle />
          {gate === 'login' ? (
            <LoginGate
              onSuccess={handleLoginSuccess}
              initialMode={authMode}
              onBack={() => setGate('landing')}
            />
          ) : (
            <LandingPage
              onEnter={() => openLogin('login')}
              onRegister={() => openLogin('register')}
              onSuccess={handleLoginSuccess}
            />
          )}
        </>
      </StyledThemeProvider>
    );
  }

  return (
    <StyledThemeProvider theme={currentTheme}>
      <>
        <GlobalStyle />
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 2800,
            style: {
              background: 'var(--surface)',
              color: 'var(--text)',
              border: '1px solid var(--border)',
              borderRadius: 4,
              fontSize: 12,
              marginTop: 44,
            },
          }}
        />
        <DeskAuthProvider session={session} onCreateAccount={handleUpgrade}>
        <AppContainer $enter={justEntered}>
          <TopBar
            onMenuToggle={() => setMobileOpen((v) => !v)}
            onNavigate={handleNavigate}
            onSearchSelect={handleSearchSelect}
            mobileOpen={mobileOpen}
            connectionStatus={connectionStatus}
            activeSection={activeSection}
            alertCount={alertCount}
            userEmail={session.email}
            isGuest={isGuestSession(session)}
            onLogout={handleLogout}
            onOpenPalette={() => setPaletteOpen(true)}
            analysisTab={analysisTab}
            intelTab={intelTab}
            symbol={focusedSymbol}
            onApplyWorkspace={handleApplyWorkspace}
            liveDataSource={liveFeed.dataSource}
            liveDataUpdatedAt={liveFeed.lastUpdate}
          />

          <MobileOverlay
            $open={mobileOpen}
            aria-label="Cerrar menú"
            onClick={() => setMobileOpen(false)}
          />

          <SidebarWrapper>
            <Sidebar
              activeSection={activeSection}
              onSectionChange={handleNavigate}
              collapsed={sidebarCollapsed}
              onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
              mobileOpen={mobileOpen}
              connectionStatus={connectionStatus}
            />
          </SidebarWrapper>

          <MainContent $sidebarCollapsed={sidebarCollapsed}>
            <GuestBanner />
            <ContextRail
              section={activeSection}
              symbol={focusedSymbol}
              onNavigate={handleNavigate}
              onOpenPalette={() => setPaletteOpen(true)}
            />
            <ContentArea id="main-content" tabIndex={-1}>{renderContent(activeSection)}</ContentArea>
            <StatusLine
              connectionStatus={connectionStatus}
              symbol={focusedSymbol}
              signal={deskStatus.signal}
              signalTone={deskStatus.tone}
              feed={isLiveSymbol(focusedSymbol) ? 'Binance WS' : 'Yahoo DELAYED'}
              lastTick={deskStatus.lastTick}
              feedQuality={deskStatus.feedQuality}
              section={activeSection}
              paper
            />
          </MainContent>
          <CommandPalette
            open={paletteOpen}
            onClose={() => setPaletteOpen(false)}
            symbol={focusedSymbol}
            onNavigate={handleNavigate}
            onOpenChart={handleOpenInChart}
            onOpenFlow={handleOpenInFlow}
            onOpenQuant={handleOpenInQuant}
            onOpenTree={handleOpenInTree}
            onOpenAnalysis={handleOpenInAnalysis}
            onAddToNotebook={handleAddToNotebook}
          />
        </AppContainer>
        <UpgradeModal />
        </DeskAuthProvider>
      </>
    </StyledThemeProvider>
  );
}
