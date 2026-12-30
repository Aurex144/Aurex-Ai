import {
  ChevronDown,
  Download,
  FileText,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { LogoMark } from '../../components/LogoMark';
import type { HomeworkLevel } from '../../lib/homework';
import type { Translations } from '../../lib/i18n';
import { playTapTick } from '../../lib/soundPack';
import { renderAnimateFrame } from './renderer';
import {
  ANIMATE_DURATIONS,
  ANIMATE_QUALITIES,
  type AnimateDuration,
  type AnimateQuality,
  type AnimateResultRecord,
} from './types';
import type { AnimateProgressState } from './useAnimateLoop';

const CLASS_LEVELS: readonly HomeworkLevel[] = ['5-8', '9-10', '11-12', 'college'] as const;

interface AnimateContextIslandProps {
  classLevel: HomeworkLevel;
  duration: AnimateDuration;
  quality: AnimateQuality;
  sidebarOpen: boolean;
  t: Translations;
  onChangeClassLevel: (level: HomeworkLevel) => void;
  onChangeDuration: (duration: AnimateDuration) => void;
  onChangeQuality: (quality: AnimateQuality) => void;
  onExitAnimate: () => void;
}

export const AnimateContextIsland: React.FC<AnimateContextIslandProps> = ({
  classLevel,
  duration,
  quality,
  sidebarOpen,
  t,
  onChangeClassLevel,
  onChangeDuration,
  onChangeQuality,
  onExitAnimate,
}) => {
  const [levelOpen, setLevelOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!levelOpen) return undefined;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setLevelOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLevelOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [levelOpen]);

  const levelLabels: Record<HomeworkLevel, string> = {
    '5-8': t.homeworkLevel58,
    '9-10': t.homeworkLevel910,
    '11-12': t.homeworkLevel1112,
    college: t.homeworkLevelCollege,
  };

  return (
    <div
      className={`pointer-events-none fixed left-0 right-0 z-20 flex justify-center px-2 transition-[left] duration-[250ms] ease-out sm:px-3 ${
        sidebarOpen ? 'lg:left-[308px]' : ''
      }`}
      style={{ top: 'calc(env(safe-area-inset-top) + 60px)' }}
    >
      <div
        ref={rootRef}
        className="island-enter relative max-w-[96vw]"
        style={{ '--enter-delay': '120ms' } as React.CSSProperties}
      >
        <div className="island-bob-panel" data-float-seed="7">
          <div
            data-testid="animate-context-island"
            className="glass glass-2 pointer-events-auto flex h-[40px] max-w-full items-center rounded-full pr-1"
          >
            <div className="composer-chip-fade flex min-w-0 flex-1 items-center gap-1 overflow-x-auto pl-2 pr-6 [scrollbar-width:none] sm:gap-1.5 sm:pl-3 [&::-webkit-scrollbar]:hidden">
              {/* Class level dropdown */}
              <button
                type="button"
                onClick={() => {
                  playTapTick();
                  setLevelOpen((prev) => !prev);
                }}
                aria-expanded={levelOpen}
                aria-haspopup="listbox"
                aria-label={`Class level ${levelLabels[classLevel]}`}
                data-testid="animate-level-pill"
                className="island-interactive inline-flex h-[30px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--glass-stroke)] bg-[var(--surface-card)] px-2.5 text-[12px] font-semibold text-[var(--text)]"
              >
                <span>{levelLabels[classLevel]}</span>
                <ChevronDown className="h-3 w-3 shrink-0 opacity-70" />
              </button>

              <span className="h-4 w-px shrink-0 bg-[var(--glass-stroke)]" aria-hidden="true" />

              {/* Duration chips */}
              <div role="group" aria-label="Animation length" className="flex shrink-0 items-center gap-1">
                {ANIMATE_DURATIONS.map((dur) => {
                  const selected = duration === dur;
                  return (
                    <button
                      key={dur}
                      type="button"
                      aria-pressed={selected}
                      data-testid={`animate-duration-${dur}`}
                      onClick={() => {
                        playTapTick();
                        onChangeDuration(dur);
                      }}
                      className={`island-interactive inline-flex h-[30px] shrink-0 items-center justify-center rounded-full border px-2 text-[12px] font-semibold transition-colors ${
                        selected
                          ? 'border-[var(--primary-border)] bg-[var(--primary-soft)] text-[var(--primary)]'
                          : 'border-[var(--glass-stroke)] bg-[var(--surface-card)] text-[var(--text)] hover:bg-[var(--surface-2)]'
                      }`}
                    >
                      {dur}s
                    </button>
                  );
                })}
              </div>

              <span className="h-4 w-px shrink-0 bg-[var(--glass-stroke)]" aria-hidden="true" />

              {/* Quality chips: Fast (1 round, default) / Best (up to 3 rounds) */}
              <div role="group" aria-label="Quality" className="flex shrink-0 items-center gap-1">
                {ANIMATE_QUALITIES.map((q) => {
                  const selected = quality === q;
                  return (
                    <button
                      key={q}
                      type="button"
                      aria-pressed={selected}
                      data-testid={`animate-quality-${q}`}
                      title={q === 'fast' ? '1 polish round' : 'Up to 3 polish rounds'}
                      onClick={() => {
                        playTapTick();
                        onChangeQuality(q);
                      }}
                      className={`island-interactive inline-flex h-[30px] shrink-0 items-center justify-center rounded-full border px-2 text-[12px] font-semibold transition-colors ${
                        selected
                          ? 'border-[var(--primary-border)] bg-[var(--primary)] text-[var(--primary-fg)]'
                          : 'border-[var(--glass-stroke)] bg-[var(--surface-card)] text-[var(--text)] hover:bg-[var(--surface-2)]'
                      }`}
                    >
                      {q === 'fast' ? t.videoQualityFast : 'Max Ultra'}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex shrink-0 items-center border-l border-[var(--glass-stroke)] pl-0.5 sm:border-l-0 sm:pl-0">
              <button
                type="button"
                onClick={() => {
                  playTapTick();
                  setLevelOpen(false);
                  onExitAnimate();
                }}
                aria-label={t.close}
                title={t.switchToChat}
                className="island-interactive flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:text-[var(--text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {levelOpen && (
          <div
            role="listbox"
            aria-label="Class level"
            className="pop-enter glass glass-3 pointer-events-auto absolute left-2 top-[calc(100%+8px)] z-30 min-w-[164px] rounded-[14px] p-1"
          >
            {CLASS_LEVELS.map((lvl) => {
              const selected = classLevel === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    playTapTick();
                    onChangeClassLevel(lvl);
                    setLevelOpen(false);
                  }}
                  className={`flex min-h-[44px] w-full items-center justify-between rounded-[10px] px-3 text-[13px] transition-colors ${
                    selected
                      ? 'bg-[var(--primary-soft)] font-semibold text-[var(--primary)]'
                      : 'text-[var(--text)] hover:bg-[var(--surface-2)]'
                  }`}
                >
                  <span>{levelLabels[lvl]}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

interface AnimateEmptyStateProps {
  t: Translations;
  onSelectPrompt: (prompt: string) => void;
}

export const AnimateEmptyState: React.FC<AnimateEmptyStateProps> = ({ t, onSelectPrompt }) => (
  <div className="mx-auto flex w-full max-w-[680px] flex-1 flex-col items-center justify-center px-3.5 py-4 text-center">
    <div
      className="island-enter flex items-center justify-center"
      style={{ '--enter-delay': '0ms' } as React.CSSProperties}
    >
      <div className="island-bob-panel" data-float-seed="6">
        <div className="glass-lite-2 flex h-[48px] w-[48px] items-center justify-center rounded-[16px]">
          <LogoMark size={28} color="var(--primary)" />
        </div>
      </div>
    </div>

    <h1
      className="island-enter mt-3 max-w-md text-[22px] font-semibold leading-[1.25] tracking-tight text-[var(--text)]"
      style={
        {
          textWrap: 'balance',
          '--enter-delay': '60ms',
        } as React.CSSProperties
      }
    >
      {t.animateEmptyHeadline}
    </h1>

    <p
      className="island-enter mt-1 text-[12px] font-medium text-[var(--muted)]"
      style={{ '--enter-delay': '100ms' } as React.CSSProperties}
    >
      {t.animateImprovesNote}
    </p>

    <div className="mt-3.5 grid w-full max-w-[540px] grid-cols-1 gap-2 sm:grid-cols-2">
      {t.animateSuggestions.map((label, idx) => (
        <div
          key={label}
          className="island-enter last:odd:sm:col-span-2"
          style={{ '--enter-delay': `${140 + idx * 50}ms` } as React.CSSProperties}
        >
          <div className="island-bob-panel h-full" data-float-seed={String((idx + 8) % 12)}>
            <button
              type="button"
              onClick={() => onSelectPrompt(label)}
              className="glass-lite-2 island-interactive flex h-full min-h-[48px] w-full items-center gap-2.5 rounded-[14px] px-3 py-2 text-left text-[13px] font-medium leading-[1.35] text-[var(--text)]"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] bg-[var(--primary-soft)] text-[var(--primary)]">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <span>{label}</span>
            </button>
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const AnimateProgressCard: React.FC<{
  progress: AnimateProgressState;
  onCancel: () => void;
}> = ({ progress, onCancel }) => {
  if (!progress.active) return null;
  const pct = Math.max(8, Math.min(100, Math.round(progress.percent || 15)));
  return (
    <div className="mx-auto w-full max-w-[640px] px-3 pb-3" data-testid="animate-progress-card">
      <div className="glass glass-2 rounded-[18px] px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-[var(--primary)]" />
            <div className="min-w-0">
              <div className="truncate text-[13.5px] font-semibold text-[var(--text)]">
                {progress.label || 'Creating 2D animation…'}
              </div>
              <div className="text-[11.5px] text-[var(--muted)]">
                Keeps running in the background if you switch chats
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel animation"
            data-testid="animate-cancel-btn"
            className="island-interactive flex min-h-[40px] shrink-0 items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-[12.5px] font-medium text-[var(--text)]"
          >
            <Square className="h-3 w-3 fill-current" />
            <span>Stop</span>
          </button>
        </div>
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-[var(--primary)] transition-[width] duration-500 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </div>
  );
};

export const AnimatePlayerCard: React.FC<{
  result: AnimateResultRecord;
  t: Translations;
  onNotify?: (msg: string, tone?: 'neutral' | 'error' | 'success') => void;
}> = ({ result, t, onNotify }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timeRef = useRef(0);
  const [playing, setPlaying] = useState(true);
  const [uiTimeSec, setUiTimeSec] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportPct, setExportPct] = useState(0);
  const [blueprint, setBlueprint] = useState<string | null>(null);
  const [blueprintLoading, setBlueprintLoading] = useState(false);
  const [showBlueprint, setShowBlueprint] = useState(false);

  const totalSec = Math.max(
    1,
    result.spec.scenes.reduce((acc, s) => acc + Math.max(0.5, s.durationSec), 0),
  );

  // Release canvas backing buffer on unmount to help low-memory phones
  useEffect(() => {
    const canvas = canvasRef.current;
    return () => {
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    };
  }, []);

  // Draw current frame whenever paused/seeking/spec changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderAnimateFrame(ctx, result.spec, timeRef.current, canvas.width, canvas.height);
  }, [result.spec, uiTimeSec]);

  // Draw smoothly inside rAF without triggering 60Hz React state updates
  useEffect(() => {
    if (!playing) return undefined;
    let rafId = 0;
    let last = performance.now();
    let lastUiSync = last;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const next = Math.min(totalSec, timeRef.current + dt);
      timeRef.current = next;

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderAnimateFrame(ctx, result.spec, next, canvas.width, canvas.height);
        }
      }

      if (next >= totalSec) {
        setUiTimeSec(totalSec);
        setPlaying(false);
        return;
      }

      if (now - lastUiSync >= 120) {
        lastUiSync = now;
        setUiTimeSec(next);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, result.spec, totalSec]);

  const handleTogglePlay = () => {
    playTapTick();
    if (timeRef.current >= totalSec - 0.05) {
      timeRef.current = 0;
      setUiTimeSec(0);
      setPlaying(true);
    } else {
      setUiTimeSec(timeRef.current);
      setPlaying((p) => !p);
    }
  };

  const handleReplay = () => {
    playTapTick();
    timeRef.current = 0;
    setUiTimeSec(0);
    setPlaying(true);
  };

  const handleDownloadVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas || exporting) return;
    if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
      onNotify?.('Video export is not supported in this browser.', 'error');
      return;
    }

    const wasPlaying = playing;
    setPlaying(false);
    setExporting(true);
    setExportPct(0);

    try {
      const fps = 30;
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
          ? 'video/webm;codecs=vp8'
          : 'video/webm';
      const stream = canvas.captureStream(fps);
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 });
      const chunks: Blob[] = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const done = new Promise<Blob>((resolve, reject) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
        recorder.onerror = () => reject(new Error('Recording failed'));
      });

      recorder.start();
      const ctx = canvas.getContext('2d');
      const totalFrames = Math.max(1, Math.ceil(totalSec * fps));
      const frameMs = 1000 / fps;

      for (let i = 0; i <= totalFrames; i++) {
        const tSec = Math.min(totalSec, i / fps);
        timeRef.current = tSec;
        if (ctx) {
          renderAnimateFrame(ctx, result.spec, tSec, canvas.width, canvas.height);
        }
        if (i % 6 === 0 || i === totalFrames) {
          setExportPct(Math.round((i / totalFrames) * 100));
        }
        await new Promise((r) => window.setTimeout(r, frameMs));
      }

      recorder.stop();
      const blob = await done;
      stream.getTracks().forEach((track) => track.stop());

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName =
        (result.spec.title || 'aurex-2d-animation')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 48) || 'aurex-2d-animation';
      a.href = url;
      a.download = `${safeName}.webm`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);

      setUiTimeSec(totalSec);
      onNotify?.('2D animation video downloaded (.webm)!', 'success');
    } catch {
      onNotify?.('Could not export video right now. Please try again.', 'error');
    } finally {
      setExporting(false);
      setExportPct(0);
      if (wasPlaying) setPlaying(false);
    }
  };

  const handleLoadBlueprint = async () => {
    if (blueprint) {
      setShowBlueprint((prev) => !prev);
      return;
    }
    if (blueprintLoading) return;
    setBlueprintLoading(true);
    try {
      const res = await fetch('/api/animate/blueprint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: result.prompt,
          targetDurationSec: Math.round(totalSec),
        }),
      });
      const data = (await res.json()) as { blueprint?: string; error?: string };
      if (!res.ok || !data.blueprint) {
        onNotify?.(data.error || 'Could not load direction plan.', 'error');
        return;
      }
      setBlueprint(data.blueprint);
      setShowBlueprint(true);
    } catch {
      onNotify?.('Could not load direction plan right now.', 'error');
    } finally {
      setBlueprintLoading(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[92%] pb-3 sm:max-w-[640px]">
      <div className="glass glass-2 overflow-hidden rounded-[18px] p-2.5">
        <div className="overflow-hidden rounded-[12px] border border-[var(--glass-stroke)] bg-black">
          <canvas
            ref={canvasRef}
            width={960}
            height={540}
            data-testid="animate-player-canvas"
            className="block aspect-video w-full"
          />
        </div>

        <div className="mt-2.5 flex items-center gap-2 px-0.5">
          <button
            type="button"
            onClick={handleTogglePlay}
            disabled={exporting}
            aria-label={playing ? 'Pause animation' : 'Play animation'}
            className="island-interactive flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-[var(--primary)] text-[var(--primary-fg)] disabled:opacity-60"
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>

          <input
            type="range"
            min={0}
            max={totalSec}
            step={0.05}
            disabled={exporting}
            value={Math.min(totalSec, uiTimeSec)}
            onChange={(e) => {
              const next = Number(e.target.value);
              timeRef.current = next;
              setUiTimeSec(next);
            }}
            aria-label="Animation timeline"
            className="h-5 flex-1 cursor-pointer accent-[var(--primary)]"
          />

          <span className="min-w-[44px] text-right text-[12px] font-medium tabular-nums text-[var(--muted)]">
            {uiTimeSec.toFixed(0)}s/{Math.round(totalSec)}s
          </span>

          <button
            type="button"
            onClick={handleReplay}
            disabled={exporting}
            aria-label="Replay animation"
            className="island-interactive flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full border border-[var(--glass-stroke)] bg-[var(--surface-2)] text-[var(--text)] disabled:opacity-60"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--glass-stroke)] pt-2.5 px-0.5">
          <span className="min-w-0 truncate text-[12.5px] font-semibold text-[var(--text)]">
            {result.spec.title}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => void handleLoadBlueprint()}
              disabled={blueprintLoading}
              data-testid="animate-blueprint-btn"
              className="island-interactive inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--surface-2)] px-3 text-[12px] font-medium text-[var(--text)] hover:bg-[var(--surface-3)] disabled:opacity-60"
            >
              {blueprintLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileText className="h-3.5 w-3.5" />
              )}
              <span>{showBlueprint ? 'Hide Plan' : 'Direction Plan'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadVideo()}
              disabled={exporting}
              data-testid="animate-download-video-btn"
              className="island-interactive inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[var(--primary)] px-3.5 text-[12px] font-semibold text-[var(--primary-fg)] hover:opacity-95 disabled:opacity-70"
            >
              {exporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>{exporting ? `Saving ${exportPct}%` : 'Download Video'}</span>
            </button>
          </div>
        </div>

        {showBlueprint && blueprint && (
          <div className="mt-2.5 max-h-[260px] overflow-y-auto rounded-[12px] border border-[var(--glass-stroke)] bg-black/35 p-3 text-left text-[12.5px] leading-relaxed whitespace-pre-wrap text-[var(--text)]/90">
            {blueprint}
          </div>
        )}
      </div>
    </div>
  );
};
