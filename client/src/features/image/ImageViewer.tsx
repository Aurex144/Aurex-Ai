import { Minus, Plus, RotateCcw, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface ImageViewerProps {
  src: string;
  alt: string;
  closeLabel: string;
  onClose: () => void;
}

function clampScale(val: number): number {
  return Math.min(4, Math.max(1, val));
}

function getTouchDistance(t1: React.Touch, t2: React.Touch): number {
  const dx = t1.clientX - t2.clientX;
  const dy = t1.clientY - t2.clientY;
  return Math.hypot(dx, dy);
}

const ImageViewer: React.FC<ImageViewerProps> = ({ src, alt, closeLabel, onClose }) => {
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartScaleRef = useRef(1);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const resetZoom = () => {
    setScale(1);
    setPan({ x: 0, y: 0 });
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      pinchStartDistRef.current = getTouchDistance(e.touches[0], e.touches[1]);
      pinchStartScaleRef.current = scale;
      dragStartRef.current = null;
    } else if (e.touches.length === 1 && scale > 1) {
      dragStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        panX: pan.x,
        panY: pan.y,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      e.preventDefault();
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      const ratio = dist / pinchStartDistRef.current;
      const nextScale = clampScale(pinchStartScaleRef.current * ratio);
      setScale(nextScale);
      if (nextScale <= 1.02) {
        setPan({ x: 0, y: 0 });
      }
    } else if (e.touches.length === 1 && dragStartRef.current && scale > 1) {
      const dx = e.touches[0].clientX - dragStartRef.current.x;
      const dy = e.touches[0].clientY - dragStartRef.current.y;
      setPan({
        x: dragStartRef.current.panX + dx,
        y: dragStartRef.current.panY + dy,
      });
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) {
      pinchStartDistRef.current = null;
    }
    if (e.touches.length === 0) {
      dragStartRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.2 : -0.2;
    const next = clampScale(scale + delta);
    setScale(next);
    if (next === 1) setPan({ x: 0, y: 0 });
  };

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt || closeLabel}
      data-testid="image-fullscreen-viewer"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-enter"
      onClick={onClose}
      onWheel={handleWheel}
    >
      {/* Top toolbar with zoom controls + 44x44 X close button */}
      <div
        className="fixed right-4 top-4 z-10 flex items-center gap-2"
        style={{ top: 'calc(env(safe-area-inset-top) + 12px)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => {
            const next = clampScale(scale - 0.5);
            setScale(next);
            if (next === 1) setPan({ x: 0, y: 0 });
          }}
          aria-label="Zoom out"
          className="flex h-[44px] w-[44px] items-center justify-center rounded-full border border-white/25 bg-black/65 text-white backdrop-blur-md hover:bg-black/80"
        >
          <Minus className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => setScale((s) => clampScale(s + 0.5))}
          aria-label="Zoom in"
          className="flex h-[44px] w-[44px] items-center justify-center rounded-full border border-white/25 bg-black/65 text-white backdrop-blur-md hover:bg-black/80"
        >
          <Plus className="h-5 w-5" />
        </button>
        {scale > 1 && (
          <button
            type="button"
            onClick={resetZoom}
            aria-label="Reset zoom"
            className="flex h-[44px] w-[44px] items-center justify-center rounded-full border border-white/25 bg-black/65 text-white backdrop-blur-md hover:bg-black/80"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          data-testid="image-viewer-close"
          className="flex h-[44px] w-[44px] items-center justify-center rounded-full border border-white/25 bg-black/75 text-white backdrop-blur-md hover:bg-black/90"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Zoomable image stage */}
      <div
        className="flex h-full w-full touch-none items-center justify-center p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            onClose();
          }
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onDoubleClick={() => {
          if (scale > 1) {
            resetZoom();
          } else {
            setScale(2);
          }
        }}
      >
        <img
          src={src}
          alt={alt}
          draggable={false}
          onClick={(e) => e.stopPropagation()}
          className="max-h-[90dvh] max-w-[94vw] select-none rounded-[14px] object-contain transition-transform duration-150 ease-out"
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${scale})`,
          }}
        />
      </div>
    </div>
  );

  if (typeof document === 'undefined') return content;
  return createPortal(content, document.body);
};

export default ImageViewer;
