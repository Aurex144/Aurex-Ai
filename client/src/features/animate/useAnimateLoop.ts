import { useCallback, useMemo, useRef, useState } from 'react';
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
import { detectSceneTheme, pickCameraMotion } from './sceneArt';
import {
  ANIMATE_MAX_ROUNDS,
  BUILT_IN_MOTION_KNOWLEDGE,
  type AnimateDuration,
  type AnimateFactCheckResult,
  type AnimateQuality,
  type AnimateResultRecord,
  type AnimateReviewResult,
  type AnimateSceneSpec,
  type AnimateSpec,
} from './types';

export interface AnimateProgressState {
  active: boolean;
  chatId: string;
  label: string;
  percent: number;
}

const VALID_THEMES = new Set<NonNullable<AnimateSceneSpec['sceneTheme']>>([
  'nature',
  'water_cycle',
  'space',
  'science',
  'ocean',
  'city',
  'story',
]);

const VALID_CAMERAS = new Set<NonNullable<AnimateSceneSpec['cameraMotion']>>([
  'push_in',
  'pan_right',
  'pan_left',
  'pull_out',
]);

function ensureIllustratedScenes(spec: AnimateSpec, prompt: string): AnimateSpec {
  const fallbackTheme = detectSceneTheme(undefined, `${prompt} ${spec.title ?? ''}`);
  return {
    ...spec,
    scenes: spec.scenes.map((scene, idx) => {
      const explicitTheme =
        scene.sceneTheme && VALID_THEMES.has(scene.sceneTheme) ? scene.sceneTheme : undefined;
      const sceneHint = `${scene.title ?? ''} ${scene.narration ?? ''}`;
      const inferredFromScene = detectSceneTheme(explicitTheme, sceneHint);
      const sceneTheme =
        explicitTheme ?? (inferredFromScene !== 'story' ? inferredFromScene : fallbackTheme);
      const cameraMotion =
        scene.cameraMotion && VALID_CAMERAS.has(scene.cameraMotion)
          ? scene.cameraMotion
          : pickCameraMotion(scene.cameraMotion, idx);
      return {
        ...scene,
        sceneTheme,
        cameraMotion,
        title: (scene.title || spec.title || prompt).trim().slice(0, 64),
      };
    }),
  };
}

interface UseAnimateLoopOptions {
  onSuccess: (result: AnimateResultRecord) => void;
  onError: (message: string, chatId?: string) => void;
}

export function useAnimateLoop({ onSuccess, onError }: UseAnimateLoopOptions) {
  const [jobsByChat, setJobsByChat] = useState<Record<string, AnimateProgressState>>({});
  const controllersRef = useRef<Map<string, AbortController>>(new Map());
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  onSuccessRef.current = onSuccess;
  onErrorRef.current = onError;

  const setJob = useCallback((chatId: string, state: AnimateProgressState | null) => {
    setJobsByChat((prev) => {
      if (!state) {
        if (!(chatId in prev)) return prev;
        const next = { ...prev };
        delete next[chatId];
        return next;
      }
      return { ...prev, [chatId]: state };
    });
  }, []);

  /**
   * Cancel a specific chat's animation job. If no chatId is provided, cancels all running jobs.
   * Switching chats or sending the app to background NEVER calls this automatically.
   */
  const cancel = useCallback(
    (chatId?: string) => {
      if (chatId) {
        const controller = controllersRef.current.get(chatId);
        if (controller) {
          controller.abort();
          controllersRef.current.delete(chatId);
        }
        setJob(chatId, null);
        return;
      }
      for (const [, controller] of controllersRef.current) {
        controller.abort();
      }
      controllersRef.current.clear();
      setJobsByChat({});
    },
    [setJob],
  );

  const isChatActive = useCallback(
    (chatId: string | null | undefined) => Boolean(chatId && jobsByChat[chatId]?.active),
    [jobsByChat],
  );

  const progress = useMemo<AnimateProgressState>(() => {
    const firstActive = Object.values(jobsByChat).find((j) => j.active);
    return firstActive ?? { active: false, chatId: '', label: '', percent: 0 };
  }, [jobsByChat]);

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
        onErrorRef.current(
          safety.suggestion
            ? `${safety.message} ${safety.suggestion}`
            : safety.message || "I can't animate that topic in AUREX.",
          params.chatId,
        );
        return;
      }

      // Only cancel an existing job on THIS exact chat — never cancel jobs in other chats!
      const prevController = controllersRef.current.get(params.chatId);
      if (prevController) {
        prevController.abort();
      }
      const controller = new AbortController();
      controllersRef.current.set(params.chatId, controller);
      const { signal } = controller;

      const maxRounds = ANIMATE_MAX_ROUNDS[params.quality];
      let tempFrames: string[] = [];

      try {
        setJob(params.chatId, {
          active: true,
          chatId: params.chatId,
          label: 'Designing illustrated 2D scenes…',
          percent: 18,
        });

        // Inject top 10 most relevant saved lessons + built-in motion knowledge
        const savedLessons = loadAnimateLessons();
        const relevantLessons = selectRelevantLessons(savedLessons, params.prompt, 10).map(
          (l) => l.text,
        );

        // Optional once-a-day web learning (OFF by default) runs non-blocking while active
        if (canRunWebLearningToday()) {
          void maybeRefreshWebLessons(signal);
        }

        // Step 1: Generate initial illustrated scene spec
        let currentSpec: AnimateSpec;
        try {
          const generated = await fetchJsonWithBackoff<{ spec?: AnimateSpec }>(
            '/api/animate/generate',
            {
              prompt: params.prompt,
              classLevel: params.classLevel,
              targetDurationSec: params.duration,
              quality: params.quality === 'fast' ? 'fast' : 'max_ultra',
              motionKnowledge: BUILT_IN_MOTION_KNOWLEDGE,
              lessons: relevantLessons,
            },
            signal,
            { maxRetries: 1, baseDelayMs: 600 },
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

        currentSpec = ensureIllustratedScenes(currentSpec, params.prompt);

        let bestSpec = currentSpec;
        let bestRank = -1;
        let bestLessons: string[] = [];
        let roundsRun = 0;

        for (let round = 1; round <= maxRounds; round++) {
          if (signal.aborted) return;
          roundsRun = round;

          const basePct = 40 + Math.round(((round - 1) / Math.max(1, maxRounds)) * 45);
          setJob(params.chatId, {
            active: true,
            chatId: params.chatId,
            label:
              maxRounds > 1
                ? `Polishing motion and facts (${round} of ${maxRounds})…`
                : 'Checking motion, layout, and facts…',
            percent: basePct,
          });

          // Step 2: Deterministic code checks
          const issues = runAnimateCodeChecks(currentSpec);

          // Step 3 & 4: Run vision preview review + factcheck IN PARALLEL to cut latency in half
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
          let factCheck: AnimateFactCheckResult = {
            ok: true,
            flaggedClaims: [],
            revisedNarrations: [],
          };

          const reviewPromise =
            params.quality === 'fast' || tempFrames.length === 0
              ? Promise.resolve(null)
              : fetchJsonWithBackoff<{ review?: AnimateReviewResult }>(
                  '/api/animate/review',
                  {
                    frames: tempFrames,
                    prompt: params.prompt,
                    classLevel: params.classLevel,
                  },
                  signal,
                  { maxRetries: 1, baseDelayMs: 400 },
                ).catch((err) => {
                  if (err instanceof RateLimitError) throw err;
                  return null;
                });

          const factPromise = fetchJsonWithBackoff<{ factCheck?: AnimateFactCheckResult }>(
            '/api/animate/factcheck',
            {
              classLevel: params.classLevel,
              scenes: currentSpec.scenes,
            },
            signal,
            { maxRetries: 1, baseDelayMs: 400 },
          ).catch((err) => {
            if (err instanceof RateLimitError) throw err;
            return null;
          });

          try {
            const [revResp, fcResp] = await Promise.all([reviewPromise, factPromise]);
            if (signal.aborted) return;
            if (revResp?.review) review = revResp.review;
            if (fcResp?.factCheck) factCheck = fcResp.factCheck;
          } finally {
            // Discard temporary preview frames immediately after review
            tempFrames.length = 0;
          }

          if (factCheck.revisedNarrations.length > 0) {
            const nextScenes = currentSpec.scenes.map((scene, idx) => {
              const revised = factCheck.revisedNarrations.find((n) => n.sceneIndex === idx);
              return revised?.narration ? { ...scene, narration: revised.narration } : scene;
            });
            currentSpec = ensureIllustratedScenes({ ...currentSpec, scenes: nextScenes }, params.prompt);
          }

          const rank =
            review.score - issues.length * 0.6 - factCheck.flaggedClaims.length * 0.5;
          if (rank > bestRank) {
            bestRank = rank;
            bestSpec = currentSpec;
            bestLessons = review.lessons.slice(0, 2);
          }

          const passedQuality =
            review.score >= 7.2 && issues.length === 0 && factCheck.ok;
          if (passedQuality || round >= maxRounds) {
            break;
          }

          setJob(params.chatId, {
            active: true,
            chatId: params.chatId,
            label: `Refining details (${round + 1} of ${maxRounds})…`,
            percent: Math.min(92, basePct + 22),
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
              { maxRetries: 1, baseDelayMs: 400 },
            );
            if (
              reviseResp?.spec &&
              Array.isArray(reviseResp.spec.scenes) &&
              reviseResp.spec.scenes.length > 0
            ) {
              currentSpec = ensureIllustratedScenes(
                {
                  ...reviseResp.spec,
                  classLevel: params.classLevel,
                  targetDurationSec: params.duration,
                },
                params.prompt,
              );
            } else {
              break;
            }
          } catch (err) {
            if (err instanceof RateLimitError) throw err;
            if (signal.aborted) return;
            break;
          }
        }

        if (bestLessons.length > 0) {
          recordAnimateLessons(bestLessons, 'loop', 2);
        }

        const result: AnimateResultRecord = {
          id: `anim-${Date.now().toString(36)}`,
          chatId: params.chatId,
          prompt: params.prompt,
          classLevel: params.classLevel,
          quality: params.quality,
          spec: ensureIllustratedScenes(bestSpec, params.prompt),
          roundsRun,
          createdAt: Date.now(),
        };

        setJob(params.chatId, null);
        onSuccessRef.current(result);
      } catch (err) {
        if (signal.aborted) return;
        setJob(params.chatId, null);
        if (err instanceof RateLimitError) {
          onErrorRef.current(FRIENDLY_QUOTA_MESSAGE, params.chatId);
          return;
        }
        onErrorRef.current(
          err instanceof Error
            ? err.message
            : 'Could not create this animation right now. Please try again.',
          params.chatId,
        );
      } finally {
        tempFrames.length = 0;
        if (controllersRef.current.get(params.chatId) === controller) {
          controllersRef.current.delete(params.chatId);
        }
      }
    },
    [maybeRefreshWebLessons, setJob],
  );

  return {
    progress,
    jobsByChat,
    isChatActive,
    runAnimateRequest,
    cancel,
  };
}
