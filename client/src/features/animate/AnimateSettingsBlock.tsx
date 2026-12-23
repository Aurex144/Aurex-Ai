import { Globe, Sparkles, Trash2 } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { fetchJsonWithBackoff, RateLimitError } from './backoff';
import {
  canRunWebLearningToday,
  deleteAnimateLesson,
  getWebLearnEnabled,
  loadAnimateLessons,
  markWebLearningDoneToday,
  recordAnimateLessons,
  setWebLearnEnabled,
} from './lessons';
import type { AnimateLessonItem } from './types';

interface AnimateSettingsBlockProps {
  open: boolean;
  onStatusToast?: (message: string, tone?: 'neutral' | 'error' | 'success') => void;
}

export const AnimateSettingsBlock: React.FC<AnimateSettingsBlockProps> = ({
  open,
  onStatusToast,
}) => {
  const [lessons, setLessons] = useState<AnimateLessonItem[]>([]);
  const [webLearnOn, setWebLearnOn] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (open) {
      setLessons(loadAnimateLessons());
      setWebLearnOn(getWebLearnEnabled());
    }
  }, [open]);

  const handleDelete = (id: string) => {
    const updated = deleteAnimateLesson(id);
    setLessons(updated);
    onStatusToast?.('Removed style note.', 'neutral');
  };

  const handleToggleWebLearn = () => {
    const next = !webLearnOn;
    setWebLearnOn(next);
    setWebLearnEnabled(next);
    onStatusToast?.(
      next
        ? 'Web style notes enabled (max once per day, text only).'
        : 'Web style notes turned off.',
      'neutral',
    );
  };

  const handleRefreshNow = async () => {
    if (!webLearnOn || refreshing) return;
    if (!canRunWebLearningToday()) {
      onStatusToast?.('Already checked for new style notes today.', 'neutral');
      return;
    }
    setRefreshing(true);
    try {
      const data = await fetchJsonWithBackoff<{ lessons?: string[] }>(
        '/api/animate/web-lessons',
        {},
        undefined,
        { maxRetries: 2, baseDelayMs: 600 },
      );
      if (Array.isArray(data?.lessons) && data.lessons.length > 0) {
        const next = recordAnimateLessons(data.lessons, 'web', 3);
        markWebLearningDoneToday();
        setLessons(next);
        onStatusToast?.('Added new motion-design style notes.', 'success');
      } else {
        onStatusToast?.('No new style notes found right now.', 'neutral');
      }
    } catch (err) {
      onStatusToast?.(
        err instanceof RateLimitError
          ? err.message
          : 'Could not load web style notes right now.',
        'error',
      );
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div
      className="settings-group-card px-4 py-3"
      data-testid="settings-what-aurex-learned"
    >
      <div className="mb-1 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[var(--muted)]">
        <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" />
        <span>What AUREX learned</span>
      </div>
      <p className="text-[12px] text-[var(--muted)]">
        AUREX improves its styles over time. Notes stay on this device and never include student names or personal text.
      </p>

      {/* Saved style lessons list with delete button each */}
      <div className="mt-3 flex flex-col gap-2">
        {lessons.length === 0 ? (
          <div className="rounded-[12px] border border-[var(--glass-stroke)] bg-[var(--surface-2)]/60 px-3 py-2.5 text-[12.5px] text-[var(--muted)]">
            No style notes saved yet. Create an animation to start building helpful style notes.
          </div>
        ) : (
          lessons.map((lesson) => (
            <div
              key={lesson.id}
              data-testid="animate-lesson-item"
              className="flex items-start justify-between gap-2 rounded-[12px] border border-[var(--glass-stroke)] bg-[var(--surface-2)]/60 px-3 py-2"
            >
              <div className="min-w-0">
                <p className="text-[12.5px] leading-snug text-[var(--text)]">{lesson.text}</p>
                <span className="mt-0.5 inline-block text-[12px] font-medium uppercase tracking-wide text-[var(--muted)]">
                  {lesson.source === 'web' ? 'Web style note' : 'Style note'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(lesson.id)}
                aria-label={`Delete note: ${lesson.text}`}
                data-testid="animate-lesson-delete"
                className="island-interactive flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Optional web learning toggle (OFF by default) */}
      <div className="mt-3.5 border-t border-[var(--glass-stroke)] pt-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <Globe className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
            <div className="min-w-0">
              <div className="text-[13.5px] font-medium text-[var(--text)]">
                Let AUREX learn new animation styles from the web
              </div>
              <p className="mt-0.5 text-[12px] leading-snug text-[var(--muted)]">
                Off by default. When on, at most once a day AUREX summarizes 3 public motion-design tips as text only. It never fetches or runs code from the internet.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={webLearnOn}
            aria-label="Let AUREX learn new animation styles from the web"
            data-testid="toggle-animate-web-learn"
            onClick={handleToggleWebLearn}
            className="flex min-h-[44px] min-w-[52px] shrink-0 items-center justify-end"
          >
            <span
              className={`relative flex h-[30px] w-[52px] shrink-0 items-center rounded-full p-1 transition-colors duration-[150ms] ${
                webLearnOn ? 'bg-[var(--soft-mint)]' : 'bg-[var(--border)]'
              }`}
            >
              <span
                className={`h-[22px] w-[22px] rounded-full bg-white shadow transition-transform duration-[150ms] ${
                  webLearnOn ? 'translate-x-[22px]' : 'translate-x-0'
                }`}
              />
            </span>
          </button>
        </div>

        {webLearnOn && (
          <button
            type="button"
            onClick={() => void handleRefreshNow()}
            disabled={refreshing}
            className="island-interactive mt-2.5 flex min-h-[44px] items-center justify-center rounded-full border border-[var(--primary-border)] bg-[var(--primary-soft)] px-4 text-[12.5px] font-semibold text-[var(--primary)] disabled:opacity-60"
          >
            {refreshing ? 'Checking web style notes…' : 'Check for today’s style notes'}
          </button>
        )}
      </div>
    </div>
  );
};
