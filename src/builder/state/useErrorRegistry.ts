/**
 * The error registry in the Builder (task #1046): the names of every kind
 * and area of error, read once from the server (GET /api/errors/registry —
 * builder/services/errorRegistry.js is the one place they are written).
 *
 * Until it arrives (or if it can't be read) the helpers answer the raw id,
 * so a screen never shows a blank.
 */

import { useEffect, useState } from 'react';
import { getErrorRegistry, type ErrorRegistry } from './builderApi';

export function useErrorRegistry(): ErrorRegistry | null {
  const [registry, setRegistry] = useState<ErrorRegistry | null>(null);
  useEffect(() => {
    let alive = true;
    getErrorRegistry().then(r => { if (alive) setRegistry(r); }).catch(() => { /* ids stand in */ });
    return () => { alive = false; };
  }, []);
  return registry;
}

/** A kind's English name ("Out of credit"), or its id. */
export function kindLabel(r: ErrorRegistry | null, id: string | null | undefined): string {
  if (!id) return '';
  return r?.kinds.find(k => k.id === id)?.label ?? id;
}

/** A kind's one-line English description, or ''. */
export function kindTitle(r: ErrorRegistry | null, id: string | null | undefined): string {
  return r?.kinds.find(k => k.id === id)?.title ?? '';
}

/** An area's English name ("Whole turn"), or its id. */
export function areaLabel(r: ErrorRegistry | null, id: string | null | undefined): string {
  if (!id) return '';
  return r?.areas.find(a => a.id === id)?.label ?? id;
}

/** An area as the subject of a sentence ("A whole turn"), or `fallback`. */
export function areaPhrase(r: ErrorRegistry | null, id: string | null | undefined, fallback = 'Something'): string {
  return r?.areas.find(a => a.id === id)?.phrase ?? fallback;
}
