import { Download, RotateCcw, Square } from 'lucide-react';
import React, { Suspense, lazy, useEffect, useState } from 'react';
import { getImageRecord, type ImageRecord } from '../../lib/db';
import type { Translations } from '../../lib/i18n';
import { playTapTick } from '../../lib/soundPack';
import { IMAGE_ASPECT_DIMENSIONS, type ImageAspect } from './types';

const LazyImageViewer = lazy(() => import('./ImageViewer'));

export interface ActiveImageJobInfo {
  messageId: string;
  aspect: ImageAspect;
  prompt: string;
  statusMessage?: string;
}

interface ImageCardProps {
  imageId?: string;
  generatingJob?: ActiveImageJobInfo | null;
  disabledActions?: boolean;
  showFullPrompt?: boolean;
  t: Translations;
  onStopGenerating?: () => void;
  onCopyPrompt?: (prompt: string) => void;
  onRegenerateImage?: (record: ImageRecord) => void;
}

async function convertBlobToPngBlob(blob: Blob, aspect: ImageAspect): Promise<Blob> {
  if (blob.type === 'image/png') {
    return blob;
  }

  const dims = IMAGE_ASPECT_DIMENSIONS[aspect] ?? IMAGE_ASPECT_DIMENSIONS['16:9'];
  const srcUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load image for PNG export.'));
      el.src = srcUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = dims.width;
    canvas.height = dims.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      canvas.width = 0;
      canvas.height = 0;
      throw new Error('Canvas 2D unavailable.');
    }
    ctx.drawImage(img, 0, 0, dims.width, dims.height);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (out) => {
          canvas.width = 0;
          canvas.height = 0;
          if (out) resolve(out);
          else reject(new Error('PNG conversion failed.'));
        },
        'image/png',
      );
    });
  } finally {
    URL.revokeObjectURL(srcUrl);
  }
}

export const ImageCard: React.FC<ImageCardProps> = ({
  imageId,
  generatingJob,
  disabledActions = false,
  showFullPrompt = false,
  t,
  onStopGenerating,
  onRegenerateImage,
}) => {
  const [record, setRecord] = useState<ImageRecord | null>(null);
  const [loadingLocal, setLoadingLocal] = useState(Boolean(imageId));
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    if (!imageId) {
      setRecord(null);
      setLoadingLocal(false);
      return;
    }

    let cancelled = false;
    setLoadingLocal(true);
    getImageRecord(imageId)
      .then((found) => {
        if (cancelled) return;
        setRecord(found ?? null);
        setLoadingLocal(false);
      })
      .catch(() => {
        if (!cancelled) {
          setRecord(null);
          setLoadingLocal(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [imageId]);

  useEffect(() => {
    if (!record?.blob) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(record.blob);
    setObjectUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [record]);

  const effectiveAspect = generatingJob?.aspect ?? record?.aspect ?? '16:9';
  const aspectMeta = IMAGE_ASPECT_DIMENSIONS[effectiveAspect] ?? IMAGE_ASPECT_DIMENSIONS['16:9'];

  if (generatingJob) {
    return (
      <div data-testid="image-generating-card" className="w-full max-w-[85%] sm:max-w-[600px]">
        <div
          className="image-skeleton-shimmer relative flex w-full flex-col items-center justify-center gap-2.5 overflow-hidden rounded-[16px] border border-[var(--glass-border)] p-3.5 text-center"
          style={{
            aspectRatio: aspectMeta.cssRatio,
            maxHeight: '64dvh',
          }}
        >
          <span className="text-[13px] font-semibold text-[var(--text)]">
            {generatingJob.statusMessage || t.imageDrawing}
          </span>
          {onStopGenerating && (
            <button
              type="button"
              onClick={() => {
                playTapTick();
                onStopGenerating();
              }}
              className="glass-lite island-interactive inline-flex h-[34px] items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold text-[var(--text)]"
            >
              <Square className="h-3 w-3 fill-current text-[var(--primary)]" />
              <span>{t.imageStopBtn}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!imageId) return null;

  if (loadingLocal) {
    return (
      <div className="w-full max-w-[85%] sm:max-w-[600px]">
        <div
          className="image-skeleton-shimmer w-full rounded-[16px] border border-[var(--glass-border)]"
          style={{
            aspectRatio: aspectMeta.cssRatio,
            maxHeight: '64dvh',
          }}
        />
      </div>
    );
  }

  if (!record || !objectUrl) {
    return (
      <div className="w-full max-w-[85%] rounded-[16px] border border-[var(--glass-border)] bg-[var(--surface-2)] px-3.5 py-3 text-[13px] text-[var(--muted)] sm:max-w-[600px]">
        {t.imageMissingLocal}
      </div>
    );
  }

  const handleDownloadPng = async () => {
    if (downloading) return;
    playTapTick();
    setDownloading(true);
    try {
      const pngBlob = await convertBlobToPngBlob(record.blob, record.aspect);
      const url = URL.createObjectURL(pngBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `aurex-${record.aspect.replace(':', 'x')}-${record.id.slice(0, 8)}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setDownloadError('Could not save this image. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  const routeLabel =
    record.provider === 'svg' ? t.imageMadeWithSvg : t.imageMadeWithAi;

  return (
    <div data-testid="image-result-card" className="w-full max-w-[85%] sm:max-w-[600px]">
      <button
        type="button"
        onClick={() => setViewerOpen(true)}
        aria-label={t.imagePreviewOpen}
        className="group relative block w-full overflow-hidden rounded-[16px] border border-[var(--glass-border)] bg-[var(--surface-2)] focus-visible:outline-2"
        style={{
          aspectRatio: aspectMeta.cssRatio,
          maxHeight: '64dvh',
        }}
      >
        <img
          src={objectUrl}
          alt={record.prompt}
          className="h-full w-full cursor-zoom-in object-cover transition-transform duration-200 group-hover:scale-[1.01]"
        />
      </button>

      {/* Compact action row */}
      <div className="mt-2 flex items-center justify-between gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleDownloadPng()}
            disabled={downloading}
            aria-label={t.imageDownloadBtn}
            title={t.imageDownloadBtn}
            data-testid="image-action-download"
            className="glass-lite island-interactive inline-flex h-[34px] items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold text-[var(--text)] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">{t.imageDownloadBtn}</span>
          </button>

          {onRegenerateImage && (
            <button
              type="button"
              onClick={() => {
                playTapTick();
                onRegenerateImage(record);
              }}
              disabled={disabledActions}
              aria-label={t.imageMakeAnother}
              title={t.imageMakeAnother}
              data-testid="image-action-make-another"
              className="glass-lite island-interactive inline-flex h-[34px] items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold text-[var(--text)] disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">{t.imageMakeAnother}</span>
            </button>
          )}

        </div>

        <span
          data-testid="image-route-label"
          className="shrink-0 text-[12px] font-medium text-[var(--muted)]"
        >
          {routeLabel}
        </span>
      </div>
      {downloadError && (
        <p role="alert" className="mt-1.5 text-[12px] text-[var(--danger)]">
          {downloadError}
        </p>
      )}

      {/* Expanded silent prompt shown ONLY when Settings > Show full prompt is enabled */}
      {showFullPrompt && record.fullPrompt && (
        <div
          data-testid="image-full-prompt-box"
          className="mt-2 rounded-[12px] border border-[var(--glass-border)] bg-[var(--surface-2)] px-3 py-2 text-[12px] leading-relaxed text-[var(--muted)]"
        >
          <span className="mr-1.5 font-semibold text-[var(--text)]">
            {t.imageFullPromptLabel}:
          </span>
          {record.fullPrompt}
        </div>
      )}

      {viewerOpen && (
        <Suspense fallback={null}>
          <LazyImageViewer
            src={objectUrl}
            alt={record.prompt}
            closeLabel={t.imagePreviewClose}
            onClose={() => setViewerOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
};
