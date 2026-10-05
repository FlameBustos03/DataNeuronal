import React from 'react';
import styled, { keyframes } from 'styled-components';
import { RefreshCw, WifiOff, Loader2 } from 'lucide-react';

const shimmer = keyframes`
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
`;

const spin = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

export const Skeleton = styled.div`
  border-radius: ${({ $radius }) => $radius || '4px'};
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--surface-light) 80%, transparent) 25%,
    color-mix(in srgb, var(--border) 70%, transparent) 50%,
    color-mix(in srgb, var(--surface-light) 80%, transparent) 75%
  );
  background-size: 200% 100%;
  animation: ${shimmer} 1.4s ease-in-out infinite;
  width: ${({ $w }) => $w || '100%'};
  height: ${({ $h }) => $h || '16px'};
  flex-shrink: 0;
`;

const Banner = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--border);
  background: ${({ $tone }) =>
    $tone === 'error'
      ? 'color-mix(in srgb, var(--sell) 10%, var(--surface))'
      : $tone === 'warn'
      ? 'color-mix(in srgb, var(--warning) 10%, var(--surface))'
      : 'var(--surface)'};
  font-size: 11px;
  color: var(--text-secondary);
  flex-wrap: wrap;

  .msg {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-weight: 600;
  }

  .spin {
    animation: ${spin} 0.9s linear infinite;
  }
`;

const RetryBtn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: 3px;
  background: transparent;
  color: var(--text-muted);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    color: var(--text);
    border-color: var(--primary);
  }
`;

const Center = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: ${({ $minH }) => $minH || '220px'};
  padding: 24px;
  color: var(--text-muted);
  font-size: 12px;
  text-align: center;

  .spin {
    animation: ${spin} 0.9s linear infinite;
    color: var(--primary);
  }
`;

const ChartSkeletonGrid = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  height: 100%;
  min-height: 260px;
`;

/** Terminal-style status strip for connecting / reconnecting / error. */
export function StatusBanner({ tone = 'info', message, onRetry, retryLabel = 'Reintentar' }) {
  return (
    <Banner $tone={tone} role="status">
      <span className="msg">
        {tone === 'error' ? <WifiOff size={13} /> : <Loader2 size={13} className="spin" />}
        {message}
      </span>
      {onRetry && (
        <RetryBtn type="button" onClick={onRetry}>
          <RefreshCw size={11} /> {retryLabel}
        </RetryBtn>
      )}
    </Banner>
  );
}

export function LoadingCenter({ message = 'Cargando…', minH }) {
  return (
    <Center $minH={minH} role="status">
      <Loader2 size={22} className="spin" />
      <div>{message}</div>
    </Center>
  );
}

export function ErrorCenter({ message = 'No se pudo cargar', onRetry, minH }) {
  return (
    <Center $minH={minH} role="alert">
      <WifiOff size={22} color="var(--warning)" />
      <div>{message}</div>
      {onRetry && (
        <RetryBtn type="button" onClick={onRetry}>
          <RefreshCw size={11} /> Reintentar
        </RetryBtn>
      )}
    </Center>
  );
}

export function ChartSkeleton() {
  return (
    <ChartSkeletonGrid aria-hidden>
      <div style={{ display: 'flex', gap: 8 }}>
        <Skeleton $w="120px" $h="18px" />
        <Skeleton $w="80px" $h="18px" />
        <Skeleton $w="60px" $h="18px" />
      </div>
      <Skeleton $h="12px" $w="40%" />
      <Skeleton $h="100%" style={{ flex: 1, minHeight: 180 }} />
    </ChartSkeletonGrid>
  );
}

export function NewsSkeleton() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 12, padding: 14 }}>
      <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 0, border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden', minHeight: 200 }}>
        <Skeleton $h="220px" $radius="0" />
        <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <Skeleton $w="30%" $h="10px" />
          <Skeleton $h="20px" />
          <Skeleton $h="20px" $w="80%" />
          <Skeleton $h="12px" $w="90%" />
          <Skeleton $h="12px" $w="70%" />
        </div>
      </div>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden' }}>
          <Skeleton $h="140px" $radius="0" />
          <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Skeleton $h="14px" />
            <Skeleton $h="14px" $w="75%" />
            <Skeleton $h="10px" $w="40%" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function HeatSkeleton() {
  return (
    <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Skeleton $w="160px" $h="14px" />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 4 }}>
        {Array.from({ length: 10 }).map((_, i) => (
          <Skeleton key={i} $h="96px" $radius="0" />
        ))}
      </div>
    </div>
  );
}

export function GaugeSkeleton() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 10, padding: 14 }}>
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 6, padding: 12, minHeight: 200 }}>
          <Skeleton $w="40%" $h="12px" />
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 24 }}>
            <Skeleton $w="140px" $h="140px" $radius="50%" />
          </div>
        </div>
      ))}
    </div>
  );
}
