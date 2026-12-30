import { Film, MessageSquare, Search, Trash2 } from 'lucide-react';
import React, { useMemo } from 'react';
import type { ChatRecord } from '../lib/db';
import { playTapTick } from '../lib/soundPack';

interface HistoryViewProps {
  chats: ChatRecord[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelectChat: (chatId: string) => void;
  onDeleteChat: (chatId: string) => void;
}

const MODE_LABELS: Record<string, string> = {
  chat: 'Chat',
  animate: '2D Animation',
  classwork: 'Classwork',
  homework: 'Homework',
  image: 'Image',
  tasks: 'Tasks',
};

function formatDate(ts: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  chats,
  searchQuery,
  onSearchChange,
  onSelectChat,
  onDeleteChat,
}) => {
  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter((c) => c.title.toLowerCase().includes(q));
  }, [chats, searchQuery]);

  return (
    <div
      data-testid="history-view"
      className="mx-auto w-full max-w-[680px] flex-1 overflow-y-auto px-4 pb-10"
      style={{ paddingTop: 'calc(env(safe-area-inset-top) + 78px)' }}
    >
      <div className="mb-4">
        <h1 className="text-[22px] font-semibold tracking-tight text-[var(--text)]">
          History
        </h1>
        <p className="mt-1 text-[13.5px] text-[var(--muted)]">
          Search, reopen, or delete past conversations.
        </p>
      </div>

      {/* Search Bar */}
      <div className="relative mb-5 flex items-center">
        <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--muted)]" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search conversations..."
          aria-label="Search conversations"
          data-testid="history-search-input"
          className="h-[46px] w-full rounded-[14px] border border-[var(--glass-border)] bg-[var(--surface-card)] pl-10 pr-4 text-[14.5px] text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--primary-border)] focus:outline-none"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-[20px] border border-[var(--glass-stroke)] bg-[var(--surface-card)] px-5 py-12 text-center">
          <p className="text-[14px] font-medium text-[var(--muted)]">
            {searchQuery.trim()
              ? 'No matching conversations found.'
              : 'Your conversations will appear here.'}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {filtered.map((chat) => {
            const isAnim = chat.mode === 'animate';
            const modeLabel = MODE_LABELS[chat.mode || 'chat'] ?? 'Chat';
            return (
              <div
                key={chat.id}
                data-testid="history-item"
                className="flex items-center justify-between gap-2 rounded-[16px] border border-[var(--glass-stroke)] bg-[var(--surface-card)] p-2 pl-3 transition-colors hover:bg-[var(--surface-2)]"
              >
                <button
                  type="button"
                  onClick={() => {
                    playTapTick();
                    onSelectChat(chat.id);
                  }}
                  className="flex min-w-0 flex-1 items-center gap-3 py-1.5 text-left"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-[var(--surface-2)] text-[var(--text)]">
                    {isAnim ? (
                      <Film className="h-4 w-4" />
                    ) : (
                      <MessageSquare className="h-4 w-4" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14.5px] font-medium text-[var(--text)]">
                      {chat.title}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-[12px] text-[var(--muted)]">
                      <span>{formatDate(chat.updatedAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{modeLabel}</span>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playTapTick();
                    onDeleteChat(chat.id);
                  }}
                  aria-label={`Delete ${chat.title}`}
                  data-testid="history-delete-btn"
                  className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full text-[var(--muted)] transition-colors hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
