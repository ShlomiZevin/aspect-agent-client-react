/**
 * The public chat's flood protection (board #1039; server: access/publicLimits.js,
 * docs/guides/BUILDER_ACCESS.md "Public chat limits"). A visitor over the limit
 * gets 429 `rate_limited` (with Retry-After); a body that is too big gets 413
 * `too_large`. Either way the server refused before anything began: nothing was
 * saved, so the customer surfaces say so in the chat's language and give the
 * words back to the box. Signed-in staff are never limited.
 */

export type PublicLimit = 'rate_limited' | 'too_large';

/** The limit a response hit — or null for any other answer. */
export function publicLimitOf(res: { status: number }): PublicLimit | null {
  if (res.status === 429) return 'rate_limited';
  if (res.status === 413) return 'too_large';
  return null;
}

/** A call the public chat limits refused. */
export class PublicLimitError extends Error {
  readonly limit: PublicLimit;
  constructor(limit: PublicLimit, message?: string) {
    super(message ?? (limit === 'rate_limited' ? 'Too many requests' : 'Too large'));
    this.name = 'PublicLimitError';
    this.limit = limit;
  }
}

/** The limit an error carries — null for any other failure. */
export const publicLimitIn = (err: unknown): PublicLimit | null => (err instanceof PublicLimitError ? err.limit : null);
