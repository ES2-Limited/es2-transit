const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * Generates a human-friendly booking/ticket reference, e.g. "ES2-7K4Q9M".
 * Uses Web Crypto API so it works in both Node 22 and browsers.
 */
export function generateReference(prefix = 'ES2', length = 6): string {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    const byte = bytes[i] ?? 0;
    out += ALPHABET[byte % ALPHABET.length];
  }
  return `${prefix}-${out}`;
}
