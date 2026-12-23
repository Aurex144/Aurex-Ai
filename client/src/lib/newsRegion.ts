import { LIMIT_TIMEZONE } from '../../../config/limits.ts';

export type NewsRegion = 'nepal' | 'india' | 'world';

export const DEFAULT_NEWS_REGION: NewsRegion = 'nepal';
const NEWS_REGION_STORAGE_KEY = 'aurex_news_region_v1';

export function getStoredNewsRegion(): NewsRegion {
  try {
    const saved = localStorage.getItem(NEWS_REGION_STORAGE_KEY);
    if (saved === 'nepal' || saved === 'india' || saved === 'world') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_NEWS_REGION;
}

export function setStoredNewsRegion(region: NewsRegion): void {
  try {
    localStorage.setItem(NEWS_REGION_STORAGE_KEY, region);
  } catch {
    // ignore storage errors
  }
}

export function clearStoredNewsRegion(): void {
  try {
    localStorage.removeItem(NEWS_REGION_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

function getKathmanduDateKey(timestampMs: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: LIMIT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(timestampMs));
  const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function formatNewsAgeKathmandu(publishedAtMs: number, nowMs = Date.now()): string {
  const diffMs = Math.max(0, nowMs - publishedAtMs);
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24 && (getKathmanduDateKey(nowMs) === getKathmanduDateKey(publishedAtMs) || diffHours < 18)) {
    return `${diffHours}h ago`;
  }

  const diffDays = Math.max(1, Math.floor(diffHours / 24));
  return `${diffDays}d ago`;
}
