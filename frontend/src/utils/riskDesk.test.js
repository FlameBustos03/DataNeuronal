import { loadRiskDesk, saveRiskDesk, riskBudget, recordRiskTrade, RISK_KEY } from './riskDesk';

describe('risk desk', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('rolls used risk when the day changes', () => {
    saveRiskDesk({
      accountSize: 10000,
      riskPct: 1,
      dailyBudgetPct: 3,
      maxTrades: 5,
      day: '2020-01-01',
      tradesToday: 4,
      riskUsedUsd: 250,
      stopped: true,
    });
    const next = loadRiskDesk(false, new Date('2026-08-31T12:00:00Z'));
    expect(next.tradesToday).toBe(0);
    expect(next.riskUsedUsd).toBe(0);
    expect(next.stopped).toBe(false);
  });

  it('soft-stops after budget or max trades', () => {
    const state = {
      accountSize: 10000,
      dailyBudgetPct: 2,
      maxTrades: 2,
      tradesToday: 2,
      riskUsedUsd: 50,
      stopped: false,
    };
    const b = riskBudget(state);
    expect(b.stopTrading).toBe(true);
  });

  it('records a trade into storage', () => {
    recordRiskTrade(100, false, new Date());
    const raw = JSON.parse(localStorage.getItem(RISK_KEY));
    expect(raw.tradesToday).toBe(1);
    expect(raw.riskUsedUsd).toBe(100);
  });
});
