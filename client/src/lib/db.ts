import type { ImageAspect, ImageProvider, ImageStyle } from '../features/image/types';
import type { ChatMode } from './homework';

export interface ChatRecord {
  id: string;
  title: string;
  mode?: ChatMode;
  createdAt: number;
  updatedAt: number;
}

export interface MessageAttachmentMeta {
  name: string;
  mimeType: string;
  kind: 'image' | 'video' | 'document' | 'text';
  previewUrl?: string;
}

export interface MessageSourceLink {
  url: string;
  title?: string;
  sourceName?: string;
  ageLabel?: string;
  publishedAt?: number;
}

export interface ImageRecord {
  id: string;
  chatId: string;
  messageId: string;
  prompt: string;
  fullPrompt?: string;
  aspect: ImageAspect;
  style: ImageStyle;
  provider: ImageProvider;
  mime: string;
  blob: Blob;
  createdAt: number;
}

export interface MessageRecord {
  id: string;
  chatId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  offTopic?: boolean;
  attachments?: MessageAttachmentMeta[];
  sources?: MessageSourceLink[];
  imageId?: string;
}

const DB_NAME = 'opex';
const DB_VERSION = 3;
const STORE_CHATS = 'chats';
const STORE_MESSAGES = 'messages';
const STORE_IMAGES = 'images';
const INDEX_CHAT_CREATED = 'chatId_createdAt';
const INDEX_IMAGE_CHAT = 'chatId';
const INDEX_IMAGE_MESSAGE = 'messageId';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (event) => {
      const db = req.result;
      const oldVersion = event.oldVersion;

      if (!db.objectStoreNames.contains(STORE_CHATS)) {
        const chats = db.createObjectStore(STORE_CHATS, { keyPath: 'id' });
        chats.createIndex('updatedAt', 'updatedAt', { unique: false });
      } else if (oldVersion < 2 && req.transaction) {
        // Migrate v1 chats without losing any existing chat or message data
        const chatStore = req.transaction.objectStore(STORE_CHATS);
        const cursorReq = chatStore.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor) return;
          const val = cursor.value as ChatRecord;
          if (!val.mode) {
            cursor.update({ ...val, mode: 'chat' });
          }
          cursor.continue();
        };
      }

      if (!db.objectStoreNames.contains(STORE_MESSAGES)) {
        const messages = db.createObjectStore(STORE_MESSAGES, { keyPath: 'id' });
        messages.createIndex(INDEX_CHAT_CREATED, ['chatId', 'createdAt'], { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_IMAGES)) {
        const images = db.createObjectStore(STORE_IMAGES, { keyPath: 'id' });
        images.createIndex(INDEX_IMAGE_CHAT, 'chatId', { unique: false });
        images.createIndex(INDEX_IMAGE_MESSAGE, 'messageId', { unique: false });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });

  return dbPromise;
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function autoTitleFromMessage(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return 'New chat';
  if (normalized.length <= 40) return normalized;
  return `${normalized.slice(0, 39).trimEnd()}…`;
}

export async function listChats(): Promise<ChatRecord[]> {
  const db = await openDb();
  const tx = db.transaction(STORE_CHATS, 'readonly');
  const store = tx.objectStore(STORE_CHATS);
  const all = await reqToPromise(store.getAll());
  return (all as ChatRecord[])
    .map((chat) => ({ ...chat, mode: chat.mode ?? 'chat' }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function createChat(chat: ChatRecord): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_CHATS, 'readwrite');
  tx.objectStore(STORE_CHATS).put({ ...chat, mode: chat.mode ?? 'chat' });
  await txDone(tx);
}

export async function updateChat(chat: ChatRecord): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_CHATS, 'readwrite');
  tx.objectStore(STORE_CHATS).put({ ...chat, mode: chat.mode ?? 'chat' });
  await txDone(tx);
}

export async function deleteChat(chatId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_CHATS, STORE_MESSAGES, STORE_IMAGES], 'readwrite');
  tx.objectStore(STORE_CHATS).delete(chatId);

  const msgStore = tx.objectStore(STORE_MESSAGES);
  const msgIndex = msgStore.index(INDEX_CHAT_CREATED);
  const range = IDBKeyRange.bound([chatId, 0], [chatId, Number.MAX_SAFE_INTEGER]);
  const msgKeysReq = msgIndex.getAllKeys(range);
  msgKeysReq.onsuccess = () => {
    for (const key of msgKeysReq.result) {
      msgStore.delete(key);
    }
  };

  const imgStore = tx.objectStore(STORE_IMAGES);
  const imgIndex = imgStore.index(INDEX_IMAGE_CHAT);
  const imgKeysReq = imgIndex.getAllKeys(IDBKeyRange.only(chatId));
  imgKeysReq.onsuccess = () => {
    for (const key of imgKeysReq.result) {
      imgStore.delete(key);
    }
  };

  await txDone(tx);
}

export async function getMessages(chatId: string): Promise<MessageRecord[]> {
  const db = await openDb();
  const tx = db.transaction(STORE_MESSAGES, 'readonly');
  const index = tx.objectStore(STORE_MESSAGES).index(INDEX_CHAT_CREATED);
  const range = IDBKeyRange.bound([chatId, 0], [chatId, Number.MAX_SAFE_INTEGER]);
  const rows = await reqToPromise(index.getAll(range));
  return (rows as MessageRecord[]).sort((a, b) => a.createdAt - b.createdAt);
}

export async function putMessage(message: MessageRecord): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_MESSAGES, 'readwrite');
  tx.objectStore(STORE_MESSAGES).put(message);
  await txDone(tx);
}

export async function deleteMessage(messageId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_MESSAGES, STORE_IMAGES], 'readwrite');
  tx.objectStore(STORE_MESSAGES).delete(messageId);
  const imgStore = tx.objectStore(STORE_IMAGES);
  const imgIndex = imgStore.index(INDEX_IMAGE_MESSAGE);
  const keysReq = imgIndex.getAllKeys(IDBKeyRange.only(messageId));
  keysReq.onsuccess = () => {
    for (const key of keysReq.result) {
      imgStore.delete(key);
    }
  };
  await txDone(tx);
}

export async function putImageRecord(record: ImageRecord): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_IMAGES, 'readwrite');
  tx.objectStore(STORE_IMAGES).put(record);
  await txDone(tx);
}

export async function getImageRecord(imageId: string): Promise<ImageRecord | undefined> {
  const db = await openDb();
  const tx = db.transaction(STORE_IMAGES, 'readonly');
  const row = await reqToPromise(tx.objectStore(STORE_IMAGES).get(imageId));
  return row as ImageRecord | undefined;
}

export async function listRecentImages(limit = 12): Promise<ImageRecord[]> {
  const db = await openDb();
  const tx = db.transaction(STORE_IMAGES, 'readonly');
  const rows = await reqToPromise(tx.objectStore(STORE_IMAGES).getAll());
  return (rows as ImageRecord[])
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, Math.max(1, limit));
}

export async function pruneImagesToLimit(limit = 12): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_IMAGES, 'readwrite');
  const store = tx.objectStore(STORE_IMAGES);
  const rows = (await reqToPromise(store.getAll())) as ImageRecord[];
  if (rows.length <= limit) {
    await txDone(tx);
    return;
  }
  const sorted = rows.sort((a, b) => b.createdAt - a.createdAt);
  for (const old of sorted.slice(limit)) {
    store.delete(old.id);
  }
  await txDone(tx);
}

export async function clearAllDatabase(): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_CHATS, STORE_MESSAGES, STORE_IMAGES], 'readwrite');
  tx.objectStore(STORE_CHATS).clear();
  tx.objectStore(STORE_MESSAGES).clear();
  tx.objectStore(STORE_IMAGES).clear();
  await txDone(tx);
}
