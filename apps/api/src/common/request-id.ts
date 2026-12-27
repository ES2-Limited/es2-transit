import { randomUUID } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';

const SAFE_REQUEST_ID = /^[\w-]{1,64}$/;

/** Reuses a caller's x-request-id when it is safe to log, otherwise creates one. */
export function requestIdFrom(req: { headers: IncomingHttpHeaders }): string {
  const header = req.headers['x-request-id'];
  return typeof header === 'string' && SAFE_REQUEST_ID.test(header) ? header : `req_${randomUUID()}`;
}
