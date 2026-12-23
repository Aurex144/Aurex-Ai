export type EmotionLabel =
  | 'neutral'
  | 'calm'
  | 'curious'
  | 'excited'
  | 'stressed'
  | 'frustrated'
  | 'sad'
  | 'tired'
  | 'proud';

export interface EmotionEntry {
  emotion: EmotionLabel;
  confidence: number;
  at: number;
  excerpt: string;
}

export interface EmotionState {
  activeMood: EmotionLabel;
  repliesInMood: number;
  pendingMood: EmotionLabel | null;
  pendingCount: number;
  timeline: EmotionEntry[];
}

export type MemoryCategory = 'goal' | 'study' | 'preference' | 'habit' | 'schedule' | 'identity';

export interface MemoryFact {
  id: string;
  key: string;
  category: MemoryCategory;
  summary: string;
  rawText: string;
  polarity?: 'positive' | 'negative' | 'neutral';
  createdAt: number;
  lastUsedAt?: number;
}

export interface SilentIntentResult {
  isSilentOrUnclear: boolean;
  kind: 'image_only' | 'link_only' | 'short_unclear' | 'attachment_only' | 'normal';
  inferredIntent: string;
  guidanceForModel: string;
}

export interface ContradictionNote {
  memoryId: string;
  previousStatement: string;
  currentStatement: string;
  gentlePrompt: string;
}

export interface UserIntelligenceState {
  enabled: boolean;
  emotion: EmotionState;
  memories: MemoryFact[];
  updatedAt: number;
}

export interface TurnIntelligenceContext {
  activeMood: EmotionLabel;
  moodContinuationNote: string;
  relevantMemories: string[];
  silentIntent: SilentIntentResult;
  contradictions: ContradictionNote[];
}

export const MAX_EMOTION_TIMELINE = 30;
export const MAX_MEMORY_FACTS = 40;

export function createEmptyIntelligenceState(): UserIntelligenceState {
  return {
    enabled: true,
    emotion: {
      activeMood: 'calm',
      repliesInMood: 0,
      pendingMood: null,
      pendingCount: 0,
      timeline: [],
    },
    memories: [],
    updatedAt: Date.now(),
  };
}

interface EmotionPattern {
  emotion: EmotionLabel;
  regex: RegExp;
  weight: number;
}

const EMOTION_PATTERNS: EmotionPattern[] = [
  {
    emotion: 'stressed',
    regex: /\b(stressed|stress|anxious|anxiety|worried|panic|overwhelmed|tension|nervous|dar lag|ghabra|pareshaan|pareshan|exam tomorrow|kal exam|bahut pressure)\b/i,
    weight: 0.9,
  },
  {
    emotion: 'frustrated',
    regex: /\b(frustrated|annoyed|angry|mad|ugh|wtf|hate this|not working|doesn'?t work|stuck|broken|gussa|irritated|pagal|bakwas|dimag kharab)\b/i,
    weight: 0.88,
  },
  {
    emotion: 'sad',
    regex: /\b(sad|lonely|depressed|down|hurt|cry|crying|miss|heartbroken|failed|low mood|udas|dukhi|akela|rona|toot gaya)\b/i,
    weight: 0.9,
  },
  {
    emotion: 'tired',
    regex: /\b(tired|exhausted|sleepy|burnt out|burnout|drained|neend|thak gaya|thakan|so tired|need sleep)\b/i,
    weight: 0.85,
  },
  {
    emotion: 'excited',
    regex: /\b(excited|awesome|amazing|yay|woohoo|can'?t wait|so happy|pumped|let'?s go|maza aa gaya|bahut khush|super happy|passed|won)\b/i,
    weight: 0.88,
  },
  {
    emotion: 'proud',
    regex: /\b(proud|i did it|finally finished|solved it|got an? a|topped|achieved|nailed it|kar liya|ho gaya finally)\b/i,
    weight: 0.85,
  },
  {
    emotion: 'curious',
    regex: /\b(how does|why does|explain|curious|wonder|what if|kaise hota|kyu hota|batao|samjhao|teach me)\b/i,
    weight: 0.72,
  },
  {
    emotion: 'calm',
    regex: /\b(calm|relaxed|peaceful|good morning|hello|hi|hey|thanks|thank you|shukriya|theek hoon|chill|okay)\b/i,
    weight: 0.55,
  },
];

export function detectEmotionFromText(text: string): { emotion: EmotionLabel; confidence: number } {
  const cleaned = text.trim();
  if (!cleaned) return { emotion: 'neutral', confidence: 0.2 };

  let best: { emotion: EmotionLabel; confidence: number } = { emotion: 'neutral', confidence: 0.3 };

  for (const pat of EMOTION_PATTERNS) {
    if (pat.regex.test(cleaned)) {
      const hasEmphasis = /!{1,}|😭|😢|😤|😡|😫|😰|🥳|🎉|💪/.test(cleaned);
      const confidence = Math.min(1, pat.weight + (hasEmphasis ? 0.08 : 0));
      if (confidence > best.confidence) {
        best = { emotion: pat.emotion, confidence };
      }
    }
  }

  return best;
}

/**
 * Mood continuation: keeps the active mood steady across multiple replies.
 * Only shifts tone when there is a strong explicit mood signal (>= 0.88)
 * or two consecutive messages pointing to the same new mood.
 */
export function advanceEmotionState(
  prev: EmotionState,
  userMessage: string,
  now = Date.now(),
): EmotionState {
  const detected = detectEmotionFromText(userMessage);
  const entry: EmotionEntry = {
    emotion: detected.emotion,
    confidence: detected.confidence,
    at: now,
    excerpt: userMessage.trim().slice(0, 80),
  };
  const timeline = [...prev.timeline, entry].slice(-MAX_EMOTION_TIMELINE);

  // If neutral or weak signal, keep existing active mood
  if (detected.emotion === 'neutral' || detected.confidence < 0.65) {
    return {
      ...prev,
      repliesInMood: prev.repliesInMood + 1,
      timeline,
    };
  }

  if (detected.emotion === prev.activeMood) {
    return {
      activeMood: prev.activeMood,
      repliesInMood: prev.repliesInMood + 1,
      pendingMood: null,
      pendingCount: 0,
      timeline,
    };
  }

  // Strong explicit emotional shift transitions right away (e.g., stressed/sad/excited)
  if (detected.confidence >= 0.88) {
    return {
      activeMood: detected.emotion,
      repliesInMood: 1,
      pendingMood: null,
      pendingCount: 0,
      timeline,
    };
  }

  // Moderate shift needs 2 consecutive signals before switching tone
  if (prev.pendingMood === detected.emotion && prev.pendingCount >= 1) {
    return {
      activeMood: detected.emotion,
      repliesInMood: 1,
      pendingMood: null,
      pendingCount: 0,
      timeline,
    };
  }

  return {
    ...prev,
    repliesInMood: prev.repliesInMood + 1,
    pendingMood: detected.emotion,
    pendingCount: 1,
    timeline,
  };
}

export function buildMoodGuidance(emotion: EmotionState): string {
  const toneMap: Record<EmotionLabel, string> = {
    neutral: 'steady, calm, warm, and direct',
    calm: 'calm, clear, warm, and reassuring',
    curious: 'encouraging, clear, and engaging without being overly hype',
    excited: 'warmly enthusiastic and supportive while staying clear and grounded',
    stressed: 'extra calm, grounding, gentle, and reassuring—break steps down simply so nothing feels overwhelming',
    frustrated: 'patient, validating, non-defensive, and focused on quick practical relief',
    sad: 'gentle, empathetic, warm, and supportive without lecturing or toxic positivity',
    tired: 'concise, soft, low-effort to read, and supportive',
    proud: 'genuinely encouraging and warm',
  };
  return `Active emotional mood: ${emotion.activeMood} (consistent for ${Math.max(1, emotion.repliesInMood)} turn${emotion.repliesInMood === 1 ? '' : 's'}). Maintain a ${toneMap[emotion.activeMood]} tone consistently unless the user clearly shifts mood.`;
}

function makeMemoryKey(category: MemoryCategory, subject: string): string {
  return `${category}:${subject.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40)}`;
}

function makeId(seed: string, now: number): string {
  return `mem_${seed.replace(/[^a-z0-9]/gi, '').slice(0, 12)}_${now.toString(36)}`;
}

/**
 * Extracts natural, non-sensitive personal memories (goals, study context, preferences,
 * habits, schedules) in English and Hinglish. Never stores passwords/OTPs/API keys.
 */
export function extractMemoryFacts(text: string, now = Date.now()): MemoryFact[] {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length < 6) return [];
  // Never store secrets or sensitive personal numbers
  if (/\b(password|otp|pin|api[_\s-]?key|cvv|card number|secret|token)\b/i.test(trimmed)) {
    return [];
  }

  const found: MemoryFact[] = [];
  const push = (
    category: MemoryCategory,
    subject: string,
    summary: string,
    polarity: 'positive' | 'negative' | 'neutral' = 'neutral',
  ) => {
    const cleanSubject = subject.trim().replace(/[.,!?]+$/, '').slice(0, 60);
    if (cleanSubject.length < 2) return;
    const key = makeMemoryKey(category, cleanSubject);
    if (found.some((m) => m.key === key)) return;
    found.push({
      id: makeId(key, now),
      key,
      category,
      summary: summary.trim().slice(0, 140),
      rawText: trimmed.slice(0, 160),
      polarity,
      createdAt: now,
    });
  };

  // Goal patterns (English + Hinglish)
  const goalEn = trimmed.match(/\bi\s+(?:really\s+)?(?:want|plan|hope|need)\s+to\s+(start\s+[a-z][a-z\s]{2,36}|learn\s+[a-z][a-z\s]{2,36}|build\s+[a-z][a-z\s]{2,36}|prepare for\s+[a-z][a-z\s]{2,36}|join\s+[a-z][a-z\s]{2,36})/i);
  if (goalEn?.[1]) {
    push('goal', goalEn[1], `User wants to ${goalEn[1].trim()}.`, 'positive');
  }

  const goalHi = trimmed.match(/\b(?:main|mai|mein)\s+([a-z][a-z\s]{2,30})\s+(?:start|shuru)\s+karna\s+(?:chahta|chahti)\s+h(?:oon|u)\b/i);
  if (goalHi?.[1]) {
    push('goal', `start_${goalHi[1]}`, `User wants to start ${goalHi[1].trim()}.`, 'positive');
  }

  // Schedule / exam dates
  const examMatch = trimmed.match(/\b(?:my|mera|meri)\s+(exam|test|quiz|interview|presentation|match)\s+(?:is\s+|hai\s+)?(?:on\s+|ko\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|kal|next week)\b/i);
  if (examMatch?.[1] && examMatch?.[2]) {
    push(
      'schedule',
      examMatch[1],
      `User's ${examMatch[1].toLowerCase()} is on ${examMatch[2]}.`,
      'neutral',
    );
  }

  // Name / identity (first name only)
  const nameMatch = trimmed.match(/\b(?:my name is|i am called|mera naam)\s+([A-Z]?[a-z]{2,20})(?:\s+hai)?\b/i);
  if (nameMatch?.[1] && !/^(a|the|so|very|just|really|going|trying|happy|sad|tired|back|here|ready)$/i.test(nameMatch[1])) {
    const cap = nameMatch[1].charAt(0).toUpperCase() + nameMatch[1].slice(1).toLowerCase();
    push('identity', 'user_name', `User's name is ${cap}.`, 'neutral');
  }

  // Study level / subject focus
  const studyMatch = trimmed.match(/\bi(?:'m| am)\s+(?:in|studying)\s+(class\s+\d{1,2}|grade\s+\d{1,2}|college|[a-z]+\s+engineering|b\.?tech|bca|mbbs)\b/i);
  if (studyMatch?.[1]) {
    push('study', 'level', `User is studying ${studyMatch[1].trim()}.`, 'neutral');
  }

  // Positive preference / habit
  const likeMatch = trimmed.match(/\bi\s+(?:really\s+)?(?:love|like|enjoy)\s+([a-z][a-z\s]{2,28})/i);
  if (likeMatch?.[1]) {
    const topic = likeMatch[1].replace(/\b(to|it|that|this|very|much)\b.*$/i, '').trim();
    if (topic.length >= 3) {
      push('preference', topic, `User likes ${topic}.`, 'positive');
    }
  }

  // Negative preference / dislike
  const dislikeMatch = trimmed.match(/\bi\s+(?:don'?t|do not|never|hate)\s+(?:like\s+|drink\s+|eat\s+|enjoy\s+)?([a-z][a-z\s]{2,28})/i);
  if (dislikeMatch?.[1]) {
    const topic = dislikeMatch[1].replace(/\b(to|it|that|this|anymore|very|much)\b.*$/i, '').trim();
    if (topic.length >= 3) {
      push('preference', topic, `User dislikes or avoids ${topic}.`, 'negative');
    }
  }

  // Wake-up / routine habit
  const wakeMatch = trimmed.match(/\bi\s+(?:always\s+|usually\s+|never\s+)?wake\s+up\s+(?:early|at\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/i);
  if (wakeMatch?.[0]) {
    const neg = /\bnever\b/i.test(wakeMatch[0]);
    push('habit', 'wake_up', `Routine note: ${wakeMatch[0].trim()}.`, neg ? 'negative' : 'positive');
  }

  return found;
}

export function mergeMemories(existing: MemoryFact[], incoming: MemoryFact[]): MemoryFact[] {
  if (incoming.length === 0) return existing;
  const map = new Map<string, MemoryFact>();
  for (const item of existing) {
    map.set(item.key, item);
  }
  for (const item of incoming) {
    const prev = map.get(item.key);
    map.set(item.key, prev ? { ...item, createdAt: item.createdAt, lastUsedAt: prev.lastUsedAt } : item);
  }
  return Array.from(map.values())
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, MAX_MEMORY_FACTS);
}

/**
 * Selects up to 3 relevant memories for Memory Mirror Mode without being creepy or repetitive.
 */
export function selectRelevantMemories(
  memories: MemoryFact[],
  currentMessage: string,
  now = Date.now(),
): MemoryFact[] {
  if (memories.length === 0) return [];
  const lower = currentMessage.toLowerCase();
  const words = lower.split(/[^a-z0-9]+/).filter((w) => w.length >= 3);

  const scored = memories.map((mem) => {
    let score = 0;
    const hay = `${mem.summary} ${mem.key}`.toLowerCase();
    for (const w of words) {
      if (hay.includes(w)) score += 3;
    }
    if (mem.category === 'identity') score += 2;
    if (mem.category === 'study') score += 1.5;
    if (mem.category === 'goal' && /\b(hi|hello|hey|today|update|how are|kya haal)\b/i.test(lower)) {
      score += 2;
    }
    // Gently de-prioritize memories referenced very recently (< 10 min)
    if (mem.lastUsedAt && now - mem.lastUsedAt < 10 * 60 * 1000) {
      score -= 1.5;
    }
    return { mem, score };
  });

  return scored
    .filter((s) => s.score >= 1.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((s) => s.mem);
}

/**
 * Soft Contradiction Catcher: compares the user's new statement gently against saved memories.
 * Never lectures or judges—surfaces a light, friendly check-in note.
 */
export function detectSoftContradictions(
  memories: MemoryFact[],
  currentMessage: string,
): ContradictionNote[] {
  const lower = currentMessage.toLowerCase().trim();
  if (!lower || lower.length < 6) return [];

  const notes: ContradictionNote[] = [];

  for (const mem of memories) {
    // 1. Schedule change (e.g. exam day moved)
    if (mem.category === 'schedule') {
      const subject = mem.key.replace(/^schedule:/, '').replace(/_/g, ' ');
      const newSchedule = currentMessage.match(
        new RegExp(`\\b(?:my|mera|meri)\\s+${subject}\\s+(?:is\\s+|hai\\s+)?(?:on\\s+|ko\\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|kal|next week)\\b`, 'i'),
      );
      if (newSchedule?.[1]) {
        const prevDayMatch = mem.summary.match(/is on ([a-z ]+)\.$/i);
        const prevDay = prevDayMatch?.[1]?.trim().toLowerCase();
        const nextDay = newSchedule[1].trim().toLowerCase();
        if (prevDay && prevDay !== nextDay) {
          notes.push({
            memoryId: mem.id,
            previousStatement: mem.summary,
            currentStatement: currentMessage.slice(0, 120),
            gentlePrompt: `Earlier the user mentioned "${mem.summary}" and now said it's on ${newSchedule[1]}. Lightly confirm if it got moved—warm, zero judgment.`,
          });
        }
      }
    }

    // 2. Preference flip (disliked before, loves/needs now, or vice versa)
    if (mem.category === 'preference') {
      const topic = mem.key.replace(/^preference:/, '').replace(/_/g, ' ');
      if (topic.length >= 3 && lower.includes(topic)) {
        const saysPositive = /\b(love|like|enjoy|need|drink|eat|always)\b/i.test(lower) && !/\b(don'?t|do not|never|hate|not)\b/i.test(lower);
        const saysNegative = /\b(don'?t like|do not like|hate|never|quit|stopped)\b/i.test(lower);
        if (mem.polarity === 'negative' && saysPositive) {
          notes.push({
            memoryId: mem.id,
            previousStatement: mem.summary,
            currentStatement: currentMessage.slice(0, 120),
            gentlePrompt: `Earlier the user said "${mem.summary}" and now sounds positive about ${topic}. You may lightly mention it with warmth and curiosity, never judgment.`,
          });
        } else if (mem.polarity === 'positive' && saysNegative) {
          notes.push({
            memoryId: mem.id,
            previousStatement: mem.summary,
            currentStatement: currentMessage.slice(0, 120),
            gentlePrompt: `Earlier the user said "${mem.summary}" and now feels the opposite about ${topic}. Gently check in if things changed, zero lecture.`,
          });
        }
      }
    }

    // 3. Routine / wake-up flip
    if (mem.key === 'habit:wake_up' && /\bwake\s+up\b/i.test(lower)) {
      const saysEarlyNow = /\bwake\s+up\s+(?:early|at\s+[4567](?::\d{2})?\s*am)\b/i.test(lower) && !/\b(hate|never|can'?t)\b/i.test(lower);
      const saysHateEarly = /\b(hate|never|can'?t)\s+wak(?:e|ing)\s+up\s+early\b/i.test(lower);
      if ((mem.polarity === 'negative' && saysEarlyNow) || (mem.polarity === 'positive' && saysHateEarly)) {
        notes.push({
          memoryId: mem.id,
          previousStatement: mem.summary,
          currentStatement: currentMessage.slice(0, 120),
          gentlePrompt: `Earlier the user mentioned "${mem.summary}" and now says something different about waking up. You can lightly smile and ask what changed, no lecturing.`,
        });
      }
    }

    if (notes.length >= 2) break;
  }

  return notes;
}

/**
 * Silent Intent Detection: when user sends only an image, a bare link, or an unclear short note,
 * infer the most helpful action from attachments + recent mode/conversation context.
 */
export function detectSilentIntent(params: {
  text: string;
  attachments?: Array<{ kind: 'image' | 'video' | 'document' | 'text'; name?: string }>;
  recentMode?: string;
  lastAssistantMessage?: string;
}): SilentIntentResult {
  const trimmed = params.text.trim();
  const attachments = params.attachments ?? [];
  const hasImage = attachments.some((a) => a.kind === 'image');
  const hasOtherAttachment = attachments.some((a) => a.kind !== 'image');

  const isUrlOnly = /^https?:\/\/\S+$/i.test(trimmed);
  const isVeryShort = trimmed.length <= 12 && /^(|\?+|\.{1,}|ye|yeh|this|look|dekho|dekh|check|hmm+|oh|huh|help|fix|what|kya|batao|explain)$/i.test(trimmed);

  if (hasImage && (!trimmed || isVeryShort)) {
    const contextHint =
      params.recentMode === 'homework' || params.recentMode === 'classwork'
        ? 'The student likely uploaded a homework/classwork question or textbook page. Solve/explain it clearly step by step.'
        : 'Identify what is shown in the image (e.g., math problem, code error, diagram, product, or note) and immediately give the most helpful answer, fix, or explanation without asking them to repeat what they want.';
    return {
      isSilentOrUnclear: true,
      kind: 'image_only',
      inferredIntent: 'Understand and act on the attached image directly.',
      guidanceForModel: contextHint,
    };
  }

  if (hasOtherAttachment && (!trimmed || isVeryShort)) {
    return {
      isSilentOrUnclear: true,
      kind: 'attachment_only',
      inferredIntent: 'Summarize and extract the key action/answer from the attached file.',
      guidanceForModel:
        'The user shared a file without much text. Briefly summarize what it is, highlight the key takeaways or issues, and offer the most useful next step.',
    };
  }

  if (isUrlOnly) {
    return {
      isSilentOrUnclear: true,
      kind: 'link_only',
      inferredIntent: 'Inspect/summarize the link and explain what matters.',
      guidanceForModel:
        'The user shared only a link. Use available search/URL context to summarize what the link is about, give key points clearly, and ask one brief follow-up if helpful.',
    };
  }

  if (isVeryShort && params.lastAssistantMessage) {
    return {
      isSilentOrUnclear: true,
      kind: 'short_unclear',
      inferredIntent: 'Follow up naturally from the previous turn.',
      guidanceForModel:
        'The user sent a very short or unclear note. Infer their likely meaning from the previous turn, answer helpfully right away, and keep it warm and brief.',
    };
  }

  return {
    isSilentOrUnclear: false,
    kind: 'normal',
    inferredIntent: '',
    guidanceForModel: '',
  };
}

export function buildTurnIntelligenceContext(params: {
  state: UserIntelligenceState;
  userText: string;
  attachments?: Array<{ kind: 'image' | 'video' | 'document' | 'text'; name?: string }>;
  recentMode?: string;
  lastAssistantMessage?: string;
}): {
  nextState: UserIntelligenceState;
  context: TurnIntelligenceContext;
} {
  const now = Date.now();
  const nextEmotion = advanceEmotionState(params.state.emotion, params.userText, now);
  const contradictions = params.state.enabled
    ? detectSoftContradictions(params.state.memories, params.userText)
    : [];
  const relevant = params.state.enabled
    ? selectRelevantMemories(params.state.memories, params.userText, now)
    : [];
  const newMemories = params.state.enabled ? extractMemoryFacts(params.userText, now) : [];
  const merged = mergeMemories(params.state.memories, newMemories).map((m) =>
    relevant.some((r) => r.id === m.id) ? { ...m, lastUsedAt: now } : m,
  );
  const silentIntent = detectSilentIntent({
    text: params.userText,
    attachments: params.attachments,
    recentMode: params.recentMode,
    lastAssistantMessage: params.lastAssistantMessage,
  });

  return {
    nextState: {
      enabled: params.state.enabled,
      emotion: nextEmotion,
      memories: merged,
      updatedAt: now,
    },
    context: {
      activeMood: nextEmotion.activeMood,
      moodContinuationNote: buildMoodGuidance(nextEmotion),
      relevantMemories: relevant.map((m) => m.summary),
      silentIntent,
      contradictions,
    },
  };
}

const MEMORY_MIRROR_PATTERNS: RegExp[] = [
  /\bwhat\s+do\s+you\s+(?:remember|know)\s+about\s+me\b/i,
  /\b(?:show|list|view|tell\s+me)\s+(?:all\s+)?(?:my\s+)?memor(?:y|ies)\b/i,
  /\bmemory\s+mirror\b/i,
  /\bmy\s+(?:saved\s+)?memory\s+summary\b/i,
  /\bmere\s+(?:baare|bare)\s+(?:mein|me)\s+(?:kya|kitna)\s+(?:yaad|pata)\b/i,
  /\btumhe\s+mere\s+(?:baare|bare)\s+(?:mein|me)\s+kya\b/i,
  /\bkya\s+yaad\s+hai\s+(?:mere|tumhe)\b/i,
];

/** Detects when the user asks AUREX what it remembers about them (English or Hinglish). */
export function isMemoryMirrorQuery(text: string): boolean {
  const cleaned = text.trim();
  if (!cleaned || cleaned.length > 160) return false;
  return MEMORY_MIRROR_PATTERNS.some((re) => re.test(cleaned));
}

const MEMORY_CATEGORY_LABELS: Record<MemoryCategory, string> = {
  identity: 'Identity',
  goal: 'Goals',
  study: 'Study',
  preference: 'Preferences',
  habit: 'Habits',
  schedule: 'Schedule',
};

/** Builds a clean, organized Memory Mirror summary of saved user facts and recent mood trend. */
export function buildMemoryMirrorSummary(state: UserIntelligenceState): string {
  if (!state.enabled) {
    return [
      '### Memory Mirror',
      '',
      'Memory & Mood Tracking is currently **paused**. You can turn it back on anytime in **Settings → Preferences**.',
    ].join('\n');
  }

  const lines: string[] = ['### Memory Mirror', ''];

  if (state.memories.length === 0) {
    lines.push(
      "I haven't saved any personal notes about you yet. As we chat about your goals, study focus, schedule, or preferences, I'll remember the helpful details automatically (never passwords, OTPs, or private keys).",
    );
  } else {
    lines.push("Here's what I currently remember about you:");
    lines.push('');

    const grouped = new Map<MemoryCategory, MemoryFact[]>();
    for (const mem of state.memories) {
      const list = grouped.get(mem.category) ?? [];
      list.push(mem);
      grouped.set(mem.category, list);
    }

    const order: MemoryCategory[] = ['identity', 'goal', 'study', 'schedule', 'preference', 'habit'];
    for (const cat of order) {
      const items = grouped.get(cat);
      if (!items || items.length === 0) continue;
      lines.push(`**${MEMORY_CATEGORY_LABELS[cat]}**`);
      for (const item of items) {
        lines.push(`- ${item.summary}`);
      }
      lines.push('');
    }
  }

  // Recent mood trend from Emotion Timeline
  const recentMoods = state.emotion.timeline
    .slice(-5)
    .map((e) => e.emotion)
    .filter((e) => e !== 'neutral');
  const uniqueRecent = Array.from(new Set(recentMoods));

  lines.push('**Mood Timeline**');
  lines.push(
    `- Active tone: **${state.emotion.activeMood}**${
      uniqueRecent.length > 0 ? ` (recent: ${uniqueRecent.join(' → ')})` : ''
    }`,
  );
  lines.push('');
  lines.push('_You can delete any saved memory anytime in **Settings → Preferences**._');

  return lines.join('\n');
}
