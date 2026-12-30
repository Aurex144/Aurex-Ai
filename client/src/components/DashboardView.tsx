import { Activity, Film, MessageSquare, Sparkles } from 'lucide-react';
import React, { useMemo } from 'react';
import type { ChatRecord } from '../lib/db';
import { getIntelligenceModeOption, type IntelligenceMode } from '../lib/intelligenceMode';

interface DashboardViewProps {
  chats: ChatRecord[];
  animationsCreatedCount: number;
  currentQualityMode: IntelligenceMode;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  chats,
  animationsCreatedCount,
  currentQualityMode,
}) => {
  const stats = useMemo(() => {
    const modeCounts: Record<string, number> = {};
    let animateChats = 0;

    for (const c of chats) {
      const m = c.mode || 'chat';
      modeCounts[m] = (modeCounts[m] ?? 0) + 1;
      if (m === 'animate') animateChats += 1;
    }

    const totalAnimations = Math.max(animateChats, animationsCreatedCount);

    let topModeKey = 'chat';
    let topModeCount = 0;
    for (const [k, v] of Object.entries(modeCounts)) {
      if (v > topModeCount) {
        topModeCount = v;
        topModeKey = k;
      }
    }

    const modeLabels: Record<string, string> = {
      chat: 'Chat',
      animate: 'Animate',
      classwork: 'Classwork',
      homework: 'Homework',
      image: 'Image',
      tasks: 'Tasks',
    };

    const mostUsedMode =
      chats.length > 0
        ? modeLabels[topModeKey] ?? 'Chat'
        : getIntelligenceModeOption(currentQualityMode).label;

    // 7-day activity distribution
    const now = new Date();
    const days: Array<{ label: string; count: number }> = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const next = new Date(d);
      next.setDate(next.getDate() + 1);
      const count = chats.filter(
        (c) => c.updatedAt >= d.getTime() && c.updatedAt < next.getTime(),
      ).length;
      const label = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' }).format(d);
      days.push({ label, count });
    }

    const maxDay = Math.max(1, ...days.map((d) => d.count));

    return {
      totalChats: chats.length,
      totalAnimations,
      mostUsedMode,
      days,
      maxDay,
    };
  }, [animationsCreatedCount, chats, currentQualityMode]);

  return (
    <div
      data-testid="dashboard-view"
      className="mx-auto w-full max-w-[680px] flex-1 overflow-y-auto px-4 pb-10"
      style={{ paddingTop: 'calc(env(safe-area-inset-top) + 78px)' }}
    >
      <div className="mb-6">
        <h1 className="text-[22px] font-semibold tracking-tight text-[var(--text)]">
          Dashboard
        </h1>
        <p className="mt-1 text-[13.5px] text-[var(--muted)]">
          A calm snapshot of your AUREX activity.
        </p>
      </div>

      {/* Key Metric Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-[20px] border border-[var(--glass-stroke)] bg-[var(--surface-card)] p-4">
          <div className="flex items-center justify-between text-[var(--muted)]">
            <span className="text-[12px] font-medium">Total Chats</span>
            <MessageSquare className="h-4 w-4" />
          </div>
          <div className="mt-3 text-[28px] font-semibold tabular-nums text-[var(--text)]">
            {stats.totalChats}
          </div>
        </div>

        <div className="rounded-[20px] border border-[var(--glass-stroke)] bg-[var(--surface-card)] p-4">
          <div className="flex items-center justify-between text-[var(--muted)]">
            <span className="text-[12px] font-medium">Animations Created</span>
            <Film className="h-4 w-4" />
          </div>
          <div className="mt-3 text-[28px] font-semibold tabular-nums text-[var(--text)]">
            {stats.totalAnimations}
          </div>
        </div>

        <div className="rounded-[20px] border border-[var(--glass-stroke)] bg-[var(--surface-card)] p-4">
          <div className="flex items-center justify-between text-[var(--muted)]">
            <span className="text-[12px] font-medium">Most Used Mode</span>
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="mt-3 truncate text-[22px] font-semibold text-[var(--text)]">
            {stats.mostUsedMode}
          </div>
        </div>
      </div>

      {/* Activity Overview (7-day minimal bar chart) */}
      <section className="mt-4 rounded-[22px] border border-[var(--glass-stroke)] bg-[var(--surface-card)] p-5">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-[var(--text)]">
            <Activity className="h-4 w-4 text-[var(--muted)]" />
            <span>Activity Overview</span>
          </div>
          <span className="text-[12px] text-[var(--muted)]">Last 7 days</span>
        </div>

        <div className="flex h-[140px] items-end justify-between gap-2.5 px-1">
          {stats.days.map((d, idx) => {
            const pct = d.count === 0 ? 6 : Math.max(14, Math.round((d.count / stats.maxDay) * 100));
            return (
              <div key={`${d.label}-${idx}`} className="flex flex-1 flex-col items-center gap-2">
                <div className="flex h-[108px] w-full items-end justify-center">
                  <div
                    className={`w-full max-w-[32px] rounded-t-[8px] transition-all duration-300 ${
                      d.count > 0 ? 'bg-[var(--text)]/88' : 'bg-[var(--surface-2)]'
                    }`}
                    style={{ height: `${pct}%` }}
                    title={`${d.count} chat${d.count === 1 ? '' : 's'}`}
                  />
                </div>
                <span className="text-[11px] font-medium text-[var(--muted)]">{d.label}</span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
