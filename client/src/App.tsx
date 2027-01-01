import type { User } from 'firebase/auth';
import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { IMAGE_PROMPT_MAX_CHARS, MAX_INPUT_CHARS } from '../../config/limits';
import { BuildModeView } from './components/BuildModeView';
import { Composer, type PendingAttachment } from './components/Composer';
import { DashboardView } from './components/DashboardView';
import { Drawer, type ActiveScreen } from './components/Drawer';
import { EmptyState } from './components/EmptyState';
import { ErrorFeedbackUI } from './components/ErrorFeedbackUI';
import { HistoryView } from './components/HistoryView';
import { HomeworkContextIsland } from './components/HomeworkContextIsland';
import type { LiveSessionMode } from './components/LiveVisionDock';
import { LivingBackground } from './components/LivingBackground';
import { MessageList } from './components/MessageList';
import type { FirebaseAccountSummary } from './components/SettingsSheet';
import { Splash } from './components/Splash';
import { Toast, type ToastData } from './components/Toast';
import { TopBar } from './components/TopBar';
import { AurexAuthModal } from './components/AurexAuthModal';
import { VoiceCallModal, type VoiceCallPhase } from './components/VoiceCallModal';
import { hasSeenWelcome, markWelcomeSeen, WelcomeCard } from './components/WelcomeCard';
import {
  AnimateContextIsland,
  AnimatePlayerCard,
  AnimateProgressCard,
} from './features/animate/AnimateMode';
import {
  clearAnimateResults,
  loadAnimateResults,
  saveAnimateResults,
} from './features/animate/storage';
import {
  ANIMATE_DURATIONS,
  getStoredAnimatePrefs,
  setStoredAnimatePrefs,
  type AnimateDuration,
  type AnimatePrefs,
  type AnimateResultRecord,
} from './features/animate/types';
import { useAnimateLoop } from './features/animate/useAnimateLoop';
import { ImageContextIsland } from './features/image/ImageMode';
import {
  clearStoredShowFullPrompt,
  getStoredShowFullPrompt,
  PUTER_UPGRADE_URL,
  setStoredShowFullPrompt,
} from './features/image/puterImage';
import { PuterSignInCard } from './features/puter/PuterSignInCard';
import {
  TaskConfirmationCard,
  TasksCatchUpBanner,
  TasksContextIsland,
  TasksListPanel,
} from './features/tasks/TasksMode';
import { useTasksAgent } from './features/tasks/useTasksAgent';

const ConnectorsModal = lazy(() =>
  import('./components/ConnectorsModal').then((m) => ({ default: m.ConnectorsModal })),
);
const LiveVisionDock = lazy(() =>
  import('./components/LiveVisionDock').then((m) => ({ default: m.LiveVisionDock })),
);
const SettingsSheet = lazy(() =>
  import('./components/SettingsSheet').then((m) => ({ default: m.SettingsSheet })),
);
import {
  clearStoredImagePrefs,
  DEFAULT_IMG_ASPECT,
  DEFAULT_IMG_STYLE,
  getStoredImgAspect,
  getStoredImgStyle,
  setStoredImgAspect,
  setStoredImgStyle,
  type ImageAspect,
  type ImageStyle,
} from './features/image/types';
import { useImageGen } from './features/image/useImageGen';
import { useChats } from './hooks/useChats';
import { useInstallPrompt } from './hooks/useInstallPrompt';
import { useStream, type StreamAttachmentPayload } from './hooks/useStream';
import { useUsage } from './hooks/useUsage';
import {
  getStoredConnectorCreds,
  getStoredEnabledConnectors,
  getStoredEnabledSkills,
  setStoredConnectorCreds,
  setStoredEnabledConnectors,
  setStoredEnabledSkills,
  type ConnectorCredentials,
  type ConnectorId,
} from './lib/connectors';
import {
  buildMemoryMirrorSummary,
  buildTurnIntelligenceContext,
  createEmptyIntelligenceState,
  isMemoryMirrorQuery,
  type UserIntelligenceState,
} from './lib/aurexIntelligence';
import type { ImageRecord, MessageAttachmentMeta } from './lib/db';
import { getDeviceId } from './lib/device';
import { setErrorContext } from './lib/errorReporter';
import {
  clearLocalIntelligenceState,
  loadCloudIntelligenceState,
  loadLocalIntelligenceState,
  saveCloudIntelligenceState,
  saveLocalIntelligenceState,
} from './lib/userMemoryDb';
import {
  applyEffectsLevel,
  clearStoredEffects,
  getDefaultEffectsForHardware,
  getStoredEffects,
  setStoredEffects,
  type EffectsLevel,
} from './lib/effects';
import {
  completeGoogleRedirectIfPending,
  signInWithGoogleFlow,
  signOutFirebase,
  subscribeToAuth,
  testConnection,
} from './lib/firebase';
import { getFriendlyFirebaseAuthError } from './lib/googleIdentity';
import {
  ensureCloudUserProfile,
  updateCloudUserPreferences,
  type SyncedUserPreferences,
} from './lib/firestoreSync';
import {
  clearStoredHomeworkPrefs,
  DEFAULT_HW_LEVEL,
  DEFAULT_HW_STYLE,
  getStoredHwLevel,
  getStoredHwStyle,
  processHomeworkStreamText,
  setStoredHwLevel,
  setStoredHwStyle,
  type ChatMode,
  type HomeworkLevel,
  type HomeworkStyle,
  type HomeworkSubjectId,
} from './lib/homework';
import { formatMessage, getStoredLang, getTranslations, setStoredLang, type Lang } from './lib/i18n';
import {
  getStoredIntelligenceMode,
  setStoredIntelligenceMode,
  type IntelligenceMode,
} from './lib/intelligenceMode';
import { detectSilentMode } from './lib/silentModeRouter';
import {
  clearStoredNewsRegion,
  getStoredNewsRegion,
  setStoredNewsRegion,
  type NewsRegion,
} from './lib/newsRegion';
import {
  isSoundEffectsMuted,
  playReplyCompleteChime,
  setSoundEffectsMuted,
} from './lib/soundPack';
import {
  isGreetingVoiceMuted,
  plainTextForSpeech,
  setGreetingVoiceMuted,
  speak,
  stopSpeaking,
} from './lib/speech';
import {
  applyAccent,
  applyTheme,
  clearStoredAccent,
  DEFAULT_ACCENT,
  getStoredAccent,
  getStoredTheme,
  setStoredAccent,
  setStoredTheme,
  subscribeSystemTheme,
  type AccentColor,
  type ThemePreference,
} from './lib/theme';

export default function App() {
  const [deviceId] = useState<string>(() => getDeviceId());

  const [showSplash, setShowSplash] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') !== '1';
  });

  const [lang, setLang] = useState<Lang>(() => getStoredLang());
  const [intelligenceMode, setIntelligenceMode] = useState<IntelligenceMode>(() =>
    getStoredIntelligenceMode(),
  );
  const intelligenceModeRef = useRef<IntelligenceMode>(intelligenceMode);
  intelligenceModeRef.current = intelligenceMode;
  const [newsRegion, setNewsRegion] = useState<NewsRegion>(() => getStoredNewsRegion());
  const [theme, setTheme] = useState<ThemePreference>(() => getStoredTheme());
  const [accent, setAccent] = useState<AccentColor>(() => getStoredAccent());
  const [effects, setEffects] = useState<EffectsLevel>(() => getStoredEffects());
  const [hwLevel, setHwLevel] = useState<HomeworkLevel>(() => getStoredHwLevel());
  const [hwStyle, setHwStyle] = useState<HomeworkStyle>(() => getStoredHwStyle());
  const [hwSubject, setHwSubject] = useState<HomeworkSubjectId | undefined>(undefined);
  const [imgAspect, setImgAspect] = useState<ImageAspect>(() => getStoredImgAspect());
  const [imgStyle, setImgStyle] = useState<ImageStyle>(() => getStoredImgStyle());
  const [showFullPrompt, setShowFullPrompt] = useState<boolean>(() => getStoredShowFullPrompt());
  const [animatePrefs, setAnimatePrefs] = useState<AnimatePrefs>(() => getStoredAnimatePrefs());
  const [animateResultsByChat, setAnimateResultsByChat] = useState<
    Record<string, AnimateResultRecord>
  >(() => loadAnimateResults());
  const [puterCreditsBannerOpen, setPuterCreditsBannerOpen] = useState<boolean>(false);
  const [authModalInfo, setAuthModalInfo] = useState<{
    title: string;
    subtitle: string;
  } | null>(null);
  const [voiceCallOpen, setVoiceCallOpen] = useState<boolean>(false);
  const [voiceCallPhase, setVoiceCallPhase] = useState<VoiceCallPhase>('listening');
  const [memoryEnabled, setMemoryEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('aurex_memory_enabled_v1') !== '0';
    } catch {
      return true;
    }
  });
  const [intelligenceState, setIntelligenceState] = useState<UserIntelligenceState>(() =>
    createEmptyIntelligenceState(),
  );
  const intelligenceRef = useRef<UserIntelligenceState>(intelligenceState);
  intelligenceRef.current = intelligenceState;
  const [voiceMuted, setVoiceMuted] = useState<boolean>(() => isGreetingVoiceMuted());
  const [soundMuted, setSoundMuted] = useState<boolean>(() => isSoundEffectsMuted());
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [activeScreen, setActiveScreen] = useState<ActiveScreen>('workspace');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [connectorsOpen, setConnectorsOpen] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(() => !hasSeenWelcome());

  const [enabledConnectors, setEnabledConnectors] = useState<ConnectorId[]>(() =>
    getStoredEnabledConnectors(),
  );
  const [connectorCreds, setConnectorCreds] = useState<
    Partial<Record<ConnectorId, ConnectorCredentials>>
  >(() => getStoredConnectorCreds());
  const [enabledSkills, setEnabledSkills] = useState<string[]>(() => getStoredEnabledSkills());

  const [composerValue, setComposerValue] = useState('');
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [composerHeight, setComposerHeight] = useState(124);
  const [toast, setToast] = useState<ToastData | null>(null);
  const [streamingOverride, setStreamingOverride] = useState<{
    id: string;
    content: string;
    toolStatus?: string | null;
  } | null>(null);
  const [appExiting, setAppExiting] = useState(false);

  const [liveMode, setLiveMode] = useState<LiveSessionMode | null>(null);
  const [liveStream, setLiveStream] = useState<MediaStream | null>(null);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [liveAutoSpeak, setLiveAutoSpeak] = useState(true);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const previousFrameRef = useRef<string | null>(null);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [cloudProfileReadyUid, setCloudProfileReadyUid] = useState<string | null>(null);

  const syncedProfileUidRef = useRef<string | null>(null);
  const skipNextPrefsSyncRef = useRef(false);
  const latestPrefsRef = useRef<SyncedUserPreferences>({
    lang,
    newsRegion,
    theme,
    effects,
    hwLevel,
    hwStyle,
  });
  latestPrefsRef.current = { lang, newsRegion, theme, effects, hwLevel, hwStyle };

  const toastTimerRef = useRef<number | null>(null);
  const t = useMemo(() => getTranslations(lang), [lang]);

  const {
    chats,
    activeChat,
    activeChatId,
    activeMode,
    messages,
    searchQuery,
    setSearchQuery,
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
  } = useChats(cloudProfileReadyUid);

  const { remaining, refreshUsage } = useUsage(deviceId);
  const { isStreaming, startStream, stopStream } = useStream();
  const {
    isGeneratingImage,
    activeImageJob,
    imagesToday,
    recentImages,
    refreshDailyCount,
    generateImage,
    stopImageGen,
  } = useImageGen();

  const showToast = useCallback(
    (
      message: string,
      options?: {
        tone?: 'neutral' | 'error' | 'success';
        durationMs?: number;
        actionLabel?: string;
        onAction?: () => void;
      },
    ) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      setToast({
        id: Date.now(),
        message,
        tone: options?.tone ?? 'neutral',
        actionLabel: options?.actionLabel,
        onAction: options?.onAction
          ? () => {
              setToast(null);
              options.onAction?.();
            }
          : undefined,
      });
      if (!options?.onAction) {
        toastTimerRef.current = window.setTimeout(() => {
          setToast(null);
        }, options?.durationMs ?? 5000);
      }
    },
    [],
  );

  useEffect(() => {
    setStoredAnimatePrefs(animatePrefs);
  }, [animatePrefs]);

  const animateLoop = useAnimateLoop({
    onSuccess: (result) => {
      setAnimateResultsByChat((prev) => {
        const next = { ...prev, [result.chatId]: result };
        saveAnimateResults(next);
        return next;
      });
      void addMessage(
        result.chatId,
        'assistant',
        `Your 2D animation "${result.spec.title}" (${Math.round(result.spec.targetDurationSec)}s) is ready. Use Play to preview, Direction Plan for the Remotion scene breakdown, or Download Video (.webm) to save it.`,
      );
      showToast('2D animation ready! Press Download Video to save.', {
        tone: 'success',
        durationMs: 3200,
      });
    },
    onError: (message) => {
      showToast(message, { tone: 'error', durationMs: 4200 });
    },
  });

  const coerceAnimateDuration = useCallback(
    (dur?: number): AnimateDuration => {
      if (!dur) return animatePrefs.duration;
      const exact = ANIMATE_DURATIONS.find((d) => d === dur);
      if (exact) return exact;
      return ANIMATE_DURATIONS.reduce((best, curr) =>
        Math.abs(curr - dur) < Math.abs(best - dur) ? curr : best,
      );
    },
    [animatePrefs.duration],
  );

  const tasksAgent = useTasksAgent({
    onRunImmediateImage: async (prompt) => {
      const chatId = await ensureChatForMessage(prompt, 'image');
      await addMessage(chatId, 'user', prompt);
      await runImageGeneration(chatId, prompt, imgAspect, imgStyle);
    },
    onRunImmediateAnimation: async (topic, durationSec) => {
      const chatId = await ensureChatForMessage(topic, 'animate');
      await addMessage(chatId, 'user', topic);
      await animateLoop.runAnimateRequest({
        chatId,
        prompt: topic,
        classLevel: animatePrefs.classLevel,
        duration: coerceAnimateDuration(durationSec),
        quality: animatePrefs.quality,
      });
    },
    onRunScheduledImage: async (prompt) => {
      const chatId = await ensureChatForMessage(prompt, 'image');
      await addMessage(chatId, 'user', prompt);
      await runImageGeneration(chatId, prompt, imgAspect, imgStyle);
      return true;
    },
    onRunScheduledAnimation: async (topic, durationSec) => {
      const chatId = await ensureChatForMessage(topic, 'animate');
      await addMessage(chatId, 'user', topic);
      await animateLoop.runAnimateRequest({
        chatId,
        prompt: topic,
        classLevel: animatePrefs.classLevel,
        duration: coerceAnimateDuration(durationSec),
        quality: animatePrefs.quality,
      });
      return true;
    },
    onToast: (message, tone) => {
      showToast(message, { tone: tone ?? 'neutral', durationMs: 3600 });
    },
  });

  const activeAnimateJob = activeChatId ? (animateLoop.jobsByChat[activeChatId] ?? null) : null;
  const isBusy =
    isStreaming || isGeneratingImage || tasksAgent.busy || Boolean(activeAnimateJob?.active);
  const {
    canPromptInstall,
    isIOSHintVisible,
    isStandalone,
    promptInstall,
    dismissIOSHint,
  } = useInstallPrompt();

  // Sync theme with smooth cross-fade
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('theme-transitioning');
    applyTheme(theme);
    setStoredTheme(theme);
    const timer = window.setTimeout(() => {
      root.classList.remove('theme-transitioning');
    }, 300);
    const unsub =
      theme === 'system' ? subscribeSystemTheme(() => applyTheme('system')) : undefined;
    return () => {
      window.clearTimeout(timer);
      unsub?.();
    };
  }, [theme]);

  // Sync glass effects level (full | light | off)
  useEffect(() => {
    applyEffectsLevel(effects);
    setStoredEffects(effects);
  }, [effects]);

  // Sync personalized accent color with smooth cross-fade
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('theme-transitioning');
    applyAccent(accent);
    setStoredAccent(accent);
    const timer = window.setTimeout(() => {
      root.classList.remove('theme-transitioning');
    }, 300);
    return () => window.clearTimeout(timer);
  }, [accent]);

  // Sync homework preferences
  useEffect(() => {
    setStoredHwLevel(hwLevel);
  }, [hwLevel]);

  useEffect(() => {
    setStoredHwStyle(hwStyle);
  }, [hwStyle]);

  // Sync image preferences
  useEffect(() => {
    setStoredImgAspect(imgAspect);
  }, [imgAspect]);

  useEffect(() => {
    setStoredImgStyle(imgStyle);
  }, [imgStyle]);

  useEffect(() => {
    setStoredShowFullPrompt(showFullPrompt);
  }, [showFullPrompt]);

  // App Exit dissolve on pagehide/beforeunload
  useEffect(() => {
    const handleExit = () => setAppExiting(true);
    window.addEventListener('pagehide', handleExit);
    window.addEventListener('beforeunload', handleExit);
    return () => {
      window.removeEventListener('pagehide', handleExit);
      window.removeEventListener('beforeunload', handleExit);
    };
  }, []);

  // Sync lang
  useEffect(() => {
    setStoredLang(lang);
    document.documentElement.lang = lang;
  }, [lang]);

  // Sync intelligence mode (DEFAULT | FAST | MAX | ULTRA)
  useEffect(() => {
    setStoredIntelligenceMode(intelligenceMode);
  }, [intelligenceMode]);

  // Sync newsRegion
  useEffect(() => {
    setStoredNewsRegion(newsRegion);
  }, [newsRegion]);

  // Online/offline listeners
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Verify Firestore connectivity on mount and subscribe to Firebase Auth
  useEffect(() => {
    void testConnection();
    void completeGoogleRedirectIfPending().then(({ user, error }) => {
      if (user) {
        const firstName = (user.displayName || '').trim().split(/\s+/)[0];
        showToast(
          firstName ? `Welcome, ${firstName}. You're signed in.` : "Welcome! You're signed in.",
          { tone: 'success', durationMs: 3600 },
        );
      } else if (error) {
        const msg = getFriendlyFirebaseAuthError(error);
        if (msg) {
          showToast(msg, { tone: 'error', durationMs: 4500 });
        }
      }
    });
    const unsubscribe = subscribeToAuth((user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        syncedProfileUidRef.current = null;
        setCloudProfileReadyUid(null);
      }
    });
    return () => unsubscribe();
  }, [showToast]);

  // Ensure cloud user profile exists and hydrate preferences once per signed-in session
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) {
      setCloudProfileReadyUid(null);
      return;
    }
    if (syncedProfileUidRef.current === firebaseUser.uid) {
      setCloudProfileReadyUid(firebaseUser.uid);
      return;
    }

    let cancelled = false;
    syncedProfileUidRef.current = firebaseUser.uid;

    ensureCloudUserProfile(firebaseUser, latestPrefsRef.current)
      .then((cloudPrefs) => {
        if (cancelled) return;
        if (cloudPrefs) {
          skipNextPrefsSyncRef.current = true;
          if (cloudPrefs.lang === 'en' || cloudPrefs.lang === 'hi' || cloudPrefs.lang === 'ne') {
            setLang(cloudPrefs.lang);
          }
          if (
            cloudPrefs.newsRegion === 'nepal' ||
            cloudPrefs.newsRegion === 'india' ||
            cloudPrefs.newsRegion === 'world'
          ) {
            setNewsRegion(cloudPrefs.newsRegion);
          }
          if (
            cloudPrefs.theme === 'system' ||
            cloudPrefs.theme === 'light' ||
            cloudPrefs.theme === 'dark'
          ) {
            setTheme(cloudPrefs.theme);
          }
          if (
            cloudPrefs.effects === 'full' ||
            cloudPrefs.effects === 'light' ||
            cloudPrefs.effects === 'off'
          ) {
            setEffects(cloudPrefs.effects);
          }
          if (
            cloudPrefs.hwLevel === '5-8' ||
            cloudPrefs.hwLevel === '9-10' ||
            cloudPrefs.hwLevel === '11-12' ||
            cloudPrefs.hwLevel === 'college'
          ) {
            setHwLevel(cloudPrefs.hwLevel);
          }
          if (cloudPrefs.hwStyle === 'full' || cloudPrefs.hwStyle === 'hint') {
            setHwStyle(cloudPrefs.hwStyle);
          }
        }
        setCloudProfileReadyUid(firebaseUser.uid);
      })
      .catch((err) => {
        console.error('Failed to ensure cloud profile:', err);
        if (!cancelled) {
          syncedProfileUidRef.current = null;
          setCloudProfileReadyUid(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser]);

  // Debounced sync of user preferences to Firestore when signed in
  useEffect(() => {
    if (!cloudProfileReadyUid || !firebaseUser || firebaseUser.uid !== cloudProfileReadyUid) {
      return;
    }
    if (skipNextPrefsSyncRef.current) {
      skipNextPrefsSyncRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      void updateCloudUserPreferences(firebaseUser, {
        lang,
        newsRegion,
        theme,
        effects,
        hwLevel,
        hwStyle,
      }).catch((err) => {
        console.error('Failed to sync preferences to cloud:', err);
      });
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [cloudProfileReadyUid, effects, firebaseUser, hwLevel, hwStyle, lang, newsRegion, theme]);

  // Service worker update toast
  useEffect(() => {
    const onSwWaiting = (event: Event) => {
      const custom = event as CustomEvent<ServiceWorkerRegistration>;
      const reg = custom.detail;
      showToast(t.updateAvailable, {
        onAction: () => {
          if (reg?.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          } else {
            window.location.reload();
          }
        },
      });
    };
    window.addEventListener('opex-sw-waiting', onSwWaiting);
    return () => window.removeEventListener('opex-sw-waiting', onSwWaiting);
  }, [showToast, t.updateAvailable]);

  const handleSplashStart = useCallback(() => {
    window.setTimeout(() => {
      setShowSplash(false);
    }, 480);
  }, []);

  const handleToggleMenu = useCallback(() => {
    if (window.innerWidth >= 1024) {
      setDesktopSidebarOpen((prev) => !prev);
    } else {
      setMobileDrawerOpen((prev) => !prev);
    }
  }, []);

  const handleSignInGoogle = useCallback(async () => {
    if (authBusy) return;
    setAuthBusy(true);
    try {
      const outcome = await signInWithGoogleFlow({ allowRedirectFallback: true });
      if (outcome.user) {
        const firstName = (outcome.user.displayName || '').trim().split(/\s+/)[0];
        showToast(
          firstName ? `Welcome, ${firstName}. You're signed in.` : "Welcome! You're signed in.",
          { tone: 'success', durationMs: 3600 },
        );
      }
    } catch (err) {
      const msg = getFriendlyFirebaseAuthError(err);
      if (msg) {
        showToast(msg, { tone: 'error', durationMs: 4500 });
      }
    } finally {
      setAuthBusy(false);
    }
  }, [authBusy, showToast]);

  const handleSignOut = useCallback(async () => {
    if (authBusy) return;
    setAuthBusy(true);
    try {
      syncedProfileUidRef.current = null;
      setCloudProfileReadyUid(null);
      await signOutFirebase();
    } catch (err) {
      console.error('Sign out failed:', err);
    } finally {
      setAuthBusy(false);
    }
  }, [authBusy]);

  const firebaseUserSummary = useMemo<FirebaseAccountSummary | null>(() => {
    if (!firebaseUser) return null;
    return {
      uid: firebaseUser.uid,
      displayName: firebaseUser.displayName,
      email: firebaseUser.email,
      photoURL: firebaseUser.photoURL,
      emailVerified: firebaseUser.emailVerified,
    };
  }, [firebaseUser]);

  const handleToggleConnector = useCallback(
    (id: ConnectorId, enabled: boolean, creds?: ConnectorCredentials) => {
      setEnabledConnectors((prev) => {
        const next = enabled ? Array.from(new Set([...prev, id])) : prev.filter((c) => c !== id);
        setStoredEnabledConnectors(next);
        return next;
      });
      if (creds !== undefined) {
        setConnectorCreds((prev) => {
          const next = { ...prev, [id]: creds };
          setStoredConnectorCreds(next);
          return next;
        });
      }
    },
    [],
  );

  const handleToggleSkill = useCallback((id: string) => {
    setEnabledSkills((prev) => {
      const next = prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id];
      setStoredEnabledSkills(next);
      return next;
    });
  }, []);

  const handleToggleWebSearch = useCallback(() => {
    const currentlyEnabled = enabledConnectors.includes('web_search');
    handleToggleConnector('web_search', !currentlyEnabled);
  }, [enabledConnectors, handleToggleConnector]);

  const handleAutoSmoothMode = useCallback(() => {
    setEffects('light');
    showToast(t.smoothModeOn, { tone: 'neutral', durationMs: 3200 });
  }, [showToast, t.smoothModeOn]);

  const stopLiveSession = useCallback(() => {
    setLiveStream((prev) => {
      if (prev) {
        prev.getTracks().forEach((track) => track.stop());
      }
      return null;
    });
    setLiveMode(null);
    previousFrameRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      stopLiveSession();
    };
  }, [stopLiveSession]);

  const startLiveCamera = useCallback(
    async (facingOverride?: 'environment' | 'user') => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        showToast(t.liveUnsupported, { tone: 'error', durationMs: 4200 });
        return;
      }

      const targetFacing = facingOverride ?? cameraFacing;
      stopLiveSession();

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: targetFacing },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch (innerErr) {
          const name = (innerErr as { name?: string })?.name;
          if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          } else {
            throw innerErr;
          }
        }

        const [track] = stream.getVideoTracks();
        if (track) {
          track.onended = () => stopLiveSession();
        }
        setCameraFacing(targetFacing);
        setLiveMode('camera');
        setLiveStream(stream);
        previousFrameRef.current = null;
      } catch {
        showToast(t.liveCameraBlocked, { tone: 'error', durationMs: 4800 });
      }
    },
    [cameraFacing, showToast, stopLiveSession, t.liveCameraBlocked, t.liveUnsupported],
  );

  const startLiveScreen = useCallback(async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getDisplayMedia !== 'function'
    ) {
      showToast(t.liveUnsupported, { tone: 'error', durationMs: 4200 });
      return;
    }

    stopLiveSession();

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 5, max: 15 } },
        audio: false,
      });

      const [track] = stream.getVideoTracks();
      if (track) {
        track.onended = () => stopLiveSession();
      }
      setLiveMode('screen');
      setLiveStream(stream);
      previousFrameRef.current = null;
    } catch {
      showToast(t.liveScreenBlocked, { tone: 'neutral', durationMs: 4200 });
    }
  }, [showToast, stopLiveSession, t.liveScreenBlocked, t.liveUnsupported]);

  const captureCurrentVideoFrame = useCallback((): string | null => {
    const video = liveVideoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }
    const maxWidth = 1280;
    const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
    const width = Math.max(1, Math.round(video.videoWidth * scale));
    const height = Math.max(1, Math.round(video.videoHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    const comma = dataUrl.indexOf(',');
    return comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  }, []);

  const runAssistantStream = useCallback(
    async (
      chatId: string,
      historyForApi: Array<{ role: 'user' | 'assistant'; content: string }>,
      effectiveMode: ChatMode,
      streamAttachments?: StreamAttachmentPayload[],
      activeLiveMode?: LiveSessionMode,
    ) => {
      // Capture the mode active when this request is submitted so rapid switching never mutates an in-flight turn
      const submittedIntelligenceMode = intelligenceModeRef.current;
      const assistantMsg = await addMessage(chatId, 'assistant', '');
      setStreamingOverride({ id: assistantMsg.id, content: '', toolStatus: null });

      const lastUserText =
        [...historyForApi].reverse().find((m) => m.role === 'user')?.content ?? '';
      let intelligencePayload:
        | {
            moodGuidance?: string;
            memoryContext?: string;
            silentIntentHint?: string;
            contradictionHint?: string;
            voiceCall?: boolean;
          }
        | undefined;

      if (memoryEnabled && effectiveMode !== 'homework') {
        const lastAssistantMessage = [...historyForApi]
          .reverse()
          .find((m) => m.role === 'assistant')?.content;
        const turnResult = buildTurnIntelligenceContext({
          userText: lastUserText,
          attachments: streamAttachments?.map((a) => ({ kind: a.kind, name: a.name })),
          recentMode: effectiveMode,
          lastAssistantMessage,
          state: intelligenceRef.current,
        });
        setIntelligenceState(turnResult.nextState);
        const ownerUid = firebaseUser?.uid ?? null;
        saveLocalIntelligenceState(ownerUid, turnResult.nextState);
        if (firebaseUser) {
          void saveCloudIntelligenceState(firebaseUser, turnResult.nextState);
        }
        const ctx = turnResult.context;
        intelligencePayload = {
          moodGuidance: ctx.moodContinuationNote || undefined,
          memoryContext:
            ctx.relevantMemories.length > 0 ? ctx.relevantMemories.join(' | ') : undefined,
          silentIntentHint: ctx.silentIntent.isSilentOrUnclear
            ? ctx.silentIntent.guidanceForModel
            : undefined,
          contradictionHint:
            ctx.contradictions.length > 0
              ? ctx.contradictions.map((c) => c.gentlePrompt).join(' ')
              : undefined,
        };
      }

      await startStream({
        deviceId,
        lang,
        newsRegion,
        mode: effectiveMode,
        level:
          effectiveMode === 'homework' || effectiveMode === 'classwork' ? hwLevel : undefined,
        style: effectiveMode === 'homework' ? hwStyle : undefined,
        subject:
          effectiveMode === 'homework' || effectiveMode === 'classwork' ? hwSubject : undefined,
        liveMode: activeLiveMode,
        messages: historyForApi,
        attachments: streamAttachments,
        enabledConnectors,
        connectorCreds,
        enabledSkills,
        intelligence: intelligencePayload,
        intelligenceMode: submittedIntelligenceMode,
        onMeta: (meta) => {
          if (meta.fallbackOccurred && meta.silentDowngradePrevented) {
            showToast(
              meta.fallbackReason ||
                `${meta.requestedMode.toUpperCase()} model unavailable — answered using ${meta.actualModelId}.`,
              { durationMs: 4200 },
            );
          }
        },
        onDelta: (_delta, accumulated) => {
          if (effectiveMode === 'homework') {
            const processed = processHomeworkStreamText(accumulated, false);
            if (!processed.ready) return;
            setStreamingOverride((prev) =>
              prev && prev.id === assistantMsg.id
                ? { ...prev, content: processed.displayText }
                : { id: assistantMsg.id, content: processed.displayText, toolStatus: null },
            );
            return;
          }
          setStreamingOverride((prev) =>
            prev && prev.id === assistantMsg.id
              ? { ...prev, content: accumulated }
              : { id: assistantMsg.id, content: accumulated, toolStatus: null },
          );
        },
        onToolStatus: (label) => {
          setStreamingOverride((prev) =>
            prev && prev.id === assistantMsg.id
              ? { ...prev, toolStatus: label }
              : { id: assistantMsg.id, content: '', toolStatus: label },
          );
        },
        onComplete: async (fullText, sources) => {
          setStreamingOverride(null);
          const processed =
            effectiveMode === 'homework'
              ? processHomeworkStreamText(fullText, true)
              : { ready: true, offTopic: false, displayText: fullText };
          const finalText = processed.displayText;

          if (finalText.trim().length > 0) {
            await updateMessage({
              ...assistantMsg,
              content: finalText,
              ...(processed.offTopic ? { offTopic: true } : {}),
              ...(sources.length > 0 ? { sources } : {}),
            });
            playReplyCompleteChime();
            if (!voiceMuted && liveAutoSpeak && finalText.trim().length > 0) {
              const spoken = plainTextForSpeech(finalText);
              if (spoken) {
                const locale = lang === 'hi' ? 'hi-IN' : lang === 'ne' ? 'ne-NP' : 'en-US';
                speak(spoken, locale);
              }
            }
          } else {
            await removeMessage(assistantMsg.id);
          }
          void refreshUsage();
        },
        onError: async (errorMsg) => {
          setStreamingOverride(null);
          await removeMessage(assistantMsg.id);
          showToast(errorMsg || t.networkError, { tone: 'error', durationMs: 4500 });
          void refreshUsage();
        },
      });
    },
    [
      addMessage,
      connectorCreds,
      deviceId,
      enabledConnectors,
      enabledSkills,
      firebaseUser,
      hwLevel,
      hwStyle,
      hwSubject,
      lang,
      liveAutoSpeak,
      memoryEnabled,
      newsRegion,
      refreshUsage,
      removeMessage,
      showToast,
      startStream,
      t.networkError,
      updateMessage,
      voiceMuted,
    ],
  );

  const runImageGeneration = useCallback(
    async (
      chatId: string,
      promptText: string,
      aspect: ImageAspect,
      style: ImageStyle,
    ) => {
      const assistantMsg = await addMessage(chatId, 'assistant', '');
      const result = await generateImage({
        chatId,
        messageId: assistantMsg.id,
        prompt: promptText,
        aspect,
        style,
      });

      if (result.kind === 'aborted' || result.kind === 'auth_cancelled') {
        await removeMessage(assistantMsg.id);
        return;
      }

      if (result.kind === 'limit_reached') {
        await updateMessage({
          ...assistantMsg,
          content: t.imageDailyLimitReached,
        });
        showToast(t.imageDailyLimitReached, { tone: 'neutral', durationMs: 4200 });
        return;
      }

      if (result.kind === 'out_of_credits') {
        setPuterCreditsBannerOpen(true);
        await updateMessage({
          ...assistantMsg,
          content: t.imageCreditsFinished,
        });
        showToast(t.imageCreditsFinished, { tone: 'error', durationMs: 4500 });
        return;
      }

      if (result.kind === 'error') {
        await removeMessage(assistantMsg.id);
        if (result.timedOut || result.retryable) {
          showToast(result.message, {
            tone: 'error',
            durationMs: 5000,
            actionLabel: 'Try again',
            onAction: () => {
              void runImageGeneration(chatId, promptText, aspect, style);
            },
          });
        } else {
          showToast(result.message || t.networkError, { tone: 'error', durationMs: 5000 });
        }
        return;
      }

      if (result.kind === 'refused') {
        const refusalText = result.suggestion
          ? `${result.message}\n\n${result.suggestion}`
          : result.message;
        await updateMessage({
          ...assistantMsg,
          content: refusalText,
        });
        return;
      }

      setPuterCreditsBannerOpen(false);
      await updateMessage({
        ...assistantMsg,
        content: '',
        imageId: result.imageRecord.id,
      });
      playReplyCompleteChime();
    },
    [
      addMessage,
      generateImage,
      removeMessage,
      showToast,
      t.imageCreditsFinished,
      t.imageDailyLimitReached,
      t.networkError,
      updateMessage,
    ],
  );

  const handleSend = useCallback(
    async (overrideText?: string, forceLiveCapture = false) => {
      if (isBusy) return;
      const rawText = (overrideText ?? composerValue).trim();
      const pendingAttachments = overrideText ? [] : attachments;
      const liveFrameBase64 = liveMode ? captureCurrentVideoFrame() : null;

      if (!rawText && pendingAttachments.length === 0 && !liveFrameBase64 && !forceLiveCapture) {
        return;
      }

      const defaultLivePrompt =
        liveMode === 'camera'
          ? 'Look at my current live camera view and guide me.'
          : liveMode === 'screen'
            ? 'Look at my current shared screen and help me.'
            : `Analyze attached file${pendingAttachments.length > 1 ? 's' : ''}.`;
      const text = rawText || defaultLivePrompt;

      if (activeMode === 'tasks') {
        if (!rawText) return;
        if (!firebaseUser) {
          setAuthModalInfo({
            title: 'Sign in to use Tasks',
            subtitle: 'Sign in with Google or Email to keep your tasks private and synced.',
          });
          return;
        }
        if (!navigator.onLine) {
          showToast(t.offlineSendBlocked, { tone: 'error' });
          return;
        }
        if (!overrideText) {
          setComposerValue('');
          setAttachments([]);
        }
        const chatId = await ensureChatForMessage(text, 'tasks');
        await addMessage(chatId, 'user', text);
        const reply = await tasksAgent.sendAgentPrompt(text);
        if (reply) {
          await addMessage(chatId, 'assistant', reply);
        }
        return;
      }

      if (activeMode === 'image') {
        if (!rawText) return;
        if (!firebaseUser) {
          setAuthModalInfo({
            title: 'Sign in to generate Images',
            subtitle: 'Sign in with Google or Email to keep your creations private to your account.',
          });
          return;
        }
        if (text.length > IMAGE_PROMPT_MAX_CHARS) {
          showToast(formatMessage(t.imagePromptTooLong, { max: IMAGE_PROMPT_MAX_CHARS }), {
            tone: 'error',
          });
          return;
        }
        if (!navigator.onLine) {
          showToast(t.offlineSendBlocked, { tone: 'error' });
          return;
        }
        const proceedSendImage = async () => {
          try {
            if (!overrideText) {
              setComposerValue('');
              setAttachments([]);
            }
            const chatId = await ensureChatForMessage(text, 'image');
            await addMessage(chatId, 'user', text);
            await runImageGeneration(chatId, text, imgAspect, imgStyle);
          } catch {
            showToast('Could not create image right now. Please try again.', { tone: 'error' });
          }
        };
        void proceedSendImage();
        return;
      }

      if (activeMode === 'animate') {
        if (!rawText) return;
        if (!firebaseUser) {
          setAuthModalInfo({
            title: 'Sign in to create 2D Animations',
            subtitle: 'Sign in with Google or Email to create and download 2D animation videos.',
          });
          return;
        }
        if (!navigator.onLine) {
          showToast(t.offlineSendBlocked, { tone: 'error' });
          return;
        }
        if (!overrideText) {
          setComposerValue('');
          setAttachments([]);
        }
        const chatId = await ensureChatForMessage(text, 'animate');
        await addMessage(chatId, 'user', text);
        void animateLoop.runAnimateRequest({
          chatId,
          prompt: text,
          classLevel: animatePrefs.classLevel,
          duration: animatePrefs.duration,
          quality: animatePrefs.quality,
        });
        return;
      }

      if (text.length > MAX_INPUT_CHARS) {
        showToast(formatMessage(t.inputTooLong, { max: MAX_INPUT_CHARS }), { tone: 'error' });
        return;
      }

      if (!navigator.onLine) {
        showToast(t.offlineSendBlocked, { tone: 'error' });
        return;
      }

      if (!overrideText) {
        setComposerValue('');
        setAttachments([]);
      }

      const attachmentMetas: MessageAttachmentMeta[] = pendingAttachments.map((a) => ({
        name: a.name,
        mimeType: a.mimeType,
        kind: a.kind,
        previewUrl: a.kind === 'image' ? a.previewUrl : undefined,
      }));

      const streamPayloads: StreamAttachmentPayload[] = pendingAttachments.map((a) => ({
        name: a.name,
        mimeType: a.mimeType,
        kind: a.kind,
        data: a.data,
      }));

      if (liveFrameBase64) {
        if (previousFrameRef.current && previousFrameRef.current !== liveFrameBase64) {
          streamPayloads.push({
            name: 'live-previous-frame.jpg',
            mimeType: 'image/jpeg',
            kind: 'image',
            data: previousFrameRef.current,
          });
        }
        streamPayloads.push({
          name: 'live-current-frame.jpg',
          mimeType: 'image/jpeg',
          kind: 'image',
          data: liveFrameBase64,
        });
        attachmentMetas.push({
          name: liveMode === 'camera' ? 'Live Camera Frame' : 'Live Screen Frame',
          mimeType: 'image/jpeg',
          kind: 'image',
          previewUrl: `data:image/jpeg;base64,${liveFrameBase64}`,
        });
        previousFrameRef.current = liveFrameBase64;
      }

      const priorMessages = activeChatId
        ? messages.map((m) => ({ role: m.role, content: m.content }))
        : [];

      // Automatic silent mode switching when sending from normal chat (zero toast/notice)
      const silentMode =
        activeMode === 'chat' && pendingAttachments.length === 0 && !liveFrameBase64
          ? detectSilentMode(text, activeMode)
          : activeMode;

      if (silentMode === 'animate' && activeMode === 'chat' && firebaseUser && navigator.onLine) {
        const chatId = await ensureChatForMessage(text, 'chat');
        await addMessage(chatId, 'user', text);
        void animateLoop.runAnimateRequest({
          chatId,
          prompt: text,
          classLevel: animatePrefs.classLevel,
          duration: animatePrefs.duration,
          quality: animatePrefs.quality,
        });
        return;
      }

      if (silentMode === 'tasks' && activeMode === 'chat' && firebaseUser && navigator.onLine) {
        const chatId = await ensureChatForMessage(text, 'chat');
        await addMessage(chatId, 'user', text);
        const reply = await tasksAgent.sendAgentPrompt(text);
        if (reply) {
          await addMessage(chatId, 'assistant', reply);
        }
        return;
      }

      const effectiveMode: ChatMode =
        silentMode === 'classwork' && activeMode === 'chat' ? 'classwork' : activeMode;
      const chatId = await ensureChatForMessage(text, activeMode);
      await addMessage(chatId, 'user', text, { attachments: attachmentMetas });

      if (effectiveMode === 'chat' && pendingAttachments.length === 0 && !liveFrameBase64 && isMemoryMirrorQuery(text)) {
        const currentState = memoryEnabled
          ? intelligenceRef.current
          : { ...intelligenceRef.current, enabled: false };
        const mirrorMarkdown = buildMemoryMirrorSummary(currentState);
        await addMessage(chatId, 'assistant', mirrorMarkdown);
        playReplyCompleteChime();
        return;
      }

      const historyForApi = [...priorMessages, { role: 'user' as const, content: text }];
      await runAssistantStream(
        chatId,
        historyForApi,
        effectiveMode,
        streamPayloads,
        liveMode ?? undefined,
      );
    },
    [
      activeChatId,
      activeMode,
      addMessage,
      animateLoop,
      animatePrefs,
      attachments,
      captureCurrentVideoFrame,
      composerValue,
      ensureChatForMessage,
      firebaseUser,
      imgAspect,
      imgStyle,
      isBusy,
      liveMode,
      memoryEnabled,
      messages,
      runAssistantStream,
      runImageGeneration,
      showToast,
      t.imagePromptTooLong,
      t.inputTooLong,
      t.offlineSendBlocked,
      tasksAgent,
    ],
  );

  const handleRegenerate = useCallback(async () => {
    if (isStreaming || !activeChatId || messages.length === 0) return;

    if (!navigator.onLine) {
      showToast(t.offlineSendBlocked, { tone: 'error' });
      return;
    }

    const lastMsg = messages[messages.length - 1];
    let historyBase = messages;

    if (lastMsg.role === 'assistant') {
      await removeMessage(lastMsg.id);
      historyBase = messages.slice(0, -1);
    }

    const historyForApi = historyBase.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    if (historyForApi.length === 0) return;
    await runAssistantStream(activeChatId, historyForApi, activeMode);
  }, [
    activeChatId,
    activeMode,
    isStreaming,
    messages,
    removeMessage,
    runAssistantStream,
    showToast,
    t.offlineSendBlocked,
  ]);

  const handleRegenerateImage = useCallback(
    async (record: ImageRecord) => {
      if (isBusy || !activeChatId) return;
      if (!navigator.onLine) {
        showToast(t.offlineSendBlocked, { tone: 'error' });
        return;
      }
      // Keep the old image in history and append a fresh generation
      await runImageGeneration(activeChatId, record.prompt, imgAspect, imgStyle);
    },
    [activeChatId, imgAspect, imgStyle, isBusy, runImageGeneration, showToast, t.offlineSendBlocked],
  );

  const handleCopy = useCallback(
    async (text: string) => {
      let copied = false;
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch {
        try {
          const el = document.createElement('textarea');
          el.value = text;
          el.setAttribute('readonly', '');
          el.style.position = 'fixed';
          el.style.opacity = '0';
          document.body.appendChild(el);
          el.select();
          copied = document.execCommand('copy');
          document.body.removeChild(el);
        } catch {
          copied = false;
        }
      }
      if (copied) {
        showToast(t.copied, { tone: 'success', durationMs: 1800 });
      }
    },
    [showToast, t.copied],
  );

  const handleClearAllData = useCallback(async () => {
    try {
      await clearAllChats();
    } catch {
      showToast('Could not clear all saved chats. Please try again.', { tone: 'error' });
      return;
    }
    try {
      localStorage.removeItem('opex_lang');
      localStorage.removeItem('opex_theme');
      localStorage.removeItem('opex_voice_muted');
      localStorage.removeItem('aurex_sfx_muted');
      localStorage.removeItem('opex_ios_install_dismissed');
      localStorage.removeItem('opex_visited');
      localStorage.removeItem('aurex_connectors_v1');
      localStorage.removeItem('aurex_skills_v1');
      localStorage.removeItem('aurex_connector_creds_v1');
      clearStoredNewsRegion();
      clearStoredEffects();
      clearStoredAccent();
      clearStoredHomeworkPrefs();
      clearStoredImagePrefs();
      clearStoredShowFullPrompt();
      clearAnimateResults();
      setAnimateResultsByChat({});
      clearLocalIntelligenceState(firebaseUser?.uid ?? null);
      localStorage.removeItem('aurex_memory_enabled_v1');
    } catch {
      // ignore
    }
    setIntelligenceState(createEmptyIntelligenceState());
    setMemoryEnabled(true);
    setLang('en');
    setNewsRegion('nepal');
    setTheme('dark');
    setAccent(DEFAULT_ACCENT);
    setEffects(getDefaultEffectsForHardware());
    setHwLevel(DEFAULT_HW_LEVEL);
    setHwStyle(DEFAULT_HW_STYLE);
    setHwSubject(undefined);
    setImgAspect(DEFAULT_IMG_ASPECT);
    setImgStyle(DEFAULT_IMG_STYLE);
    setShowFullPrompt(false);
    setPuterCreditsBannerOpen(false);
    setVoiceMuted(false);
    setSoundMuted(false);
    setEnabledConnectors(['web_search', 'weather', 'wikipedia']);
    setConnectorCreds({});
    setEnabledSkills([]);
    showToast(t.dataCleared);
  }, [clearAllChats, showToast, t.dataCleared]);

  const displayedMessages = useMemo(() => {
    if (!streamingOverride) return messages;
    return messages.map((m) =>
      m.id === streamingOverride.id
        ? {
            ...m,
            content: streamingOverride.content,
          }
        : m,
    );
  }, [messages, streamingOverride]);

  // Stop foreground chat/image streams when switching chats or modes,
  // while keeping background 2D animation jobs running untouched.
  const handleStopForegroundStreams = useCallback(() => {
    if (isStreaming) stopStream();
    if (isGeneratingImage) stopImageGen();
  }, [isGeneratingImage, isStreaming, stopImageGen, stopStream]);

  // Explicit Stop button action cancels foreground stream and only the active chat's animation job.
  const handleStopAny = useCallback(() => {
    if (isStreaming) stopStream();
    if (isGeneratingImage) stopImageGen();
    if (activeChatId && animateLoop.isChatActive(activeChatId)) {
      animateLoop.cancel(activeChatId);
    }
  }, [activeChatId, animateLoop, isGeneratingImage, isStreaming, stopImageGen, stopStream]);

  const handleNewChat = useCallback(() => {
    handleStopForegroundStreams();
    setStreamingOverride(null);
    setHwSubject(undefined);
    setActiveScreen('workspace');
    startNewChat('chat');
  }, [handleStopForegroundStreams, startNewChat]);

  const handleSelectChat = useCallback(
    (chatId: string) => {
      handleStopForegroundStreams();
      setStreamingOverride(null);
      setHwSubject(undefined);
      setActiveScreen('workspace');
      selectChat(chatId);
    },
    [handleStopForegroundStreams, selectChat],
  );

  const handleToggleHomework = useCallback(() => {
    const nextMode: ChatMode = activeMode === 'homework' ? 'chat' : 'homework';
    if (messages.length === 0) {
      void setChatMode(activeChatId, nextMode);
      if (nextMode === 'chat') {
        setHwSubject(undefined);
      }
      return;
    }

    handleStopForegroundStreams();
    setStreamingOverride(null);
    setHwSubject(undefined);
    startNewChat(nextMode);
    if (nextMode === 'homework') {
      showToast(t.homeworkNewChatToast, { tone: 'neutral', durationMs: 2600 });
    }
  }, [
    activeChatId,
    activeMode,
    handleStopForegroundStreams,
    messages.length,
    setChatMode,
    showToast,
    startNewChat,
    t.homeworkNewChatToast,
  ]);

  const applyToggleImageMode = useCallback(() => {
    const nextMode: ChatMode = activeMode === 'image' ? 'chat' : 'image';
    if (messages.length === 0) {
      void setChatMode(activeChatId, nextMode);
      setHwSubject(undefined);
      return;
    }

    handleStopForegroundStreams();
    setStreamingOverride(null);
    setHwSubject(undefined);
    startNewChat(nextMode);
    if (nextMode === 'image') {
      showToast(t.imageNewChatToast, { tone: 'neutral', durationMs: 2600 });
    }
  }, [
    activeChatId,
    activeMode,
    handleStopForegroundStreams,
    messages.length,
    setChatMode,
    showToast,
    startNewChat,
    t.imageNewChatToast,
  ]);

  const handleToggleImage = useCallback(() => {
    void refreshDailyCount();
    applyToggleImageMode();
  }, [applyToggleImageMode, refreshDailyCount]);

  const handleSwitchToChat = useCallback(() => {
    void setChatMode(activeChatId, 'chat');
    setHwSubject(undefined);
  }, [activeChatId, setChatMode]);

  const handleToggleTasks = useCallback(() => {
    const nextMode: ChatMode = activeMode === 'tasks' ? 'chat' : 'tasks';
    if (messages.length === 0) {
      void setChatMode(activeChatId, nextMode);
      setHwSubject(undefined);
      return;
    }

    handleStopForegroundStreams();
    setStreamingOverride(null);
    setHwSubject(undefined);
    startNewChat(nextMode);
    if (nextMode === 'tasks') {
      showToast(t.tasksNewChatToast, { tone: 'neutral', durationMs: 2400 });
    }
  }, [
    activeChatId,
    activeMode,
    handleStopForegroundStreams,
    messages.length,
    setChatMode,
    showToast,
    startNewChat,
    t.tasksNewChatToast,
  ]);

  const handleToggleAnimate = useCallback(() => {
    const nextMode: ChatMode = activeMode === 'animate' ? 'chat' : 'animate';
    if (messages.length === 0) {
      void setChatMode(activeChatId, nextMode);
      setHwSubject(undefined);
      return;
    }

    handleStopForegroundStreams();
    setStreamingOverride(null);
    setHwSubject(undefined);
    startNewChat(nextMode);
    if (nextMode === 'animate') {
      showToast(t.animateNewChatToast, { tone: 'neutral', durationMs: 2400 });
    }
  }, [
    activeChatId,
    activeMode,
    handleStopForegroundStreams,
    messages.length,
    setChatMode,
    showToast,
    startNewChat,
    t.animateNewChatToast,
  ]);

  const openAuthForFeature = useCallback((mode: ChatMode | 'voice') => {
    const map: Record<string, { title: string; subtitle: string }> = {
      image: {
        title: 'Sign in to generate Images',
        subtitle: 'Sign in with Google or Email to keep your creations private to your account.',
      },
      animate: {
        title: 'Sign in to create 2D Animations',
        subtitle: 'Sign in with Google or Email to create and download 2D animation videos.',
      },
      tasks: {
        title: 'Sign in to use Tasks',
        subtitle: 'Sign in with Google or Email to keep your reminders and tasks private.',
      },
      classwork: {
        title: 'Sign in to use Classwork',
        subtitle: 'Sign in with Google or Email to keep your class notes saved privately.',
      },
      voice: {
        title: 'Sign in to start Voice Call',
        subtitle: 'Sign in with Google or Email to enjoy full-screen voice calls with memory.',
      },
    };
    setAuthModalInfo(
      map[mode] ?? {
        title: 'Sign in to AUREX',
        subtitle: 'Sign in with Google or Email to keep your chats and memory private.',
      },
    );
  }, []);

  const handleSelectModeFromMenu = useCallback(
    (nextMode: ChatMode) => {
      if (
        (nextMode === 'image' || nextMode === 'tasks' || nextMode === 'classwork') &&
        !firebaseUser
      ) {
        openAuthForFeature(nextMode);
        return;
      }

      if (nextMode === activeMode) return;
      if (nextMode === 'image') void refreshDailyCount();

      if (messages.length === 0) {
        void setChatMode(activeChatId, nextMode);
        setHwSubject(undefined);
      } else {
        handleStopForegroundStreams();
        setStreamingOverride(null);
        setHwSubject(undefined);
        startNewChat(nextMode);
      }

      if (nextMode === 'classwork') {
        showToast(t.classworkNewChatToast, { tone: 'neutral', durationMs: 2200 });
      } else if (nextMode === 'homework') {
        showToast(t.homeworkNewChatToast, { tone: 'neutral', durationMs: 2200 });
      } else if (nextMode === 'image') {
        showToast(t.imageNewChatToast, { tone: 'neutral', durationMs: 2200 });
      } else if (nextMode === 'animate') {
        showToast(t.animateNewChatToast, { tone: 'neutral', durationMs: 2200 });
      } else if (nextMode === 'tasks') {
        showToast(t.tasksNewChatToast, { tone: 'neutral', durationMs: 2200 });
      }
    },
    [
      activeChatId,
      activeMode,
      firebaseUser,
      handleStopForegroundStreams,
      messages.length,
      openAuthForFeature,
      refreshDailyCount,
      setChatMode,
      showToast,
      startNewChat,
      t.animateNewChatToast,
      t.classworkNewChatToast,
      t.homeworkNewChatToast,
      t.imageNewChatToast,
      t.tasksNewChatToast,
    ],
  );

  const handleOpenVoiceCall = useCallback(() => {
    if (!firebaseUser) {
      openAuthForFeature('voice');
      return;
    }
    setVoiceCallOpen(true);
  }, [firebaseUser, openAuthForFeature]);

  const handleBuildModeComingSoon = useCallback(() => {
    showToast('Build Mode – Coming Soon. We are polishing it for you.', {
      tone: 'neutral',
      durationMs: 3000,
    });
  }, [showToast]);

  const handleVoiceCallTurn = useCallback(
    async (
      userText: string,
      history: Array<{ role: 'user' | 'assistant'; content: string }>,
      onDelta: (accumulated: string) => void,
      signal: AbortSignal,
      onToolStatus?: (label: string) => void,
    ): Promise<string> => {
      // Persist every voice call turn inside the exact SAME active chat (never forces a new chat).
      const chatId = await ensureChatForMessage(userText, activeMode === 'chat' ? 'chat' : activeMode);
      await addMessage(chatId, 'user', userText);

      const lastAssistantMessage = [...history]
        .reverse()
        .find((m) => m.role === 'assistant')?.content;
      const turnIntel = memoryEnabled
        ? buildTurnIntelligenceContext({
            userText,
            recentMode: 'chat',
            lastAssistantMessage,
            state: intelligenceRef.current,
          })
        : null;

      if (turnIntel) {
        setIntelligenceState(turnIntel.nextState);
        saveLocalIntelligenceState(firebaseUser?.uid ?? null, turnIntel.nextState);
        if (firebaseUser) {
          void saveCloudIntelligenceState(firebaseUser, turnIntel.nextState);
        }
      }

      if (isMemoryMirrorQuery(userText)) {
        const currentState = memoryEnabled
          ? turnIntel?.nextState ?? intelligenceRef.current
          : { ...intelligenceRef.current, enabled: false };
        const summary = buildMemoryMirrorSummary(currentState);
        onDelta(summary);
        await addMessage(chatId, 'assistant', summary);
        return summary;
      }

      const silentMode = detectSilentMode(userText, activeMode);
      const effectiveMode: ChatMode =
        silentMode === 'classwork' ? 'classwork' : 'chat';

      const ctx = turnIntel?.context;
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId,
          lang,
          newsRegion,
          mode: effectiveMode,
          intelligenceMode: intelligenceModeRef.current,
          messages: history,
          intelligence: {
            voiceCall: true,
            moodGuidance: ctx?.moodContinuationNote || undefined,
            memoryContext:
              ctx && ctx.relevantMemories.length > 0
                ? ctx.relevantMemories.join(' | ')
                : undefined,
            silentIntentHint: ctx?.silentIntent.isSilentOrUnclear
              ? ctx.silentIntent.guidanceForModel
              : undefined,
            contradictionHint:
              ctx && ctx.contradictions.length > 0
                ? ctx.contradictions.map((c) => c.gentlePrompt).join(' ')
                : undefined,
          },
        }),
        signal,
      });

      if (!res.ok || !res.body) {
        throw new Error('Could not reach AUREX right now. Please try again.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      let full = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const blocks = buf.split(/\r?\n\r?\n/);
        buf = blocks.pop() ?? '';
        for (const block of blocks) {
          for (const line of block.split(/\r?\n/)) {
            if (!line.startsWith('data:')) continue;
            const raw = line.slice(5).trimStart();
            if (raw === '[DONE]') {
              if (full.trim()) {
                await addMessage(chatId, 'assistant', full.trim());
              }
              return full;
            }
            try {
              const parsed = JSON.parse(raw) as { delta?: string; toolStatus?: string; tool?: string };
              if (typeof parsed.toolStatus === 'string' && parsed.toolStatus) {
                onToolStatus?.(parsed.toolStatus);
              } else if (typeof parsed.tool === 'string' && parsed.tool) {
                onToolStatus?.(parsed.tool);
              }
              if (typeof parsed.delta === 'string' && parsed.delta) {
                full += parsed.delta;
                onDelta(full);
              }
            } catch {
              // ignore malformed SSE chunk
            }
          }
        }
      }

      if (full.trim()) {
        await addMessage(chatId, 'assistant', full.trim());
      }
      return full;
    },
    [activeMode, addMessage, deviceId, ensureChatForMessage, firebaseUser, lang, memoryEnabled, newsRegion],
  );

  useEffect(() => {
    const uid = firebaseUser?.uid ?? null;
    const localState = loadLocalIntelligenceState(uid);
    setIntelligenceState(localState);
    if (!firebaseUser) return undefined;
    let cancelled = false;
    void loadCloudIntelligenceState(firebaseUser).then((cloudState) => {
      if (!cancelled && cloudState) {
        setIntelligenceState(cloudState);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [firebaseUser]);

  const isWorkspaceScreen = activeScreen === 'workspace';
  const isHomeworkMode = isWorkspaceScreen && activeMode === 'homework';
  const isClassworkMode = isWorkspaceScreen && activeMode === 'classwork';
  const isImageMode = isWorkspaceScreen && activeMode === 'image';
  const isAnimateMode = isWorkspaceScreen && activeMode === 'animate';
  const isTasksMode = isWorkspaceScreen && activeMode === 'tasks';
  const activeAnimateResult = activeChatId ? (animateResultsByChat[activeChatId] ?? null) : null;
  const hasContextIsland =
    isHomeworkMode || isClassworkMode || isImageMode || isAnimateMode || isTasksMode;
  const isSearchingNow = Boolean(
    streamingOverride?.toolStatus &&
      /search|research|news|wiki|web|url/i.test(streamingOverride.toolStatus),
  );
  const topBarScreenTitle =
    activeScreen === 'history'
      ? 'History'
      : activeScreen === 'dashboard'
        ? 'Dashboard'
        : activeScreen === 'build'
          ? 'Build Mode'
          : null;

  useEffect(() => {
    const screen = settingsOpen
      ? 'settings'
      : connectorsOpen
        ? 'connectors'
        : liveMode
          ? `live-${liveMode}`
          : showSplash
            ? 'splash'
            : activeMode;
    setErrorContext({ mode: activeMode, screen });
  }, [activeMode, connectorsOpen, liveMode, settingsOpen, showSplash]);

  return (
    <div
      className={`aurex-ambient-bg relative flex h-dvh w-full flex-col overflow-hidden text-[var(--text)] ${
        appExiting ? 'anim-app-exit' : ''
      }`}
    >
      <LivingBackground />

      {showSplash && <Splash t={t} onStart={handleSplashStart} />}

      <TopBar
        t={t}
        screenTitle={topBarScreenTitle}
        mode={activeMode}
        sidebarOpen={desktopSidebarOpen}
        entered={!showSplash}
        onToggleMenu={handleToggleMenu}
        onNewChat={handleNewChat}
      />

      {isHomeworkMode && (
        <HomeworkContextIsland
          styleValue={hwStyle}
          sidebarOpen={desktopSidebarOpen}
          t={t}
          onChangeStyle={setHwStyle}
          onExitHomework={handleToggleHomework}
        />
      )}

      {isClassworkMode && (
        <HomeworkContextIsland
          styleValue={hwStyle}
          sidebarOpen={desktopSidebarOpen}
          t={t}
          labelOverride={t.mode_classwork}
          hideStyleToggle
          onChangeStyle={setHwStyle}
          onExitHomework={handleSwitchToChat}
        />
      )}

      {isImageMode && (
        <ImageContextIsland
          aspect={imgAspect}
          styleValue={imgStyle}
          sidebarOpen={desktopSidebarOpen}
          t={t}
          onChangeAspect={setImgAspect}
          onChangeStyle={setImgStyle}
          onExitImage={handleToggleImage}
        />
      )}

      {isAnimateMode && (
        <AnimateContextIsland
          classLevel={animatePrefs.classLevel}
          duration={animatePrefs.duration}
          quality={animatePrefs.quality}
          sidebarOpen={desktopSidebarOpen}
          t={t}
          onChangeClassLevel={(level) =>
            setAnimatePrefs((prev) => ({ ...prev, classLevel: level }))
          }
          onChangeDuration={(duration) =>
            setAnimatePrefs((prev) => ({ ...prev, duration }))
          }
          onChangeQuality={(quality) =>
            setAnimatePrefs((prev) => ({ ...prev, quality }))
          }
          onExitAnimate={handleToggleAnimate}
        />
      )}

      {isTasksMode && (
        <TasksContextIsland
          filter={tasksAgent.filter}
          sidebarOpen={desktopSidebarOpen}
          t={t}
          onChangeFilter={tasksAgent.setFilter}
          onExitTasks={handleToggleTasks}
        />
      )}

      <Drawer
        mobileOpen={mobileDrawerOpen}
        desktopOpen={desktopSidebarOpen}
        activeMode={activeMode}
        activeScreen={activeScreen}
        t={t}
        firebaseUser={firebaseUserSummary}
        authReady={authReady}
        authBusy={authBusy}
        canPromptInstall={canPromptInstall}
        isStandalone={isStandalone}
        onPromptInstall={promptInstall}
        onCloseMobile={() => setMobileDrawerOpen(false)}
        onSelectMode={handleSelectModeFromMenu}
        onSelectScreen={setActiveScreen}
        onOpenAuth={() =>
          setAuthModalInfo({
            title: 'Sign in to AUREX',
            subtitle: 'Sign in with Google or Email to keep your chats and memory private.',
          })
        }
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main
        className={`relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden transition-[padding] duration-[250ms] ease-out ${
          desktopSidebarOpen ? 'lg:pl-[308px]' : ''
        }`}
      >
        {!isOnline && (
          <div
            role="status"
            className="mx-3 rounded-[14px] border border-[var(--glass-stroke)] bg-[var(--surface-2)] px-4 py-2 text-center text-[13px] font-medium text-[var(--muted)]"
            style={{
              marginTop: hasContextIsland
                ? 'calc(env(safe-area-inset-top) + 114px)'
                : 'calc(env(safe-area-inset-top) + 64px)',
            }}
          >
            {t.offlineNotice}
          </div>
        )}

        {activeScreen === 'dashboard' ? (
          <DashboardView
            chats={chats}
            animationsCreatedCount={Object.keys(animateResultsByChat).length}
            currentQualityMode={intelligenceMode}
          />
        ) : activeScreen === 'history' ? (
          <HistoryView
            chats={chats}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onSelectChat={handleSelectChat}
            onDeleteChat={(id) => void deleteChatById(id)}
          />
        ) : activeScreen === 'build' ? (
          <BuildModeView onBackToChat={() => setActiveScreen('workspace')} />
        ) : activeAnimateResult ? (
          <div
            className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3"
            style={{
              paddingTop: !isOnline
                ? '12px'
                : hasContextIsland
                  ? 'calc(env(safe-area-inset-top) + 114px)'
                  : 'calc(env(safe-area-inset-top) + 64px)',
              paddingBottom: `${composerHeight + (liveStream ? 96 : 24)}px`,
            }}
          >
            <div className="mx-auto w-full max-w-[640px] pb-3 pt-1">
              <div className="mb-3 rounded-[16px] border border-[var(--glass-stroke)] bg-[var(--surface-card)] px-4 py-2.5 text-[14px] text-[var(--text)]">
                {activeAnimateResult.prompt}
              </div>
              <AnimatePlayerCard
                result={activeAnimateResult}
                t={t}
                onNotify={(msg, tone) =>
                  showToast(msg, { tone: tone ?? 'neutral', durationMs: 3200 })
                }
              />
            </div>
          </div>
        ) : displayedMessages.length === 0 ? (
          <div
            className="flex min-h-0 flex-1 flex-col overflow-y-auto"
            style={{
              paddingTop: !isOnline
                ? '12px'
                : hasContextIsland
                  ? 'calc(env(safe-area-inset-top) + 114px)'
                  : 'calc(env(safe-area-inset-top) + 64px)',
              paddingBottom: `${composerHeight + (liveStream ? 96 : 24)}px`,
            }}
          >
            <EmptyState
              mode={activeMode}
              subject={hwSubject}
              imagesToday={imagesToday}
              recentImages={recentImages}
              t={t}
              canPromptInstall={canPromptInstall}
              isIOSHintVisible={isIOSHintVisible}
              isStandalone={isStandalone}
              onSelectSubject={setHwSubject}
              onPromptInstall={promptInstall}
              onDismissIOSHint={dismissIOSHint}
              onSelectSuggestion={(prompt) => void handleSend(prompt)}
              tasks={tasksAgent.filteredTasks}
              tasksTotalCount={tasksAgent.tasks.length}
              taskFilter={tasksAgent.filter}
              notifPermission={tasksAgent.notifPermission}
              onRequestNotifications={() => void tasksAgent.requestNotifications()}
              onToggleTaskPause={(id) => void tasksAgent.toggleTaskPause(id)}
              onToggleTaskRunOnOpen={(id) => void tasksAgent.toggleTaskRunOnOpen(id)}
              onDeleteTask={(id) => void tasksAgent.deleteTaskById(id)}
            />
          </div>
        ) : (
          <MessageList
            messages={displayedMessages}
            streamingMessageId={streamingOverride?.id ?? null}
            streamingToolStatus={streamingOverride?.toolStatus ?? null}
            activeImageJob={activeImageJob}
            isStreaming={isBusy}
            hasContextIsland={hasContextIsland}
            sidebarOpen={desktopSidebarOpen}
            composerHeight={composerHeight + (liveStream ? 84 : 0)}
            effects={effects}
            lang={lang}
            t={t}
            onCopy={handleCopy}
            onRegenerate={() => void handleRegenerate()}
            onSwitchToChat={handleSwitchToChat}
            onAutoSmoothMode={handleAutoSmoothMode}
            onStopImageGen={stopImageGen}
            onRegenerateImage={(rec) => void handleRegenerateImage(rec)}
            onAudioError={(reason) => showToast(reason, { tone: 'error', durationMs: 4500 })}
            showFullPrompt={showFullPrompt}
          />
        )}

        {isTasksMode && tasksAgent.busy && (
          <div
            role="status"
            data-testid="tasks-loading-pill"
            className={`pointer-events-none fixed left-0 right-0 z-30 flex justify-center px-3 transition-[left] duration-[250ms] ease-out ${
              desktopSidebarOpen ? 'lg:left-[308px]' : ''
            }`}
            style={{ bottom: `${composerHeight + 16}px` }}
          >
            <div className="glass glass-2 inline-flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-medium text-[var(--text)]">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--primary)]" />
              <span>Planning task…</span>
            </div>
          </div>
        )}

        {isTasksMode && displayedMessages.length > 0 && tasksAgent.tasks.length > 0 && (
          <div
            className="max-h-[34dvh] shrink-0 overflow-y-auto px-4 pt-2"
            style={{ paddingBottom: `${composerHeight + 24}px` }}
          >
            <div className="mx-auto w-full max-w-[580px]">
              <TasksListPanel
                tasks={tasksAgent.filteredTasks}
                totalTaskCount={tasksAgent.tasks.length}
                filter={tasksAgent.filter}
                onTogglePause={(id) => void tasksAgent.toggleTaskPause(id)}
                onToggleRunOnOpen={(id) => void tasksAgent.toggleTaskRunOnOpen(id)}
                onDelete={(id) => void tasksAgent.deleteTaskById(id)}
              />
            </div>
          </div>
        )}
      </main>

      {liveMode && liveStream && (
        <Suspense fallback={null}>
          <LiveVisionDock
            mode={liveMode}
            stream={liveStream}
            videoRef={liveVideoRef}
            sidebarOpen={desktopSidebarOpen}
            composerHeight={composerHeight}
            isStreaming={isBusy}
            autoSpeak={liveAutoSpeak}
            t={t}
            onToggleAutoSpeak={() => {
              setLiveAutoSpeak((prev) => {
                if (prev) stopSpeaking();
                return !prev;
              });
            }}
            onFlipCamera={
              liveMode === 'camera'
                ? () => {
                    const nextFacing = cameraFacing === 'environment' ? 'user' : 'environment';
                    void startLiveCamera(nextFacing);
                  }
                : undefined
            }
            onAnalyzeFrame={() => void handleSend(undefined, true)}
            onStop={stopLiveSession}
          />
        </Suspense>
      )}

      {isWorkspaceScreen && (
        <Composer
          value={composerValue}
          lang={lang}
          mode={activeMode}
          intelligenceMode={intelligenceMode}
          isStreaming={isBusy}
          isSearching={isSearchingNow}
          voiceCallActive={voiceCallOpen}
          voiceCallPhase={voiceCallPhase}
          sidebarOpen={desktopSidebarOpen}
          entered={!showSplash}
          attachments={attachments}
          liveMode={liveMode}
          t={t}
          onChange={setComposerValue}
          onChangeIntelligenceMode={(nextMode) => {
            intelligenceModeRef.current = nextMode;
            setIntelligenceMode(nextMode);
          }}
          onSend={(overrideText) => void handleSend(overrideText)}
          onStop={handleStopAny}
          onAddAttachments={(items) => setAttachments((prev) => [...prev, ...items])}
          onRemoveAttachment={(id) =>
            setAttachments((prev) => prev.filter((item) => item.id !== id))
          }
          onOpenVoiceCall={handleOpenVoiceCall}
          onCloseVoiceCall={() => {
            setVoiceCallOpen(false);
            setVoiceCallPhase('listening');
          }}
          onSwitchMode={handleSelectModeFromMenu}
          onAttachmentError={(msg) => showToast(msg, { tone: 'error' })}
          onVoiceError={(msg) => showToast(msg)}
          onNotify={(msg, tone) => showToast(msg, { tone: tone ?? 'neutral', durationMs: 3200 })}
          onHeightChange={setComposerHeight}
        />
      )}

      {connectorsOpen && (
        <Suspense fallback={null}>
          <ConnectorsModal
            open={connectorsOpen}
            enabledConnectors={enabledConnectors}
            connectorCreds={connectorCreds}
            enabledSkills={enabledSkills}
            t={t}
            onClose={() => setConnectorsOpen(false)}
            onToggleConnector={handleToggleConnector}
            onToggleSkill={handleToggleSkill}
            onConnectorConnected={(name) =>
              showToast(formatMessage(t.connectorVerifiedToast, { name }), {
                tone: 'success',
                durationMs: 2200,
              })
            }
          />
        </Suspense>
      )}

      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsSheet
            open={settingsOpen}
            lang={lang}
            newsRegion={newsRegion}
            voiceMuted={voiceMuted}
            soundMuted={soundMuted}
            theme={theme}
            accent={accent}
            effects={effects}
            hwLevel={hwLevel}
            hwStyle={hwStyle}
            showFullPrompt={showFullPrompt}
            memoryEnabled={memoryEnabled}
            currentMood={intelligenceState.emotion.activeMood}
            memories={intelligenceState.memories}
            firebaseUser={firebaseUserSummary}
            authReady={authReady}
            authBusy={authBusy}
            canPromptInstall={canPromptInstall}
            isStandalone={isStandalone}
            onPromptInstall={promptInstall}
            t={t}
            onClose={() => setSettingsOpen(false)}
            onChangeLang={setLang}
            onChangeNewsRegion={setNewsRegion}
            onToggleVoiceMuted={(muted) => {
              setVoiceMuted(muted);
              setGreetingVoiceMuted(muted);
            }}
            onToggleSoundMuted={(muted) => {
              setSoundMuted(muted);
              setSoundEffectsMuted(muted);
            }}
            onToggleShowFullPrompt={setShowFullPrompt}
            onToggleMemoryEnabled={(enabled) => {
              setMemoryEnabled(enabled);
              try {
                localStorage.setItem('aurex_memory_enabled_v1', enabled ? '1' : '0');
              } catch {
                // ignore
              }
            }}
            onDeleteMemory={(id) => {
              setIntelligenceState((prev) => {
                const next = {
                  ...prev,
                  memories: prev.memories.filter((m) => m.id !== id),
                };
                saveLocalIntelligenceState(firebaseUser?.uid ?? null, next);
                if (firebaseUser) {
                  void saveCloudIntelligenceState(firebaseUser, next);
                }
                return next;
              });
            }}
            onChangeTheme={setTheme}
            onChangeAccent={setAccent}
            onChangeEffects={setEffects}
            onChangeHwLevel={setHwLevel}
            onChangeHwStyle={setHwStyle}
            onOpenAuth={() =>
              setAuthModalInfo({
                title: 'Sign in to AUREX',
                subtitle: 'Sign in with Google or Email to keep your chats and memory private.',
              })
            }
            onOpenVoiceCall={handleOpenVoiceCall}
            onSignOut={() => void handleSignOut()}
            onClearAllData={handleClearAllData}
          />
        </Suspense>
      )}

      {/* Out-of-credits banner with Upgrade link opening Puter in a new tab */}
      {puterCreditsBannerOpen && (
        <div
          role="alert"
          data-testid="puter-credits-banner"
          className={`pointer-events-none fixed left-0 right-0 z-40 flex justify-center px-3 transition-[left] duration-[250ms] ease-out ${
            desktopSidebarOpen ? 'lg:left-[308px]' : ''
          }`}
          style={{ bottom: `${composerHeight + 16}px` }}
        >
          <div className="glass glass-3 pointer-events-auto flex w-full max-w-[460px] items-center justify-between gap-3 rounded-[18px] px-4 py-3 text-[var(--text)]">
            <p className="text-[13px] font-medium leading-snug">
              {t.imageCreditsFinished}
            </p>
            <div className="flex shrink-0 items-center gap-1.5">
              <a
                href={PUTER_UPGRADE_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="puter-upgrade-btn"
                className="island-interactive inline-flex min-h-[44px] items-center justify-center rounded-full bg-[var(--primary)] px-4 text-[13px] font-semibold text-[var(--primary-fg)] hover:opacity-95"
              >
                {t.imageUpgradeBtn}
              </a>
              <button
                type="button"
                onClick={() => setPuterCreditsBannerOpen(false)}
                aria-label={t.dismiss}
                className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full text-[18px] text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
              >
                ×
              </button>
            </div>
          </div>
        </div>
      )}

      {activeAnimateJob?.active && (
        <div
          className={`pointer-events-auto fixed left-0 right-0 z-30 transition-[left] duration-[250ms] ease-out ${
            desktopSidebarOpen ? 'lg:left-[308px]' : ''
          }`}
          style={{ bottom: `${composerHeight + 12}px` }}
        >
          <AnimateProgressCard
            progress={activeAnimateJob}
            onCancel={() => activeChatId && animateLoop.cancel(activeChatId)}
          />
        </div>
      )}

      {/* Unified mandatory authentication modal (Google or Email/Password) */}
      {authModalInfo && (
        <AurexAuthModal
          featureTitle={authModalInfo.title}
          featureSubtitle={authModalInfo.subtitle}
          onSuccess={(greeting) => {
            setAuthModalInfo(null);
            showToast(greeting, { tone: 'success', durationMs: 3800 });
          }}
          onDismiss={() => setAuthModalInfo(null)}
        />
      )}

      {/* Full-screen strictly Black & White Voice Call */}
      <VoiceCallModal
        open={voiceCallOpen}
        lang={lang}
        initialMessages={messages.map((m) => ({
          id: m.id,
          role: m.role,
          text: m.content,
        }))}
        onClose={() => {
          setVoiceCallOpen(false);
          setVoiceCallPhase('listening');
        }}
        onPhaseChange={setVoiceCallPhase}
        onSendTurn={handleVoiceCallTurn}
      />

      {/* Tasks mode: catch-up banner and confirmation card */}
      {tasksAgent.catchUpBanner && (
        <TasksCatchUpBanner
          message={tasksAgent.catchUpBanner}
          sidebarOpen={desktopSidebarOpen}
          onDismiss={tasksAgent.dismissCatchUpBanner}
        />
      )}

      {tasksAgent.pendingProposal && (
        <TaskConfirmationCard
          proposal={tasksAgent.pendingProposal}
          onToggleRunOnOpen={tasksAgent.updateProposalRunOnOpen}
          onConfirm={() => void tasksAgent.confirmProposal()}
          onCancel={tasksAgent.cancelProposal}
        />
      )}

      {/* Shared Puter.js "Turn on creation" glass card */}
      <PuterSignInCard
        onErrorToast={(msg) => showToast(msg, { tone: 'neutral', durationMs: 3600 })}
      />

      {/* Global error toast and optional Formspree feedback sheet */}
      <ErrorFeedbackUI sidebarOpen={desktopSidebarOpen} />

      {/* Short first-run welcome for students */}
      {!showSplash && welcomeOpen && (
        <WelcomeCard
          onStart={() => {
            markWelcomeSeen();
            setWelcomeOpen(false);
          }}
        />
      )}

      <Toast
        toast={toast}
        sidebarOpen={desktopSidebarOpen}
        hasContextIsland={hasContextIsland}
        onDismiss={() => setToast(null)}
      />
    </div>
  );
}
