import { getPuter, isPuterSignedIn } from '../../lib/puter';
import { TASKS_KV_KEY } from './scheduler';
import type { AurexTask } from './types';

/**
 * Loads saved tasks strictly from the signed-in student's puter.kv store.
 * Returns [] when signed out (never triggers Puter login popup on load).
 */
export async function loadTasksFromPuterKv(): Promise<AurexTask[]> {
  if (!isPuterSignedIn()) return [];
  const puter = getPuter();
  if (!puter?.kv?.get) return [];
  try {
    const raw = await puter.kv.get(TASKS_KV_KEY);
    if (!raw || typeof raw !== 'string') return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AurexTask[]) : [];
  } catch {
    return [];
  }
}

/**
 * Saves tasks strictly to the signed-in student's puter.kv store.
 * Caller must ensureSignedIn() before invoking this for new saves.
 */
export async function saveTasksToPuterKv(tasks: AurexTask[]): Promise<boolean> {
  if (!isPuterSignedIn()) return false;
  const puter = getPuter();
  if (!puter?.kv?.set) return false;
  try {
    await puter.kv.set(TASKS_KV_KEY, JSON.stringify(tasks.slice(0, 60)));
    return true;
  } catch {
    return false;
  }
}
