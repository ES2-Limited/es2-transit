export const LAGOS_TZ = 'Africa/Lagos';

const lagosDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: LAGOS_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const lagosDateTimeFormatter = new Intl.DateTimeFormat('en-NG', {
  timeZone: LAGOS_TZ,
  year: 'numeric',
  month: 'short',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/**
 * Returns YYYY-MM-DD in Africa/Lagos timezone for a UTC Date.
 */
export function serviceDateOf(dateUtc: Date): string {
  return lagosDateFormatter.format(dateUtc);
}

/**
 * Formats a UTC Date for display in Africa/Lagos timezone.
 */
export function toLagos(dateUtc: Date): string {
  return lagosDateTimeFormatter.format(dateUtc);
}
