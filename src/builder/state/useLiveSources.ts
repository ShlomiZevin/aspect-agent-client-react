/**
 * useLiveSources — an agent's live sources (#1058), cached per agent.
 *
 * Sources are not in the agent document, so anything outside the Live
 * data screen that needs them (the prompt picker's `{{live:KEY}}` entries,
 * the Setup chip's count) reads them here: fetched once per agent slug,
 * shared by every caller. The Live data screen pushes its fresh list in
 * with `setLiveSourcesCache` after every load and save, so the picker
 * follows without a second request.
 *
 * A failed read (e.g. live data not set up in this environment) caches an
 * empty list — the picker simply shows no live entries.
 */

import { useEffect, useSyncExternalStore } from 'react';
import type { LiveSource } from '../types';
import { fetchLiveSources } from './liveDataApi';

const cache = new Map<string, LiveSource[]>();
const inFlight = new Set<string>();
const listeners = new Set<() => void>();
const EMPTY: LiveSource[] = [];

function emit() {
  for (const l of listeners) l();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Replace the cached list for an agent (the Live data screen calls this). */
export function setLiveSourcesCache(slug: string, sources: LiveSource[]) {
  cache.set(slug, sources);
  emit();
}

function load(slug: string) {
  if (cache.has(slug) || inFlight.has(slug)) return;
  inFlight.add(slug);
  fetchLiveSources(slug)
    .then(r => setLiveSourcesCache(slug, r.sources || []))
    .catch(() => setLiveSourcesCache(slug, []))
    .finally(() => inFlight.delete(slug));
}

/** The agent's live sources (empty until loaded). */
export function useLiveSources(slug: string | undefined): LiveSource[] {
  const list = useSyncExternalStore(subscribe, () => (slug ? cache.get(slug) ?? EMPTY : EMPTY));
  useEffect(() => { if (slug) load(slug); }, [slug]);
  return list;
}
