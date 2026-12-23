import { Camera, MonitorUp, ScanEye, SwitchCamera, Volume2, VolumeX, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { Translations } from '../lib/i18n';
import { playTapTick } from '../lib/soundPack';

export type LiveSessionMode = 'camera' | 'screen';

interface LiveVisionDockProps {
  mode: LiveSessionMode;
  stream: MediaStream;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  sidebarOpen: boolean;
  composerHeight: number;
  isStreaming: boolean;
  autoSpeak: boolean;
  t: Translations;
  onToggleAutoSpeak: () => void;
  onFlipCamera?: () => void;
  onAnalyzeFrame: () => void;
  onStop: () => void;
}

export const LiveVisionDock: React.FC<LiveVisionDockProps> = ({
  mode,
  stream,
  videoRef,
  sidebarOpen,
  composerHeight,
  isStreaming,
  autoSpeak,
  t,
  onToggleAutoSpeak,
  onFlipCamera,
  onAnalyzeFrame,
  onStop,
}) => {
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    void el.play().catch(() => {
      // Autoplay handled silently via muted inline attributes
    });
  }, [stream, videoRef]);

  return (
    <div
      className={`pointer-events-none fixed left-0 right-0 z-20 transition-[padding,bottom] duration-[220ms] ease-out ${
        sidebarOpen ? 'lg:pl-[332px]' : ''
      }`}
      style={{
        bottom: `${composerHeight + 16}px`,
      }}
    >
      <div className="mx-auto w-full max-w-[720px] px-3">
        <div
          data-testid="live-vision-dock"
          className="pop-enter pointer-events-auto flex items-center justify-between gap-2.5 rounded-[20px] border border-[var(--ice-blue)]/45 bg-[var(--midnight)]/92 p-2 text-[var(--pearl)] shadow-[0_14px_36px_rgba(7,10,18,0.45)] backdrop-blur-2xl"
        >
          {/* Live Video Preview Thumbnail */}
          <button
            type="button"
            onClick={() => {
              playTapTick();
              setExpanded((prev) => !prev);
            }}
            aria-label={mode === 'camera' ? t.liveCameraActive : t.liveScreenActive}
            className={`group relative shrink-0 overflow-hidden rounded-[14px] border border-[var(--platinum)]/30 bg-black transition-all duration-[200ms] ${
              expanded ? 'h-[120px] w-[180px]' : 'h-[62px] w-[98px]'
            }`}
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-cover"
            />
            <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-[var(--midnight)]/85 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-[var(--pearl)] backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--soft-mint)]" />
              {mode === 'camera' ? 'CAM' : 'SCREEN'}
            </span>
          </button>

          {/* Status & Controls */}
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--pearl)]">
                {mode === 'camera' ? (
                  <Camera className="h-3.5 w-3.5 shrink-0 text-[var(--ice-blue-bright)]" />
                ) : (
                  <MonitorUp className="h-3.5 w-3.5 shrink-0 text-[var(--ice-blue-bright)]" />
                )}
                <span className="truncate">
                  {mode === 'camera' ? t.liveCameraActive : t.liveScreenActive}
                </span>
              </div>
              <p className="truncate text-[11px] text-[var(--platinum)]/80">
                {mode === 'camera' ? t.liveCameraDesc : t.liveScreenDesc}
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              {/* Ask on current live frame */}
              <button
                type="button"
                disabled={isStreaming}
                onClick={() => {
                  playTapTick();
                  onAnalyzeFrame();
                }}
                className="btn-ice-click btn-message-send flex h-[36px] items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold disabled:opacity-45"
              >
                <ScanEye className="h-3.5 w-3.5 shrink-0" />
                <span>{t.analyzeNow}</span>
              </button>

              {/* Toggle spoken live replies */}
              <button
                type="button"
                onClick={() => {
                  playTapTick();
                  onToggleAutoSpeak();
                }}
                aria-pressed={autoSpeak}
                aria-label={t.voiceReplyOn}
                title={t.voiceReplyOn}
                className={`btn-ice-click flex h-[36px] w-[36px] items-center justify-center rounded-full border transition-colors ${
                  autoSpeak
                    ? 'border-[var(--ice-blue-bright)]/60 bg-[var(--ice-blue-soft)] text-[var(--ice-blue-bright)]'
                    : 'border-[var(--platinum)]/30 bg-[var(--midnight-deep)]/60 text-[var(--platinum)]/70'
                }`}
              >
                {autoSpeak ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>

              {/* Flip camera in Live Camera mode */}
              {mode === 'camera' && onFlipCamera && (
                <button
                  type="button"
                  onClick={() => {
                    playTapTick();
                    onFlipCamera();
                  }}
                  aria-label={t.flipCamera}
                  title={t.flipCamera}
                  className="btn-ice-click flex h-[36px] w-[36px] items-center justify-center rounded-full border border-[var(--platinum)]/30 bg-[var(--midnight-deep)]/60 text-[var(--platinum)] hover:border-[var(--ice-blue-bright)] hover:text-[var(--ice-blue-bright)]"
                >
                  <SwitchCamera className="h-4 w-4" />
                </button>
              )}

              {/* Stop Live Session */}
              <button
                type="button"
                onClick={() => {
                  playTapTick();
                  onStop();
                }}
                aria-label={t.stopLive}
                title={t.stopLive}
                className="btn-ice-click flex h-[36px] w-[36px] items-center justify-center rounded-full border border-[var(--danger)]/45 bg-[var(--danger-bg)] text-[var(--danger)] hover:bg-[var(--danger)] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
