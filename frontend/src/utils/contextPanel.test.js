import { commandLooksLikeDesk, formatPct, formatPrice, formatWeight } from './contextPanel';
import { chunkQuoteSymbols } from '../hooks/useReferenceQuotes';

describe('context panel', () => {
  it('leaves missing numbers empty and keeps delayed percents signed', () => {
    expect(formatPrice(null)).toBe('—');
    expect(formatPct(-0.85)).toBe('-0.85%');
    expect(formatWeight(7.82)).toBe('7.82%');
  });

  it('recognizes read-only desk commands', () => {
    expect(commandLooksLikeDesk('HOLDINGS SPY')).toBe(true);
    expect(commandLooksLikeDesk('/COT WTI')).toBe(true);
    expect(commandLooksLikeDesk('abrir chart')).toBe(false);
  });

  it('splits a long watchlist so delayed quotes are not cut at 48', () => {
    const symbols = Array.from({ length: 62 }, (_, i) => `S${i}`);
    const chunks = chunkQuoteSymbols(symbols, 40);
    expect(chunks).toHaveLength(2);
    expect(chunks[0]).toHaveLength(40);
    expect(chunks[1]).toHaveLength(22);
    expect(chunks.flat()).toEqual(symbols);
  });
});
