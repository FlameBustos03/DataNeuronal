import { buildDailyBrief, BRIEF_DISCLAIMER } from './dailyBrief';

describe('AI daily brief', () => {
  it('never invents catalysts and always carries a disclaimer', () => {
    const brief = buildDailyBrief({
      stats: {
        BTCUSD: { changePct: 4, volumeQuote: 1e9 },
        ETHUSD: { changePct: -3, volumeQuote: 5e8 },
        SOLUSD: { changePct: 1, volumeQuote: 2e8 },
      },
      regime: { label: 'Risk-on', story: 'Breadth positiva' },
      calendar: [],
    });
    expect(brief.disclaimer).toBe(BRIEF_DISCLAIMER);
    expect(brief.movers.length).toBeLessThanOrEqual(3);
    expect(brief.catalysts).toEqual([]);
    expect(brief.regime.label).toBeTruthy();
  });
});
