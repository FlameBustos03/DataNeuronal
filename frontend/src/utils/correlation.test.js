import { coMove, correlationMatrix, sectorRotation } from './correlation';

describe('correlation proxy', () => {
  it('same-sign moves co-move positive', () => {
    expect(coMove(3, 4)).toBeGreaterThan(0);
    expect(coMove(3, -4)).toBeLessThan(0);
  });

  it('builds a square matrix from 24h stats', () => {
    const stats = {
      BTCUSD: { changePct: 2 },
      ETHUSD: { changePct: 1.8 },
      SOLUSD: { changePct: -1 },
    };
    const m = correlationMatrix(stats, ['BTCUSD', 'ETHUSD', 'SOLUSD']);
    expect(m.symbols).toHaveLength(3);
    expect(m.cells).toHaveLength(3);
    expect(m.proxy).toBe(true);
    expect(m.cells[0][0].value).toBe(1);
  });

  it('rotates themes that have members in the book', () => {
    const stats = { BTCUSD: { changePct: 2 }, NVDA: { changePct: 4 } };
    const rot = sectorRotation(stats);
    expect(rot.some((s) => s.n > 0)).toBe(true);
  });
});
