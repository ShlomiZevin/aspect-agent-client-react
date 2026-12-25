/** Numbers of the usage and billing pages (#1068): tokens, dollars, seconds. Digits stay LTR. */

export const int = (n: number) => Math.round(n).toLocaleString('en-US');

/** 1.2K · 3.40M */
export function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 1 : 2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
}

/** A call's cost: three decimals. */
export function rowCost(c: number | null): string {
  if (c == null) return '—';
  if (c > 0 && c < 0.001) return '<$0.001';
  return `$${c.toFixed(3)}`;
}

/** A total: cents from a dollar up. */
export function money(c: number | null | undefined): string {
  if (c == null) return '—';
  const a = Math.abs(c);
  const sign = c < 0 ? '-' : '';
  if (a >= 1) return `${sign}$${a.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (a > 0 && a < 0.001) return `${sign}<$0.001`;
  return `${sign}$${a.toFixed(3)}`;
}

/** +$1.20 · -$0.30 */
export const signedMoney = (c: number | null | undefined) => (c == null ? '—' : `${c > 0 ? '+' : ''}${money(c)}`);

/** +12.5% */
export const signedPct = (p: number | null | undefined) => (p == null ? '' : `${p > 0 ? '+' : ''}${p.toFixed(1)}%`);

export function seconds(ms: number | null): string {
  if (ms == null) return '—';
  return ms >= 100_000 ? `${Math.round(ms / 1000)}s` : `${(ms / 1000).toFixed(1)}s`;
}
