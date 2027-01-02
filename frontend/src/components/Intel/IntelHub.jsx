import React, { useEffect, useMemo, useState } from 'react';
import {
  Newspaper,
  CalendarClock,
  Landmark,
  Activity,
  Gauge,
  Flame,
  Layers,
  Sparkles,
  ShieldAlert,
  Radio,
  Video,
  CandlestickChart,
  Waves,
  Atom,
  BookOpen,
  Briefcase,
  ShieldAlert as CotIcon,
} from 'lucide-react';
import NewsSection from '../Explore/NewsSection';
import CalendarHub from './CalendarHub';
import DailyBrief from './DailyBrief';
import MacroPanel from './MacroPanel';
import DerivativesPanel from './DerivativesPanel';
import EquitiesPanel from './EquitiesPanel';
import PositioningPanel from './PositioningPanel';
import EquityOptionsPanel from './EquityOptionsPanel';
import WorldFearPanel, { WorldFearIcon } from './WorldFear';
import { fetchFinnhubCalendar } from '../../utils/calendarFeed';
import {
  SentimentRadar,
  FlowBrief,
  NarrativeTracker,
  RiskWatch,
  SignalDigest,
} from './panels';
import { useMarketStats } from '../../hooks/useMarketStats';
import { classifyRegime } from '../../utils/marketRegime';
import { linkSymbol, getLinked } from '../../utils/linkBus';
import { StatusBanner } from '../common/LoadState';
import {
  Page,
  PageHead,
  SubNav,
  SubTab,
  Body,
  Chip,
  GhostBtn,
} from '../common/PageShell';
import { formatLocalTime } from '../../utils/localTime';

const TABS = [
  { id: 'brief', label: 'Daily Brief', icon: Sparkles, blurb: '3 movers · 2 catalizadores · 1 régimen' },
  { id: 'news', label: 'News Pulse', icon: Newspaper, blurb: 'Wire con portadas e impacto' },
  { id: 'macro', label: 'Macro', icon: Landmark, blurb: 'Curva, inflación y calendario de la Fed' },
  { id: 'derivatives', label: 'Derivados', icon: Activity, blurb: 'Funding, DVOL y opciones de BTC y ETH' },
  { id: 'equities', label: 'Equities', icon: Briefcase, blurb: 'Quotes delayed, holdings y estados SEC' },
  { id: 'cot', label: 'COT', icon: CotIcon, blurb: 'Posicionamiento CFTC y petróleo EIA' },
  { id: 'eqopt', label: 'Opciones', icon: CandlestickChart, blurb: 'Cadenas delayed para análisis y paper' },
  { id: 'catalysts', label: 'Calendar + Earnings', icon: CalendarClock, blurb: 'CPI, FOMC, NFP, earnings' },
  { id: 'sentiment', label: 'Sentiment Radar', icon: Gauge, blurb: 'Proxy propio de miedo/codicia' },
  { id: 'world-fear', label: 'World Fear', icon: WorldFearIcon, blurb: 'Índice diario de miedo por país y tema (DAILY / CONTEXT)' },
  { id: 'flow', label: 'Flow Brief', icon: Flame, blurb: 'Líderes, rezagados y volumen' },
  { id: 'narratives', label: 'Narrative Tracker', icon: Layers, blurb: 'Qué tema paga hoy' },
  { id: 'digest', label: 'Signal Digest', icon: Sparkles, blurb: 'Señales del desk del día' },
  { id: 'risk', label: 'Risk Watch', icon: ShieldAlert, blurb: 'Volatilidad y correlaciones rotas' },
];

export default function IntelHub({
  initialTab = 'news',
  onOpenAnalysis,
  onOpenChats,
  onOpenStream,
  onOpenChart,
  onOpenFlow,
  onOpenQuant,
  onAddToNotebook,
}) {
  const [tab, setTab] = useState(initialTab);
  const { stats, status, error, updatedAt, retry } = useMarketStats();
  const [calendar, setCalendar] = useState([]);

  useEffect(() => {
    fetchFinnhubCalendar().then((r) => setCalendar(r.events || []));
  }, []);

  useEffect(() => {
    if (TABS.some((t) => t.id === initialTab)) setTab(initialTab);
  }, [initialTab]);

  const regime = useMemo(() => classifyRegime(stats), [stats]);
  const active = useMemo(() => TABS.find((t) => t.id === tab) || TABS[0], [tab]);

  const pick = (symbol) => {
    if (!symbol) return;
    linkSymbol(symbol, 'intel');
    onOpenAnalysis?.(symbol);
  };

  const liveSymbol = () => getLinked().symbol || 'BTCUSD';

  return (
    <Page>
      <PageHead
        icon={Radio}
        kicker="Intelligence"
        title={`Intel · ${active.label}`}
        subtitle={`${active.blurb}. Qué importa: el catalizador. ETFs y names se enlazan igual — el tape LIVE sigue siendo crypto Binance.`}
      >
        <Chip $tone={regime.tone === 'up' ? 'up' : regime.tone === 'down' ? 'down' : 'warn'} title={regime.story}>
          {regime.label}
        </Chip>
        <Chip $tone={status === 'live' ? 'up' : status === 'stale' ? 'warn' : 'muted'}>
          {status === 'live' ? 'LIVE 24h' : status === 'loading' ? 'CARGANDO' : status === 'stale' ? 'STALE' : 'OFFLINE'}
          {updatedAt ? ` · ${formatLocalTime(updatedAt)}` : ''}
        </Chip>
        {onOpenChart && (
          <GhostBtn type="button" onClick={() => onOpenChart(liveSymbol())}>
            <CandlestickChart /> Chart
          </GhostBtn>
        )}
        {onOpenFlow && (
          <GhostBtn type="button" onClick={() => onOpenFlow(liveSymbol())}>
            <Waves /> FLOW
          </GhostBtn>
        )}
        {onOpenQuant && (
          <GhostBtn type="button" onClick={() => onOpenQuant(liveSymbol())}>
            <Atom /> QUANT
          </GhostBtn>
        )}
        {onAddToNotebook && (
          <GhostBtn
            type="button"
            onClick={() =>
              onAddToNotebook({
                symbol: liveSymbol(),
                source: 'intel',
                title: `${liveSymbol()} · Intel · ${active.label}`,
              })
            }
          >
            <BookOpen /> Notebook
          </GhostBtn>
        )}
        {onOpenStream && (
          <GhostBtn type="button" onClick={() => onOpenStream({ prefer: 'news' })}>
            <Video /> Watch live
          </GhostBtn>
        )}
      </PageHead>

      <SubNav>
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <SubTab key={t.id} type="button" $active={tab === t.id} onClick={() => setTab(t.id)} title={t.blurb}>
              <Icon />
              {t.label}
            </SubTab>
          );
        })}
      </SubNav>

      {status === 'error' && tab !== 'news' && tab !== 'catalysts' && tab !== 'brief' && tab !== 'macro' && tab !== 'derivatives' && tab !== 'equities' && tab !== 'cot' && tab !== 'eqopt' && (
        <StatusBanner tone="error" message={error || 'Feed 24h offline'} onRetry={retry} />
      )}

      {tab === 'news' ? (
        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          <NewsSection />
        </div>
      ) : (
        <Body>
          {tab === 'brief' && (
            <DailyBrief
              stats={stats}
              regime={regime}
              calendar={calendar}
              onPickSymbol={(s) => {
                pick(s);
                onOpenChart?.(s);
              }}
            />
          )}
          {tab === 'macro' && <MacroPanel />}
          {tab === 'derivatives' && <DerivativesPanel />}
          {tab === 'equities' && <EquitiesPanel />}
          {tab === 'cot' && <PositioningPanel />}
          {tab === 'eqopt' && <EquityOptionsPanel />}
          {tab === 'catalysts' && <CalendarHub onPickSymbol={pick} onOpenChart={onOpenChart} />}
          {tab === 'sentiment' && <SentimentRadar stats={stats} regime={regime} />}
          {tab === 'world-fear' && <WorldFearPanel />}
          {tab === 'flow' && <FlowBrief stats={stats} onPickSymbol={pick} />}
          {tab === 'narratives' && <NarrativeTracker stats={stats} onPickSymbol={pick} />}
          {tab === 'digest' && (
            <SignalDigest stats={stats} regime={regime} onPickSymbol={pick} onOpenChats={onOpenChats} />
          )}
          {tab === 'risk' && <RiskWatch stats={stats} />}
        </Body>
      )}
    </Page>
  );
}
