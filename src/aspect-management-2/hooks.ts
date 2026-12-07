/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useOutletContext } from './router';
import { api } from './api';

export const useApi = <T = any>(path: string | null, key?: unknown[]) => useQuery<T>({ queryKey: key ?? [path], queryFn: () => api<T>(path!), enabled: !!path });
/** Mutation that refreshes all queries afterwards (data is small; correctness over cleverness). */
export function useAction<V = any>(fn: (v: V) => Promise<unknown>, onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => { qc.invalidateQueries(); onDone?.(); }, onError: (e: Error) => alertBox(e.message) });
}
export const alertBox = (msg: string) => { const t = document.createElement('div'); t.className = 'toast'; t.style.display = 'block'; t.textContent = msg; (document.querySelector('.am2') ?? document.body).appendChild(t); setTimeout(() => t.remove(), 3500); };
export const useAi = () => useOutletContext<{ openAi: (q?: string) => void }>();
