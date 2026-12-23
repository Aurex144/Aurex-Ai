import { useCallback, useRef, useState } from 'react';
import type { HomeworkLevel } from '../../lib/homework';
import { checkImagePromptSafetyLocal } from '../image/puterImage';
import {
  fetchJsonWithBackoff,
  FRIENDLY_QUOTA_MESSAGE,
  RateLimitError,
} from './backoff';
import { buildFallbackAnimateSpec, runAnimateCodeChecks } from './checks';
import {
  canRunWebLearningToday,
  loadAnimateLessons,
  markWebLearningDoneToday,
  recordAnimateLessons,
  selectRelevantLessons,
} from './lessons';
import { renderThreePreviewFrames } from './renderer';
import {
  ANIMATE_MAX_ROUNDS,
  BUILT_IN_MOTION_KNOWLEDGE,
  type AnimateDuration,
  type AnimateFactCheckResult,
  type AnimateQuality,
  type AnimateResultRecord,
  type AnimateReviewResult,
  type AnimateSpec,
} from './types';

export interface AnimateProgressState {
  active: boolean;
  label: string;
}

interface UseAnimateLoopOptions {
  onSuccess: (result: AnimateResultRecord) => void;
  onError: (message: string) => void;
}

export function useAnimateLoop({ onSuccess, onError }: UseAnimateLoopOptions) {
  const [progress, setProgress] = useState<AnimateProgressState>({
    active: false,
    label: '',
  });
  const abortRef = useRef<AbortController | null>(null);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setProgress({ active: false, label: '' });
  }, []);

  /**
   * Optional daily web-learning helper (only runs if the student enabled the
   * toggle in Settings, at most once per day, text-only).
   */
  const maybeRefreshWebLessons = useCallback(async (signal?: AbortSignal) => {
    if (!canRunWebLearningToday()) return;
    try {
      const data = await fetchJsonWithBackoff<{ lessons?: string[] }>(
        '/api/animate/web-lessons',
        {},
        signal,
        { maxRetries: 1, baseDelayMs: 500 },
      );
      if (Array.isArray(data?.lessons) && data.lessons.length > 0) {
        recordAnimateLessons(data.lessons, 'web', 3);
        markWebLearningDoneToday();
      }
    } catch {
      // Optional enhancement: never interrupt the student's animation request.
    }
  }, []);

  const runAnimateRequest = useCallback(
    async (params: {
      chatId: string;
      prompt: string;
      classLevel: HomeworkLevel;
      duration: AnimateDuration;
      quality: AnimateQuality;
    }) => {
      const safety = checkImagePromptSafetyLocal(params.prompt);
      if (!safety.allowed) {
        onError(
          safety.suggestion
            ? `${safety.message} ${safety.suggestion}`
            : safety.message || "I can't animate that topic in AUREX.",
        );
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const { signal } = controller;

      const maxRounds = ANIMATE_MAX_ROUNDS[params.quality];
      let tempFrames: string[] = [];

      try {
        setProgress({ active: true, label: 'Designing your lesson animation…' });

        // Inject top 10 most relevant saved lessons + built-in motion knowledge
        const savedLessons = loadAnimateLessons();
        const relevantLessons = selectRelevantLessons(savedLessons, params.prompt, 10).map(
          (l) => l.text,
        );

        // Optional once-a-day web learning (OFF by default) runs non-blocking while active
        if (canRunWebLearningToday()) {
          void maybeRefreshWebLessons(signal);
        }

        // Step 1: Generate initial scene spec
        let currentSpec: AnimateSpec;
        try {
          const generated = await fetchJsonWithBackoff<{ spec?: AnimateSpec }>(
            '/api/animate/generate',
            {
              prompt: params.prompt,
              classLevel: params.classLevel,
              targetDurationSec: params.duration,
              motionKnowledge: BUILT_IN_MOTION_KNOWLEDGE,
              lessons: relevantLessons,
            },
            signal,
          );
          currentSpec =
            generated.spec && Array.isArray(generated.spec.scenes) && generated.spec.scenes.length > 0
              ? {
                  ...generated.spec,
                  classLevel: params.classLevel,
                  targetDurationSec: params.duration,
                }
              : buildFallbackAnimateSpec(params.prompt, params.classLevel, params.duration);
        } catch (err) {
          if (err instanceof RateLimitError) throw err;
          if (signal.aborted) return;
          currentSpec = buildFallbackAnimateSpec(params.prompt, params.classLevel, params.duration);
        }

        let bestSpec = currentSpec;
        let bestRank = -1;
        let bestLessons: string[] = [];
        let roundsRun = 0;

        for (let round = 1; round <= maxRounds; round++) {
          if (signal.aborted) return;
          roundsRun = round;

          setProgress({
            active: true,
            label:
              maxRounds > 1
                ? `Polishing motion and facts (${round} of ${maxRounds})…`
                : 'Checking motion, layout, and facts…',
          });

          // Step 2: Deterministic code checks
          const issues = runAnimateCodeChecks(currentSpec);

          // Step 3: Render 3 preview frames & request vision rubric score (internal only)
          tempFrames = renderThreePreviewFrames(currentSpec);
          let review: AnimateReviewResult = {
            score: issues.length === 0 ? 8.2 : 6.4,
            scores: {
              composition: 7,
              colourHarmony: 7,
              readability: 7,
              spacing: 7,
              polish: 7,
            },
            fixes: [],
            lessons: [],
          };

          if (tempFrames.length > 0) {
            try {
              const revResp = await fetchJsonWithBackoff<{ review?: AnimateReviewResult }>(
                '/api/animate/review',
                {
                  frames: tempFrames,
                  prompt: params.prompt,
                  classLevel: params.classLevel,
                },
                signal,
              );
              if (revResp?.review) review = revResp.review;
            } catch (err) {
              if (err instanceof RateLimitError) throw err;
              if (signal.aborted) return;
            } finally {
              // Discard AUREX's temporary preview frames immediately after review
              tempFrames.length = 0;
            }
          }

          // Step 4: Fact check against chosen class level
          let factCheck: AnimateFactCheckResult = {
            ok: true,
            flaggedClaims: [],
            revisedNarrations: [],
          };
          try {
            const fcResp = await fetchJsonWithBackoff<{ factCheck?: AnimateFactCheckResult }>(
              '/api/animate/factcheck',
              {
                classLevel: params.classLevel,
                scenes: currentSpec.scenes,
              },
              signal,
            );
            if (fcResp?.factCheck) factCheck = fcResp.factCheck;
          } catch (err) {
            if (err instanceof RateLimitError) throw err;
            if (signal.aborted) return;
          }

          // Apply softened/corrected narrations straight onto currentSpec when supplied
          if (factCheck.revisedNarrations.length > 0) {
            const nextScenes = currentSpec.scenes.map((scene, idx) => {
              const revised = factCheck.revisedNarrations.find((n) => n.sceneIndex === idx);
              return revised?.narration ? { ...scene, narration: revised.narration } : scene;
            });
            currentSpec = { ...currentSpec, scenes: nextScenes };
          }

          // Track the highest-quality version (never exposing scores/critiques to the student)
          const rank =
            review.score - issues.length * 0.6 - factCheck.flaggedClaims.length * 0.5;
          if (rank > bestRank) {
            bestRank = rank;
            bestSpec = currentSpec;
            bestLessons = review.lessons.slice(0, 2);
          }

          const passedQuality =
            review.score >= 8 && issues.length === 0 && factCheck.ok;
          if (passedQuality || round >= maxRounds) {
            break;
          }

          // Step 5: Revise spec using code issues, 3 short vision fixes, and fact flags
          setProgress({
            active: true,
            label: `Refining details (${round + 1} of ${maxRounds})…`,
          });

          try {
            const reviseResp = await fetchJsonWithBackoff<{ spec?: AnimateSpec }>(
              '/api/animate/revise',
              {
                spec: currentSpec,
                issues,
                fixes: review.fixes.slice(0, 3),
                factFlags: factCheck.flaggedClaims,
                motionKnowledge: BUILT_IN_MOTION_KNOWLEDGE,
              },
              signal,
            );
            if (
              reviseResp?.spec &&
              Array.isArray(reviseResp.spec.scenes) &&
              reviseResp.spec.scenes.length > 0
            ) {
              currentSpec = {
                ...reviseResp.spec,
                classLevel: params.classLevel,
                targetDurationSec: params.duration,
              };
            } else {
              break;
            }
          } catch (err) {
            if (err instanceof RateLimitError) throw err;
            if (signal.aborted) return;
            break;
          }
        }

        // Store at most 2 short anonymized lessons after this request (max 30 in localStorage)
        if (bestLessons.length > 0) {
          recordAnimateLessons(bestLessons, 'loop', 2);
        }

        const result: AnimateResultRecord = {
          id: `anim-${Date.now().toString(36)}`,
          chatId: params.chatId,
          prompt: params.prompt,
          classLevel: params.classLevel,
          quality: params.quality,
          spec: bestSpec,
          roundsRun,
          createdAt: Date.now(),
        };

        setProgress({ active: false, label: '' });
        onSuccess(result);
      } catch (err) {
        if (signal.aborted) return;
        setProgress({ active: false, label: '' });
        if (err instanceof RateLimitError) {
          onError(FRIENDLY_QUOTA_MESSAGE);
          return;
        }
        onError(
          err instanceof Error
            ? err.message
            : 'Could not create this animation right now. Please try again.',
        );
      } finally {
        tempFrames.length = 0;
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [maybeRefreshWebLessons, onError, onSuccess],
  );

  return {
    progress,
    runAnimateRequest,
    cancel,
  };
}
