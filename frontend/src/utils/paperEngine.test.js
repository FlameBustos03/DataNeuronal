import { placeOrder, resetPaper, setQuote, snapshot } from './paperEngine';

describe('paperEngine', () => {
  beforeEach(() => {
    localStorage.clear();
    resetPaper();
  });

  it('fills market against the shared book', () => {
    setQuote('BTCUSD', { last: 64000, bid: 63990, ask: 64010 });
    const res = placeOrder({ symbol: 'BTCUSD', side: 'BUY', type: 'market', qty: 0.01 });
    expect(res.ok).toBe(true);
    expect(res.fill.symbol).toBe('BTCUSD');
    const book = snapshot();
    expect(book.positions.BTCUSD.qty).toBeCloseTo(0.01);
    expect(book.cash).toBeLessThan(10000);
  });
});
