import { Check, ChevronDown, Image as ImageIcon, Sparkles, X } from 'lucide-react';
import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { LogoMark } from '../../components/LogoMark';
import type { ImageRecord } from '../../lib/db';
import { formatMessage, type Translations } from '../../lib/i18n';
import { playTapTick } from '../../lib/soundPack';
import { DAILY_IMAGE_LIMIT } from './puterImage';
import {
  IMAGE_ASPECTS,
  IMAGE_STYLES,
  type ImageAspect,
  type ImageStyle,
} from './types';

const LazyImageViewer = lazy(() => import('./ImageViewer'));

interface ImageContextIslandProps {
  aspect: ImageAspect;
  styleValue: ImageStyle;
  sidebarOpen: boolean;
  t: Translations;
  onChangeAspect: (aspect: ImageAspect) => void;
  onChangeStyle: (style: ImageStyle) => void;
  onExitImage: () => void;
}

export const ImageContextIsland: React.FC<ImageContextIslandProps> = ({
  aspect,
  styleValue,
  sidebarOpen,
  t,
  onChangeAspect,
  onChangeStyle,
  onExitImage,
}) => {
  const [styleOpen, setStyleOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!styleOpen) return undefined;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setStyleOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStyleOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [styleOpen]);

  return (
    <div
      className={`pointer-events-none fixed left-0 right-0 z-20 flex justify-center px-2 transition-[left] duration-[250ms] ease-out sm:px-3 ${
        sidebarOpen ? 'lg:left-[332px]' : ''
      }`}
      style={{ top: 'calc(env(safe-area-inset-top) + 60px)' }}
    >
      <div
        ref={rootRef}
        className="island-enter relative max-w-[96vw] sm:max-w-[540px]"
        style={{ '--enter-delay': '120ms' } as React.CSSProperties}
      >
        <div className="island-bob-panel" data-float-seed="3">
          <div
            data-testid="image-context-island"
            className="glass glass-2 pointer-events-auto flex h-[40px] max-w-full items-center gap-1 rounded-full pl-2 pr-1 sm:gap-1.5 sm:pl-3"
          >
            <div className="composer-chip-fade flex min-w-0 flex-1 items-center gap-1 overflow-x-auto pr-6 [scrollbar-width:none] sm:gap-1.5 [&::-webkit-scrollbar]:hidden">
              <div className="hidden shrink-0 items-center gap-1 text-[12px] font-semibold text-[var(--primary)] sm:flex">
                <ImageIcon className="h-3.5 w-3.5 shrink-0" />
              </div>

              {/* Inline aspect ratio chips: 1:1, 9:16, 16:9, 4:3 */}
              <div
                role="group"
                aria-label="Aspect ratio"
                data-testid="image-aspect-chips"
                className="flex shrink-0 items-center gap-1"
              >
                {IMAGE_ASPECTS.map((opt) => {
                  const selected = aspect === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      aria-pressed={selected}
                      aria-label={`Aspect ratio ${opt}`}
                      data-testid={`image-aspect-chip-${opt.replace(':', 'x')}`}
                      onClick={() => {
                        playTapTick();
                        onChangeAspect(opt);
                      }}
                      className={`island-interactive inline-flex h-[30px] shrink-0 items-center justify-center whitespace-nowrap rounded-full border px-2 text-[12px] font-semibold transition-colors ${
                        selected
                          ? 'border-[var(--primary-border)] bg-[var(--primary)] text-[var(--primary-fg)]'
                          : 'border-[var(--glass-stroke)] bg-[var(--surface-card)] text-[var(--text)] hover:bg-[var(--surface-2)]'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {/* Style dropdown pill */}
              <button
                type="button"
                onClick={() => {
                  playTapTick();
                  setStyleOpen((prev) => !prev);
                }}
                aria-expanded={styleOpen}
                aria-haspopup="listbox"
                aria-label={`Style ${t.imageStyles[styleValue]}`}
                data-testid="image-style-pill"
                className="island-interactive inline-flex h-[30px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--glass-stroke)] bg-[var(--surface-card)] px-2.5 text-[12px] font-semibold text-[var(--text)]"
              >
                <span className="max-w-[84px] truncate sm:max-w-none">
                  {t.imageStyles[styleValue]}
                </span>
                <ChevronDown className="h-3 w-3 shrink-0 opacity-70" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                playTapTick();
                setStyleOpen(false);
                onExitImage();
              }}
              aria-label={t.close}
              title={t.switchToChat}
              className="island-interactive flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:text-[var(--text)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Style popover rendered outside .glass contain:paint boundary */}
        {styleOpen && (
          <div
            role="listbox"
            aria-label="Image style"
            data-testid="image-style-popover"
            className="pop-enter glass glass-3 pointer-events-auto absolute right-6 top-[calc(100%+8px)] z-30 min-w-[176px] rounded-[14px] p-1"
          >
            {IMAGE_STYLES.map((opt) => {
              const selected = styleValue === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  data-testid={`image-style-option-${opt}`}
                  onClick={() => {
                    playTapTick();
                    onChangeStyle(opt);
                    setStyleOpen(false);
                  }}
                  className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-[10px] px-3 text-[13px] transition-colors ${
                    selected
                      ? 'bg-[var(--primary-soft)] font-semibold text-[var(--primary)]'
                      : 'text-[var(--text)] hover:bg-[var(--surface-2)]'
                  }`}
                >
                  <span>{t.imageStyles[opt]}</span>
                  {selected && <Check className="h-4 w-4 shrink-0" />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

interface RecentGalleryThumbProps {
  record: ImageRecord;
  onOpen: (record: ImageRecord, url: string) => void;
}

const RecentGalleryThumb: React.FC<RecentGalleryThumbProps> = ({ record, onOpen }) => {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(record.blob);
    setUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [record.blob]);

  if (!url) return null;

  return (
    <button
      type="button"
      onClick={() => {
        playTapTick();
        onOpen(record, url);
      }}
      aria-label={record.prompt}
      title={record.prompt}
      className="island-interactive aspect-square w-full overflow-hidden rounded-[12px] border border-[var(--glass-border)] bg-[var(--surface-2)]"
    >
      <img
        src={url}
        alt={record.prompt}
        loading="lazy"
        className="h-full w-full object-cover"
      />
    </button>
  );
};

interface ImageEmptyStateProps {
  t: Translations;
  imagesToday?: number;
  recentImages?: ImageRecord[];
  onSelectPrompt: (prompt: string) => void;
}

export const ImageEmptyState: React.FC<ImageEmptyStateProps> = ({
  t,
  imagesToday = 0,
  recentImages = [],
  onSelectPrompt,
}) => {
  const [viewerItem, setViewerItem] = useState<{ src: string; alt: string } | null>(null);
  const limitReached = imagesToday >= DAILY_IMAGE_LIMIT;

  return (
    <div className="mx-auto flex w-full max-w-[680px] flex-1 flex-col items-center justify-center px-3.5 py-4 text-center">
      <div
        className="island-enter flex items-center justify-center"
        style={{ '--enter-delay': '0ms' } as React.CSSProperties}
      >
        <div className="island-bob-panel" data-float-seed="4">
          <div className="glass-lite-2 flex h-[48px] w-[48px] items-center justify-center rounded-[16px]">
            <LogoMark size={28} color="var(--primary)" />
          </div>
        </div>
      </div>

      <h1
        className="island-enter mt-3 max-w-md text-[22px] font-semibold leading-[1.25] tracking-tight text-[var(--text)]"
        style={
          {
            fontFamily: 'var(--font-display)',
            textWrap: 'balance',
            '--enter-delay': '60ms',
          } as React.CSSProperties
        }
      >
        {t.imageEmptyHeadline}
      </h1>

      <p
        data-testid="images-today-counter"
        className={`island-enter mt-1 text-[12px] font-medium tabular-nums ${
          limitReached ? 'text-[var(--danger)]' : 'text-[var(--muted)]'
        }`}
        style={{ '--enter-delay': '90ms' } as React.CSSProperties}
      >
        {limitReached
          ? t.imageDailyLimitReached
          : formatMessage(t.imagesTodayFormat, {
              used: Math.min(imagesToday, DAILY_IMAGE_LIMIT),
              limit: DAILY_IMAGE_LIMIT,
            })}
      </p>

      {/* School-friendly 2-column suggestion cards */}
      <div className="mt-3.5 grid w-full max-w-[540px] grid-cols-2 gap-2">
        {t.imageSuggestions.map((item, idx) => (
          <div
            key={item.prompt}
            className="island-enter"
            style={{ '--enter-delay': `${120 + idx * 50}ms` } as React.CSSProperties}
          >
            <div className="island-bob-panel h-full" data-float-seed={String((idx + 5) % 12)}>
              <button
                type="button"
                onClick={() => {
                  playTapTick();
                  onSelectPrompt(item.prompt);
                }}
                className="glass-lite-2 island-interactive flex h-full min-h-[52px] w-full items-start gap-2 rounded-[14px] px-2.5 py-2 text-left text-[13px] font-medium leading-[1.3] text-[var(--text)]"
              >
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] bg-[var(--primary-soft)] text-[var(--primary)]">
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
                <span className="line-clamp-2">{item.label}</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Last 12 images gallery persisted in IndexedDB */}
      {recentImages.length > 0 && (
        <div
          data-testid="image-recent-gallery"
          className="island-enter mt-7 w-full max-w-[540px] text-left"
          style={{ '--enter-delay': '360ms' } as React.CSSProperties}
        >
          <div className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            {t.imageRecentGallery}
          </div>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {recentImages.slice(0, 12).map((rec) => (
              <RecentGalleryThumb
                key={rec.id}
                record={rec}
                onOpen={(record, url) => setViewerItem({ src: url, alt: record.prompt })}
              />
            ))}
          </div>
        </div>
      )}

      {viewerItem && (
        <Suspense fallback={null}>
          <LazyImageViewer
            src={viewerItem.src}
            alt={viewerItem.alt}
            closeLabel={t.imagePreviewClose}
            onClose={() => setViewerItem(null)}
          />
        </Suspense>
      )}
    </div>
  );
};
