/**
 * Normalises Nigerian phone numbers (080..., 234..., +234...) to E.164 (+234XXXXXXXXXX).
 */
export function normalizeNigerianPhone(input: string): string {
  const cleaned = input.replace(/[\s\-()]/g, '');
  if (/^\+234[789][01]\d{8}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^234[789][01]\d{8}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  if (/^0[789][01]\d{8}$/.test(cleaned)) {
    return `+234${cleaned.slice(1)}`;
  }
  throw new Error('Invalid Nigerian phone number');
}

export function phoneLast4(e164OrRaw: string): string {
  const digits = e164OrRaw.replace(/\D/g, '');
  return digits.slice(-4);
}
