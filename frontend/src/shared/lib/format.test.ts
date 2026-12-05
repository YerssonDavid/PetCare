import { afterEach, describe, expect, it, vi } from 'vitest';
import { isFutureSlot, money, parseMoney, slotDate, timestamp } from './format';

afterEach(() => vi.useRealTimers());
describe('Colombian peso formatting', () => {
  it('formats thousands and preserves cents without adding decimals to whole pesos', () => {
    expect(money(50000).replace(/\s/g, '')).toBe('$50.000');
    expect(money(50000.5).replace(/\s/g, '')).toBe('$50.000,50');
    expect(money(50000.25).replace(/\s/g, '')).toBe('$50.000,25');
  });

  it.each([
    ['0', 0],
    ['50000', 50000],
    ['50.000', 50000],
    ['$\u00a050.000,50', 50000.5],
    [' 50000,25 ', 50000.25],
  ])('parses %s as the numeric amount %s', (value, expected) => {
    expect(parseMoney(value)).toBe(expected);
  });

  it.each(['', ' ', '-1', 'abc', '10.00', '1.23.456', '10,123', '1e3', '9'.repeat(310)])(
    'rejects invalid or non-finite prices: %s',
    (value) => {
      expect(parseMoney(value)).toBeNull();
    },
  );
});

describe('Bogotá date handling', () => {
  it('compares slot start times in Bogotá instead of the browser timezone', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-19T15:00:00Z'));
    expect(isFutureSlot('2026-11-19', '10:01:00')).toBe(true);
    expect(isFutureSlot('2026-11-19', '10:00:00')).toBe(false);
    expect(isFutureSlot('2026-11-19', '09:59:00')).toBe(false);
  });
  it('keeps the calendar day and interprets unzoned history timestamps in Bogotá', () => {
    expect(slotDate('2026-11-19')).toContain('19 de noviembre');
    expect(timestamp('2026-11-19T10:00:00')).toBe(timestamp('2026-11-19T15:00:00Z'));
  });
});
