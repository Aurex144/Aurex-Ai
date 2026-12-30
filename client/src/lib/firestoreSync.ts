import type { User } from 'firebase/auth';
import type { ChatRecord, MessageRecord, MessageSourceLink } from './db';
import type { EffectsLevel } from './effects';
import { getFirebaseDb, handleFirestoreError, OperationType } from './firebase';
import type { HomeworkLevel, HomeworkStyle } from './homework';
import type { Lang } from './i18n';
import type { NewsRegion } from './newsRegion';
import type { ThemePreference } from './theme';

export const FIRESTORE_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;
export const MAX_ID_LEN = 128;
export const MAX_DISPLAY_NAME_LEN = 120;
export const MAX_TITLE_LEN = 120;
export const MAX_CONTENT_LEN = 20000;
export const MAX_SOURCES_LEN = 12;

export interface SyncedUserPreferences {
  lang: Lang;
  newsRegion: NewsRegion;
  theme: ThemePreference;
  effects: EffectsLevel;
  hwLevel: HomeworkLevel;
  hwStyle: HomeworkStyle;
}

async function getFirestoreSdk() {
  const [db, fs] = await Promise.all([getFirebaseDb(), import('firebase/firestore')]);
  return { db, fs };
}

export function sanitizeFirestoreId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, MAX_ID_LEN);
  return cleaned.length > 0 && FIRESTORE_ID_REGEX.test(cleaned)
    ? cleaned
    : `${fallbackPrefix}_${Date.now()}`;
}

export function buildUserProfilePayload(
  user: Pick<User, 'uid' | 'displayName' | 'email' | 'photoURL'>,
  prefs: SyncedUserPreferences,
) {
  const uid = sanitizeFirestoreId(user.uid, 'user');
  const rawName = (user.displayName || user.email?.split('@')[0] || 'AUREX User').trim();
  const displayName = rawName.slice(0, MAX_DISPLAY_NAME_LEN) || 'AUREX User';

  const payload: Record<string, unknown> = {
    uid,
    displayName,
    lang: prefs.lang,
    newsRegion: prefs.newsRegion,
    theme: prefs.theme,
    effects: prefs.effects,
    hwLevel: prefs.hwLevel,
    hwStyle: prefs.hwStyle,
  };

  if (user.email) {
    payload.email = user.email.trim().slice(0, 254);
  }
  if (user.photoURL) {
    payload.photoUrl = user.photoURL.trim().slice(0, 500);
  }
  return payload;
}

export function buildUserChatPayload(uid: string, chat: ChatRecord) {
  const cleanUid = sanitizeFirestoreId(uid, 'user');
  const cleanId = sanitizeFirestoreId(chat.id, 'chat');
  const title = (chat.title || 'New chat').trim().slice(0, MAX_TITLE_LEN) || 'New chat';
  const allowedModes = new Set([
    'chat',
    'homework',
    'classwork',
    'image',
    'video',
    'animate',
    'tasks',
  ]);
  const mode = chat.mode && allowedModes.has(chat.mode) ? chat.mode : 'chat';

  return {
    id: cleanId,
    ownerId: cleanUid,
    title,
    mode,
  };
}

export function sanitizeSourcesForFirestore(
  sources?: MessageSourceLink[],
): MessageSourceLink[] | undefined {
  if (!Array.isArray(sources) || sources.length === 0) return undefined;
  return sources.slice(0, MAX_SOURCES_LEN).map((src) => ({
    url: String(src.url || '').slice(0, 1000),
    ...(src.title ? { title: String(src.title).slice(0, 300) } : {}),
    ...(src.sourceName ? { sourceName: String(src.sourceName).slice(0, 120) } : {}),
    ...(src.ageLabel ? { ageLabel: String(src.ageLabel).slice(0, 40) } : {}),
    ...(typeof src.publishedAt === 'number' ? { publishedAt: src.publishedAt } : {}),
  }));
}

export function buildUserMessagePayload(uid: string, message: MessageRecord) {
  const cleanUid = sanitizeFirestoreId(uid, 'user');
  const cleanChatId = sanitizeFirestoreId(message.chatId, 'chat');
  const cleanId = sanitizeFirestoreId(message.id, 'msg');
  const content = String(message.content || '').slice(0, MAX_CONTENT_LEN);

  const payload: Record<string, unknown> = {
    id: cleanId,
    ownerId: cleanUid,
    chatId: cleanChatId,
    role: message.role === 'assistant' ? 'assistant' : 'user',
    content,
  };

  if (typeof message.offTopic === 'boolean') {
    payload.offTopic = message.offTopic;
  }
  const sources = sanitizeSourcesForFirestore(message.sources);
  if (sources && sources.length > 0) {
    payload.sources = sources;
  }
  if (message.imageId) {
    payload.imageId = sanitizeFirestoreId(message.imageId, 'img');
  }
  return payload;
}

function timestampToMs(val: unknown): number {
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'number') return val;
  return Date.now();
}

const ensuredUserProfiles = new Set<string>();
const pendingUserProfiles = new Map<string, Promise<void>>();
const ensuredChatPaths = new Set<string>();

function isPermissionDeniedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = String((err as { code?: unknown }).code ?? '');
  const msg = String((err as { message?: unknown }).message ?? '');
  return code === 'permission-denied' || /Missing or insufficient permissions/i.test(msg);
}

async function getCurrentAuthUser(): Promise<User | null> {
  try {
    const { getCurrentFirebaseUser } = await import('./firebase');
    return getCurrentFirebaseUser();
  } catch {
    return null;
  }
}

async function ensureParentUserDocExists(uid: string): Promise<void> {
  if (ensuredUserProfiles.has(uid)) return;
  const inflight = pendingUserProfiles.get(uid);
  if (inflight) {
    await inflight;
    return;
  }

  const task = (async () => {
    const { db, fs } = await getFirestoreSdk();
    const ref = fs.doc(db, 'users', uid);
    const snap = await fs.getDoc(ref);
    if (snap.exists()) {
      ensuredUserProfiles.add(uid);
      return;
    }
    const authUser = await getCurrentAuthUser();
    const base = buildUserProfilePayload(
      {
        uid,
        displayName: authUser?.displayName ?? null,
        email: authUser?.email ?? null,
        photoURL: authUser?.photoURL ?? null,
      },
      {
        lang: 'en',
        newsRegion: 'world',
        theme: 'dark',
        effects: 'light',
        hwLevel: '9-10',
        hwStyle: 'full',
      },
    );
    await fs.setDoc(ref, {
      ...base,
      createdAt: fs.serverTimestamp(),
      updatedAt: fs.serverTimestamp(),
    });
    ensuredUserProfiles.add(uid);
  })().finally(() => {
    pendingUserProfiles.delete(uid);
  });

  pendingUserProfiles.set(uid, task);
  await task;
}

async function ensureParentChatDocExists(
  uid: string,
  chatId: string,
  parentChat?: Partial<Pick<ChatRecord, 'title' | 'mode'>>,
): Promise<void> {
  const key = `${uid}/${chatId}`;
  if (ensuredChatPaths.has(key)) return;

  const { db, fs } = await getFirestoreSdk();
  const chatRef = fs.doc(db, 'users', uid, 'chats', chatId);
  const snap = await fs.getDoc(chatRef);
  if (snap.exists()) {
    ensuredChatPaths.add(key);
    return;
  }

  await ensureParentUserDocExists(uid);
  const payload = buildUserChatPayload(uid, {
    id: chatId,
    title: parentChat?.title || 'New chat',
    mode: parentChat?.mode || 'chat',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });
  await fs.setDoc(chatRef, {
    ...payload,
    createdAt: fs.serverTimestamp(),
    updatedAt: fs.serverTimestamp(),
  });
  ensuredChatPaths.add(key);
}

export async function ensureCloudUserProfile(
  user: User,
  localPrefs: SyncedUserPreferences,
): Promise<Partial<SyncedUserPreferences> | null> {
  const uid = sanitizeFirestoreId(user.uid, 'user');
  const path = `users/${uid}`;

  try {
    const { db, fs } = await getFirestoreSdk();
    const ref = fs.doc(db, 'users', uid);
    const snap = await fs.getDoc(ref);
    const base = buildUserProfilePayload(user, localPrefs);
    if (!snap.exists()) {
      await fs.setDoc(ref, {
        ...base,
        createdAt: fs.serverTimestamp(),
        updatedAt: fs.serverTimestamp(),
      });
      ensuredUserProfiles.add(uid);
      return null;
    }

    ensuredUserProfiles.add(uid);
    const data = snap.data() as Partial<SyncedUserPreferences>;
    return {
      lang: data.lang,
      newsRegion: data.newsRegion,
      theme: data.theme,
      effects: data.effects,
      hwLevel: data.hwLevel,
      hwStyle: data.hwStyle,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateCloudUserPreferences(
  user: User,
  prefs: SyncedUserPreferences,
): Promise<void> {
  const uid = sanitizeFirestoreId(user.uid, 'user');
  const path = `users/${uid}`;
  const payload = buildUserProfilePayload(user, prefs);

  try {
    const { db, fs } = await getFirestoreSdk();
    const ref = fs.doc(db, 'users', uid);
    const snap = await fs.getDoc(ref);
    if (!snap.exists()) {
      await fs.setDoc(ref, {
        ...payload,
        createdAt: fs.serverTimestamp(),
        updatedAt: fs.serverTimestamp(),
      });
      ensuredUserProfiles.add(uid);
      return;
    }
    ensuredUserProfiles.add(uid);
    await fs.updateDoc(ref, {
      displayName: payload.displayName,
      ...(payload.email ? { email: payload.email } : {}),
      ...(payload.photoUrl ? { photoUrl: payload.photoUrl } : {}),
      lang: payload.lang,
      newsRegion: payload.newsRegion,
      theme: payload.theme,
      effects: payload.effects,
      hwLevel: payload.hwLevel,
      hwStyle: payload.hwStyle,
      updatedAt: fs.serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncChatToCloud(uid: string, chat: ChatRecord): Promise<void> {
  const cleanUid = sanitizeFirestoreId(uid, 'user');
  const cleanChatId = sanitizeFirestoreId(chat.id, 'chat');
  const path = `users/${cleanUid}/chats/${cleanChatId}`;
  const payload = buildUserChatPayload(cleanUid, chat);

  const writeChat = async () => {
    const { db, fs } = await getFirestoreSdk();
    const ref = fs.doc(db, 'users', cleanUid, 'chats', cleanChatId);
    const snap = await fs.getDoc(ref);
    if (!snap.exists()) {
      await ensureParentUserDocExists(cleanUid);
      await fs.setDoc(ref, {
        ...payload,
        createdAt: fs.serverTimestamp(),
        updatedAt: fs.serverTimestamp(),
      });
    } else {
      await fs.updateDoc(ref, {
        title: payload.title,
        mode: payload.mode,
        updatedAt: fs.serverTimestamp(),
      });
    }
    ensuredChatPaths.add(`${cleanUid}/${cleanChatId}`);
  };

  try {
    await writeChat();
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        ensuredUserProfiles.delete(cleanUid);
        await ensureParentUserDocExists(cleanUid);
        await writeChat();
        return;
      } catch (retryError) {
        handleFirestoreError(retryError, OperationType.WRITE, path);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteChatFromCloud(uid: string, chatId: string): Promise<void> {
  const cleanUid = sanitizeFirestoreId(uid, 'user');
  const cleanChatId = sanitizeFirestoreId(chatId, 'chat');
  const messagesPath = `users/${cleanUid}/chats/${cleanChatId}/messages`;
  const chatPath = `users/${cleanUid}/chats/${cleanChatId}`;

  try {
    const { db, fs } = await getFirestoreSdk();
    const chatRef = fs.doc(db, 'users', cleanUid, 'chats', cleanChatId);
    const msgsQuery = fs.query(
      fs.collection(db, 'users', cleanUid, 'chats', cleanChatId, 'messages'),
      fs.where('ownerId', '==', cleanUid),
      fs.limit(100),
    );
    const [chatSnap, msgsSnap] = await Promise.all([
      fs.getDoc(chatRef),
      fs.getDocs(msgsQuery),
    ]);
    if (!msgsSnap.empty) {
      const batch = fs.writeBatch(db);
      msgsSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    if (chatSnap.exists()) {
      await fs.deleteDoc(chatRef);
    }
    ensuredChatPaths.delete(`${cleanUid}/${cleanChatId}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${chatPath} (${messagesPath})`);
  }
}

export async function syncMessageToCloud(
  uid: string,
  message: MessageRecord,
  parentChat?: Partial<Pick<ChatRecord, 'title' | 'mode'>>,
): Promise<void> {
  const cleanUid = sanitizeFirestoreId(uid, 'user');
  const cleanChatId = sanitizeFirestoreId(message.chatId, 'chat');
  const cleanMsgId = sanitizeFirestoreId(message.id, 'msg');
  const path = `users/${cleanUid}/chats/${cleanChatId}/messages/${cleanMsgId}`;
  const payload = buildUserMessagePayload(cleanUid, message);

  const writeMessage = async () => {
    const { db, fs } = await getFirestoreSdk();
    await ensureParentChatDocExists(cleanUid, cleanChatId, parentChat);
    const ref = fs.doc(db, 'users', cleanUid, 'chats', cleanChatId, 'messages', cleanMsgId);
    const snap = await fs.getDoc(ref);
    if (!snap.exists()) {
      await fs.setDoc(ref, {
        ...payload,
        createdAt: fs.serverTimestamp(),
      });
    } else {
      await fs.updateDoc(ref, {
        content: payload.content,
        ...(typeof payload.offTopic === 'boolean' ? { offTopic: payload.offTopic } : {}),
        ...(payload.sources ? { sources: payload.sources } : {}),
        ...(payload.imageId ? { imageId: payload.imageId } : {}),
      });
    }
  };

  try {
    await writeMessage();
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        ensuredUserProfiles.delete(cleanUid);
        ensuredChatPaths.delete(`${cleanUid}/${cleanChatId}`);
        await ensureParentChatDocExists(cleanUid, cleanChatId, parentChat);
        await writeMessage();
        return;
      } catch (retryError) {
        handleFirestoreError(retryError, OperationType.WRITE, path);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCloudChats(uid: string): Promise<ChatRecord[]> {
  const cleanUid = sanitizeFirestoreId(uid, 'user');
  const path = `users/${cleanUid}/chats`;
  try {
    const { db, fs } = await getFirestoreSdk();
    const q = fs.query(
      fs.collection(db, 'users', cleanUid, 'chats'),
      fs.where('ownerId', '==', cleanUid),
      fs.limit(50),
    );
    const snap = await fs.getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: String(data.id || d.id),
          title: String(data.title || 'New chat'),
          mode: (
            ['chat', 'homework', 'classwork', 'image', 'video', 'animate', 'tasks'].includes(
              String(data.mode),
            )
              ? String(data.mode)
              : 'chat'
          ) as ChatRecord['mode'],
          createdAt: timestampToMs(data.createdAt),
          updatedAt: timestampToMs(data.updatedAt),
        } satisfies ChatRecord;
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadCloudMessages(uid: string, chatId: string): Promise<MessageRecord[]> {
  const cleanUid = sanitizeFirestoreId(uid, 'user');
  const cleanChatId = sanitizeFirestoreId(chatId, 'chat');
  const path = `users/${cleanUid}/chats/${cleanChatId}/messages`;

  try {
    const { db, fs } = await getFirestoreSdk();
    const q = fs.query(
      fs.collection(db, 'users', cleanUid, 'chats', cleanChatId, 'messages'),
      fs.where('ownerId', '==', cleanUid),
      fs.limit(100),
    );
    const snap = await fs.getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: String(data.id || d.id),
          chatId: String(data.chatId || cleanChatId),
          role: data.role === 'assistant' ? 'assistant' : 'user',
          content: String(data.content || ''),
          createdAt: timestampToMs(data.createdAt),
          ...(typeof data.offTopic === 'boolean' ? { offTopic: data.offTopic } : {}),
          ...(Array.isArray(data.sources) ? { sources: data.sources as MessageSourceLink[] } : {}),
          ...(typeof data.imageId === 'string' && data.imageId ? { imageId: data.imageId } : {}),
        } satisfies MessageRecord;
      })
      .sort((a, b) => a.createdAt - b.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
