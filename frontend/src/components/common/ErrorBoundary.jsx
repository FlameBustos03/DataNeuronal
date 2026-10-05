import React from 'react';
import styled from 'styled-components';
import { AlertTriangle, RefreshCw } from 'lucide-react';

const Box = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 240px;
  height: 100%;
  padding: 28px 20px;
  background: var(--surface);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  text-align: center;
`;

const Title = styled.div`
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
  display: flex;
  align-items: center;
  gap: 8px;
`;

const Msg = styled.p`
  font-size: 12px;
  max-width: 420px;
  line-height: 1.45;
  margin: 0;
`;

const Detail = styled.pre`
  font-size: 10px;
  font-family: var(--font-family-mono);
  color: var(--text-muted);
  max-width: 100%;
  overflow: auto;
  margin: 0;
  padding: 8px 10px;
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: 4px;
`;

const Retry = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 12px;
  border: 1px solid var(--primary);
  border-radius: 3px;
  background: color-mix(in srgb, var(--primary) 14%, transparent);
  color: var(--primary);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;

  &:hover { filter: brightness(1.1); }
`;

/**
 * Isolates section crashes so one module cannot blank the whole terminal.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null, resetKey: 0 };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error(`[ErrorBoundary:${this.props.name || 'section'}]`, error, info?.componentStack);
  }

  handleRetry = () => {
    this.setState((s) => ({ error: null, resetKey: s.resetKey + 1 }));
    this.props.onRetry?.();
  };

  render() {
    if (this.state.error) {
      return (
        <Box role="alert">
          <Title>
            <AlertTriangle size={16} color="var(--warning)" />
            {this.props.name || 'Módulo'} falló al cargar
          </Title>
          <Msg>
            El resto del terminal sigue operativo. Reintenta esta sección sin recargar toda la app.
          </Msg>
          {process.env.NODE_ENV === 'development' && (
            <Detail>{String(this.state.error?.message || this.state.error)}</Detail>
          )}
          <Retry type="button" onClick={this.handleRetry}>
            <RefreshCw size={12} /> Reintentar sección
          </Retry>
        </Box>
      );
    }
    return <React.Fragment key={this.state.resetKey}>{this.props.children}</React.Fragment>;
  }
}
