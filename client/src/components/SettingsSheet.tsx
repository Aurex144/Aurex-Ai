import {
  AudioLines,
  Check,
  LogIn,
  LogOut,
  Trash2,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { MemoryFact } from '../lib/aurexIntelligence';
import type { EffectsLevel } from '../lib/effects';
import type { HomeworkLevel, HomeworkStyle } from '../lib/homework';
import { type Lang, type Translations } from '../lib/i18n';
import type { NewsRegion } from '../lib/newsRegion';
import { ACCENT_COLORS, type AccentColor, type ThemePreference } from '../lib/theme';
import { AddToHomeScreenButton } from './AddToHomeScreenButton';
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
  canPromptInstall?: boolean;
  isStandalone?: boolean;
  onPromptInstall?: () => Promise<boolean>;
}

const SwitchToggle: React.FC<{
  checked: boolean;
  label: string;
  testId?: string;
  onChange: () => void;
}> = ({ checked, label, testId, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    data-testid={testId}
    onClick={onChange}
    className={`relative flex h-[28px] w-[48px] shrink-0 items-center rounded-full p-0.5 transition-colors duration-150 ${
      checked ? 'bg-[var(--primary)]' : 'bg-[var(--border)]'
    }`}
  >
    <span
      className={`h-[24px] w-[24px] rounded-full shadow-sm transition-transform duration-150 ${
        checked
          ? 'translate-x-[20px] bg-[var(--primary-fg)]'
          : 'translate-x-0 bg-[var(--surface)]'
      }`}
    />
  </button>
);

const SectionHeading: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h3 className="mb-1.5 px-1 text-[13px] font-medium text-[var(--muted)]">{children}</h3>
);

export const SettingsSheet: React.FC<SettingsSheetProps> = ({
  open,
  lang,
  newsRegion,
  voiceMuted,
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
  canPromptInstall = false,
  isStandalone = false,
  onPromptInstall = async () => false,
}) => {
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (open) setClosing(false);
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
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={t.settingsTitle}
      style={{
        paddingLeft: '10px',
        paddingRight: '10px',
        paddingBottom: 'calc(env(safe-area-inset-bottom) + 10px)',
        paddingTop: 'calc(env(safe-area-inset-top) + 10px)',
      }}
    >
      <div
        className={`fixed inset-0 bg-[var(--scrim)] backdrop-blur-sm ${
          closing ? 'anim-app-exit' : 'backdrop-enter'
        }`}
        onClick={handleAnimatedClose}
      />

      <div
        className={`relative z-10 w-full max-w-[460px] ${
          closing ? 'anim-sheet-exit' : 'sheet-enter'
        }`}
      >
        <div
          data-testid="settings-sheet"
          className="flex max-h-[84dvh] w-full flex-col overflow-hidden rounded-[26px] border border-[var(--border)] bg-[var(--glass-solid-3)] text-[var(--text)] shadow-[var(--glass-shadow)]"
        >
          <div className="mx-auto mt-2.5 h-[4px] w-[36px] shrink-0 rounded-full bg-[var(--border)] sm:hidden" />

          <div className="flex shrink-0 items-center justify-between border-b border-[var(--glass-stroke)] px-5 py-3">
            <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-[var(--text)]">
              {t.settingsTitle}
            </h2>
            <button
              type="button"
              onClick={handleAnimatedClose}
              aria-label={t.close}
              className="flex h-[38px] w-[38px] items-center justify-center rounded-full text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex flex-col gap-5 overflow-y-auto px-4 py-4">
            {/* 1. Account */}
            <section data-testid="settings-section-account">
              <SectionHeading>Account</SectionHeading>
              <div className="rounded-[18px] border border-[var(--glass-stroke)] bg-[var(--surface-2)] px-4 py-3">
                {firebaseUser ? (
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      {firebaseUser.photoURL ? (
                        <img
                          src={firebaseUser.photoURL}
                          alt={firebaseUser.displayName ?? 'User'}
                          referrerPolicy="no-referrer"
                          className="h-10 w-10 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] text-[14px] font-semibold text-[var(--text)]">
                          {(firebaseUser.displayName || firebaseUser.email || 'A')
                            .slice(0, 1)
                            .toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="truncate text-[14.5px] font-medium text-[var(--text)]">
                          {firebaseUser.displayName || firebaseUser.email || 'AUREX User'}
                        </div>
                        <div className="truncate text-[12px] text-[var(--muted)]">
                          {firebaseUser.email || t.cloudSyncActive}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={onSignOut}
                      disabled={authBusy}
                      className="flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 text-[12.5px] font-medium text-[var(--text)] transition-opacity hover:opacity-85 disabled:opacity-50"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>{t.signOut}</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[14.5px] font-medium text-[var(--text)]">
                        Sign in to AUREX
                      </div>
                      <div className="text-[12px] text-[var(--muted)]">
                        Sync chats and memory across devices
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        handleAnimatedClose();
                        onOpenAuth();
                      }}
                      disabled={authBusy || !authReady}
                      className="flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full bg-[var(--primary)] px-4 text-[13px] font-semibold text-[var(--primary-fg)] transition-opacity hover:opacity-90 disabled:opacity-60"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      <span>{authBusy ? t.signingIn : 'Sign in'}</span>
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* 2. Voice & Call */}
            <section data-testid="settings-section-voice">
              <SectionHeading>Voice &amp; Call</SectionHeading>
              <div className="divide-y divide-[var(--glass-stroke)] rounded-[18px] border border-[var(--glass-stroke)] bg-[var(--surface-2)] px-4">
                <div className="flex min-h-[54px] items-center justify-between gap-3 py-2.5">
                  <div>
                    <div className="text-[14.5px] font-medium text-[var(--text)]">Voice Engine</div>
                    <div className="text-[12px] text-[var(--muted)]">
                      Gemini voice only · No local fallback
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      handleAnimatedClose();
                      onOpenVoiceCall();
                    }}
                    className="flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full bg-[var(--primary)] px-3.5 text-[12.5px] font-semibold text-[var(--primary-fg)] transition-opacity hover:opacity-90"
                  >
                    <AudioLines className="h-3.5 w-3.5" />
                    <span>Call</span>
                  </button>
                </div>

                <div className="flex min-h-[54px] items-center justify-between gap-4 py-2.5">
                  <div>
                    <div className="text-[14.5px] font-medium text-[var(--text)]">
                      {t.greetingVoice}
                    </div>
                    <div className="text-[12px] text-[var(--muted)]">{t.greetingVoiceDesc}</div>
                  </div>
                  <SwitchToggle
                    checked={!voiceMuted}
                    label={t.greetingVoice}
                    onChange={() => onToggleVoiceMuted(!voiceMuted)}
                  />
                </div>
              </div>
            </section>

            {/* 3. Appearance */}
            <section data-testid="settings-section-appearance">
              <SectionHeading>Appearance</SectionHeading>
              <div className="divide-y divide-[var(--glass-stroke)] rounded-[18px] border border-[var(--glass-stroke)] bg-[var(--surface-2)] px-4">
                <div className="flex min-h-[54px] items-center justify-between gap-3 py-2.5">
                  <span className="text-[14.5px] font-medium text-[var(--text)]">{t.theme}</span>
                  <div className="flex items-center gap-0.5 rounded-full bg-[var(--surface)] p-0.5">
                    {(
                      [
                        { id: 'dark', label: t.themeDark },
                        { id: 'light', label: t.themeLight },
                        { id: 'system', label: t.themeSystem },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`settings-theme-${opt.id}`}
                        onClick={() => onChangeTheme(opt.id)}
                        aria-pressed={theme === opt.id}
                        className={`min-h-[30px] rounded-full px-3 text-[12.5px] font-medium transition-colors ${
                          theme === opt.id
                            ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                            : 'text-[var(--muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex min-h-[54px] items-center justify-between gap-3 py-2.5">
                  <span className="text-[14.5px] font-medium text-[var(--text)]">
                    {t.effectsLabel}
                  </span>
                  <div className="flex items-center gap-0.5 rounded-full bg-[var(--surface)] p-0.5">
                    {(
                      [
                        { id: 'full', label: t.effectsFull },
                        { id: 'light', label: t.effectsLight },
                        { id: 'off', label: t.effectsOff },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeEffects(opt.id)}
                        aria-pressed={effects === opt.id}
                        className={`min-h-[30px] rounded-full px-3 text-[12.5px] font-medium transition-colors ${
                          effects === opt.id
                            ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                            : 'text-[var(--muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex min-h-[54px] items-center justify-between gap-2 py-2.5">
                  <span className="text-[14.5px] font-medium text-[var(--text)]">
                    {t.accentLabel}
                  </span>
                  <div role="group" aria-label={t.accentLabel} className="flex items-center gap-1.5">
                    {ACCENT_COLORS.map((colorId) => {
                      const active = accent === colorId;
                      return (
                        <button
                          key={colorId}
                          type="button"
                          data-testid={`accent-swatch-${colorId}`}
                          onClick={() => onChangeAccent(colorId)}
                          aria-label={t.accentNames[colorId]}
                          aria-pressed={active}
                          className={`flex h-[32px] w-[32px] items-center justify-center rounded-full border-2 transition-colors ${
                            active ? 'border-[var(--text)]' : 'border-transparent'
                          }`}
                        >
                          <span
                            className={`accent-swatch-${colorId} flex h-[22px] w-[22px] items-center justify-center rounded-full`}
                          >
                            {active && <Check className="h-3 w-3 stroke-[3]" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* 4. General */}
            <section data-testid="settings-section-preferences">
              <SectionHeading>General</SectionHeading>
              <div className="divide-y divide-[var(--glass-stroke)] rounded-[18px] border border-[var(--glass-stroke)] bg-[var(--surface-2)] px-4">
                <div className="flex min-h-[54px] items-center justify-between gap-3 py-2.5">
                  <span className="text-[14.5px] font-medium text-[var(--text)]">{t.language}</span>
                  <div className="flex items-center gap-0.5 rounded-full bg-[var(--surface)] p-0.5">
                    {(
                      [
                        { code: 'en', label: t.langNameEn },
                        { code: 'hi', label: t.langNameHi },
                        { code: 'ne', label: t.langNameNe },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => onChangeLang(opt.code)}
                        aria-pressed={lang === opt.code}
                        className={`min-h-[30px] rounded-full px-2.5 text-[12px] font-medium transition-colors ${
                          lang === opt.code
                            ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                            : 'text-[var(--muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex min-h-[54px] items-center justify-between gap-3 py-2.5">
                  <span className="text-[14.5px] font-medium text-[var(--text)]">
                    {t.newsRegion}
                  </span>
                  <div className="flex items-center gap-0.5 rounded-full bg-[var(--surface)] p-0.5">
                    {(
                      [
                        { code: 'nepal', label: t.newsRegionNepal },
                        { code: 'india', label: t.newsRegionIndia },
                        { code: 'world', label: t.newsRegionWorld },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => onChangeNewsRegion(opt.code)}
                        aria-pressed={newsRegion === opt.code}
                        className={`min-h-[30px] rounded-full px-2.5 text-[12px] font-medium transition-colors ${
                          newsRegion === opt.code
                            ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                            : 'text-[var(--muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex min-h-[54px] items-center justify-between gap-4 py-2.5">
                  <div>
                    <div className="text-[14.5px] font-medium text-[var(--text)]">Memory</div>
                    <div className="text-[12px] text-[var(--muted)]">
                      Tone: <span className="capitalize text-[var(--text)]">{currentMood}</span>
                    </div>
                  </div>
                  <SwitchToggle
                    checked={memoryEnabled}
                    label="Toggle Memory"
                    onChange={() => onToggleMemoryEnabled(!memoryEnabled)}
                  />
                </div>

                {memories.length > 0 && (
                  <div className="py-2.5">
                    <div className="mb-1.5 text-[12px] text-[var(--muted)]">
                      Saved memories · {memories.length}
                    </div>
                    <div className="flex max-h-[128px] flex-col divide-y divide-[var(--glass-stroke)] overflow-y-auto">
                      {memories.slice(0, 10).map((mem) => (
                        <div
                          key={mem.id}
                          className="flex items-start justify-between gap-2 py-2 text-[12.5px]"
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

                <div className="flex min-h-[54px] flex-wrap items-center justify-between gap-2 py-2.5">
                  <span className="text-[14.5px] font-medium text-[var(--text)]">
                    {t.homeworkClassLevel}
                  </span>
                  <div className="flex items-center gap-0.5 rounded-full bg-[var(--surface)] p-0.5">
                    {(
                      [
                        { id: '5-8', label: t.homeworkLevel58 },
                        { id: '9-10', label: t.homeworkLevel910 },
                        { id: '11-12', label: t.homeworkLevel1112 },
                        { id: 'college', label: t.homeworkLevelCollege },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeHwLevel(opt.id)}
                        aria-pressed={hwLevel === opt.id}
                        className={`min-h-[28px] rounded-full px-2.5 text-[11.5px] font-medium transition-colors ${
                          hwLevel === opt.id
                            ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                            : 'text-[var(--muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex min-h-[54px] items-center justify-between gap-3 py-2.5">
                  <span className="text-[14.5px] font-medium text-[var(--text)]">
                    {t.homeworkAnswerStyle}
                  </span>
                  <div className="flex items-center gap-0.5 rounded-full bg-[var(--surface)] p-0.5">
                    {(
                      [
                        { id: 'full', label: t.homeworkFullStyle },
                        { id: 'hint', label: t.homeworkHintFirst },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeHwStyle(opt.id)}
                        aria-pressed={hwStyle === opt.id}
                        className={`min-h-[30px] rounded-full px-3 text-[12px] font-medium transition-colors ${
                          hwStyle === opt.id
                            ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                            : 'text-[var(--muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex min-h-[54px] items-center justify-between gap-4 py-2.5">
                  <div>
                    <div className="text-[14.5px] font-medium text-[var(--text)]">
                      {t.showFullPrompt}
                    </div>
                    <div className="text-[12px] text-[var(--muted)]">{t.showFullPromptDesc}</div>
                  </div>
                  <SwitchToggle
                    checked={showFullPrompt}
                    label={t.showFullPrompt}
                    testId="toggle-show-full-prompt"
                    onChange={() => onToggleShowFullPrompt(!showFullPrompt)}
                  />
                </div>
              </div>
            </section>

            {/* Install as mobile PWA */}
            {!isStandalone && (
              <section data-testid="settings-section-install">
                <SectionHeading>Install App</SectionHeading>
                <AddToHomeScreenButton
                  variant="settings"
                  canPromptInstall={canPromptInstall}
                  isStandalone={isStandalone}
                  onPromptInstall={onPromptInstall}
                />
              </section>
            )}

            {/* 5. Data */}
            <section data-testid="settings-section-data">
              <SectionHeading>Data</SectionHeading>
              <div className="rounded-[18px] border border-[var(--glass-stroke)] bg-[var(--surface-2)] px-4 py-3">
                {!confirmingClear ? (
                  <button
                    type="button"
                    onClick={() => setConfirmingClear(true)}
                    className="flex min-h-[42px] w-full items-center justify-between text-[14.5px] font-medium text-[var(--danger)] transition-opacity hover:opacity-85"
                  >
                    <span>{t.clearAllData}</span>
                    <Trash2 className="h-4 w-4" />
                  </button>
                ) : (
                  <div>
                    <p className="text-[14px] font-medium text-[var(--text)]">
                      {t.clearConfirmTitle}
                    </p>
                    <p className="mt-1 text-[12px] text-[var(--muted)]">{t.clearConfirmDesc}</p>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmingClear(false)}
                        className="min-h-[38px] flex-1 rounded-full bg-[var(--surface)] px-3 text-[13px] font-medium text-[var(--text)]"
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

            {/* Quiet minimal About footer */}
            <footer
              data-testid="settings-section-about"
              className="flex items-center justify-between px-1 pb-2 text-[12px] text-[var(--muted)]"
            >
              <div className="flex items-center gap-2">
                <LogoMark size={18} color="currentColor" />
                <span>AUREX</span>
              </div>
              <span>{t.buildModeComingSoon}</span>
            </footer>
          </div>
        </div>
      </div>
    </div>
  );
};
