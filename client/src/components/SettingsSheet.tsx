import {
  AudioLines,
  Check,
  Cloud,
  HelpCircle,
  LogIn,
  LogOut,
  Music,
  SlidersHorizontal,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { MemoryFact } from '../lib/aurexIntelligence';
import type { EffectsLevel } from '../lib/effects';
import type { HomeworkLevel, HomeworkStyle } from '../lib/homework';
import { type Lang, type Translations } from '../lib/i18n';
import type { NewsRegion } from '../lib/newsRegion';
import { ACCENT_COLORS, type AccentColor, type ThemePreference } from '../lib/theme';
import { LogoMark } from './LogoMark';

export interface FirebaseAccountSummary {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  emailVerified: boolean;
}

interface SettingsSheetProps {
  open: boolean;
  lang: Lang;
  newsRegion: NewsRegion;
  voiceMuted: boolean;
  soundMuted: boolean;
  theme: ThemePreference;
  accent: AccentColor;
  effects: EffectsLevel;
  hwLevel: HomeworkLevel;
  hwStyle: HomeworkStyle;
  showFullPrompt: boolean;
  memoryEnabled: boolean;
  currentMood: string;
  memories: MemoryFact[];
  firebaseUser: FirebaseAccountSummary | null;
  authReady: boolean;
  authBusy: boolean;
  t: Translations;
  onClose: () => void;
  onChangeLang: (lang: Lang) => void;
  onChangeNewsRegion: (region: NewsRegion) => void;
  onToggleVoiceMuted: (muted: boolean) => void;
  onToggleSoundMuted: (muted: boolean) => void;
  onToggleShowFullPrompt: (enabled: boolean) => void;
  onToggleMemoryEnabled: (enabled: boolean) => void;
  onDeleteMemory: (id: string) => void;
  onChangeTheme: (theme: ThemePreference) => void;
  onChangeAccent: (accent: AccentColor) => void;
  onChangeEffects: (effects: EffectsLevel) => void;
  onChangeHwLevel: (level: HomeworkLevel) => void;
  onChangeHwStyle: (style: HomeworkStyle) => void;
  onOpenAuth: () => void;
  onOpenVoiceCall: () => void;
  onSignOut: () => void;
  onClearAllData: () => Promise<void>;
}

export const SettingsSheet: React.FC<SettingsSheetProps> = ({
  open,
  lang,
  newsRegion,
  voiceMuted,
  soundMuted,
  theme,
  accent,
  effects,
  hwLevel,
  hwStyle,
  showFullPrompt,
  memoryEnabled,
  currentMood,
  memories,
  firebaseUser,
  authReady,
  authBusy,
  t,
  onClose,
  onChangeLang,
  onChangeNewsRegion,
  onToggleVoiceMuted,
  onToggleSoundMuted,
  onToggleShowFullPrompt,
  onToggleMemoryEnabled,
  onDeleteMemory,
  onChangeTheme,
  onChangeAccent,
  onChangeEffects,
  onChangeHwLevel,
  onChangeHwStyle,
  onOpenAuth,
  onOpenVoiceCall,
  onSignOut,
  onClearAllData,
}) => {
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (open) {
      setClosing(false);
    }
  }, [open]);

  if (!open) return null;

  const handleAnimatedClose = () => {
    setConfirmingClear(false);
    setClosing(true);
    window.setTimeout(() => {
      setClosing(false);
      onClose();
    }, 180);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label={t.settingsTitle}
      style={{
        paddingLeft: '12px',
        paddingRight: '12px',
        paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)',
      }}
    >
      <div
        className={`fixed inset-0 bg-[var(--scrim)] ${
          closing ? 'anim-app-exit' : 'backdrop-enter'
        }`}
        onClick={handleAnimatedClose}
      />

      <div
        className={`relative z-10 w-full max-w-lg ${
          closing ? 'anim-sheet-exit' : 'sheet-enter'
        }`}
      >
        <div className="glass glass-3 flex max-h-[82dvh] w-full flex-col overflow-hidden rounded-[28px] text-[var(--text)]">
          <div className="mx-auto mt-2.5 h-[4px] w-[36px] shrink-0 rounded-full bg-[var(--muted)]/40" />

          <div className="flex shrink-0 items-center justify-between border-b border-[var(--glass-stroke)] px-5 py-2.5">
            <h2 className="text-[18px] font-semibold text-[var(--text)]">{t.settingsTitle}</h2>
            <button
              type="button"
              onClick={handleAnimatedClose}
              aria-label={t.close}
              className="island-interactive flex h-[44px] w-[44px] items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex flex-col gap-3.5 overflow-y-auto px-4 py-4">
            {/* 1. Account */}
            <section
              data-testid="settings-section-account"
              className="settings-group-card px-4 py-3"
            >
              <div className="mb-2 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                <Cloud className="h-3.5 w-3.5 text-[var(--primary)]" />
                <span>Account</span>
              </div>

              {firebaseUser ? (
                <div className="flex items-center justify-between gap-3 py-1">
                  <div className="flex min-w-0 items-center gap-3">
                    {firebaseUser.photoURL ? (
                      <img
                        src={firebaseUser.photoURL}
                        alt={firebaseUser.displayName ?? 'User'}
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 shrink-0 rounded-full border border-[var(--glass-stroke)] object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[14px] font-semibold text-[var(--primary)]">
                        {(firebaseUser.displayName || firebaseUser.email || 'A')
                          .slice(0, 1)
                          .toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-[14px] font-semibold text-[var(--text)]">
                        {firebaseUser.displayName || firebaseUser.email || 'AUREX User'}
                      </div>
                      {firebaseUser.email && (
                        <div className="truncate text-[12px] text-[var(--muted)]">
                          {firebaseUser.email}
                        </div>
                      )}
                      <div className="mt-0.5 text-[11px] font-medium text-[var(--soft-mint)]">
                        {t.cloudSyncActive}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onSignOut}
                    disabled={authBusy}
                    className="island-interactive flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-[13px] font-medium text-[var(--text)] hover:opacity-90 disabled:opacity-50"
                  >
                    <LogOut className="h-3.5 w-3.5 text-[var(--muted)]" />
                    <span>{t.signOut}</span>
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-2.5 py-1">
                  <p className="text-[13px] leading-snug text-[var(--muted)]">
                    Sign in with Google or Email for saved chats and personal memory sync across devices.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      handleAnimatedClose();
                      onOpenAuth();
                    }}
                    disabled={authBusy || !authReady}
                    className="island-interactive flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-white px-4 text-[14px] font-semibold text-black hover:opacity-95 disabled:opacity-60"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>{authBusy ? t.signingIn : 'Sign in / Create account'}</span>
                  </button>
                </div>
              )}
            </section>

            {/* 2. Preferences */}
            <section
              data-testid="settings-section-preferences"
              className="settings-group-card px-4 py-3"
            >
              <div className="mb-1 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--primary)]" />
                <span>Preferences</span>
              </div>

              <div className="flex min-h-[50px] items-center justify-between gap-3 border-b border-[var(--glass-stroke)] py-2">
                <span className="text-[14px] font-medium text-[var(--text)]">{t.theme}</span>
                <div className="flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--surface-2)] p-0.5">
                  {(
                    [
                      { id: 'dark', label: t.themeDark },
                      { id: 'light', label: t.themeLight },
                      { id: 'system', label: t.themeSystem },
                    ] as const
                  ).map((opt) => {
                    const active = theme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeTheme(opt.id)}
                        aria-pressed={active}
                        className={`min-h-[34px] rounded-full px-3 text-[13px] font-medium transition-colors duration-[150ms] ${
                          active
                            ? 'bg-[var(--primary)] font-semibold text-[var(--primary-fg)]'
                            : 'text-[var(--muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex min-h-[50px] items-center justify-between gap-3 border-b border-[var(--glass-stroke)] py-2">
                <span className="text-[14px] font-medium text-[var(--text)]">{t.effectsLabel}</span>
                <div className="flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--surface-2)] p-0.5">
                  {(
                    [
                      { id: 'full', label: t.effectsFull },
                      { id: 'light', label: t.effectsLight },
                      { id: 'off', label: t.effectsOff },
                    ] as const
                  ).map((opt) => {
                    const active = effects === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeEffects(opt.id)}
                        aria-pressed={active}
                        className={`min-h-[34px] rounded-full px-3 text-[13px] font-medium transition-colors duration-[150ms] ${
                          active
                            ? 'bg-[var(--primary)] font-semibold text-[var(--primary-fg)]'
                            : 'text-[var(--muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex min-h-[54px] flex-wrap items-center justify-between gap-2 border-b border-[var(--glass-stroke)] py-2">
                <span className="text-[14px] font-medium text-[var(--text)]">{t.accentLabel}</span>
                <div
                  role="group"
                  aria-label={t.accentLabel}
                  className="flex items-center gap-1.5"
                >
                  {ACCENT_COLORS.map((colorId) => {
                    const active = accent === colorId;
                    const label = t.accentNames[colorId];
                    return (
                      <button
                        key={colorId}
                        type="button"
                        data-testid={`accent-swatch-${colorId}`}
                        onClick={() => onChangeAccent(colorId)}
                        aria-label={label}
                        aria-pressed={active}
                        title={label}
                        className={`island-interactive flex h-[36px] w-[36px] items-center justify-center rounded-full border-2 ${
                          active ? 'border-[var(--text)]/70 bg-[var(--surface-2)]' : 'border-transparent'
                        }`}
                      >
                        <span
                          className={`accent-swatch-${colorId} flex h-[24px] w-[24px] items-center justify-center rounded-full shadow-sm`}
                        >
                          {active && <Check className="h-3.5 w-3.5 stroke-[2.8]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex min-h-[50px] items-center justify-between gap-3 border-b border-[var(--glass-stroke)] py-2">
                <span className="text-[14px] font-medium text-[var(--text)]">{t.language}</span>
                <div className="flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--surface-2)] p-0.5">
                  {(
                    [
                      { code: 'en', label: t.langNameEn },
                      { code: 'hi', label: t.langNameHi },
                      { code: 'ne', label: t.langNameNe },
                    ] as const
                  ).map((opt) => {
                    const active = lang === opt.code;
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => onChangeLang(opt.code)}
                        aria-pressed={active}
                        className={`min-h-[32px] rounded-full px-2.5 text-[12.5px] font-medium ${
                          active
                            ? 'bg-[var(--primary)] font-semibold text-[var(--primary-fg)]'
                            : 'text-[var(--muted)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex min-h-[50px] items-center justify-between gap-3 border-b border-[var(--glass-stroke)] py-2">
                <span className="text-[14px] font-medium text-[var(--text)]">{t.newsRegion}</span>
                <div className="flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--surface-2)] p-0.5">
                  {(
                    [
                      { code: 'nepal', label: t.newsRegionNepal },
                      { code: 'india', label: t.newsRegionIndia },
                      { code: 'world', label: t.newsRegionWorld },
                    ] as const
                  ).map((opt) => {
                    const active = newsRegion === opt.code;
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => onChangeNewsRegion(opt.code)}
                        aria-pressed={active}
                        className={`min-h-[32px] rounded-full px-2.5 text-[12.5px] font-medium ${
                          active
                            ? 'bg-[var(--primary)] font-semibold text-[var(--primary-fg)]'
                            : 'text-[var(--muted)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex min-h-[50px] items-center justify-between gap-4 border-b border-[var(--glass-stroke)] py-2">
                <div>
                  <div className="text-[14px] font-medium text-[var(--text)]">
                    Memory Mirror &amp; Mood
                  </div>
                  <div className="text-[11.5px] text-[var(--muted)]">
                    Current tone: <span className="capitalize text-[var(--text)]">{currentMood}</span>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={memoryEnabled}
                  aria-label="Toggle Memory Mirror and Mood Tracking"
                  onClick={() => onToggleMemoryEnabled(!memoryEnabled)}
                  className={`relative flex h-[30px] w-[52px] shrink-0 items-center rounded-full p-1 transition-colors duration-[150ms] ${
                    memoryEnabled ? 'bg-[var(--soft-mint)]' : 'bg-[var(--border)]'
                  }`}
                >
                  <span
                    className={`h-[22px] w-[22px] rounded-full bg-white shadow transition-transform duration-[150ms] ${
                      memoryEnabled ? 'translate-x-[22px]' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {memories.length > 0 && (
                <div className="border-b border-[var(--glass-stroke)] py-2.5">
                  <div className="mb-1.5 text-[11.5px] font-semibold text-[var(--muted)]">
                    Saved memories ({memories.length})
                  </div>
                  <div className="flex max-h-[140px] flex-col gap-1.5 overflow-y-auto">
                    {memories.slice(0, 12).map((mem) => (
                      <div
                        key={mem.id}
                        className="flex items-start justify-between gap-2 rounded-[10px] border border-[var(--glass-stroke)] bg-[var(--surface)] px-2.5 py-1.5 text-[12px]"
                      >
                        <span className="leading-snug text-[var(--text)]">{mem.summary}</span>
                        <button
                          type="button"
                          onClick={() => onDeleteMemory(mem.id)}
                          aria-label="Delete memory"
                          className="shrink-0 rounded-full p-1 text-[var(--muted)] hover:text-[var(--danger)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex min-h-[50px] flex-wrap items-center justify-between gap-2 border-b border-[var(--glass-stroke)] py-2">
                <span className="text-[13.5px] font-medium text-[var(--text)]">
                  {t.homeworkClassLevel}
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      { id: '5-8', label: t.homeworkLevel58 },
                      { id: '9-10', label: t.homeworkLevel910 },
                      { id: '11-12', label: t.homeworkLevel1112 },
                      { id: 'college', label: t.homeworkLevelCollege },
                    ] as const
                  ).map((opt) => {
                    const active = hwLevel === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeHwLevel(opt.id)}
                        aria-pressed={active}
                        className={`min-h-[30px] rounded-full border px-2.5 text-[11.5px] font-medium ${
                          active
                            ? 'border-[var(--primary-border)] bg-[var(--primary-soft)] font-semibold text-[var(--primary)]'
                            : 'border-[var(--border)] text-[var(--muted)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex min-h-[50px] items-center justify-between gap-3 border-b border-[var(--glass-stroke)] py-2">
                <span className="text-[13.5px] font-medium text-[var(--text)]">
                  {t.homeworkAnswerStyle}
                </span>
                <div className="flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--surface-2)] p-0.5">
                  {(
                    [
                      { id: 'full', label: t.homeworkFullStyle },
                      { id: 'hint', label: t.homeworkHintFirst },
                    ] as const
                  ).map((opt) => {
                    const active = hwStyle === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeHwStyle(opt.id)}
                        aria-pressed={active}
                        className={`min-h-[32px] rounded-full px-2.5 text-[12px] font-medium ${
                          active
                            ? 'bg-[var(--primary)] font-semibold text-[var(--primary-fg)]'
                            : 'text-[var(--muted)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex min-h-[48px] items-center justify-between gap-4 border-b border-[var(--glass-stroke)] py-2">
                <div>
                  <div className="text-[14px] font-medium text-[var(--text)]">
                    {t.showFullPrompt}
                  </div>
                  <div className="text-[11.5px] text-[var(--muted)]">{t.showFullPromptDesc}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showFullPrompt}
                  aria-label={t.showFullPrompt}
                  data-testid="toggle-show-full-prompt"
                  onClick={() => onToggleShowFullPrompt(!showFullPrompt)}
                  className={`relative flex h-[30px] w-[52px] shrink-0 items-center rounded-full p-1 transition-colors ${
                    showFullPrompt ? 'bg-[var(--soft-mint)]' : 'bg-[var(--border)]'
                  }`}
                >
                  <span
                    className={`h-[22px] w-[22px] rounded-full bg-white shadow transition-transform ${
                      showFullPrompt ? 'translate-x-[22px]' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="pt-3">
                {!confirmingClear ? (
                  <button
                    type="button"
                    onClick={() => setConfirmingClear(true)}
                    className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[14px] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-4 text-[13.5px] font-semibold text-[var(--danger)] hover:opacity-90"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>{t.clearAllData}</span>
                  </button>
                ) : (
                  <div className="pop-enter rounded-[14px] border border-[var(--danger)]/40 bg-[var(--danger-bg)] p-3.5">
                    <p className="text-[13.5px] font-semibold text-[var(--text)]">
                      {t.clearConfirmTitle}
                    </p>
                    <p className="mt-1 text-[12px] text-[var(--muted)]">{t.clearConfirmDesc}</p>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmingClear(false)}
                        className="min-h-[38px] flex-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] font-medium text-[var(--text)]"
                      >
                        {t.cancel}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await onClearAllData();
                          setConfirmingClear(false);
                          onClose();
                        }}
                        className="min-h-[38px] flex-1 rounded-full bg-[var(--danger)] px-3 text-[13px] font-semibold text-white"
                      >
                        {t.confirmClear}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* 3. Voice & Call */}
            <section
              data-testid="settings-section-voice"
              className="settings-group-card px-4 py-3"
            >
              <div className="mb-2 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                <AudioLines className="h-3.5 w-3.5 text-[var(--primary)]" />
                <span>Voice &amp; Call</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  handleAnimatedClose();
                  onOpenVoiceCall();
                }}
                className="mb-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-white/20 bg-black px-4 text-[13.5px] font-semibold text-white hover:bg-neutral-900"
              >
                <AudioLines className="h-4 w-4" />
                <span>Start Voice Call</span>
              </button>

              <div className="flex min-h-[50px] items-center justify-between gap-4 border-b border-[var(--glass-stroke)] py-2">
                <div className="flex items-center gap-3">
                  {voiceMuted ? (
                    <VolumeX className="h-4 w-4 shrink-0 text-[var(--muted)]" />
                  ) : (
                    <Volume2 className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                  )}
                  <div>
                    <div className="text-[14px] font-medium text-[var(--text)]">
                      {t.greetingVoice}
                    </div>
                    <div className="text-[11.5px] text-[var(--muted)]">{t.greetingVoiceDesc}</div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!voiceMuted}
                  aria-label={t.greetingVoice}
                  onClick={() => onToggleVoiceMuted(!voiceMuted)}
                  className={`relative flex h-[30px] w-[52px] shrink-0 items-center rounded-full p-1 transition-colors ${
                    !voiceMuted ? 'bg-[var(--soft-mint)]' : 'bg-[var(--border)]'
                  }`}
                >
                  <span
                    className={`h-[22px] w-[22px] rounded-full bg-white shadow transition-transform ${
                      !voiceMuted ? 'translate-x-[22px]' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex min-h-[50px] items-center justify-between gap-4 pt-2">
                <div className="flex items-center gap-3">
                  <Music
                    className={`h-4 w-4 shrink-0 ${
                      soundMuted ? 'text-[var(--muted)]' : 'text-[var(--primary)]'
                    }`}
                  />
                  <div>
                    <div className="text-[14px] font-medium text-[var(--text)]">
                      {t.soundEffects}
                    </div>
                    <div className="text-[11.5px] text-[var(--muted)]">{t.soundEffectsDesc}</div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!soundMuted}
                  aria-label={t.soundEffects}
                  onClick={() => onToggleSoundMuted(!soundMuted)}
                  className={`relative flex h-[30px] w-[52px] shrink-0 items-center rounded-full p-1 transition-colors ${
                    !soundMuted ? 'bg-[var(--soft-mint)]' : 'bg-[var(--border)]'
                  }`}
                >
                  <span
                    className={`h-[22px] w-[22px] rounded-full bg-white shadow transition-transform ${
                      !soundMuted ? 'translate-x-[22px]' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </section>

            {/* 4. About */}
            <section
              data-testid="settings-section-about"
              className="settings-group-card px-4 py-3"
            >
              <div className="mb-2 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                <HelpCircle className="h-3.5 w-3.5 text-[var(--primary)]" />
                <span>About</span>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] border border-white/15 bg-black text-white">
                  <LogoMark size={20} color="#FFFFFF" />
                </div>
                <div>
                  <div className="text-[13.5px] font-semibold text-[var(--text)]">AUREX</div>
                  <div className="text-[11.5px] text-[var(--muted)]">
                    Calm, fast, multilingual assistant · {t.buildModeComingSoon}
                  </div>
                </div>
              </div>
              <p className="mt-2.5 text-[12px] leading-relaxed text-[var(--muted)]">
                Switch between Chat, Homework, Classwork, Image, and Tasks from the top menu or
                sidebar. Ask &ldquo;What do you remember about me?&rdquo; anytime for your Memory
                Mirror summary, or tap the Voice Call icon to speak and type together.
              </p>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
