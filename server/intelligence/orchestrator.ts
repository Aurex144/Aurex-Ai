import crypto from 'node:crypto';
import type { ConnectorCredentials, ConnectorId } from '../../client/src/lib/connectors.ts';
import type { NewsRegion } from '../../config/news.ts';
import {
  streamChatReply,
  type GroundedSource,
  type IntelligenceContextInput,
  type LiveMode,
} from '../lib/gemini.ts';
import type { ChatAttachmentInput, ChatMessageInput, SupportedLang } from '../lib/limits.ts';
import {
  extractRelevantDocumentPassages,
  getUserKnowledgeGraph,
  optimizeConversationContext,
} from './contextManager.ts';
import { tryLocalExecution } from './localEngine.ts';
import { clampReasoningLevel, getModelProfile } from './modelRegistry.ts';
import { getModePolicy, normalizeIntelligenceMode } from './modes.ts';
import {
  classifyUpstreamError,
  DiagnosticsStore,
  diagnosticsStore,
  ModelHealthMonitor,
  modelHealthMonitor,
  ResponseCache,
  responseCache,
  waitBackoff,
} from './performance.ts';
import { executeMultiSourceResearch } from './research.ts';
import { routeRequest } from './router.ts';
import { redactSecrets } from './security.ts';
import type {
  ErrorCategory,
  IntelligenceMode,
  ProviderId,
  ResearchResult,
  RoutingDecision,
  TaskCategory,
  TaskComplexity,
  VerificationReport,
} from './types.ts';
import { verifyResponse } from './verifier.ts';

export interface OrchestrationMeta {
  requestId: string;
  requestedMode: IntelligenceMode;
  category: TaskCategory;
  complexity: TaskComplexity;
  requestedModelId: string;
  actualProvider: ProviderId;
  actualModelId: string;
  reasoningEffort: RoutingDecision['reasoningEffort'];
  routingRationale: string;
  localProcessingUsed: boolean;
  cacheHit: boolean;
  deduplicated: boolean;
  searchExecuted: boolean;
  searchSourceCount: number;
  researchQueryCount?: number;
  researchConflictCount?: number;
  researchSourcesQueried?: string[];
  subtaskIds?: string[];
  toolsExecuted: string[];
  fallbackOccurred: boolean;
  fallbackReason?: string;
  silentDowngradePrevented: boolean;
  retryCount: number;
  firstTokenLatencyMs: number | null;
  totalLatencyMs: number;
  verification: {
    executed: boolean;
    intensity: VerificationReport['intensity'];
    passed: boolean;
    checksRun: string[];
    issueCount: number;
    uncertaintyNote?: string;
  };
  errorCategory?: ErrorCategory;
}

export interface StreamExecutorParams {
  modelId: string;
  reasoningLevel?: 'minimal' | 'low' | 'medium' | 'high';
  maxOutputTokens: number;
  maxToolRounds: number;
  extraSystemContext?: string;
  disableAutoNews?: boolean;
  messages: ChatMessageInput[];
  attachments: ChatAttachmentInput[];
  lang: SupportedLang;
  newsRegion?: NewsRegion;
  liveMode?: LiveMode;
  mode?: 'chat' | 'homework' | 'classwork';
  homeworkLevel?: string;
  homeworkStyle?: string;
  homeworkSubject?: string;
  enabledConnectors?: ConnectorId[];
  connectorCreds?: Partial<Record<ConnectorId, ConnectorCredentials>>;
  enabledSkills?: string[];
  intelligence?: IntelligenceContextInput;
  signal: AbortSignal;
  onDelta: (text: string) => void;
  onFirstToken: () => void;
  onToolUse?: (label: string) => void;
  onSources?: (sources: GroundedSource[]) => void;
}

export type StreamExecutor = (params: StreamExecutorParams) => Promise<void>;

export interface OrchestrateChatParams {
  userKey: string;
  intelligenceMode?: unknown;
  messages: ChatMessageInput[];
  attachments?: ChatAttachmentInput[];
  lang: SupportedLang;
  newsRegion?: NewsRegion;
  liveMode?: LiveMode;
  mode?: 'chat' | 'homework' | 'classwork';
  homeworkLevel?: string;
  homeworkStyle?: string;
  homeworkSubject?: string;
  enabledConnectors?: ConnectorId[];
  connectorCreds?: Partial<Record<ConnectorId, ConnectorCredentials>>;
  enabledSkills?: string[];
  intelligence?: IntelligenceContextInput;
  signal: AbortSignal;
  onDelta: (text: string) => void;
  onToolUse?: (label: string) => void;
  onSources?: (sources: GroundedSource[]) => void;
  onMeta?: (meta: OrchestrationMeta) => void;
  // Injectable dependencies for deterministic testing & benchmarking
  streamExecutor?: StreamExecutor;
  fetchFn?: typeof fetch;
  cache?: ResponseCache;
  healthMonitor?: ModelHealthMonitor;
  diagnostics?: DiagnosticsStore;
  retryBackoffFn?: (attempt: number, signal?: AbortSignal) => Promise<void>;
}

const DEFAULT_CACHE_TTL_MS = 10 * 60 * 1000;

function defaultStreamExecutor(params: StreamExecutorParams): Promise<void> {
  return streamChatReply({
    messages: params.messages,
    attachments: params.attachments,
    lang: params.lang,
    newsRegion: params.newsRegion,
    liveMode: params.liveMode,
    mode: params.mode,
    homeworkLevel: params.homeworkLevel,
    homeworkStyle: params.homeworkStyle,
    homeworkSubject: params.homeworkSubject,
    enabledConnectors: params.enabledConnectors,
    connectorCreds: params.connectorCreds,
    enabledSkills: params.enabledSkills,
    intelligence: params.intelligence,
    signal: params.signal,
    onDelta: params.onDelta,
    onToolUse: params.onToolUse,
    onSources: params.onSources,
    modelOverride: params.modelId,
    thinkingLevelOverride: params.reasoningLevel,
    maxOutputTokensOverride: params.maxOutputTokens,
    maxToolRoundsOverride: params.maxToolRounds,
    extraSystemContext: params.extraSystemContext,
    disableAutoNews: params.disableAutoNews,
    onFirstToken: params.onFirstToken,
  });
}

function buildContextSignature(params: {
  messages: ChatMessageInput[];
  lang: SupportedLang;
  appMode?: string;
  enabledConnectors?: ConnectorId[];
  enabledSkills?: string[];
}): string {
  const prevHistory = params.messages
    .slice(0, -1)
    .map((m) => `${m.role}:${m.content}`)
    .join('\n');
  const raw = [
    params.lang,
    params.appMode ?? 'chat',
    (params.enabledConnectors ?? []).slice().sort().join(','),
    (params.enabledSkills ?? []).slice().sort().join(','),
    prevHistory,
  ].join('|');
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);
}

function mergeSources(existing: GroundedSource[], incoming: GroundedSource[]): GroundedSource[] {
  const seen = new Set(existing.map((s) => s.url.replace(/#.*$/, '')));
  const out = [...existing];
  for (const s of incoming) {
    const key = s.url.replace(/#.*$/, '');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

/**
 * Master Intelligence Engine Orchestrator.
 * Coordinates local-first execution, caching/dedup, adaptive model routing,
 * parallel context + multi-source research, bounded retry + intelligent failover,
 * independent verification, and non-PII diagnostics.
 */
export async function orchestrateChatTurn(
  params: OrchestrateChatParams,
): Promise<{ meta: OrchestrationMeta; text: string; sources: GroundedSource[] }> {
  const startedAt = performance.now();
  const requestId = crypto.randomUUID();
  const requestedMode = normalizeIntelligenceMode(params.intelligenceMode);
  const policy = getModePolicy(requestedMode);
  const attachments = params.attachments ?? [];
  const isHomework = params.mode === 'homework';
  const isLiveVisual = Boolean(params.liveMode);
  const isVoiceCall = Boolean(params.intelligence?.voiceCall);
  const lastUserText = [...params.messages].reverse().find((m) => m.role === 'user')?.content ?? '';

  const cache = params.cache ?? responseCache;
  const healthMonitor = params.healthMonitor ?? modelHealthMonitor;
  const diagnostics = params.diagnostics ?? diagnosticsStore;
  const executor = params.streamExecutor ?? defaultStreamExecutor;
  const backoffFn = params.retryBackoffFn ?? waitBackoff;

  const toolsExecuted: string[] = [];
  let firstTokenLatencyMs: number | null = null;

  // 1. Local-first deterministic execution (0 Gemini API calls)
  // Skipped for homework mode (preserves guided pedagogy) and live visual/attachment turns
  const allowLocalAttempt =
    policy.allowLocalFirst && attachments.length === 0 && !isHomework && !isLiveVisual;
  const localResult = allowLocalAttempt ? tryLocalExecution(lastUserText) : { handled: false, durationMs: 0 };

  if (localResult.handled && localResult.answer) {
    const routing = routeRequest({
      mode: requestedMode,
      messages: params.messages,
      attachments,
      appMode: params.mode,
      hasLocalHit: true,
    });

    firstTokenLatencyMs = Math.round(performance.now() - startedAt);
    params.onDelta(localResult.answer);

    const verification = verifyResponse({
      answer: localResult.answer,
      userText: lastUserText,
      intensity: policy.verificationIntensity,
      searchExecuted: false,
      allowedSourceUrls: [],
    });

    const totalLatencyMs = Math.round(performance.now() - startedAt);
    const meta: OrchestrationMeta = {
      requestId,
      requestedMode,
      category: routing.category,
      complexity: routing.complexity,
      requestedModelId: 'local-deterministic-v1',
      actualProvider: 'local',
      actualModelId: 'local-deterministic-v1',
      reasoningEffort: 'none',
      routingRationale: routing.rationale,
      localProcessingUsed: true,
      cacheHit: false,
      deduplicated: false,
      searchExecuted: false,
      searchSourceCount: 0,
      toolsExecuted: ['local-deterministic-v1'],
      fallbackOccurred: false,
      silentDowngradePrevented: false,
      retryCount: 0,
      firstTokenLatencyMs,
      totalLatencyMs,
      verification: {
        executed: verification.executed,
        intensity: verification.intensity,
        passed: verification.passed,
        checksRun: verification.checksRun,
        issueCount: verification.issues.length,
        uncertaintyNote: verification.uncertaintyNote,
      },
    };

    diagnostics.record({
      requestId,
      timestamp: Date.now(),
      mode: requestedMode,
      category: routing.category,
      complexity: routing.complexity,
      requestedModelId: meta.requestedModelId,
      actualProvider: meta.actualProvider,
      actualModelId: meta.actualModelId,
      routingRationale: meta.routingRationale,
      localProcessingUsed: true,
      cacheHit: false,
      deduplicated: false,
      searchExecuted: false,
      searchSourceCount: 0,
      toolsExecuted: meta.toolsExecuted,
      verificationExecuted: verification.executed,
      verificationPassed: verification.passed,
      verificationIssueCount: verification.issues.length,
      fallbackOccurred: false,
      retryCount: 0,
      firstTokenLatencyMs,
      totalLatencyMs,
    });

    params.onMeta?.(meta);
    return { meta, text: localResult.answer, sources: [] };
  }

  // 2. Adaptive routing & capability filtering
  const routing = routeRequest({
    mode: requestedMode,
    messages: params.messages,
    attachments,
    appMode: params.mode,
    hasLocalHit: false,
    isModelHealthy: (modelId) => healthMonitor.isHealthy('gemini', modelId),
  });

  // Update per-user in-memory knowledge graph (bounded, non-logged)
  const userGraph = getUserKnowledgeGraph(params.userKey);
  if (!isHomework && lastUserText.trim()) {
    userGraph.ingestTurn(lastUserText);
  }

  // 3. Cache check (never cache time-sensitive, live, voice, homework, or attachment turns)
  const isCacheEligible =
    policy.allowCache &&
    !routing.requiresWebSearch &&
    attachments.length === 0 &&
    !isHomework &&
    !isLiveVisual &&
    !isVoiceCall;

  const cacheKey = isCacheEligible
    ? cache.buildKey({
        userKey: params.userKey,
        mode: requestedMode,
        modelId: routing.selectedModelId,
        prompt: lastUserText,
        contextSignature: buildContextSignature({
          messages: params.messages,
          lang: params.lang,
          appMode: params.mode,
          enabledConnectors: params.enabledConnectors,
          enabledSkills: params.enabledSkills,
        }),
      })
    : null;

  if (cacheKey) {
    const cached = cache.get(cacheKey);
    if (cached) {
      firstTokenLatencyMs = Math.round(performance.now() - startedAt);
      params.onDelta(cached.text);

      const verification = verifyResponse({
        answer: cached.text,
        userText: lastUserText,
        intensity: policy.verificationIntensity,
        searchExecuted: false,
        allowedSourceUrls: [],
      });

      const totalLatencyMs = Math.round(performance.now() - startedAt);
      const meta: OrchestrationMeta = {
        requestId,
        requestedMode,
        category: routing.category,
        complexity: routing.complexity,
        requestedModelId: routing.selectedModelId,
        actualProvider: cached.providerId,
        actualModelId: cached.modelId,
        reasoningEffort: routing.reasoningEffort,
        routingRationale: `${routing.rationale} Served from isolated response cache.`,
        localProcessingUsed: false,
        cacheHit: true,
        deduplicated: false,
        searchExecuted: false,
        searchSourceCount: 0,
        toolsExecuted: ['response_cache'],
        fallbackOccurred: false,
        silentDowngradePrevented: false,
        retryCount: 0,
        firstTokenLatencyMs,
        totalLatencyMs,
        verification: {
          executed: verification.executed,
          intensity: verification.intensity,
          passed: verification.passed,
          checksRun: verification.checksRun,
          issueCount: verification.issues.length,
          uncertaintyNote: verification.uncertaintyNote,
        },
      };

      diagnostics.record({
        requestId,
        timestamp: Date.now(),
        mode: requestedMode,
        category: routing.category,
        complexity: routing.complexity,
        requestedModelId: meta.requestedModelId,
        actualProvider: meta.actualProvider,
        actualModelId: meta.actualModelId,
        routingRationale: meta.routingRationale,
        localProcessingUsed: false,
        cacheHit: true,
        deduplicated: false,
        searchExecuted: false,
        searchSourceCount: 0,
        toolsExecuted: meta.toolsExecuted,
        verificationExecuted: verification.executed,
        verificationPassed: verification.passed,
        verificationIssueCount: verification.issues.length,
        fallbackOccurred: false,
        retryCount: 0,
        firstTokenLatencyMs,
        totalLatencyMs,
      });

      params.onMeta?.(meta);
      return { meta, text: cached.text, sources: [] };
    }
  }

  // Deduplicate identical in-flight requests for the same user/prompt/mode
  let deduplicated = false;
  if (cacheKey) {
    const existingInFlight = cache.getInFlight(cacheKey);
    if (existingInFlight) {
      deduplicated = true;
      const text = await existingInFlight;
      firstTokenLatencyMs = Math.round(performance.now() - startedAt);
      if (text) params.onDelta(text);
      const verification = verifyResponse({
        answer: text,
        userText: lastUserText,
        intensity: policy.verificationIntensity,
        searchExecuted: false,
        allowedSourceUrls: [],
      });
      const totalLatencyMs = Math.round(performance.now() - startedAt);
      const meta: OrchestrationMeta = {
        requestId,
        requestedMode,
        category: routing.category,
        complexity: routing.complexity,
        requestedModelId: routing.selectedModelId,
        actualProvider: routing.selectedProvider,
        actualModelId: routing.selectedModelId,
        reasoningEffort: routing.reasoningEffort,
        routingRationale: `${routing.rationale} Deduplicated onto identical in-flight request.`,
        localProcessingUsed: false,
        cacheHit: false,
        deduplicated: true,
        searchExecuted: false,
        searchSourceCount: 0,
        toolsExecuted: ['in_flight_dedup'],
        fallbackOccurred: false,
        silentDowngradePrevented: false,
        retryCount: 0,
        firstTokenLatencyMs,
        totalLatencyMs,
        verification: {
          executed: verification.executed,
          intensity: verification.intensity,
          passed: verification.passed,
          checksRun: verification.checksRun,
          issueCount: verification.issues.length,
          uncertaintyNote: verification.uncertaintyNote,
        },
      };
      diagnostics.record({
        requestId,
        timestamp: Date.now(),
        mode: requestedMode,
        category: routing.category,
        complexity: routing.complexity,
        requestedModelId: meta.requestedModelId,
        actualProvider: meta.actualProvider,
        actualModelId: meta.actualModelId,
        routingRationale: meta.routingRationale,
        localProcessingUsed: false,
        cacheHit: false,
        deduplicated: true,
        searchExecuted: false,
        searchSourceCount: 0,
        toolsExecuted: meta.toolsExecuted,
        verificationExecuted: verification.executed,
        verificationPassed: verification.passed,
        verificationIssueCount: verification.issues.length,
        fallbackOccurred: false,
        retryCount: 0,
        firstTokenLatencyMs,
        totalLatencyMs,
      });
      params.onMeta?.(meta);
      return { meta, text, sources: [] };
    }
  }

  let resolveInFlight: ((text: string) => void) | undefined;
  let rejectInFlight: ((err: unknown) => void) | undefined;
  if (cacheKey) {
    const promise = new Promise<string>((resolve, reject) => {
      resolveInFlight = resolve;
      rejectInFlight = reject;
    });
    // Prevent unhandled rejection warning if no duplicate waiter attaches
    promise.catch(() => {});
    cache.trackInFlight(cacheKey, promise);
  }

  try {
    // 4. Parallel independent execution: context preparation + multi-source research
    const researchQuery = routing.rewrittenQuery ?? lastUserText;
    const shouldRunResearch =
      routing.requiresWebSearch && !isHomework && !isLiveVisual && !isVoiceCall;

    if (shouldRunResearch) {
      params.onToolUse?.('Multi-Source Research');
      toolsExecuted.push('multi_source_research');
    }

    const contextTask = Promise.resolve().then(() => {
      const docResult = extractRelevantDocumentPassages(lastUserText, attachments);
      const optimized = optimizeConversationContext({
        messages: params.messages,
        budget: routing.tokenBudget,
        maxMessages: policy.maxHistoryMessages,
      });
      const graphSummary = isHomework ? undefined : userGraph.getRelatedSummary(lastUserText);
      return { docResult, optimized, graphSummary };
    });

    const researchTask: Promise<ResearchResult> = shouldRunResearch
      ? executeMultiSourceResearch({
          query: researchQuery,
          region: params.newsRegion ?? 'nepal',
          lang: params.lang,
          isNewsQuery: routing.category === 'news',
          isDocumentationQuery: routing.category === 'documentation',
          policy,
          signal: params.signal,
          fetchFn: params.fetchFn,
        })
      : Promise.resolve({
          executed: false,
          queries: [],
          items: [],
          conflicts: [],
          citations: [],
          errors: [],
          durationMs: 0,
          contextBlock: '',
        });

    const [contextData, researchResult] = await Promise.all([contextTask, researchTask]);

    if (params.signal.aborted) {
      const abortErr = new Error('Request aborted');
      abortErr.name = 'AbortError';
      throw abortErr;
    }

    if (requestedMode === 'ultra' && researchResult.executed && !toolsExecuted.includes('cross_check_conflicts')) {
      toolsExecuted.push('cross_check_conflicts');
    }

    const extraContextParts: string[] = [];
    if (requestedMode === 'max') {
      extraContextParts.push(
        'PROCESSING POLICY (MAX): Apply thorough, structured reasoning. Break complex questions into clear logical steps, verify intermediate math and code edge cases before answering, flag contradictory claims when present, and cite only retrieved URLs when live sources are provided.',
      );
    } else if (requestedMode === 'ultra') {
      extraContextParts.push(
        'PROCESSING POLICY (ULTRA): Perform deep multi-step decomposition addressing assumptions, edge cases, and failure modes. Cross-check retrieved evidence across independent sources, explicitly highlight conflicting dates/versions/numbers, double-check every calculation and code block line by line, cite exact retrieved source URLs/domains when research ran, and report uncertainty explicitly for anything unverified.',
      );
    }
    if (researchResult.executed && researchResult.contextBlock) {
      extraContextParts.push(researchResult.contextBlock);
    }
    if (contextData.docResult.summaryNotes.length > 0) {
      extraContextParts.push(`Document indexing note: ${contextData.docResult.summaryNotes.join(' ')}`);
    }
    if (contextData.optimized.compressedNote) {
      extraContextParts.push(contextData.optimized.compressedNote);
    }
    if (contextData.graphSummary) {
      extraContextParts.push(contextData.graphSummary);
    }
    const extraSystemContext =
      extraContextParts.length > 0 ? extraContextParts.join('\n\n') : undefined;

    // 5. Intelligent Model Failover + Adaptive Retry Controller
    const attemptChain: Array<{ providerId: ProviderId; modelId: string }> = [
      { providerId: routing.selectedProvider, modelId: routing.selectedModelId },
      ...routing.fallbackChain,
    ];

    let fullText = '';
    let collectedSources: GroundedSource[] = researchResult.citations.map((c) => ({
      url: c.url,
      title: c.title,
      sourceName: c.sourceName,
      ageLabel: c.ageLabel,
      publishedAt: c.publishedAt,
    }));

    let actualProvider: ProviderId = routing.selectedProvider;
    let actualModelId: string = routing.selectedModelId;
    let actualReasoningEffort: RoutingDecision['reasoningEffort'] = routing.reasoningEffort;
    let fallbackOccurred = false;
    let fallbackReason: string | undefined;
    const failedChainNotes: string[] = [];
    let retryCount = 0;
    let lastError: unknown;
    let lastErrorCategory: ErrorCategory | undefined;
    let succeeded = false;

    for (let i = 0; i < attemptChain.length; i++) {
      if (params.signal.aborted) {
        const abortErr = new Error('Request aborted');
        abortErr.name = 'AbortError';
        throw abortErr;
      }

      const candidate = attemptChain[i];
      const profile = getModelProfile(candidate.modelId);
      const clampedReasoning = profile
        ? clampReasoningLevel(profile, policy.reasoningEffort)
        : undefined;
      const modelThinkingLevel =
        clampedReasoning && clampedReasoning !== 'none' ? clampedReasoning : undefined;

      const maxAttemptsForModel = 1 + policy.maxRetries;

      for (let attempt = 0; attempt < maxAttemptsForModel; attempt++) {
        let emittedForAttempt = false;
        let attemptText = '';
        let attemptFirstTokenMs: number | null = null;
        const attemptStart = performance.now();

        try {
          await executor({
            modelId: candidate.modelId,
            reasoningLevel: modelThinkingLevel,
            maxOutputTokens: routing.tokenBudget.maxOutputTokens,
            maxToolRounds: policy.maxToolRounds,
            extraSystemContext,
            disableAutoNews: researchResult.executed,
            messages: contextData.optimized.messages,
            attachments: contextData.docResult.processedAttachments,
            lang: params.lang,
            newsRegion: params.newsRegion,
            liveMode: params.liveMode,
            mode: params.mode,
            homeworkLevel: params.homeworkLevel,
            homeworkStyle: params.homeworkStyle,
            homeworkSubject: params.homeworkSubject,
            enabledConnectors: params.enabledConnectors,
            connectorCreds: params.connectorCreds,
            enabledSkills: params.enabledSkills,
            intelligence: params.intelligence,
            signal: params.signal,
            onFirstToken: () => {
              if (attemptFirstTokenMs === null) {
                attemptFirstTokenMs = Math.round(performance.now() - startedAt);
                if (firstTokenLatencyMs === null) firstTokenLatencyMs = attemptFirstTokenMs;
              }
            },
            onDelta: (delta) => {
              if (!delta) return;
              if (attemptFirstTokenMs === null) {
                attemptFirstTokenMs = Math.round(performance.now() - startedAt);
                if (firstTokenLatencyMs === null) firstTokenLatencyMs = attemptFirstTokenMs;
              }
              emittedForAttempt = true;
              attemptText += delta;
              params.onDelta(delta);
            },
            onToolUse: (label) => {
              if (!toolsExecuted.includes(label)) toolsExecuted.push(label);
              params.onToolUse?.(label);
            },
            onSources: (sources) => {
              collectedSources = mergeSources(collectedSources, sources);
            },
          });

          fullText = attemptText;
          actualProvider = candidate.providerId;
          actualModelId = candidate.modelId;
          actualReasoningEffort = clampedReasoning ?? 'none';
          succeeded = true;

          healthMonitor.recordSuccess(
            candidate.providerId,
            candidate.modelId,
            Math.round(performance.now() - attemptStart),
            attemptFirstTokenMs,
          );
          break;
        } catch (err) {
          lastError = err;
          const classified = classifyUpstreamError(err);
          lastErrorCategory = classified.category;

          const rawErrMsg = err instanceof Error ? err.message : String(err ?? '');
          const isPaidTierBlock =
            Boolean(profile?.requiresPaidKey) || /limit:\s*0|upgrade your tier|requires.*paid/i.test(rawErrMsg);
          healthMonitor.recordFailure(
            candidate.providerId,
            candidate.modelId,
            classified.category,
            Date.now(),
            isPaidTierBlock,
          );

          // Never retry/splice if user aborted or partial tokens were already streamed to client
          if (classified.category === 'aborted' || params.signal.aborted || emittedForAttempt) {
            throw err;
          }

          if (classified.retryable && attempt + 1 < maxAttemptsForModel) {
            retryCount++;
            await backoffFn(attempt, params.signal);
            continue;
          }

          // Non-retryable (e.g. quota exhausted, auth failure, invalid model) or retries exhausted -> failover
          if (classified.shouldFailover && i + 1 < attemptChain.length) {
            fallbackOccurred = true;
            failedChainNotes.push(`${candidate.modelId} unavailable (${classified.category})`);
            fallbackReason = redactSecrets(
              `${failedChainNotes.join(', ')}; switched to ${attemptChain[i + 1].modelId}.`,
            );
            break;
          }

          throw err;
        }
      }

      if (succeeded) break;
    }

    if (!succeeded) {
      throw lastError ?? new Error('All compatible models failed to complete the request.');
    }

    const preferredOrderForTurn =
      routing.requiredCapabilities.imageInput || routing.requiredCapabilities.videoInput
        ? policy.preferredMultimodalModels
        : routing.requiredCapabilities.reasoning
          ? policy.preferredReasoningModels
          : policy.preferredTextModels;
    const snapshots = healthMonitor.getSnapshots();
    const failedModelIds = new Set(failedChainNotes.map((n) => n.split(' ')[0]));
    const skippedCooldownNotes: Array<{ modelId: string; category?: ErrorCategory }> = [];
    if (!policy.allowSilentDowngrade) {
      const actualIdx = preferredOrderForTurn.indexOf(actualModelId);
      const upperBound = actualIdx === -1 ? preferredOrderForTurn.length : actualIdx;
      for (let idx = 0; idx < upperBound; idx++) {
        const prefId = preferredOrderForTurn[idx];
        if (prefId === actualModelId || prefId === routing.selectedModelId || failedModelIds.has(prefId)) continue;
        if (!healthMonitor.isHealthy('gemini', prefId)) {
          const snap = snapshots.find((s) => s.providerId === 'gemini' && s.modelId === prefId);
          skippedCooldownNotes.push({ modelId: prefId, category: snap?.lastErrorCategory });
        }
      }
    }

    let effectiveRequestedModelId = routing.selectedModelId;
    if (skippedCooldownNotes.length > 0) {
      const rank = (id: string) => {
        const i = preferredOrderForTurn.indexOf(id);
        return i === -1 ? Number.MAX_SAFE_INTEGER : i;
      };
      const firstSkipped = skippedCooldownNotes[0].modelId;
      effectiveRequestedModelId =
        actualModelId !== routing.selectedModelId && rank(routing.selectedModelId) < rank(firstSkipped)
          ? routing.selectedModelId
          : firstSkipped;
      fallbackOccurred = true;
      if (!lastErrorCategory && skippedCooldownNotes[0].category) {
        lastErrorCategory = skippedCooldownNotes[0].category;
      }
      const cooldownParts = skippedCooldownNotes.map(
        (n) => `${n.modelId} unavailable (${n.category ?? 'circuit_open'} cooldown)`,
      );
      const combinedNotes = [...failedChainNotes, ...cooldownParts].sort((a, b) => {
        const aId = a.split(' ')[0];
        const bId = b.split(' ')[0];
        return rank(aId) - rank(bId);
      });
      fallbackReason = redactSecrets(
        `${combinedNotes.join(', ')}; routed directly to ${actualModelId}.`,
      );
    } else if (actualModelId !== routing.selectedModelId && !fallbackOccurred) {
      fallbackOccurred = true;
      fallbackReason = `Fallback from ${routing.selectedModelId} to ${actualModelId}.`;
    }

    if (collectedSources.length > 0 && !params.signal.aborted) {
      params.onSources?.(collectedSources);
    }

    // 6. Independent verification scaled by mode policy
    const verification = verifyResponse({
      answer: fullText,
      userText: lastUserText,
      intensity: policy.verificationIntensity,
      searchExecuted: researchResult.executed,
      allowedSourceUrls: collectedSources.map((s) => s.url),
      researchConflictCount: researchResult.conflicts.length,
    });

    // Save cacheable non-fallback responses
    if (cacheKey && !fallbackOccurred && fullText.trim().length > 0 && verification.passed) {
      cache.set(
        cacheKey,
        {
          text: fullText,
          modelId: actualModelId,
          providerId: actualProvider,
          ttlMs: DEFAULT_CACHE_TTL_MS,
        },
      );
    }

    const totalLatencyMs = Math.round(performance.now() - startedAt);
    const meta: OrchestrationMeta = {
      requestId,
      requestedMode,
      category: routing.category,
      complexity: routing.complexity,
      requestedModelId: effectiveRequestedModelId,
      actualProvider,
      actualModelId,
      reasoningEffort: actualReasoningEffort,
      routingRationale: routing.rationale,
      localProcessingUsed: false,
      cacheHit: false,
      deduplicated,
      searchExecuted: researchResult.executed,
      searchSourceCount: researchResult.items.length,
      researchQueryCount: researchResult.queries.length,
      researchConflictCount: researchResult.conflicts.length,
      researchSourcesQueried: researchResult.sourcesQueried ?? [],
      subtaskIds: routing.subtasks.map((s) => s.id),
      toolsExecuted,
      fallbackOccurred,
      fallbackReason,
      silentDowngradePrevented: fallbackOccurred && !policy.allowSilentDowngrade,
      retryCount,
      firstTokenLatencyMs,
      totalLatencyMs,
      verification: {
        executed: verification.executed,
        intensity: verification.intensity,
        passed: verification.passed,
        checksRun: verification.checksRun,
        issueCount: verification.issues.length,
        uncertaintyNote: verification.uncertaintyNote,
      },
      errorCategory: lastErrorCategory && fallbackOccurred ? lastErrorCategory : undefined,
    };

    diagnostics.record({
      requestId,
      timestamp: Date.now(),
      mode: requestedMode,
      category: routing.category,
      complexity: routing.complexity,
      requestedModelId: meta.requestedModelId,
      actualProvider: meta.actualProvider,
      actualModelId: meta.actualModelId,
      routingRationale: meta.routingRationale,
      localProcessingUsed: false,
      cacheHit: false,
      deduplicated,
      searchExecuted: researchResult.executed,
      searchSourceCount: researchResult.items.length,
      toolsExecuted,
      verificationExecuted: verification.executed,
      verificationPassed: verification.passed,
      verificationIssueCount: verification.issues.length,
      fallbackOccurred,
      fallbackReason,
      retryCount,
      firstTokenLatencyMs,
      totalLatencyMs,
      errorCategory: meta.errorCategory,
    });

    resolveInFlight?.(fullText);
    params.onMeta?.(meta);
    return { meta, text: fullText, sources: collectedSources };
  } catch (err) {
    rejectInFlight?.(err);
    const classified = classifyUpstreamError(err);
    const totalLatencyMs = Math.round(performance.now() - startedAt);
    diagnostics.record({
      requestId,
      timestamp: Date.now(),
      mode: requestedMode,
      category: routing.category,
      complexity: routing.complexity,
      requestedModelId: routing.selectedModelId,
      actualProvider: routing.selectedProvider,
      actualModelId: routing.selectedModelId,
      routingRationale: routing.rationale,
      localProcessingUsed: false,
      cacheHit: false,
      deduplicated,
      searchExecuted: toolsExecuted.includes('multi_source_research'),
      searchSourceCount: 0,
      toolsExecuted,
      verificationExecuted: false,
      verificationPassed: false,
      verificationIssueCount: 0,
      fallbackOccurred: false,
      retryCount: 0,
      firstTokenLatencyMs,
      totalLatencyMs,
      errorCategory: classified.category,
    });
    throw err;
  }
}

/**
 * Controlled Multi-Model Comparison helper (Additional #4).
 * Strictly gated by mode policy AND explicit caller opt-in so private user prompts
 * are never broadcast to multiple models automatically.
 */
export async function runControlledComparison(params: {
  mode: IntelligenceMode;
  explicitlyRequested: boolean;
  modelIds: string[];
  messages: ChatMessageInput[];
  lang: SupportedLang;
  signal: AbortSignal;
  executor: StreamExecutor;
}): Promise<{
  allowed: boolean;
  reason?: string;
  results: Array<{ modelId: string; ok: boolean; text: string; durationMs: number; error?: string }>;
}> {
  const policy = getModePolicy(params.mode);
  if (!params.explicitlyRequested) {
    return {
      allowed: false,
      reason: 'Multi-model comparison requires explicit opt-in.',
      results: [],
    };
  }
  if (!policy.allowMultiModelComparison) {
    return {
      allowed: false,
      reason: `${policy.label} mode does not enable multi-model comparison.`,
      results: [],
    };
  }

  const uniqueModels = Array.from(new Set(params.modelIds)).slice(0, 2);
  const outcomes = await Promise.all(
    uniqueModels.map(async (modelId) => {
      const start = performance.now();
      let text = '';
      try {
        await params.executor({
          modelId,
          maxOutputTokens: Math.min(policy.maxOutputTokens, 1500),
          maxToolRounds: 1,
          messages: params.messages,
          attachments: [],
          lang: params.lang,
          signal: params.signal,
          onDelta: (d) => {
            text += d;
          },
          onFirstToken: () => {},
        });
        return { modelId, ok: true, text, durationMs: Math.round(performance.now() - start) };
      } catch (err) {
        return {
          modelId,
          ok: false,
          text: '',
          durationMs: Math.round(performance.now() - start),
          error: redactSecrets(err instanceof Error ? err.message : 'Model failed'),
        };
      }
    }),
  );

  return { allowed: true, results: outcomes };
}
