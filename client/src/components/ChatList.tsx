import { GraduationCap, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import type { ChatRecord } from '../lib/db';
import type { Translations } from '../lib/i18n';

interface ChatListProps {
  chats: ChatRecord[];
  activeChatId: string | null;
  hasSearchQuery: boolean;
  t: Translations;
  onSelectChat: (chatId: string) => void;
  onRenameChat: (chatId: string, title: string) => void;
  onDeleteChat: (chatId: string) => void;
}

export const ChatList: React.FC<ChatListProps> = ({
  chats,
  activeChatId,
  hasSearchQuery,
  t,
  onSelectChat,
  onRenameChat,
  onDeleteChat,
}) => {
  const [menuChatId, setMenuChatId] = useState<string | null>(null);
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const editInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (editingChatId && editInputRef.current) {
      editInputRef.current.focus();
      editInputRef.current.select();
    }
  }, [editingChatId]);

  useEffect(() => {
    if (!menuChatId) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (listRef.current && !listRef.current.contains(e.target as Node)) {
        setMenuChatId(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [menuChatId]);

  if (chats.length === 0) {
    return (
      <div className="px-3 py-8 text-center text-[14px] text-[var(--muted)]">
        {hasSearchQuery ? t.noMatchingChats : t.noChatsYet}
      </div>
    );
  }

  return (
    <div ref={listRef} className="flex flex-col gap-1 py-1">
      {chats.map((chat) => {
        const isActive = chat.id === activeChatId;
        const isEditing = chat.id === editingChatId;
        const isMenuOpen = chat.id === menuChatId;
        const isHomework = chat.mode === 'homework';

        if (isEditing) {
          return (
            <form
              key={chat.id}
              onSubmit={(e) => {
                e.preventDefault();
                if (editValue.trim()) {
                  onRenameChat(chat.id, editValue);
                }
                setEditingChatId(null);
              }}
              className="flex min-h-[48px] items-center gap-1.5 rounded-[14px] border border-[var(--primary)]/35 bg-[var(--surface-2)] px-2 py-1"
            >
              <input
                ref={editInputRef}
                type="text"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                maxLength={80}
                aria-label={t.renamePlaceholder}
                className="min-w-0 flex-1 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[15px] text-[var(--text)]"
              />
              <button
                type="submit"
                className="btn-ice-click min-h-[36px] rounded-[10px] bg-[var(--primary)] px-2.5 text-[13px] font-semibold text-[var(--primary-fg)]"
              >
                {t.save}
              </button>
              <button
                type="button"
                onClick={() => setEditingChatId(null)}
                className="btn-ice-click min-h-[36px] rounded-[10px] px-2 text-[13px] text-[var(--muted)] hover:text-[var(--text)]"
              >
                {t.cancel}
              </button>
            </form>
          );
        }

        return (
          <div
            key={chat.id}
            className={`relative flex h-[48px] items-center rounded-[14px] border transition-colors duration-[150ms] ${
              isActive
                ? 'border-[var(--primary-border)] bg-[var(--primary-soft)] font-semibold text-[var(--text)]'
                : 'border-transparent text-[var(--text)] hover:bg-[var(--surface-2)]'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setMenuChatId(null);
                onSelectChat(chat.id);
              }}
              className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-l-[14px] px-3 text-left text-[15px] text-current"
              title={chat.title}
            >
              {isHomework && (
                <GraduationCap
                  className="h-4 w-4 shrink-0 text-[var(--primary)]"
                  aria-label={t.mode_homework}
                />
              )}
              <span className="truncate">{chat.title}</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuChatId((prev) => (prev === chat.id ? null : chat.id));
              }}
              aria-label={`${t.chatActions}: ${chat.title}`}
              aria-expanded={isMenuOpen}
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full text-[var(--muted)] transition-colors duration-[150ms] hover:text-[var(--text)]"
            >
              <MoreHorizontal className="h-5 w-5" />
            </button>

            {isMenuOpen && (
              <div
                role="menu"
                className="pop-enter glass-surface-strong absolute right-2 top-[44px] z-20 min-w-[156px] rounded-[16px] p-1.5"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuChatId(null);
                    setEditValue(chat.title);
                    setEditingChatId(chat.id);
                  }}
                  className="flex min-h-[44px] w-full items-center gap-2.5 rounded-[11px] px-3 text-left text-[14px] font-medium text-[var(--text)] transition-colors duration-[150ms] hover:bg-[var(--surface-2)]"
                >
                  <Pencil className="h-4 w-4 text-[var(--muted)]" />
                  <span>{t.rename}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuChatId(null);
                    onDeleteChat(chat.id);
                  }}
                  className="flex min-h-[44px] w-full items-center gap-2.5 rounded-[11px] px-3 text-left text-[14px] font-medium text-[var(--danger)] transition-colors duration-[150ms] hover:bg-[var(--danger-bg)]"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>{t.delete}</span>
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
