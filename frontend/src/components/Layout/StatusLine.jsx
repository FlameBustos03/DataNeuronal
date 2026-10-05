import React, { useEffect, useState, memo } from 'react';
import styled from 'styled-components';
import { useMarketRegime } from '../../hooks/useMarketRegime';
import { familyOf, moduleOf, HOTKEY_HINT } from '../../utils/deskMap';
import { formatLocalTime } from '../../utils/localTime';

const Bar = styled.footer`
  display: flex;
  align-items: center;
  gap: 14px;
  height: 22px;
  padding: 0 10px;
  background: var(--panel-header);
  border-top: 1px solid var(--border);
  font-size: 10px;
  font-family: var(--font-family-mono);
  color: var(--text-muted);
  flex-shrink: 0;
  overflow: hidden;
  white-space: nowrap;
`;

const Chip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: ${({ $tone }) =>
    $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : $tone === 'live' ? 'var(--buy)' : $tone === 'warn' ? 'var(--warning)' : 'var(--text-muted)'};

  &::before {
    content: '';
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: currentColor;
    ${({ $pulse }) => ($pulse ? 'animation: pulse 1.6s infinite;' : '')}
  }

  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.35; }
  }
`;

const Sep = styled.span`
  color: var(--border);
`;

const RegimeChip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: ${({ $color }) => $color || 'var(--text-muted)'};
  font-weight: 700;

  .heart {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
    animation: heartbeat ${({ $pulseMs }) => $pulseMs || 3200}ms ease-in-out infinite;
  }

  @keyframes heartbeat {
    0%, 100% { transform: scale(1); opacity: 1; }
    50% { transform: scale(1.6); opacity: 0.4; }
  }

  @media (prefers-reduced-motion: reduce) {
    .heart { animation: none; }
  }
`;

/**
 * TradingView-style bottom status line — always-on desk telemetry.
 */
function StatusLine({
  connectionStatus = 'checking',
  symbol = '—',
  signal = 'ESPERAR',
  signalTone = 'neutral',
  feed = '—',
  lastTick = null,
  feedQuality = null,
  section = 'main',
  paper = true,
}) {
  const [now, setNow] = useState(() => new Date());
  const { regime } = useMarketRegime();

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const quality = String(feedQuality || connectionStatus || '').toUpperCase();
  const liveTone =
    quality === 'LIVE' || quality === 'ONLINE'
      ? 'live'
      : quality === 'DELAYED' || quality === 'DEGRADED' || quality === 'RECONNECTING' || quality === 'CHECKING'
      ? 'warn'
      : 'down';
  const fam = familyOf(section);
  const mod = moduleOf(section);

  return (
    <Bar aria-label="Terminal status">
      <Chip $tone={liveTone} $pulse={liveTone === 'live'} title="Honestidad de data: LIVE / DELAYED / DEGRADED">
        {quality === 'ONLINE' ? 'LIVE' : quality || connectionStatus}
      </Chip>
      <Sep>|</Sep>
      <span title={`${fam.hint} · ${mod.why}`} style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>
        {fam.label} / {mod.label}
      </span>
      <Sep>|</Sep>
      <RegimeChip
        $color={regime.color}
        $pulseMs={regime.pulseMs}
        title={`${regime.story}${regime.avg != null ? ` · avg ${regime.avg >= 0 ? '+' : ''}${regime.avg.toFixed(2)}%` : ''}`}
      >
        <span className="heart" />
        {regime.label}
        {regime.avg != null && (
          <span style={{ fontWeight: 400 }}>
            {regime.avg >= 0 ? '+' : ''}
            {regime.avg.toFixed(2)}%
          </span>
        )}
      </RegimeChip>
      <Sep>|</Sep>
      <span title="Last tick time">
        {symbol} · {feed}
        {lastTick ? ` · tick ${formatLocalTime(lastTick)}` : ''}
      </span>
      <Sep>|</Sep>
      <Chip
        $tone={signalTone === 'up' ? 'up' : signalTone === 'down' ? 'down' : 'neutral'}
      >
        {signal}
      </Chip>
      {paper && (
        <>
          <Sep>|</Sep>
          <span title="Este desk opera en paper — no hay broker real conectado">PAPER</span>
        </>
      )}
      <span
        style={{ marginLeft: 'auto' }}
        title="⌘K paleta · M Market · F FLOW · K Markets · N Alerts · T Tree · H Heatmap · I Intel · Q QUANT · A Analysis · V Stream · C Chats · J Notebook · E Explore · D Data"
      >
        {formatLocalTime(now, { withSeconds: true })} · {HOTKEY_HINT}
      </span>
    </Bar>
  );
}

export default memo(StatusLine);
