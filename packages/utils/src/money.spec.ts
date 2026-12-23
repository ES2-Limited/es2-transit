import { describe, expect, it } from 'vitest';
import { addKobo, assertKobo, formatNaira, multiplyKobo, subtractKobo } from './money.js';

describe('money helpers', () => {
  it('formats whole naira amounts without decimals', () => {
    expect(formatNaira(1250000)).toBe('₦12,500');
    expect(formatNaira(0)).toBe('₦0');
  });

  it('formats kobo remainder with two digits', () => {
    expect(formatNaira(1250050)).toBe('₦12,500.50');
    expect(formatNaira(105)).toBe('₦1.05');
  });

  it('formats negative amounts', () => {
    expect(formatNaira(-50000)).toBe('-₦500');
  });

  it('performs safe integer arithmetic', () => {
    expect(addKobo(1000, 2500)).toBe(3500);
    expect(subtractKobo(2500, 1000)).toBe(1500);
    expect(multiplyKobo(1500, 3)).toBe(4500);
  });

  it('rejects non-integer kobo', () => {
    expect(() => assertKobo(12.5)).toThrow(RangeError);
    expect(() => multiplyKobo(1000, -1)).toThrow(RangeError);
  });
});
