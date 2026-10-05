import { getSuggestedSection, NAVIGATION_ROUTES } from './navigation';

describe('getSuggestedSection', () => {
  it('always lands on Market desk (TV-style search → chart)', () => {
    expect(getSuggestedSection({ name: 'EUR/USD', symbol: 'EURUSD', category: 'forex' })).toBe(
      NAVIGATION_ROUTES.main
    );
    expect(getSuggestedSection({ name: 'Petróleo WTI', symbol: 'CRUDE', category: 'commodities' })).toBe(
      NAVIGATION_ROUTES.main
    );
    expect(getSuggestedSection({ name: 'Bitcoin', symbol: 'BTC', category: 'trending' })).toBe(
      NAVIGATION_ROUTES.main
    );
  });
});
