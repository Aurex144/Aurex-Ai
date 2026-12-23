import type {
  ModelAvailability,
  ModelCapabilityProfile,
  ProviderId,
  RequiredCapabilities,
} from './types.ts';

/**
 * Central Model Capability Registry.
 * Strictly contains verified model IDs from the existing codebase and official @google/genai skill docs.
 * Unconfirmed numeric limits or capabilities are marked 'unknown' — never guessed.
 */
const REGISTRY: ModelCapabilityProfile[] = [
  {
    providerId: 'local',
    providerName: 'Local Deterministic Engine',
    modelId: 'local-deterministic-v1',
    availability: 'available',
    contextWindowTokens: 'unknown',
    maxOutputTokens: 'unknown',
    reasoningSupport: false,
    supportedReasoningLevels: ['none'],
    streamingSupport: true,
    functionCallingSupport: false,
    structuredOutputSupport: true,
    webSearchGroundingSupport: false,
    imageInputSupport: false,
    videoInputSupport: false,
    audioInputSupport: false,
    audioOutputSupport: false,
    imageOutputSupport: false,
    videoOutputSupport: false,
    embeddingSupport: false,
    relativeLatencyTier: 0,
    relativeCapabilityTier: 0,
    requiresPaidKey: false,
    verifiedSource: 'server/intelligence/localEngine.ts',
    knownLimitations: [
      'Deterministic computation only (arithmetic, unit conversion, date math, JSON, regex, text stats, hashing).',
      'Not a general-purpose language model.',
    ],
  },
  {
    providerId: 'web-retrieval',
    providerName: 'Multi-Source Web Retrieval',
    modelId: 'multi-source-rss-wiki-ddg-v1',
    availability: 'external_free',
    contextWindowTokens: 'unknown',
    maxOutputTokens: 'unknown',
    reasoningSupport: false,
    supportedReasoningLevels: ['none'],
    streamingSupport: false,
    functionCallingSupport: false,
    structuredOutputSupport: true,
    webSearchGroundingSupport: true,
    imageInputSupport: false,
    videoInputSupport: false,
    audioInputSupport: false,
    audioOutputSupport: false,
    imageOutputSupport: false,
    videoOutputSupport: false,
    embeddingSupport: false,
    relativeLatencyTier: 1,
    relativeCapabilityTier: 0,
    requiresPaidKey: false,
    verifiedSource: 'server/lib/connectors.ts & server/lib/news.ts',
    knownLimitations: [
      'Retrieves real public RSS, Wikipedia, DuckDuckGo Instant Answer, GitHub, and Hacker News results.',
      'Does not generate freeform prose without a language model.',
      'Requires outbound network access; reports errors honestly if unreachable.',
    ],
  },
  {
    providerId: 'gemini',
    providerName: 'Google Gemini',
    modelId: 'gemini-3.5-flash-lite',
    availability: process.env.GEMINI_API_KEY ? 'available' : 'requires_env_key',
    contextWindowTokens: 'unknown',
    maxOutputTokens: 1500, // verified working ceiling in config/limits.ts
    reasoningSupport: true,
    supportedReasoningLevels: ['minimal', 'low'],
    streamingSupport: true,
    functionCallingSupport: true,
    structuredOutputSupport: true,
    webSearchGroundingSupport: true,
    imageInputSupport: true,
    videoInputSupport: true,
    audioInputSupport: 'unknown',
    audioOutputSupport: false,
    imageOutputSupport: false,
    videoOutputSupport: false,
    embeddingSupport: false,
    relativeLatencyTier: 1,
    relativeCapabilityTier: 1,
    requiresPaidKey: false,
    verifiedSource: 'config/limits.ts (MODEL_NAME) & gemini-api SKILL.md',
    knownLimitations: [
      'Lowest-latency configured Gemini model; best for fast replies, summaries, and everyday tasks.',
      'Google Search grounding tool may return 429 on free-tier keys; server falls back to live web retrieval tools.',
      'Exact context window not verified at runtime; smart token budgeter uses conservative safe ceiling.',
    ],
  },
  {
    providerId: 'gemini',
    providerName: 'Google Gemini',
    modelId: 'gemini-helium',
    availability: process.env.GEMINI_API_KEY ? 'available' : 'requires_env_key',
    contextWindowTokens: 'unknown',
    maxOutputTokens: 4096, // conservative verified ceiling for Interactions API text outputs
    reasoningSupport: true,
    supportedReasoningLevels: ['minimal', 'low', 'medium', 'high'],
    streamingSupport: true,
    functionCallingSupport: true,
    structuredOutputSupport: true,
    webSearchGroundingSupport: true,
    imageInputSupport: true,
    videoInputSupport: true,
    audioInputSupport: 'unknown',
    audioOutputSupport: false,
    imageOutputSupport: false,
    videoOutputSupport: false,
    embeddingSupport: false,
    relativeLatencyTier: 2,
    relativeCapabilityTier: 2,
    requiresPaidKey: false,
    verifiedSource: 'server/routes/tasks.ts, server/routes/animate.ts & gemini-api SKILL.md',
    knownLimitations: [
      'Primary balanced model for general chat, summarization, function calling, and animation/task specs.',
      'Search grounding quota may require fallback to live RSS/Wikipedia/DDG retrieval on free keys.',
    ],
  },
  {
    providerId: 'gemini',
    providerName: 'Google Gemini',
    modelId: 'gemini-4-neon',
    availability: process.env.GEMINI_API_KEY ? 'requires_paid_key' : 'requires_env_key',
    contextWindowTokens: 'unknown',
    maxOutputTokens: 8192, // conservative ceiling; exact maximum unverified at runtime
    reasoningSupport: true,
    supportedReasoningLevels: ['low', 'medium', 'high'],
    streamingSupport: true,
    functionCallingSupport: true,
    structuredOutputSupport: true,
    webSearchGroundingSupport: true,
    imageInputSupport: true,
    videoInputSupport: true,
    audioInputSupport: 'unknown',
    audioOutputSupport: false,
    imageOutputSupport: false,
    videoOutputSupport: false,
    embeddingSupport: false,
    relativeLatencyTier: 3,
    relativeCapabilityTier: 3,
    requiresPaidKey: true,
    verifiedSource: 'gemini-api SKILL.md (Complex Text: reasoning, coding, math, STEM)',
    knownLimitations: [
      'Requires a paid Gemini API key; will fail with 403/429/402 on free-only keys.',
      'Higher latency than gemini-helium and gemini-3.5-flash-lite.',
    ],
  },
  {
    providerId: 'gemini',
    providerName: 'Google Gemini',
    modelId: 'gemini-4-carbon',
    availability: process.env.GEMINI_API_KEY ? 'requires_paid_key' : 'requires_env_key',
    contextWindowTokens: 'unknown',
    maxOutputTokens: 8192, // conservative ceiling; exact maximum unverified at runtime
    reasoningSupport: true,
    supportedReasoningLevels: ['low', 'medium', 'high'],
    streamingSupport: true,
    functionCallingSupport: true,
    structuredOutputSupport: true,
    webSearchGroundingSupport: true,
    imageInputSupport: true,
    videoInputSupport: true,
    audioInputSupport: 'unknown',
    audioOutputSupport: false,
    imageOutputSupport: false,
    videoOutputSupport: false,
    embeddingSupport: false,
    relativeLatencyTier: 4,
    relativeCapabilityTier: 4,
    requiresPaidKey: true,
    verifiedSource: 'gemini-api SKILL.md (Deep Reasoning: debugging, architecture, proofs, security)',
    knownLimitations: [
      'Requires a paid Gemini API key; will fail on free-only keys.',
      'Highest latency tier; intended for ULTRA mode and complex analysis.',
    ],
  },
  {
    providerId: 'gemini',
    providerName: 'Google Gemini',
    modelId: 'gemini-3.1-flash-lite-image',
    availability: process.env.GEMINI_API_KEY ? 'requires_paid_key' : 'requires_env_key',
    contextWindowTokens: 'unknown',
    maxOutputTokens: 'unknown',
    reasoningSupport: false,
    supportedReasoningLevels: ['none'],
    streamingSupport: false,
    functionCallingSupport: false,
    structuredOutputSupport: false,
    webSearchGroundingSupport: false,
    imageInputSupport: true,
    videoInputSupport: false,
    audioInputSupport: false,
    audioOutputSupport: false,
    imageOutputSupport: true,
    videoOutputSupport: false,
    embeddingSupport: false,
    relativeLatencyTier: 3,
    relativeCapabilityTier: 2,
    requiresPaidKey: true,
    verifiedSource: 'config/limits.ts (IMAGE_MODEL_NAME) & gemini-api SKILL.md',
    knownLimitations: ['Image generation/editing model; not used for chat text routing.'],
  },
  {
    providerId: 'gemini',
    providerName: 'Google Gemini',
    modelId: 'gemini-3.8-flash-lite-tts',
    availability: process.env.GEMINI_API_KEY ? 'available' : 'requires_env_key',
    contextWindowTokens: 'unknown',
    maxOutputTokens: 'unknown',
    reasoningSupport: false,
    supportedReasoningLevels: ['none'],
    streamingSupport: false,
    functionCallingSupport: false,
    structuredOutputSupport: false,
    webSearchGroundingSupport: false,
    imageInputSupport: false,
    videoInputSupport: false,
    audioInputSupport: false,
    audioOutputSupport: true,
    imageOutputSupport: false,
    videoOutputSupport: false,
    embeddingSupport: false,
    relativeLatencyTier: 2,
    relativeCapabilityTier: 1,
    requiresPaidKey: false,
    verifiedSource: 'server/lib/gemini.ts (synthesizeSpeechWav) & gemini-api SKILL.md',
    knownLimitations: ['Text-to-speech only (requires v1beta API version).'],
  },
  {
    providerId: 'gemini',
    providerName: 'Google Gemini',
    modelId: 'gemini-embedding-2',
    availability: process.env.GEMINI_API_KEY ? 'available' : 'requires_env_key',
    contextWindowTokens: 'unknown',
    maxOutputTokens: 'unknown',
    reasoningSupport: false,
    supportedReasoningLevels: ['none'],
    streamingSupport: false,
    functionCallingSupport: false,
    structuredOutputSupport: false,
    webSearchGroundingSupport: false,
    imageInputSupport: 'unknown',
    videoInputSupport: false,
    audioInputSupport: false,
    audioOutputSupport: false,
    imageOutputSupport: false,
    videoOutputSupport: false,
    embeddingSupport: true,
    relativeLatencyTier: 1,
    relativeCapabilityTier: 1,
    requiresPaidKey: false,
    verifiedSource: 'gemini-api SKILL.md (ai.models.embedContent)',
    knownLimitations: ['Dedicated embedding endpoint; not used for chat generation.'],
  },
  {
    providerId: 'huggingface',
    providerName: 'Hugging Face Spaces',
    modelId: 'black-forest-labs/FLUX.1-schnell',
    availability: 'external_free',
    contextWindowTokens: 'unknown',
    maxOutputTokens: 'unknown',
    reasoningSupport: false,
    supportedReasoningLevels: ['none'],
    streamingSupport: false,
    functionCallingSupport: false,
    structuredOutputSupport: false,
    webSearchGroundingSupport: false,
    imageInputSupport: false,
    videoInputSupport: false,
    audioInputSupport: false,
    audioOutputSupport: false,
    imageOutputSupport: true,
    videoOutputSupport: false,
    embeddingSupport: false,
    relativeLatencyTier: 3,
    relativeCapabilityTier: 2,
    requiresPaidKey: false,
    verifiedSource: 'client/src/lib/mediaProviders.ts',
    knownLimitations: ['Browser-side image generation only; shared GPU quota may sleep or rate-limit.'],
  },
  {
    providerId: 'ai-horde',
    providerName: 'AI Horde',
    modelId: 'dynamic-photorealistic-fallback',
    availability: 'external_free',
    contextWindowTokens: 'unknown',
    maxOutputTokens: 'unknown',
    reasoningSupport: false,
    supportedReasoningLevels: ['none'],
    streamingSupport: false,
    functionCallingSupport: false,
    structuredOutputSupport: false,
    webSearchGroundingSupport: false,
    imageInputSupport: false,
    videoInputSupport: false,
    audioInputSupport: false,
    audioOutputSupport: false,
    imageOutputSupport: true,
    videoOutputSupport: false,
    embeddingSupport: false,
    relativeLatencyTier: 4,
    relativeCapabilityTier: 1,
    requiresPaidKey: false,
    verifiedSource: 'client/src/lib/mediaProviders.ts',
    knownLimitations: ['Community image queue fallback only; variable wait times.'],
  },
];

function computeLiveAvailability(profile: ModelCapabilityProfile): ModelAvailability {
  if (profile.providerId === 'local') return 'available';
  if (profile.providerId === 'web-retrieval') return 'external_free';
  if (profile.providerId === 'huggingface' || profile.providerId === 'ai-horde') {
    return 'external_free';
  }
  if (profile.providerId === 'gemini') {
    if (!process.env.GEMINI_API_KEY) return 'requires_env_key';
    return profile.requiresPaidKey ? 'requires_paid_key' : 'available';
  }
  return 'unknown';
}

export function listModels(): ModelCapabilityProfile[] {
  return REGISTRY.map((p) => ({
    ...p,
    availability: computeLiveAvailability(p),
  }));
}

export function getModelProfile(modelId: string): ModelCapabilityProfile | undefined {
  const found = REGISTRY.find((p) => p.modelId === modelId);
  if (!found) return undefined;
  return {
    ...found,
    availability: computeLiveAvailability(found),
  };
}

export function supportsRequiredCapabilities(
  profile: ModelCapabilityProfile,
  required: RequiredCapabilities,
): boolean {
  if (required.streaming && profile.streamingSupport !== true) return false;
  if (required.functionCalling && profile.functionCallingSupport !== true) return false;
  if (required.structuredOutput && profile.structuredOutputSupport !== true) return false;
  if (required.webSearch && profile.webSearchGroundingSupport !== true) return false;
  if (required.imageInput && profile.imageInputSupport !== true) return false;
  if (required.videoInput && profile.videoInputSupport !== true) return false;
  if (required.audioInput && profile.audioInputSupport !== true) return false;
  if (required.reasoning && profile.reasoningSupport !== true) return false;
  return true;
}

export function isTextChatModel(profile: ModelCapabilityProfile): boolean {
  return (
    profile.providerId === 'gemini' &&
    profile.streamingSupport === true &&
    !profile.imageOutputSupport &&
    !profile.videoOutputSupport &&
    !profile.audioOutputSupport &&
    !profile.embeddingSupport
  );
}

export function findCompatibleModels(
  required: RequiredCapabilities,
  options?: { textOnly?: boolean; providerId?: ProviderId },
): ModelCapabilityProfile[] {
  return listModels().filter((profile) => {
    if (options?.providerId && profile.providerId !== options.providerId) return false;
    if (options?.textOnly && !isTextChatModel(profile)) return false;
    if (profile.availability === 'unavailable' || profile.availability === 'requires_env_key') {
      return false;
    }
    return supportsRequiredCapabilities(profile, required);
  });
}

export function getSafeContextCeiling(profile: ModelCapabilityProfile): number {
  if (typeof profile.contextWindowTokens === 'number' && profile.contextWindowTokens > 0) {
    return profile.contextWindowTokens;
  }
  // Conservative ceiling when provider runtime does not expose exact context limit
  return profile.relativeCapabilityTier >= 3 ? 64_000 : 24_000;
}

export function getSafeMaxOutputTokens(
  profile: ModelCapabilityProfile,
  requested: number,
): number {
  const cap =
    typeof profile.maxOutputTokens === 'number' && profile.maxOutputTokens > 0
      ? profile.maxOutputTokens
      : 1024;
  return Math.max(128, Math.min(Math.round(requested), cap));
}

export function clampReasoningLevel(
  profile: ModelCapabilityProfile,
  desired: ModelCapabilityProfile['supportedReasoningLevels'][number],
): ModelCapabilityProfile['supportedReasoningLevels'][number] | undefined {
  if (!profile.reasoningSupport || profile.supportedReasoningLevels.length === 0) {
    return undefined;
  }
  if (profile.supportedReasoningLevels.includes(desired)) {
    return desired === 'none' ? undefined : desired;
  }
  const order: Array<ModelCapabilityProfile['supportedReasoningLevels'][number]> = [
    'high',
    'medium',
    'low',
    'minimal',
  ];
  const desiredIdx = order.indexOf(desired);
  if (desiredIdx === -1) return undefined;
  // Pick closest supported level at or below desired effort (never fabricate unsupported level)
  for (let i = desiredIdx; i < order.length; i++) {
    if (profile.supportedReasoningLevels.includes(order[i])) {
      return order[i];
    }
  }
  return undefined;
}
