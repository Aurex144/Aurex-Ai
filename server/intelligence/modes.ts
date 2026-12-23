import type { IntelligenceMode, IntelligenceModePolicy } from './types.ts';

export const INTELLIGENCE_MODE_POLICIES: Record<IntelligenceMode, IntelligenceModePolicy> = {
  fast: {
    mode: 'fast',
    label: 'Fast',
    description: 'Lowest-latency routing, local-first execution, compact context, and minimal overhead.',
    preferredTextModels: ['gemini-3.5-flash-lite', 'gemini-helium'],
    preferredReasoningModels: ['gemini-3.5-flash-lite', 'gemini-helium'],
    preferredMultimodalModels: ['gemini-3.5-flash-lite', 'gemini-helium'],
    reasoningEffort: 'minimal',
    maxOutputTokens: 768,
    maxHistoryMessages: 8,
    maxToolRounds: 2,
    allowLocalFirst: true,
    allowCache: true,
    researchPolicy: 'essential_only',
    maxSearchSources: 3,
    maxParallelSubtasks: 2,
    verificationIntensity: 'essential',
    allowMultiModelComparison: false,
    allowSilentDowngrade: true,
    maxRetries: 1,
    timeoutMs: 25_000,
  },
  default: {
    mode: 'default',
    label: 'Default',
    description: 'Balanced speed and intelligence with automatic local-first routing and live search when needed.',
    preferredTextModels: ['gemini-helium', 'gemini-3.5-flash-lite'],
    preferredReasoningModels: ['gemini-helium', 'gemini-4-neon', 'gemini-3.5-flash-lite'],
    preferredMultimodalModels: ['gemini-helium', 'gemini-3.5-flash-lite'],
    reasoningEffort: 'low',
    maxOutputTokens: 1500,
    maxHistoryMessages: 16,
    maxToolRounds: 4,
    allowLocalFirst: true,
    allowCache: true,
    researchPolicy: 'auto',
    maxSearchSources: 6,
    maxParallelSubtasks: 3,
    verificationIntensity: 'standard',
    allowMultiModelComparison: false,
    allowSilentDowngrade: true,
    maxRetries: 2,
    timeoutMs: 45_000,
  },
  max: {
    mode: 'max',
    label: 'Max',
    description: 'Higher-capability model selection, deeper supported reasoning, stronger research, and thorough verification.',
    preferredTextModels: ['gemini-4-neon', 'gemini-helium', 'gemini-3.5-flash-lite'],
    preferredReasoningModels: ['gemini-4-neon', 'gemini-4-carbon', 'gemini-helium'],
    preferredMultimodalModels: ['gemini-4-neon', 'gemini-helium', 'gemini-3.5-flash-lite'],
    reasoningEffort: 'medium',
    maxOutputTokens: 3072,
    maxHistoryMessages: 24,
    maxToolRounds: 5,
    allowLocalFirst: true,
    allowCache: true,
    researchPolicy: 'extended',
    maxSearchSources: 10,
    maxParallelSubtasks: 4,
    verificationIntensity: 'thorough',
    allowMultiModelComparison: true,
    allowSilentDowngrade: false,
    maxRetries: 2,
    timeoutMs: 60_000,
  },
  ultra: {
    mode: 'ultra',
    label: 'Ultra',
    description: 'Strongest compatible configured model, maximum supported reasoning, multi-source research, and strict verification.',
    preferredTextModels: ['gemini-4-carbon', 'gemini-4-neon', 'gemini-helium'],
    preferredReasoningModels: ['gemini-4-carbon', 'gemini-4-neon', 'gemini-helium'],
    preferredMultimodalModels: ['gemini-4-carbon', 'gemini-4-neon', 'gemini-helium'],
    reasoningEffort: 'high',
    maxOutputTokens: 4096,
    maxHistoryMessages: 32,
    maxToolRounds: 6,
    allowLocalFirst: true, // Deterministic arithmetic/conversions still benefit from exact local computation
    allowCache: false, // Ultra avoids returning stale cached synthesis
    researchPolicy: 'multi_source',
    maxSearchSources: 14,
    maxParallelSubtasks: 5,
    verificationIntensity: 'maximum',
    allowMultiModelComparison: true,
    allowSilentDowngrade: false, // Must disclose transparently if fallback is ever used
    maxRetries: 3,
    timeoutMs: 75_000,
  },
};

export function normalizeIntelligenceMode(raw: unknown): IntelligenceMode {
  if (raw === 'max_ultra' || raw === 'max-ultra' || raw === 'Max Ultra') {
    return 'ultra';
  }
  if (raw === 'fast' || raw === 'default' || raw === 'max' || raw === 'ultra') {
    return raw;
  }
  return 'default';
}

export function getModePolicy(mode: IntelligenceMode): IntelligenceModePolicy {
  return INTELLIGENCE_MODE_POLICIES[mode] ?? INTELLIGENCE_MODE_POLICIES.default;
}
