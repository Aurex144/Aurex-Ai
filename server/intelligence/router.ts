import { detectNewsIntent } from '../lib/news.ts';
import type { ChatAttachmentInput, ChatMessageInput } from '../lib/limits.ts';
import {
  clampReasoningLevel,
  findCompatibleModels,
  getModelProfile,
  getSafeContextCeiling,
  getSafeMaxOutputTokens,
  isTextChatModel,
  listModels,
} from './modelRegistry.ts';
import { getModePolicy } from './modes.ts';
import type {
  DecomposedSubtask,
  IntelligenceMode,
  ModelCapabilityProfile,
  RequiredCapabilities,
  RoutingDecision,
  TaskCategory,
  TaskComplexity,
  TokenBudget,
} from './types.ts';

const CURRENT_INFO_RE =
  /\b(latest|current(?:ly)?|today'?s?|right\s+now|this\s+week|this\s+month|recent(?:ly)?|newest|up[\s-]to[\s-]date|new\s+releases?|software\s+releases?|price\s+of|stock\s+price|exchange\s+rate|weather|score|match\s+result|who\s+is\s+the\s+(?:current|new)|release\s+date|changelog|version\s+of|2025|2026|2027)\b/i;

const DOCS_RE =
  /\b(official\s+docs?|documentation|tech(?:nology)?\s+docs?|api\s+reference|release\s+notes|software\s+releases?|migration\s+guide|sdk\s+docs?|changelog|deprecated|latest\s+version)\b/i;

const DEBUGGING_RE =
  /\b(debug|stack\s*trace|exception|error\s*:|typeerror|referenceerror|syntaxerror|segfault|crash(?:es|ing)?|not\s+working|broken|bug|root\s+cause|memory\s+leak|race\s+condition|deadlock)\b/i;

const CODING_RE =
  /\b(code|function|script|algorithm|typescript|javascript|python|java|c\+\+|rust|sql|react|express|html|css|regex|api|refactor|implement|class\s+|def\s+|const\s+)\b/i;

const MATH_REASONING_RE =
  /\b(prove|proof|theorem|derive|integral|derivative|matrix|eigenvalue|probability|combinatorics|quadratic|differential\s+equation|bayes|calculus|geometry|trigonometry|solve\s+for|equation)\b/i;

const CREATIVE_RE =
  /\b(write\s+(?:a|an|me\s+a)\s+(?:[a-z-]+\s+){0,2}(?:story|poem|essay|song|script|email|letter|caption|slogan|haiku)|creative|fiction|haiku|roleplay|brainstorm\s+names|storytelling)\b/i;

export function classifyTask(
  userText: string,
  attachments: ChatAttachmentInput[] = [],
  appMode?: 'chat' | 'homework' | 'classwork',
): { category: TaskCategory; complexity: TaskComplexity } {
  const trimmed = userText.trim();
  const hasImage = attachments.some((a) => a.kind === 'image');
  const hasVideo = attachments.some((a) => a.kind === 'video');
  const hasDoc = attachments.some((a) => a.kind === 'document' || a.kind === 'text');

  if (hasVideo) return { category: 'audio_video_multimodal', complexity: 'complex' };
  if (hasImage) return { category: 'vision_multimodal', complexity: trimmed.length > 200 ? 'complex' : 'moderate' };
  if (hasDoc) return { category: 'document_qa', complexity: trimmed.length > 150 ? 'complex' : 'moderate' };

  if (detectNewsIntent(trimmed)) return { category: 'news', complexity: 'moderate' };
  if (DOCS_RE.test(trimmed)) return { category: 'documentation', complexity: 'moderate' };
  if (CURRENT_INFO_RE.test(trimmed)) return { category: 'current_info', complexity: 'moderate' };

  // Local deterministic task hints
  if (/^(?:convert|what\s+is)\s+-?\d/.test(trimmed) && /\b(?:to|in|into)\b/i.test(trimmed)) {
    return { category: 'unit_conversion', complexity: 'trivial' };
  }
  if (/^(?:how\s+many\s+)?days?\s+between|\bdays?\s+(?:from\s+today|ago)\b/i.test(trimmed)) {
    return { category: 'date_calc', complexity: 'trivial' };
  }
  if (/^(?:validate|format|prettify|beautify|minify)\s+json\b/i.test(trimmed)) {
    return { category: 'json_utility', complexity: 'trivial' };
  }
  if (/^test\s+regex\b/i.test(trimmed)) {
    return { category: 'regex_utility', complexity: 'trivial' };
  }
  if (/^(?:base64\s+(?:encode|decode)|sha-?256)/i.test(trimmed)) {
    return { category: 'encoding_hash', complexity: 'trivial' };
  }
  if (/^(?:count\s+words|word\s+count)/i.test(trimmed)) {
    return { category: 'text_utility', complexity: 'trivial' };
  }
  if (/^[\d\s+\-*/%^().×÷=]+$/.test(trimmed) || /^(?:what\s+is|calculate|compute)\s+[\d\s+\-*/%^().×÷%a-zA-Z]+$/i.test(trimmed)) {
    if (/\d\s*[+\-*/%^×÷%]\s*\d|sqrt\(|pow\(/i.test(trimmed)) {
      return { category: 'arithmetic', complexity: 'trivial' };
    }
  }

  if (DEBUGGING_RE.test(trimmed)) {
    return { category: 'debugging', complexity: trimmed.length > 300 ? 'expert' : 'complex' };
  }
  if (MATH_REASONING_RE.test(trimmed) || appMode === 'homework') {
    const complex =
      /\b(prove|derive|differential|eigenvalue|multi-step|optimize|olympiad)\b/i.test(trimmed) ||
      trimmed.length > 320;
    return { category: 'math_reasoning', complexity: complex ? 'expert' : 'complex' };
  }
  if (CODING_RE.test(trimmed)) {
    const expert = /\b(architect|distributed|system\s+design|concurrency|compiler|security\s+audit)\b/i.test(trimmed);
    return { category: 'coding', complexity: expert ? 'expert' : trimmed.length > 220 ? 'complex' : 'moderate' };
  }
  if (CREATIVE_RE.test(trimmed)) {
    return { category: 'creative_writing', complexity: 'moderate' };
  }

  if (trimmed.length < 40) return { category: 'general_qa', complexity: 'simple' };
  if (trimmed.length > 500 || /\b(compare|analyze|trade-?offs?|step[\s-]by[\s-]step|comprehensive|architecture)\b/i.test(trimmed)) {
    return { category: 'general_qa', complexity: 'complex' };
  }
  return { category: 'general_qa', complexity: 'moderate' };
}

/**
 * Intelligent Query Rewriter: clarifies ambiguous queries internally without changing user constraints.
 */
export function rewriteQueryForRetrieval(userText: string, messages: ChatMessageInput[]): string | undefined {
  const trimmed = userText.trim();
  if (trimmed.length >= 60) return undefined;
  const ambiguousFollowup = /^(?:and|what about|how about|why|details|explain more|tell me more|latest|updates?|it|this|that)\b/i.test(trimmed);
  if (!ambiguousFollowup || messages.length < 2) return undefined;

  const prevUser = [...messages]
    .slice(0, -1)
    .reverse()
    .find((m) => m.role === 'user')?.content;
  if (!prevUser) return undefined;
  return `${prevUser.slice(0, 140)} — ${trimmed}`;
}

export function shouldTriggerResearch(
  category: TaskCategory,
  complexity: TaskComplexity,
  mode: IntelligenceMode,
  userText: string,
  hasAttachments: boolean,
): { shouldSearch: boolean; reason: string } {
  const policy = getModePolicy(mode);

  // Never search unnecessarily for offline deterministic utilities or creative writing
  if (
    category === 'arithmetic' ||
    category === 'unit_conversion' ||
    category === 'date_calc' ||
    category === 'json_utility' ||
    category === 'regex_utility' ||
    category === 'text_utility' ||
    category === 'encoding_hash'
  ) {
    return { shouldSearch: false, reason: 'Deterministic local task needs no web search.' };
  }

  if (category === 'creative_writing') {
    return { shouldSearch: false, reason: 'Creative task needs no web search.' };
  }

  if (hasAttachments && !CURRENT_INFO_RE.test(userText) && !DOCS_RE.test(userText)) {
    return { shouldSearch: false, reason: 'User supplied direct attachment context.' };
  }

  if (category === 'news' || category === 'current_info' || category === 'documentation') {
    return {
      shouldSearch: true,
      reason: `Time-sensitive or documentation query (${category}) requires live external evidence.`,
    };
  }

  if (policy.researchPolicy === 'essential_only') {
    return { shouldSearch: false, reason: 'Fast mode skips non-essential web research.' };
  }

  if (
    (category === 'math_reasoning' || category === 'debugging') &&
    !/\b(research|source|citation|web|online|paper|theorem\s+history|official\s+docs?|documentation|latest|version|release)\b/i.test(userText)
  ) {
    return {
      shouldSearch: false,
      reason: `Self-contained ${category.replace('_', ' ')} task needs no web search.`,
    };
  }

  if (
    (policy.researchPolicy === 'multi_source' || policy.researchPolicy === 'extended') &&
    (complexity === 'expert' ||
      (policy.researchPolicy === 'multi_source' && complexity === 'complex') ||
      /\b(compare|benchmark|research|evidence|source|citation|multi[\s-]source|cross[\s-]check|conflict(?:ing)?|fact[\s-]check)\b/i.test(userText))
  ) {
    return {
      shouldSearch: true,
      reason: `${policy.label} mode enables supporting multi-source verification for complex factual queries.`,
    };
  }

  return { shouldSearch: false, reason: 'Request is answerable without external web search.' };
}

/**
 * Task Decomposer: creates explicit subtask graph with dependency tracking.
 */
export function decomposeTask(params: {
  category: TaskCategory;
  complexity: TaskComplexity;
  requiresWebSearch: boolean;
  useLocalExecution: boolean;
  verificationIntensity: 'essential' | 'standard' | 'thorough' | 'maximum';
}): DecomposedSubtask[] {
  if (params.useLocalExecution) {
    return [
      { id: 'compute_local', kind: 'compute', description: 'Run deterministic local engine.', dependsOn: [], parallelizable: false },
    ];
  }

  const isUltra = params.verificationIntensity === 'maximum';
  const tasks: DecomposedSubtask[] = [
    { id: 'context', kind: 'context', description: 'Retrieve relevant context & memories.', dependsOn: [], parallelizable: true },
  ];

  if (isUltra && (params.complexity === 'complex' || params.complexity === 'expert' || params.category === 'debugging' || params.category === 'math_reasoning')) {
    tasks.push({
      id: 'decompose_plan',
      kind: 'compute',
      description: 'Break complex task into structured sub-problems and edge cases.',
      dependsOn: ['context'],
      parallelizable: false,
    });
  }

  if (params.requiresWebSearch) {
    tasks.push({
      id: 'research',
      kind: 'research',
      description: isUltra
        ? 'Execute parallel multi-source research (primary + secondary queries + HN/docs).'
        : 'Execute targeted live web/source research in parallel with context prep.',
      dependsOn: [],
      parallelizable: true,
    });
    if (isUltra) {
      tasks.push({
        id: 'cross_check',
        kind: 'verify',
        description: 'Cross-check evidence across distinct sources for version/date/numeric conflicts.',
        dependsOn: ['research'],
        parallelizable: false,
      });
    }
  }

  const genDeps = params.requiresWebSearch
    ? isUltra
      ? ['context', 'research', 'cross_check']
      : ['context', 'research']
    : isUltra && tasks.some((t) => t.id === 'decompose_plan')
      ? ['context', 'decompose_plan']
      : ['context'];
  tasks.push({
    id: 'generate',
    kind: 'generate',
    description: `Generate response for ${params.category} (${params.complexity}).`,
    dependsOn: genDeps,
    parallelizable: false,
  });

  if (params.verificationIntensity !== 'essential' || params.category === 'math_reasoning' || params.category === 'coding') {
    tasks.push({
      id: isUltra ? 'deep_verify' : 'verify',
      kind: 'verify',
      description: `Run ${params.verificationIntensity} independent answer verification.`,
      dependsOn: ['generate'],
      parallelizable: false,
    });
  }

  return tasks;
}

/**
 * Smart Token Budgeter: prevents exceeding documented/safe model context limits.
 */
export function computeTokenBudget(
  profile: ModelCapabilityProfile,
  desiredOutputTokens: number,
  requiresWebSearch: boolean,
): TokenBudget {
  const contextWindowLimit = getSafeContextCeiling(profile);
  const maxOutputTokens = getSafeMaxOutputTokens(profile, desiredOutputTokens);
  const reservedSystemTokens = 900;
  const reservedToolTokens = 800;
  const reservedResearchTokens = requiresWebSearch ? 2200 : 0;
  const maxInputTokens = Math.max(1024, contextWindowLimit - maxOutputTokens);
  const availableHistoryTokens = Math.max(
    512,
    maxInputTokens - reservedSystemTokens - reservedToolTokens - reservedResearchTokens,
  );
  return {
    contextWindowLimit,
    maxInputTokens,
    maxOutputTokens,
    reservedSystemTokens,
    reservedToolTokens,
    reservedResearchTokens,
    availableHistoryTokens,
  };
}

/**
 * Adaptive Model Router + Multimodal Router + Dynamic Reasoning Engine.
 */
export function routeRequest(params: {
  mode: IntelligenceMode;
  messages: ChatMessageInput[];
  attachments?: ChatAttachmentInput[];
  appMode?: 'chat' | 'homework' | 'classwork';
  hasLocalHit?: boolean;
  isModelHealthy?: (modelId: string) => boolean;
}): RoutingDecision {
  const policy = getModePolicy(params.mode);
  const attachments = params.attachments ?? [];
  const lastUserText = [...params.messages].reverse().find((m) => m.role === 'user')?.content ?? '';
  const { category, complexity } = classifyTask(lastUserText, attachments, params.appMode);
  const rewrittenQuery = rewriteQueryForRetrieval(lastUserText, params.messages);

  const requiredCapabilities: RequiredCapabilities = {
    streaming: true,
    imageInput: attachments.some((a) => a.kind === 'image') || undefined,
    videoInput: attachments.some((a) => a.kind === 'video') || undefined,
    reasoning:
      complexity === 'complex' ||
      complexity === 'expert' ||
      category === 'math_reasoning' ||
      category === 'debugging' ||
      undefined,
  };

  // Local-first execution bypasses Gemini entirely for deterministic tasks
  if (policy.allowLocalFirst && params.hasLocalHit && attachments.length === 0) {
    const localProfile = getModelProfile('local-deterministic-v1')!;
    return {
      category,
      complexity,
      mode: params.mode,
      selectedProvider: 'local',
      selectedModelId: localProfile.modelId,
      reasoningEffort: 'none',
      useLocalExecution: true,
      requiresWebSearch: false,
      researchReason: 'Handled deterministically by local engine (0 Gemini calls).',
      requiredCapabilities: {},
      fallbackChain: [],
      tokenBudget: computeTokenBudget(localProfile, 512, false),
      rewrittenQuery,
      subtasks: decomposeTask({
        category,
        complexity,
        requiresWebSearch: false,
        useLocalExecution: true,
        verificationIntensity: policy.verificationIntensity,
      }),
      rationale: `Deterministic ${category} task executed locally to reduce Gemini dependency and latency.`,
    };
  }

  const researchCheck = shouldTriggerResearch(
    category,
    complexity,
    params.mode,
    lastUserText,
    attachments.length > 0,
  );

  // Pick mode-specific candidate order based on task & multimodal capabilities
  const preferredOrder =
    requiredCapabilities.imageInput || requiredCapabilities.videoInput
      ? policy.preferredMultimodalModels
      : requiredCapabilities.reasoning
        ? policy.preferredReasoningModels
        : policy.preferredTextModels;

  // Enforce strict capability filtering (never send vision/video to non-multimodal models)
  const compatible = findCompatibleModels(requiredCapabilities, { textOnly: true });
  const healthyCheck = params.isModelHealthy ?? (() => true);

  const orderedProfiles: ModelCapabilityProfile[] = [];
  for (const id of preferredOrder) {
    const match = compatible.find((p) => p.modelId === id);
    if (match && !orderedProfiles.some((o) => o.modelId === match.modelId)) {
      orderedProfiles.push(match);
    }
  }
  for (const p of compatible) {
    if (!orderedProfiles.some((o) => o.modelId === p.modelId)) {
      orderedProfiles.push(p);
    }
  }

  // Fallback safely to any verified text Gemini model if env key check is deferred (e.g. unit tests)
  if (orderedProfiles.length === 0) {
    const fallbackPool = listModels().filter((m) => isTextChatModel(m));
    for (const id of preferredOrder) {
      const m = fallbackPool.find((p) => p.modelId === id);
      if (m) orderedProfiles.push(m);
    }
    if (orderedProfiles.length === 0 && fallbackPool[0]) {
      orderedProfiles.push(fallbackPool[0]);
    }
  }

  // Prefer healthy models while preserving mode preference order
  const healthyOrdered = [
    ...orderedProfiles.filter((p) => healthyCheck(p.modelId)),
    ...orderedProfiles.filter((p) => !healthyCheck(p.modelId)),
  ];

  // For everyday simple/moderate tasks in 'default', steer toward fast non-paid model to save resources
  let selected = healthyOrdered[0];
  if (
    params.mode === 'default' &&
    (complexity === 'trivial' || complexity === 'simple') &&
    healthyOrdered.some((m) => m.modelId === 'gemini-3.5-flash-lite' && healthyCheck(m.modelId))
  ) {
    selected = healthyOrdered.find((m) => m.modelId === 'gemini-3.5-flash-lite')!;
  }

  const fallbackChain = healthyOrdered
    .filter((m) => m.modelId !== selected.modelId)
    .map((m) => ({ providerId: m.providerId, modelId: m.modelId }));

  // Dynamic Reasoning Engine: clamp strictly to model-supported levels
  const desiredEffort =
    complexity === 'trivial' || complexity === 'simple'
      ? params.mode === 'ultra'
        ? 'medium'
        : 'minimal'
      : policy.reasoningEffort;
  const clampedEffort = clampReasoningLevel(selected, desiredEffort) ?? 'none';

  const tokenBudget = computeTokenBudget(
    selected,
    policy.maxOutputTokens,
    researchCheck.shouldSearch,
  );

  return {
    category,
    complexity,
    mode: params.mode,
    selectedProvider: selected.providerId,
    selectedModelId: selected.modelId,
    reasoningEffort: clampedEffort,
    useLocalExecution: false,
    requiresWebSearch: researchCheck.shouldSearch,
    researchReason: researchCheck.reason,
    requiredCapabilities,
    fallbackChain,
    tokenBudget,
    rewrittenQuery,
    subtasks: decomposeTask({
      category,
      complexity,
      requiresWebSearch: researchCheck.shouldSearch,
      useLocalExecution: false,
      verificationIntensity: policy.verificationIntensity,
    }),
    rationale: `${policy.label} mode routed ${category} (${complexity}) to ${selected.modelId} (reasoning: ${clampedEffort}).`,
  };
}
