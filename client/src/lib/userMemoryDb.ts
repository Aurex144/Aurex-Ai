import type { User } from 'firebase/auth';
import {
  createEmptyIntelligenceState,
  MAX_EMOTION_TIMELINE,
  MAX_MEMORY_FACTS,
  type EmotionEntry,
  type MemoryFact,
  type UserIntelligenceState,
} from './aurexIntelligence';
import { getFirebaseDb, handleFirestoreError, OperationType } from './firebase';

function localKeyForUid(uid: string | null): string {
  return `aurex_intelligence_v1_${uid || 'guest'}`;
}

export function loadLocalIntelligenceState(uid: string | null): UserIntelligenceState {
  try {
    const raw = localStorage.getItem(localKeyForUid(uid));
    if (!raw) return createEmptyIntelligenceState();
    const parsed = JSON.parse(raw) as Partial<UserIntelligenceState>;
    const base = createEmptyIntelligenceState();
    return {
      enabled: parsed.enabled !== false,
      emotion: {
        activeMood: parsed.emotion?.activeMood ?? base.emotion.activeMood,
        repliesInMood:
          typeof parsed.emotion?.repliesInMood === 'number' ? parsed.emotion.repliesInMood : 0,
        pendingMood: parsed.emotion?.pendingMood ?? null,
        pendingCount:
          typeof parsed.emotion?.pendingCount === 'number' ? parsed.emotion.pendingCount : 0,
        timeline: Array.isArray(parsed.emotion?.timeline)
          ? (parsed.emotion.timeline.slice(-MAX_EMOTION_TIMELINE) as EmotionEntry[])
          : [],
      },
      memories: Array.isArray(parsed.memories)
        ? (parsed.memories.slice(0, MAX_MEMORY_FACTS) as MemoryFact[])
        : [],
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return createEmptyIntelligenceState();
  }
}

export function saveLocalIntelligenceState(uid: string | null, state: UserIntelligenceState): void {
  try {
    localStorage.setItem(localKeyForUid(uid), JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function clearLocalIntelligenceState(uid: string | null): void {
  try {
    localStorage.removeItem(localKeyForUid(uid));
  } catch {
    // ignore
  }
}

export async function loadCloudIntelligenceState(user: User): Promise<UserIntelligenceState | null> {
  const path = `users/${user.uid}/memory/state`;
  try {
    const [db, { doc, getDoc }] = await Promise.all([
      getFirebaseDb(),
      import('firebase/firestore'),
    ]);
    const snap = await getDoc(doc(db, 'users', user.uid, 'memory', 'state'));
    if (!snap.exists()) return null;
    const data = snap.data() as {
      enabled?: boolean;
      activeMood?: string;
      repliesInMood?: number;
      emotionTimeline?: EmotionEntry[];
      memories?: MemoryFact[];
    };
    const base = createEmptyIntelligenceState();
    return {
      enabled: data.enabled !== false,
      emotion: {
        activeMood: (data.activeMood as UserIntelligenceState['emotion']['activeMood']) ?? base.emotion.activeMood,
        repliesInMood: typeof data.repliesInMood === 'number' ? data.repliesInMood : 0,
        pendingMood: null,
        pendingCount: 0,
        timeline: Array.isArray(data.emotionTimeline)
          ? data.emotionTimeline.slice(-MAX_EMOTION_TIMELINE)
          : [],
      },
      memories: Array.isArray(data.memories) ? data.memories.slice(0, MAX_MEMORY_FACTS) : [],
      updatedAt: Date.now(),
    };
  } catch (err) {
    console.warn('[memory] Falling back to local memory:', err);
    return null;
  }
}

export async function saveCloudIntelligenceState(
  user: User,
  state: UserIntelligenceState,
): Promise<void> {
  const path = `users/${user.uid}/memory/state`;
  try {
    const [db, { doc, serverTimestamp, setDoc }] = await Promise.all([
      getFirebaseDb(),
      import('firebase/firestore'),
    ]);
    await setDoc(doc(db, 'users', user.uid, 'memory', 'state'), {
      uid: user.uid,
      enabled: Boolean(state.enabled),
      activeMood: state.emotion.activeMood,
      repliesInMood: Math.max(0, Math.min(9999, Math.round(state.emotion.repliesInMood))),
      emotionTimeline: state.emotion.timeline.slice(-MAX_EMOTION_TIMELINE).map((e) => ({
        emotion: String(e.emotion),
        confidence: Number(e.confidence.toFixed(2)),
        at: Math.round(e.at),
        excerpt: String(e.excerpt).slice(0, 80),
      })),
      memories: state.memories.slice(0, MAX_MEMORY_FACTS).map((m) => ({
        id: String(m.id).slice(0, 80),
        key: String(m.key).slice(0, 80),
        category: String(m.category).slice(0, 24),
        summary: String(m.summary).slice(0, 140),
        rawText: String(m.rawText).slice(0, 160),
        polarity: m.polarity ?? 'neutral',
        createdAt: Math.round(m.createdAt),
        ...(typeof m.lastUsedAt === 'number' ? { lastUsedAt: Math.round(m.lastUsedAt) } : {}),
      })),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
