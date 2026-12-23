export type IntelligenceMode = 'default' | 'fast' | 'max' | 'ultra';

export type ProviderId =
  | 'local'
  | 'web-retrieval'
  | 'gemini'
  | 'huggingface'
  | 'ai-horde';

export type ReasoningLevel = 'none' | 'minimal' | 'low' | 'medium' | 'high';

export type CapabilityStatus = boolean | 'unknown';

export type ModelAvailability =
  | 'available'
  | 'requires_env_key'
  | 'requires_paid_key'
  | 'external_free'
  | 'unavailable'
  | 'unknown';

export interface ModelCapabilityProfile {
  providerId: ProviderId;
  providerName: string;
  modelId: string;
  availability: ModelAvailability;
  contextWindowTokens: number | 'unknown';
  maxOutputTokens: number | 'unknown';
  reasoningSupport: CapabilityStatus;
  supportedReasoningLevels: ReasoningLevel[];
  streamingSupport: CapabilityStatus;
  functionCallingSupport: CapabilityStatus;
  structuredOutputSupport: CapabilityStatus;
  webSearchGroundingSupport: CapabilityStatus;
  imageInputSupport: CapabilityStatus;
  videoInputSupport: CapabilityStatus;
  audioInputSupport: CapabilityStatus;
  audioOutputSupport: CapabilityStatus;
  imageOutputSupport: CapabilityStatus;
  videoOutputSupport: CapabilityStatus;
  embeddingSupport: CapabilityStatus;
  relativeLatencyTier: 0 | 1 | 2 | 3 | 4; // 0 = instant local, 4 = deepest/slowest
  relativeCapabilityTier: 0 | 1 | 2 | 3 | 4; // 0 = deterministic utility, 4 = strongest reasoning
  requiresPaidKey: boolean;
  verifiedSource: string;
  knownLimitations: string[];
}

export interface IntelligenceModePolicy {
  mode: IntelligenceMode;
  label: string;
  description: string;
  preferredTextModels: string[];
  preferredReasoningModels: string[];
  preferredMultimodalModels: string[];
  reasoningEffort: ReasoningLevel;
  maxOutputTokens: number;
  maxHistoryMessages: number;
  maxToolRounds: number;
  allowLocalFirst: boolean;
  allowCache: boolean;
  researchPolicy: 'essential_only' | 'auto' | 'extended' | 'multi_source';
  maxSearchSources: number;
  maxParallelSubtasks: number;
  verificationIntensity: 'essential' | 'standard' | 'thorough' | 'maximum';
  allowMultiModelComparison: boolean;
  allowSilentDowngrade: boolean;
  maxRetries: number;
  timeoutMs: number;
}

export type TaskCategory =
  | 'arithmetic'
  | 'unit_conversion'
  | 'date_calc'
  | 'json_utility'
  | 'regex_utility'
  | 'text_utility'
  | 'encoding_hash'
  | 'current_info'
  | 'news'
  | 'documentation'
  | 'coding'
  | 'debugging'
  | 'math_reasoning'
  | 'creative_writing'
  | 'document_qa'
  | 'vision_multimodal'
  | 'audio_video_multimodal'
  | 'general_qa';

export type TaskComplexity = 'trivial' | 'simple' | 'moderate' | 'complex' | 'expert';

export interface RequiredCapabilities {
  streaming?: boolean;
  functionCalling?: boolean;
  structuredOutput?: boolean;
  webSearch?: boolean;
  imageInput?: boolean;
  videoInput?: boolean;
  audioInput?: boolean;
  reasoning?: boolean;
}

export interface RoutingDecision {
  category: TaskCategory;
  complexity: TaskComplexity;
  mode: IntelligenceMode;
  selectedProvider: ProviderId;
  selectedModelId: string;
  reasoningEffort: ReasoningLevel;
  useLocalExecution: boolean;
  requiresWebSearch: boolean;
  researchReason: string;
  requiredCapabilities: RequiredCapabilities;
  fallbackChain: Array<{ providerId: ProviderId; modelId: string }>;
  tokenBudget: TokenBudget;
  rewrittenQuery?: string;
  subtasks: DecomposedSubtask[];
  rationale: string;
}

export interface TokenBudget {
  contextWindowLimit: number;
  maxInputTokens: number;
  maxOutputTokens: number;
  reservedSystemTokens: number;
  reservedToolTokens: number;
  reservedResearchTokens: number;
  availableHistoryTokens: number;
}

export interface DecomposedSubtask {
  id: string;
  kind: 'context' | 'research' | 'compute' | 'generate' | 'verify';
  description: string;
  dependsOn: string[];
  parallelizable: boolean;
}

export interface LocalExecutionResult {
  handled: boolean;
  kind?:
    | 'arithmetic'
    | 'unit_conversion'
    | 'date_calc'
    | 'json_utility'
    | 'regex_utility'
    | 'text_utility'
    | 'encoding_hash';
  answer?: string;
  confidence?: number;
  durationMs: number;
  details?: Record<string, unknown>;
}

export interface ResearchEvidenceItem {
  title: string;
  url: string;
  sourceName: string;
  sourcePriority: 'official_docs' | 'primary_reference' | 'news_wire' | 'community' | 'web_general';
  publishedAt?: number;
  ageLabel?: string;
  snippet: string;
  query: string;
}

export interface ResearchConflict {
  topic: string;
  claimA: string;
  sourceA: string;
  claimB: string;
  sourceB: string;
  note: string;
}

export interface ResearchResult {
  executed: boolean;
  queries: string[];
  items: ResearchEvidenceItem[];
  conflicts: ResearchConflict[];
  citations: Array<{
    url: string;
    title: string;
    sourceName: string;
    ageLabel?: string;
    publishedAt?: number;
  }>;
  errors: string[];
  durationMs: number;
  contextBlock: string;
  sourcesQueried?: string[];
}

export interface VerificationIssue {
  kind:
    | 'math_mismatch'
    | 'syntax_error'
    | 'unverified_url'
    | 'unsupported_claim'
    | 'internal_contradiction'
    | 'constraint_miss'
    | 'possible_hallucination';
  severity: 'info' | 'warning' | 'error';
  message: string;
}

export interface VerificationReport {
  executed: boolean;
  intensity: IntelligenceModePolicy['verificationIntensity'];
  passed: boolean;
  checksRun: string[];
  issues: VerificationIssue[];
  uncertaintyNote?: string;
  durationMs: number;
}

export interface DiagnosticRecord {
  requestId: string;
  timestamp: number;
  mode: IntelligenceMode;
  category: TaskCategory;
  complexity: TaskComplexity;
  requestedModelId: string;
  actualProvider: ProviderId;
  actualModelId: string;
  routingRationale: string;
  localProcessingUsed: boolean;
  cacheHit: boolean;
  deduplicated: boolean;
  searchExecuted: boolean;
  searchSourceCount: number;
  toolsExecuted: string[];
  verificationExecuted: boolean;
  verificationPassed: boolean;
  verificationIssueCount: number;
  fallbackOccurred: boolean;
  fallbackReason?: string;
  retryCount: number;
  firstTokenLatencyMs: number | null;
  totalLatencyMs: number;
  errorCategory?: ErrorCategory;
}

export type ErrorCategory =
  | 'timeout'
  | 'rate_limit'
  | 'quota_exhausted'
  | 'auth_failure'
  | 'invalid_model'
  | 'capability_mismatch'
  | 'provider_outage'
  | 'network_error'
  | 'aborted'
  | 'context_overflow'
  | 'invalid_response'
  | 'unknown';

export interface KnowledgeGraphNode {
  id: string;
  label: string;
  type: 'person' | 'topic' | 'project' | 'tool' | 'concept' | 'date';
  mentions: number;
  lastSeenAt: number;
}

export interface KnowledgeGraphEdge {
  from: string;
  to: string;
  relation: string;
  weight: number;
}

export interface ModelHealthSnapshot {
  providerId: ProviderId;
  modelId: string;
  requests: number;
  successes: number;
  failures: number;
  consecutiveFailures: number;
  circuitOpenUntil: number | null;
  avgLatencyMs: number;
  avgFirstTokenMs: number;
  lastErrorCategory?: ErrorCategory;
  lastErrorAt?: number;
  lastSuccessAt?: number;
}
