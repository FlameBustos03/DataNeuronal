import { GLOSSARY, filterGlossary, glossaryStats } from './glossary';

describe('glossary', () => {
  it('has unique ids and the fields a trader needs', () => {
    const ids = GLOSSARY.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    GLOSSARY.forEach((m) => {
      expect(m.name.length).toBeGreaterThan(1);
      expect(m.purpose.length).toBeGreaterThan(20);
      expect(m.read.length).toBeGreaterThan(20);
      expect(m.caution.length).toBeGreaterThan(10);
      expect(['used', 'possible']).toContain(m.status);
      expect(m.where.length).toBeGreaterThan(3);
    });
  });

  it('splits used metrics from ones not wired yet', () => {
    const stats = glossaryStats();
    expect(stats.used).toBeGreaterThan(10);
    expect(stats.possible).toBeGreaterThan(5);
    expect(stats.total).toBe(stats.used + stats.possible);
  });

  it('filters by status and search', () => {
    const used = filterGlossary(GLOSSARY, { status: 'used' });
    expect(used.every((m) => m.status === 'used')).toBe(true);
    const rsi = filterGlossary(GLOSSARY, { query: 'rsi' });
    expect(rsi.some((m) => m.id === 'rsi')).toBe(true);
    expect(filterGlossary(GLOSSARY, { query: 'zzzz-no-metric' })).toHaveLength(0);
  });
});
