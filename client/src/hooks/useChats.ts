import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  autoTitleFromMessage,
  clearAllDatabase,
  createChat,
  deleteChat,
  deleteMessage,
  getMessages,
  listChats,
  putMessage,
  updateChat,
  type ChatRecord,
  type MessageRecord,
} from '../lib/db';
import {
  deleteChatFromCloud,
  loadCloudChats,
  loadCloudMessages,
  syncChatToCloud,
  syncMessageToCloud,
} from '../lib/firestoreSync';
import type { ChatMode } from '../lib/homework';

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function useChats(cloudUid: string | null = null) {
  const [chats, setChats] = useState<ChatRecord[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [draftMode, setDraftMode] = useState<ChatMode>('chat');
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoaded, setIsLoaded] = useState(false);

  const activeChatIdRef = useRef<string | null>(activeChatId);
  activeChatIdRef.current = activeChatId;
  const cloudUidRef = useRef<string | null>(cloudUid);
  cloudUidRef.current = cloudUid;
  const chatsRef = useRef<ChatRecord[]>(chats);
  chatsRef.current = chats;
  const cloudChatQueueRef = useRef<Map<string, Promise<void>>>(new Map());

  const enqueueCloudChatOp = useCallback((chatId: string, op: () => Promise<void>) => {
    const prev = cloudChatQueueRef.current.get(chatId) ?? Promise.resolve();
    const next = prev
      .catch(() => {})
      .then(op)
      .catch((err) => {
        console.error('Cloud sync operation failed:', err);
      });
    cloudChatQueueRef.current.set(chatId, next);
    return next;
  }, []);

  useEffect(() => {
    let cancelled = false;
    listChats()
      .then((rows) => {
        if (!cancelled) {
          setChats(rows);
          setIsLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) setIsLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Merge cloud chats when a verified Firebase user signs in
  useEffect(() => {
    if (!cloudUid) return;
    let cancelled = false;
    loadCloudChats(cloudUid)
      .then(async (cloudRows) => {
        if (cancelled || cloudRows.length === 0) return;
        for (const c of cloudRows) {
          await updateChat(c);
        }
        const merged = await listChats();
        if (!cancelled) {
          setChats(merged);
        }
      })
      .catch((err) => {
        console.error('Failed to load cloud chats:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [cloudUid]);

  useEffect(() => {
    if (!activeChatId) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    getMessages(activeChatId)
      .then(async (rows) => {
        if (!cancelled && activeChatIdRef.current === activeChatId) {
          setMessages(rows);
          if (rows.length === 0 && cloudUidRef.current) {
            try {
              const cloudMsgs = await loadCloudMessages(cloudUidRef.current, activeChatId);
              if (!cancelled && activeChatIdRef.current === activeChatId && cloudMsgs.length > 0) {
                for (const m of cloudMsgs) {
                  await putMessage(m);
                }
                setMessages(cloudMsgs);
              }
            } catch (err) {
              console.error('Failed to load cloud messages:', err);
            }
          }
        }
      })
      .catch(() => {
        if (!cancelled) setMessages([]);
      });
    return () => {
      cancelled = true;
    };
  }, [activeChatId]);

  const activeChat = useMemo(
    () => (activeChatId ? chats.find((c) => c.id === activeChatId) ?? null : null),
    [activeChatId, chats],
  );

  const activeMode: ChatMode = activeChat?.mode ?? draftMode;

  const filteredChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter((c) => c.title.toLowerCase().includes(q));
  }, [chats, searchQuery]);

  const startNewChat = useCallback((mode: ChatMode = 'chat') => {
    activeChatIdRef.current = null;
    setActiveChatId(null);
    setDraftMode(mode);
    setMessages([]);
  }, []);

  const selectChat = useCallback((chatId: string) => {
    setActiveChatId(chatId);
  }, []);

  const setChatMode = useCallback(
    async (chatId: string | null, mode: ChatMode) => {
      if (!chatId) {
        setDraftMode(mode);
        return;
      }
      setChats((prev) => {
        const target = prev.find((c) => c.id === chatId);
        if (!target) return prev;
        const updated: ChatRecord = { ...target, mode };
        void updateChat(updated);
        const uid = cloudUidRef.current;
        if (uid) {
          void enqueueCloudChatOp(updated.id, () => syncChatToCloud(uid, updated));
        }
        return prev.map((c) => (c.id === chatId ? updated : c));
      });
    },
    [enqueueCloudChatOp],
  );

  const ensureChatForMessage = useCallback(
    async (firstText: string, modeOverride?: ChatMode): Promise<string> => {
      const existingId = activeChatIdRef.current;
      if (existingId) {
        return existingId;
      }
      const now = Date.now();
      const newChat: ChatRecord = {
        id: makeId(),
        title: autoTitleFromMessage(firstText),
        mode: modeOverride ?? draftMode,
        createdAt: now,
        updatedAt: now,
      };
      await createChat(newChat);
      const uid = cloudUidRef.current;
      if (uid) {
        void enqueueCloudChatOp(newChat.id, () => syncChatToCloud(uid, newChat));
      }
      activeChatIdRef.current = newChat.id;
      setActiveChatId(newChat.id);
      setChats((prev) => [newChat, ...prev]);
      return newChat.id;
    },
    [draftMode, enqueueCloudChatOp],
  );

  const addMessage = useCallback(
    async (
      chatId: string,
      role: 'user' | 'assistant',
      content: string,
      extra?: Pick<MessageRecord, 'attachments' | 'sources' | 'offTopic' | 'imageId'>,
    ): Promise<MessageRecord> => {
      const msg: MessageRecord = {
        id: makeId(),
        chatId,
        role,
        content,
        createdAt: Date.now(),
        ...(extra?.offTopic ? { offTopic: true } : {}),
        ...(extra?.attachments?.length ? { attachments: extra.attachments } : {}),
        ...(extra?.sources?.length ? { sources: extra.sources } : {}),
        ...(extra?.imageId ? { imageId: extra.imageId } : {}),
      };
      await putMessage(msg);
      const uid = cloudUidRef.current;
      const parentChat = chatsRef.current.find((c) => c.id === chatId);
      if (uid && content.trim().length > 0) {
        void enqueueCloudChatOp(chatId, () => syncMessageToCloud(uid, msg, parentChat));
      }

      setMessages((prev) => (activeChatIdRef.current === chatId ? [...prev, msg] : prev));

      setChats((prev) => {
        const target = prev.find((c) => c.id === chatId);
        if (!target) return prev;
        const updated: ChatRecord = { ...target, updatedAt: msg.createdAt };
        void updateChat(updated);
        if (uid) {
          void enqueueCloudChatOp(chatId, () => syncChatToCloud(uid, updated));
        }
        return [updated, ...prev.filter((c) => c.id !== chatId)];
      });

      return msg;
    },
    [enqueueCloudChatOp],
  );

  const updateMessage = useCallback(
    async (message: MessageRecord) => {
      await putMessage(message);
      const uid = cloudUidRef.current;
      const parentChat = chatsRef.current.find((c) => c.id === message.chatId);
      if (uid && (message.content.trim().length > 0 || message.imageId)) {
        void enqueueCloudChatOp(message.chatId, () => syncMessageToCloud(uid, message, parentChat));
      }
      setMessages((prev) =>
        activeChatIdRef.current === message.chatId
          ? prev.map((m) => (m.id === message.id ? message : m))
          : prev,
      );
    },
    [enqueueCloudChatOp],
  );

  const removeMessage = useCallback(async (messageId: string) => {
    await deleteMessage(messageId);
    setMessages((prev) => prev.filter((m) => m.id !== messageId));
  }, []);

  const renameChatById = useCallback(
    async (chatId: string, title: string) => {
      const cleaned = title.trim().slice(0, 80);
      if (!cleaned) return;
      setChats((prev) => {
        const target = prev.find((c) => c.id === chatId);
        if (!target) return prev;
        const updated: ChatRecord = { ...target, title: cleaned, updatedAt: Date.now() };
        void updateChat(updated);
        const uid = cloudUidRef.current;
        if (uid) {
          void enqueueCloudChatOp(chatId, () => syncChatToCloud(uid, updated));
        }
        return [updated, ...prev.filter((c) => c.id !== chatId)];
      });
    },
    [enqueueCloudChatOp],
  );

  const deleteChatById = useCallback(
    async (chatId: string) => {
      await deleteChat(chatId);
      const uid = cloudUidRef.current;
      if (uid) {
        void enqueueCloudChatOp(chatId, () => deleteChatFromCloud(uid, chatId));
      }
      setChats((prev) => prev.filter((c) => c.id !== chatId));
      if (activeChatIdRef.current === chatId) {
        activeChatIdRef.current = null;
        setActiveChatId(null);
        setDraftMode('chat');
        setMessages([]);
      }
    },
    [enqueueCloudChatOp],
  );

  const clearAllChats = useCallback(async () => {
    await clearAllDatabase();
    activeChatIdRef.current = null;
    setChats([]);
    setActiveChatId(null);
    setDraftMode('chat');
    setMessages([]);
  }, []);

  return {
    chats,
    filteredChats,
    activeChat,
    activeChatId,
    activeMode,
    messages,
    searchQuery,
    setSearchQuery,
    isLoaded,
    startNewChat,
    selectChat,
    setChatMode,
    ensureChatForMessage,
    addMessage,
    updateMessage,
    removeMessage,
    renameChatById,
    deleteChatById,
    clearAllChats,
  };
}
