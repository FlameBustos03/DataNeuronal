import React, { useEffect, useState } from 'react';
import { Note } from '../common/PageShell';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

export default function OpenbbNewsStrip() {
  const [panel, setPanel] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API}/news/openbb`)
      .then((response) => (response.ok ? response.json() : null))
      .then((body) => {
        if (!cancelled) setPanel(body);
      })
      .catch(() => {
        if (!cancelled) setPanel(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!panel) return null;
  const sentiment = panel.sentiment?.latest;
  const headlines = panel.headlines || [];

  return (
    <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)', background: 'var(--surface)' }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 12 }}>
        <strong>OpenBB RSS</strong>
        <span style={{ color: 'var(--warning)', fontWeight: 700 }}>CONTEXT</span>
        {sentiment ? (
          <span>SF Fed sentiment {sentiment.value} · {sentiment.date} · diario</span>
        ) : (
          <span>Sin índice diario todavía</span>
        )}
      </div>
      <Note style={{ marginTop: 6 }}>{panel.note}</Note>
      {headlines.slice(0, 4).map((item) => (
        <div key={`${item.outlet}-${item.title}`} style={{ fontSize: 12, marginTop: 4 }}>
          <span style={{ color: 'var(--text-muted)' }}>{item.outlet}</span>
          {' · '}
          {item.url ? <a href={item.url} target="_blank" rel="noreferrer">{item.title}</a> : item.title}
        </div>
      ))}
    </div>
  );
}
