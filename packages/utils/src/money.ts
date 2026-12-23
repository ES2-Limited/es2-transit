export type Kobo = number;

export function assertKobo(value: number): Kobo {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Expected integer kobo amount, received ${String(value)}`);
  }
  return value;
}

export function addKobo(a: Kobo, b: Kobo): Kobo {
  return assertKobo(assertKobo(a) + assertKobo(b));
}

export function subtractKobo(a: Kobo, b: Kobo): Kobo {
  return assertKobo(assertKobo(a) - assertKobo(b));
}

export function multiplyKobo(amountKobo: Kobo, qty: number): Kobo {
  if (!Number.isSafeInteger(qty) || qty < 0) {
    throw new RangeError(`Expected non-negative integer quantity, received ${String(qty)}`);
  }
  return assertKobo(assertKobo(amountKobo) * qty);
}

/**
 * Formats integer kobo as Naira (e.g. 1250000 -> "₦12,500", 1250050 -> "₦12,500.50").
 * Uses integer division only (no floats).
 */
export function formatNaira(kobo: Kobo): string {
  const safe = assertKobo(kobo);
  const negative = safe < 0;
  const abs = Math.abs(safe);
  const naira = Math.floor(abs / 100);
  const rem = abs % 100;
  const nairaFormatted = naira.toLocaleString('en-NG');
  const sign = negative ? '-' : '';
  if (rem === 0) {
    return `${sign}₦${nairaFormatted}`;
  }
  return `${sign}₦${nairaFormatted}.${String(rem).padStart(2, '0')}`;
}
