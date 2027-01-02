import { calcPositionSize } from './riskCalc';

describe('calcPositionSize', () => {
  it('does not treat a missing stop as stop 0', () => {
    const missing = calcPositionSize({
      equity: 10000,
      riskPct: 1,
      entry: 0.00000355,
      stop: '',
      target: '',
    });
    expect(missing.size).toBe(0);

    const zero = calcPositionSize({
      equity: 10000,
      riskPct: 1,
      entry: 0.00000355,
      stop: 0,
      target: '',
    });
    expect(zero.size).toBe(0);
  });

  it('sizes from the distance to a real stop', () => {
    const sized = calcPositionSize({
      equity: 10000,
      riskPct: 1,
      entry: 100,
      stop: 90,
      target: 120,
    });
    expect(sized.size).toBe(10);
    expect(sized.rr).toBe(2);
  });
});
