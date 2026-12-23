import { describe, expect, it } from 'vitest';
import { normalizeNigerianPhone, phoneLast4 } from './phone.js';

describe('phone helpers', () => {
  it('normalises local 0-prefix numbers', () => {
    expect(normalizeNigerianPhone('0803 123 4567')).toBe('+2348031234567');
  });

  it('normalises 234-prefix numbers', () => {
    expect(normalizeNigerianPhone('2348031234567')).toBe('+2348031234567');
  });

  it('accepts valid E.164 numbers', () => {
    expect(normalizeNigerianPhone('+2349012345678')).toBe('+2349012345678');
  });

  it('rejects invalid numbers', () => {
    expect(() => normalizeNigerianPhone('12345')).toThrow();
  });

  it('extracts last 4 digits', () => {
    expect(phoneLast4('+2348031234567')).toBe('4567');
  });
});
