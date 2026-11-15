import React, { useMemo, useState } from 'react';
import styled from 'styled-components';
import { Library, Search } from 'lucide-react';
import { Page, PageHead, SubNav, SubTab, Body, Chip, Empty } from '../common/PageShell';
import { GLOSSARY, GLOSSARY_GROUPS, filterGlossary, glossaryStats } from '../../utils/glossary';

const SearchBox = styled.label`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 8px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--background);
  color: var(--text-muted);
  min-width: 180px;

  input {
    border: none;
    outline: none;
    background: transparent;
    color: var(--text);
    font-size: 12px;
    width: 160px;
    font-family: inherit;
  }

  svg { width: 13px; height: 13px; flex-shrink: 0; }
`;

const Stats = styled.div`
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
`;

const List = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const Row = styled.article`
  display: grid;
  grid-template-columns: minmax(140px, 200px) 1fr;
  gap: 12px 18px;
  padding: 12px 14px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 6px;
  min-width: 0;

  @media (max-width: 720px) {
    grid-template-columns: 1fr;
    gap: 8px;
  }
`;

const NameCol = styled.div`
  min-width: 0;

  h2 {
    font-size: 13px;
    font-weight: 750;
    letter-spacing: -0.1px;
    line-height: 1.3;
    margin: 0 0 6px;
  }

  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
`;

const BodyCol = styled.div`
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;

  p {
    margin: 0;
    font-size: 12px;
    line-height: 1.45;
    color: var(--text-secondary);
  }

  strong {
    color: var(--text);
    font-weight: 700;
  }

  .where {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.3px;
    color: var(--text-muted);
    font-family: var(--font-family-mono);
  }
`;

const GROUP_LABEL = Object.fromEntries(GLOSSARY_GROUPS.map((g) => [g.id, g.label]));

export default function GlossaryDesk() {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [group, setGroup] = useState('all');
  const stats = glossaryStats();

  const rows = useMemo(
    () => filterGlossary(GLOSSARY, { query, status, group }),
    [query, status, group]
  );

  return (
    <Page>
      <PageHead
        icon={Library}
        kicker="Analyze"
        title="Glosario"
        subtitle="Para qué sirve cada métrica que ya usa el desk, y cuáles todavía no están pero servirían."
      >
        <SearchBox>
          <Search />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar RSI, CVD, risk…"
            aria-label="Buscar métrica"
          />
        </SearchBox>
      </PageHead>

      <SubNav>
        {[
          { id: 'all', label: 'Todas' },
          { id: 'used', label: 'En uso' },
          { id: 'possible', label: 'Posibles' },
        ].map((t) => (
          <SubTab key={t.id} type="button" $active={status === t.id} onClick={() => setStatus(t.id)}>
            {t.label}
          </SubTab>
        ))}
      </SubNav>

      <Body>
        <Stats>
          <Chip $tone="primary">{stats.used} en uso</Chip>
          <Chip>{stats.possible} posibles</Chip>
          <Chip>{rows.length} visibles</Chip>
        </Stats>

        <SubNav style={{ position: 'static', padding: 0, background: 'transparent', border: 'none' }}>
          {GLOSSARY_GROUPS.map((g) => (
            <SubTab key={g.id} type="button" $active={group === g.id} onClick={() => setGroup(g.id)}>
              {g.label}
            </SubTab>
          ))}
        </SubNav>

        {rows.length === 0 ? (
          <Empty>Ninguna métrica coincide con ese filtro.</Empty>
        ) : (
          <List>
            {rows.map((m) => (
              <Row key={m.id}>
                <NameCol>
                  <h2>{m.name}</h2>
                  <div className="meta">
                    <Chip $tone={m.status === 'used' ? 'up' : 'warn'}>
                      {m.status === 'used' ? 'En uso' : 'Posible'}
                    </Chip>
                    <Chip>{GROUP_LABEL[m.group] || m.group}</Chip>
                  </div>
                </NameCol>
                <BodyCol>
                  <p className="where">{m.where}</p>
                  <p><strong>Para qué sirve. </strong>{m.purpose}</p>
                  <p><strong>Cómo leerla. </strong>{m.read}</p>
                  <p><strong>Cuidado. </strong>{m.caution}</p>
                </BodyCol>
              </Row>
            ))}
          </List>
        )}
      </Body>
    </Page>
  );
}
