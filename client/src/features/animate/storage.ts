import type { AnimateResultRecord } from './types';

export const ANIMATE_RESULTS_STORAGE_KEY = 'aurex_animate_results_v1';
export const MAX_SAVED_ANIMATE_RESULTS = 20;

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function pruneAnimateResults(
  records: Record<string, AnimateResultRecord>,
  maxEntries = MAX_SAVED_ANIMATE_RESULTS,
): Record<string, AnimateResultRecord> {
  const entries = Object.entries(records)
    .filter(([, rec]) => Boolean(rec && rec.chatId && rec.spec && Array.isArray(rec.spec.scenes) && rec.spec.scenes.length > 0))
    .sort((a, b) => (b[1].createdAt ?? 0) - (a[1].createdAt ?? 0))
    .slice(0, maxEntries);

  const pruned: Record<string, AnimateResultRecord> = {};
  for (const [chatId, rec] of entries) {
    pruned[chatId] = rec;
  }
  return pruned;
}

export function loadAnimateResults(storage: StorageLike | null = getDefaultStorage()): Record<string, AnimateResultRecord> {
  if (!storage) return {};
  try {
    const raw = storage.getItem(ANIMATE_RESULTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return pruneAnimateResults(parsed as Record<string, AnimateResultRecord>);
  } catch {
    return {};
  }
}

export function saveAnimateResults(
  records: Record<string, AnimateResultRecord>,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  const pruned = pruneAnimateResults(records);
  try {
    storage.setItem(ANIMATE_RESULTS_STORAGE_KEY, JSON.stringify(pruned));
  } catch {
    // Retry with fewer entries if storage quota is tight
    try {
      const smaller = pruneAnimateResults(pruned, 8);
      storage.setItem(ANIMATE_RESULTS_STORAGE_KEY, JSON.stringify(smaller));
    } catch {
      // ignore quota failures gracefully
    }
  }
}

export function clearAnimateResults(storage: StorageLike | null = getDefaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(ANIMATE_RESULTS_STORAGE_KEY);
  } catch {
    // ignore
  }
}
