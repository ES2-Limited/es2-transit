import { describe, expect, it } from 'vitest';
import { generateReference } from './reference.js';

describe('reference generator', () => {
  it('generates prefixed uppercase references without ambiguous chars', () => {
    const ref = generateReference();
    expect(ref).toMatch(/^ES2-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
  });

  it('supports custom prefix and length', () => {
    const ref = generateReference('TKT', 8);
    expect(ref).toMatch(/^TKT-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/);
  });
});
