import type { AnimateLessonItem } from './types';

export const ANIMATE_LESSONS_KEY = 'aurex_animate_lessons_v1';
export const ANIMATE_WEB_LEARN_ENABLED_KEY = 'aurex_animate_web_learn_enabled_v1';
export const ANIMATE_WEB_LEARN_DATE_KEY = 'aurex_animate_web_learn_date_v1';

export const MAX_LESSONS_PER_REQUEST = 2;
export const MAX_STORED_LESSONS = 30;
export const MAX_INJECTED_LESSONS = 10;
export const MAX_LESSON_TEXT_LENGTH = 160;

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'over', 'when',
  'your', 'make', 'more', 'use', 'keep', 'each', 'very', 'also', 'than', 'have',
  'lesson', 'style', 'scene', 'scenes', 'animation', 'animate', 'motion',
]);

/**
 * Strip personal identifiers, emails, URLs, phone numbers, and control chars
 * so lessons never contain student names or personal text.
 */
export function sanitizeLessonText(raw: string): string {
  let clean = raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, '')
    .replace(/\b\d{7,}\b/g, '')
    .replace(/\b(?:[Mm]y name is|[Ii] am|[Ss]tudent named|[Ss]tudent:)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?\b/g, '')
    .replace(/["'`]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (clean.length > MAX_LESSON_TEXT_LENGTH) {
    clean = `${clean.slice(0, MAX_LESSON_TEXT_LENGTH - 1).trim()}…`;
  }
  return clean;
}

export function extractLessonTags(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return Array.from(new Set(words)).slice(0, 8);
}

function makeLessonId(): string {
  return `lesson-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function loadAnimateLessons(): AnimateLessonItem[] {
  try {
    const raw = localStorage.getItem(ANIMATE_LESSONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is AnimateLessonItem =>
          item &&
          typeof item.id === 'string' &&
          typeof item.text === 'string' &&
          item.text.trim().length > 0,
      )
      .slice(0, MAX_STORED_LESSONS);
  } catch {
    return [];
  }
}

export function saveAnimateLessons(items: AnimateLessonItem[]): void {
  try {
    localStorage.setItem(
      ANIMATE_LESSONS_KEY,
      JSON.stringify(items.slice(0, MAX_STORED_LESSONS)),
    );
  } catch {
    // ignore storage errors
  }
}

/**
 * Append up to `maxToAdd` (default 2) sanitized, deduplicated lessons
 * while keeping total count <= MAX_STORED_LESSONS (30).
 */
export function addLessonsToList(
  existing: AnimateLessonItem[],
  newTexts: string[],
  source: 'loop' | 'web' = 'loop',
  maxToAdd: number = MAX_LESSONS_PER_REQUEST,
  now: number = Date.now(),
): AnimateLessonItem[] {
  const existingNorm = new Set(existing.map((l) => l.text.trim().toLowerCase()));
  const additions: AnimateLessonItem[] = [];

  for (const raw of newTexts) {
    if (additions.length >= maxToAdd) break;
    const text = sanitizeLessonText(raw);
    if (text.length < 10) continue;
    const key = text.toLowerCase();
    if (existingNorm.has(key)) continue;
    existingNorm.add(key);
    additions.push({
      id: makeLessonId(),
      text,
      tags: extractLessonTags(text),
      source,
      createdAt: now,
    });
  }

  if (additions.length === 0) return existing.slice(0, MAX_STORED_LESSONS);
  return [...additions, ...existing].slice(0, MAX_STORED_LESSONS);
}

export function recordAnimateLessons(
  newTexts: string[],
  source: 'loop' | 'web' = 'loop',
  maxToAdd: number = MAX_LESSONS_PER_REQUEST,
): AnimateLessonItem[] {
  const next = addLessonsToList(loadAnimateLessons(), newTexts, source, maxToAdd);
  saveAnimateLessons(next);
  return next;
}

export function deleteAnimateLesson(id: string): AnimateLessonItem[] {
  const next = loadAnimateLessons().filter((l) => l.id !== id);
  saveAnimateLessons(next);
  return next;
}

/**
 * Select the top 10 most relevant lessons for a prompt (keyword overlap + recency).
 */
export function selectRelevantLessons(
  lessons: AnimateLessonItem[],
  prompt: string,
  limit: number = MAX_INJECTED_LESSONS,
): AnimateLessonItem[] {
  if (lessons.length <= limit) return lessons;
  const queryTags = new Set(extractLessonTags(prompt));
  const scored = lessons.map((lesson, idx) => {
    const overlap = lesson.tags.reduce((acc, tag) => acc + (queryTags.has(tag) ? 3 : 0), 0);
    const recencyBoost = Math.max(0, 1 - idx / Math.max(1, lessons.length));
    return { lesson, score: overlap + recencyBoost };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.lesson);
}

export function getWebLearnEnabled(): boolean {
  try {
    return localStorage.getItem(ANIMATE_WEB_LEARN_ENABLED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setWebLearnEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(ANIMATE_WEB_LEARN_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export function getTodayDateStamp(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function canRunWebLearningToday(date: Date = new Date()): boolean {
  if (!getWebLearnEnabled()) return false;
  try {
    return localStorage.getItem(ANIMATE_WEB_LEARN_DATE_KEY) !== getTodayDateStamp(date);
  } catch {
    return false;
  }
}

export function markWebLearningDoneToday(date: Date = new Date()): void {
  try {
    localStorage.setItem(ANIMATE_WEB_LEARN_DATE_KEY, getTodayDateStamp(date));
  } catch {
    // ignore
  }
}
