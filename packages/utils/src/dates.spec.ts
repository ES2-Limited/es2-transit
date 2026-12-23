import { describe, expect, it } from 'vitest';
import { serviceDateOf, toLagos } from './dates.js';

describe('dates helpers', () => {
  it('converts UTC near midnight to next Lagos service date (WAT = UTC+1)', () => {
    const utc = new Date('2027-01-05T23:30:00Z');
    expect(serviceDateOf(utc)).toBe('2027-01-06');
  });

  it('keeps same service date when UTC is daytime', () => {
    const utc = new Date('2027-01-05T10:00:00Z');
    expect(serviceDateOf(utc)).toBe('2027-01-05');
  });

  it('formats UTC timestamp in Africa/Lagos timezone', () => {
    const formatted = toLagos(new Date('2027-01-05T05:30:00Z'));
    expect(formatted).toContain('06:30');
  });
});
