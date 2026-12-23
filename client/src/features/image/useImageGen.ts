import { useCallback, useEffect, useRef, useState } from 'react';
import {
  listRecentImages,
  pruneImagesToLimit,
  putImageRecord,
  type ImageRecord,
} from '../../lib/db';
import {
  generateImage as generateResilientImage,
  IMAGE_CREATING_MESSAGE,
} from '../../lib/mediaProviders';
import type { ActiveImageJobInfo } from './ImageCard';
import {
  DAILY_IMAGE_LIMIT,
  getDailyImageCount,
  IMAGE_GALLERY_LIMIT,
  incrementDailyImageCount,
  isOutOfCreditsError,
} from './puterImage';
import type { ImageAspect, ImageStyle } from './types';

function makeImageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `img-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface ImageGenerateSuccess {
  kind: 'success';
  imageRecord: ImageRecord;
  imagesToday: number;
}

export interface ImageGenerateRefused {
  kind: 'refused';
  message: string;
  suggestion?: string;
}

export interface ImageGenerateLimitReached {
  kind: 'limit_reached';
  imagesToday: number;
}

export interface ImageGenerateOutOfCredits {
  kind: 'out_of_credits';
}

export interface ImageGenerateAuthCancelled {
  kind: 'auth_cancelled';
}

export interface ImageGenerateError {
  kind: 'error';
  message: string;
  timedOut?: boolean;
  retryable?: boolean;
}

export interface ImageGenerateAborted {
  kind: 'aborted';
}

export type ImageGenerateResult =
  | ImageGenerateSuccess
  | ImageGenerateRefused
  | ImageGenerateLimitReached
  | ImageGenerateOutOfCredits
  | ImageGenerateAuthCancelled
  | ImageGenerateError
  | ImageGenerateAborted;

export function useImageGen() {
  const [activeJob, setActiveJob] = useState<ActiveImageJobInfo | null>(null);
  const [imagesToday, setImagesToday] = useState<number>(0);
  const [recentImages, setRecentImages] = useState<ImageRecord[]>([]);
  const cancelledJobIdRef = useRef<string | null>(null);

  const refreshRecentImages = useCallback(async () => {
    try {
      const items = await listRecentImages(IMAGE_GALLERY_LIMIT);
      setRecentImages(items);
    } catch {
      // ignore IndexedDB read errors
    }
  }, []);

  const refreshDailyCount = useCallback(async () => {
    try {
      const count = await getDailyImageCount();
      setImagesToday(count);
    } catch {
      // ignore transient storage errors
    }
  }, []);

  useEffect(() => {
    void refreshRecentImages();
    void refreshDailyCount();
  }, [refreshDailyCount, refreshRecentImages]);

  const stopImageGen = useCallback(() => {
    setActiveJob((prev) => {
      if (prev) cancelledJobIdRef.current = prev.messageId;
      return null;
    });
  }, []);

  const generateImage = useCallback(
    async (params: {
      chatId: string;
      messageId: string;
      prompt: string;
      aspect: ImageAspect;
      style: ImageStyle;
    }): Promise<ImageGenerateResult> => {
      cancelledJobIdRef.current = null;
      setActiveJob({
        messageId: params.messageId,
        aspect: params.aspect,
        prompt: params.prompt,
        statusMessage: IMAGE_CREATING_MESSAGE,
      });

      try {
        const currentCount = await getDailyImageCount();
        setImagesToday(currentCount);
        if (currentCount >= DAILY_IMAGE_LIMIT) {
          return { kind: 'limit_reached', imagesToday: currentCount };
        }

        const result = await generateResilientImage(params.prompt, {
          aspect: params.aspect,
          style: params.style,
          isAborted: () => cancelledJobIdRef.current === params.messageId,
          onStatus: (statusMessage) => {
            setActiveJob((prev) =>
              prev && prev.messageId === params.messageId ? { ...prev, statusMessage } : prev,
            );
          },
        });

        if (result.kind === 'aborted' || cancelledJobIdRef.current === params.messageId) {
          return { kind: 'aborted' };
        }

        if (result.kind === 'refused') {
          return {
            kind: 'refused',
            message: result.message,
            suggestion: result.suggestion,
          };
        }

        if (result.kind === 'error') {
          if (isOutOfCreditsError(result.message)) {
            return { kind: 'out_of_credits' };
          }
          return {
            kind: 'error',
            message: result.message,
            timedOut: result.timedOut,
            retryable: result.retryable,
          };
        }

        const record: ImageRecord = {
          id: makeImageId(),
          chatId: params.chatId,
          messageId: params.messageId,
          prompt: params.prompt,
          fullPrompt: result.fullPrompt,
          aspect: params.aspect,
          style: params.style,
          provider: result.provider,
          mime: result.mime,
          blob: result.blob,
          createdAt: Date.now(),
        };

        await putImageRecord(record);
        await pruneImagesToLimit(IMAGE_GALLERY_LIMIT);
        const updatedCount = await incrementDailyImageCount();
        setImagesToday(updatedCount);
        void refreshRecentImages();

        return {
          kind: 'success',
          imageRecord: record,
          imagesToday: updatedCount,
        };
      } catch (err) {
        if (cancelledJobIdRef.current === params.messageId) {
          return { kind: 'aborted' };
        }
        if (isOutOfCreditsError(err)) {
          return { kind: 'out_of_credits' };
        }
        return {
          kind: 'error',
          message:
            err instanceof Error && err.message
              ? err.message
              : 'Could not create the image right now. Please try again.',
        };
      } finally {
        setActiveJob((prev) => (prev?.messageId === params.messageId ? null : prev));
      }
    },
    [refreshRecentImages],
  );

  return {
    isGeneratingImage: Boolean(activeJob),
    activeImageJob: activeJob,
    imagesToday,
    recentImages,
    refreshDailyCount,
    refreshRecentImages,
    generateImage,
    stopImageGen,
  };
}
