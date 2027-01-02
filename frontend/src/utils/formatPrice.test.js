import { formatDeskPrice, formatTicketPrice } from './formatPrice';

describe('formatDeskPrice', () => {
  it('keeps large and mid prices compact', () => {
    expect(formatDeskPrice(47959)).toMatch(/47,?959/);
    expect(formatDeskPrice(723.41)).toBe('723.41');
    expect(formatDeskPrice(4.694)).toBe('4.6940');
    expect(formatDeskPrice(0.0539)).toBe('0.0539');
  });

  it('keeps PEPE and SHIB readable instead of 0.0000', () => {
    expect(formatDeskPrice(0.00000354)).toBe('0.00000354');
    expect(formatDeskPrice(0.00000296)).toBe('0.00000296');
    expect(formatDeskPrice(0.00000354)).not.toBe('0.0000');
    expect(formatDeskPrice(3.2e-9)).toBe('3.200e-9');
  });

  it('returns a dash for missing prices', () => {
    expect(formatDeskPrice(null)).toBe('—');
    expect(formatDeskPrice(undefined)).toBe('—');
    expect(formatDeskPrice('x')).toBe('—');
  });

  it('keeps ticket prices parseable without thousands separators', () => {
    expect(formatTicketPrice(47959)).toBe('47959');
    expect(formatTicketPrice(0.00000354)).toBe('0.00000354');
    expect(formatTicketPrice(null)).toBe('');
  });
});
