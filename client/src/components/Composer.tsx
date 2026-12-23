import {
  AlarmClock,
  ArrowUp,
  AudioLines,
  Camera,
  Check,
  ChevronDown,
  Code2,
  FileText,
  Film,
  Globe,
  ImagePlus,
  Languages,
  MapPin,
  Mic,
  MicOff,
  PhoneOff,
  Plus,
  ScanLine,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { MAX_INPUT_CHARS } from '../../../config/limits';
import type { ChatMode } from '../lib/homework';
import { type Lang, type Translations } from '../lib/i18n';
import {
  getIntelligenceModeOption,
  INTELLIGENCE_MODES,
  type IntelligenceMode,
} from '../lib/intelligenceMode';
import { playSendPulse, playTapTick } from '../lib/soundPack';
import type { VoiceCallPhase } from './VoiceCallModal';

export interface PendingAttachment {
  id: string;
  name: string;
  mimeType: string;
  kind: 'image' | 'video' | 'document' | 'text';
  data: string;
  previewUrl?: string;
  sizeBytes: number;
}

interface ComposerProps {
  value: string;
  lang: Lang;
  mode: ChatMode;
  intelligenceMode: IntelligenceMode;
  isStreaming: boolean;
  isSearching?: boolean;
  voiceCallActive?: boolean;
  voiceCallPhase?: VoiceCallPhase;
  sidebarOpen: boolean;
  entered: boolean;
  attachments: PendingAttachment[];
  liveMode: 'camera' | 'screen' | null;
  t: Translations;
  onChange: (value: string) => void;
  onChangeIntelligenceMode: (mode: IntelligenceMode) => void;
  onSend: (overrideText?: string) => void;
  onStop: () => void;
  onAddAttachments: (items: PendingAttachment[]) => void;
  onRemoveAttachment: (id: string) => void;
  onOpenVoiceCall: () => void;
  onCloseVoiceCall?: () => void;
  onSwitchMode?: (mode: ChatMode) => void;
  onAttachmentError: (msg: string) => void;
  onVoiceError: (msg: string) => void;
  onNotify?: (msg: string, tone?: 'neutral' | 'error' | 'success') => void;
  onHeightChange: (height: number) => void;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

const MAX_FILES_PER_MESSAGE = 5;
const MAX_SINGLE_FILE_BYTES = 8 * 1024 * 1024; // 8 MB

const SPEECH_LOCALE_MAP: Record<Lang, string> = {
  en: 'en-US',
  hi: 'hi-IN',
  ne: 'ne-NP',
};

function isTextLikeFile(file: File): boolean {
  if (file.type.startsWith('text/') || file.type === 'application/json') return true;
  return /\.(txt|md|csv|json|js|ts|tsx|jsx|py|html|css|log|yaml|yml|xml|sql)$/i.test(file.name);
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export const Composer: React.FC<ComposerProps> = ({
  value,
  lang,
  mode,
  intelligenceMode,
  isStreaming,
  isSearching = false,
  voiceCallActive = false,
  voiceCallPhase = 'listening',
  sidebarOpen,
  entered,
  attachments,
  liveMode,
  t,
  onChange,
  onChangeIntelligenceMode,
  onSend,
  onStop,
  onAddAttachments,
  onRemoveAttachment,
  onOpenVoiceCall,
  onCloseVoiceCall,
  onSwitchMode,
  onAttachmentError,
  onVoiceError,
  onNotify,
  onHeightChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const plusMenuRef = useRef<HTMLDivElement | null>(null);
  const modeBtnRef = useRef<HTMLButtonElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const filesInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const scanInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const baseTextRef = useRef('');
  const sentFlashTimerRef = useRef<number | null>(null);

  const [plusOpen, setPlusOpen] = useState(false);
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [modeMenuMounted, setModeMenuMounted] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isVoiceNoteActive, setIsVoiceNoteActive] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [justSent, setJustSent] = useState(false);
  const [locating, setLocating] = useState(false);

  const activeIntelligenceOption = getIntelligenceModeOption(intelligenceMode);

  useEffect(() => {
    if (modeMenuOpen) {
      setModeMenuMounted(true);
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setModeMenuMounted(false);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [modeMenuOpen]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(Math.max(el.scrollHeight, 36), 120);
    el.style.height = `${nextHeight}px`;
  }, [value, attachments.length]);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const report = () => onHeightChange(node.getBoundingClientRect().height);
    report();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(report);
      ro.observe(node);
      return () => ro.disconnect();
    }
    return undefined;
  }, [onHeightChange]);

  useEffect(() => {
    if (!plusOpen && !modeMenuOpen) return undefined;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (plusMenuRef.current && !plusMenuRef.current.contains(e.target as Node)) {
        setPlusOpen(false);
        setModeMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPlusOpen(false);
        setModeMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown, { passive: true });
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [plusOpen, modeMenuOpen]);

  useEffect(() => {
    return () => {
      if (sentFlashTimerRef.current) window.clearTimeout(sentFlashTimerRef.current);
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const startSpeechDictation = (asVoiceNote = false) => {
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      setIsVoiceNoteActive(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      onVoiceError(t.voiceInputUnsupported);
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = SPEECH_LOCALE_MAP[lang] ?? 'en-US';
      recognition.interimResults = true;
      recognition.continuous = asVoiceNote;
      baseTextRef.current = value.trim() ? `${value.trimEnd()} ` : '';

      let latestTranscript = '';
      let sawFinal = false;

      recognition.onresult = (event) => {
        let spoken = '';
        for (let i = 0; i < event.results.length; i++) {
          spoken += event.results[i][0]?.transcript ?? '';
          if (event.results[i]?.isFinal) sawFinal = true;
        }
        latestTranscript = `${baseTextRef.current}${spoken}`.trimStart();
        onChange(latestTranscript);
      };

      recognition.onerror = () => {
        setIsListening(false);
        setIsVoiceNoteActive(false);
      };

      recognition.onend = () => {
        setIsListening(false);
        setIsVoiceNoteActive(false);
        if (liveMode && sawFinal && latestTranscript.trim() && !isStreaming) {
          onSend(latestTranscript.trim());
          onChange('');
        }
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      setIsVoiceNoteActive(asVoiceNote);
      recognition.start();
      if (asVoiceNote) {
        onNotify?.('Recording voice note… tap mic to stop.', 'neutral');
      }
    } catch {
      setIsListening(false);
      setIsVoiceNoteActive(false);
      onVoiceError(t.voiceInputUnsupported);
    }
  };

  const handleFilesSelected = async (
    fileList: FileList | null,
    promptHintOnEmpty?: string,
  ) => {
    if (!fileList || fileList.length === 0) return;
    const remainingSlots = MAX_FILES_PER_MESSAGE - attachments.length;
    if (remainingSlots <= 0) {
      onAttachmentError(`Maximum ${MAX_FILES_PER_MESSAGE} attachments per message.`);
      return;
    }

    const chosen = Array.from(fileList).slice(0, remainingSlots);
    const parsed: PendingAttachment[] = [];

    for (const file of chosen) {
      if (file.size > MAX_SINGLE_FILE_BYTES) {
        onAttachmentError(`${file.name} exceeds 8 MB limit.`);
        continue;
      }

      try {
        if (file.type.startsWith('image/')) {
          const base64 = await readFileAsBase64(file);
          parsed.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            name: file.name,
            mimeType: file.type,
            kind: 'image',
            data: base64,
            previewUrl: `data:${file.type};base64,${base64}`,
            sizeBytes: file.size,
          });
        } else if (file.type.startsWith('video/')) {
          const base64 = await readFileAsBase64(file);
          parsed.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            name: file.name,
            mimeType: file.type,
            kind: 'video',
            data: base64,
            sizeBytes: file.size,
          });
        } else if (isTextLikeFile(file)) {
          const textData = await file.text();
          parsed.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            name: file.name,
            mimeType: file.type || 'text/plain',
            kind: 'text',
            data: textData,
            sizeBytes: file.size,
          });
        } else {
          const base64 = await readFileAsBase64(file);
          parsed.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            name: file.name,
            mimeType: file.type || 'application/pdf',
            kind: 'document',
            data: base64,
            sizeBytes: file.size,
          });
        }
      } catch {
        onAttachmentError(`Could not read ${file.name}.`);
      }
    }

    if (parsed.length > 0) {
      onAddAttachments(parsed);
      if (promptHintOnEmpty && !value.trim()) {
        onChange(promptHintOnEmpty);
        window.setTimeout(() => textareaRef.current?.focus(), 60);
      }
    }
  };

  const insertTextAndFocus = (snippet: string, cursorOffsetFromEnd = 0) => {
    const next = value.trim() ? `${value.trimEnd()}\n${snippet}` : snippet;
    onChange(next);
    window.setTimeout(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      const pos = Math.max(0, next.length - cursorOffsetFromEnd);
      el.setSelectionRange(pos, pos);
    }, 50);
  };

  const handleInsertLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      onAttachmentError('Location is not supported on this device.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const lat = pos.coords.latitude.toFixed(4);
        const lng = pos.coords.longitude.toFixed(4);
        insertTextAndFocus(`My current location: ${lat}, ${lng}`);
        onNotify?.('Location added to message.', 'success');
      },
      () => {
        setLocating(false);
        onAttachmentError('Could not access location. Allow location permission to use this.');
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    );
  };

  const hasText = value.trim().length > 0;
  const hasAttachments = attachments.length > 0;
  const canSend =
    (hasText || (mode !== 'image' && hasAttachments)) &&
    value.trim().length <= MAX_INPUT_CHARS;

  const isVoiceSpeaking = voiceCallActive && voiceCallPhase === 'speaking';

  const triggerSend = () => {
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      setIsVoiceNoteActive(false);
    }
    playSendPulse();
    setJustSent(true);
    if (sentFlashTimerRef.current) window.clearTimeout(sentFlashTimerRef.current);
    sentFlashTimerRef.current = window.setTimeout(() => {
      setJustSent(false);
    }, 900);
    onSend();
  };

  const showModeSelector = mode === 'chat' || mode === 'homework' || mode === 'classwork';

  return (
    <div
      ref={containerRef}
      className={`pointer-events-none fixed left-0 right-0 transition-[padding] duration-[250ms] ease-out ${
        plusOpen || modeMenuOpen ? 'z-40' : 'z-20'
      } ${sidebarOpen ? 'lg:pl-[332px]' : ''}`}
      style={{
        bottom: 'calc(env(safe-area-inset-bottom) + 12px)',
      }}
    >
      {/* Hidden inputs for Photos/Videos, Files/PDFs, Camera, and Document Scan */}
      <input
        ref={mediaInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={filesInputRef}
        type="file"
        accept=".pdf,.txt,.md,.csv,.json,.js,.ts,.tsx,.py,.html,.css,.log,application/pdf,text/*"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          void handleFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={scanInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          void handleFilesSelected(
            e.target.files,
            'Scan this document, read all text clearly, and summarize the key points.',
          );
          e.target.value = '';
        }}
      />

      <div
        className={`mx-auto w-full max-w-[744px] px-3 ${
          entered ? 'island-enter' : 'opacity-0'
        }`}
        style={{ '--enter-delay': '180ms' } as React.CSSProperties}
      >
        <div
          ref={plusMenuRef}
          data-testid="composer-bob-wrap"
          className={`composer-bob-wrap island-bob-panel relative ${
            isFocused ? 'composer-bob-paused' : ''
          }`}
          data-float-seed="11"
        >
          {/* Expanded, cleanly grouped + icon menu */}
          {plusOpen && (
            <div
              role="menu"
              aria-label="Tools and attachments"
              data-testid="composer-plus-menu"
              className="pop-enter glass-surface-strong pointer-events-auto absolute bottom-[calc(100%+12px)] left-0 z-40 max-h-[min(66dvh,452px)] w-[276px] max-w-[calc(100vw-24px)] overflow-y-auto rounded-[22px] p-1.5"
            >
              <div className="px-2.5 pb-1 pt-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
                Attach &amp; Capture
              </div>

              <button
                type="button"
                role="menuitem"
                data-testid="plus-item-photos"
                onClick={() => {
                  playTapTick();
                  setPlusOpen(false);
                  mediaInputRef.current?.click();
                }}
                className="island-interactive flex min-h-[42px] w-full items-center gap-3 rounded-[13px] px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--surface-2)] text-[var(--text)]">
                  <ImagePlus className="h-4 w-4" />
                </span>
                <span className="truncate text-[13.5px] font-medium text-[var(--text)]">
                  {t.attachPhotosVideos}
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                data-testid="plus-item-files"
                onClick={() => {
                  playTapTick();
                  setPlusOpen(false);
                  filesInputRef.current?.click();
                }}
                className="island-interactive flex min-h-[42px] w-full items-center gap-3 rounded-[13px] px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--surface-2)] text-[var(--text)]">
                  <FileText className="h-4 w-4" />
                </span>
                <span className="truncate text-[13.5px] font-medium text-[var(--text)]">
                  {t.attachFiles}
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                data-testid="plus-item-camera"
                onClick={() => {
                  playTapTick();
                  setPlusOpen(false);
                  cameraInputRef.current?.click();
                }}
                className="island-interactive flex min-h-[42px] w-full items-center gap-3 rounded-[13px] px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--surface-2)] text-[var(--text)]">
                  <Camera className="h-4 w-4" />
                </span>
                <span className="truncate text-[13.5px] font-medium text-[var(--text)]">
                  Camera
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                data-testid="plus-item-scan"
                onClick={() => {
                  playTapTick();
                  setPlusOpen(false);
                  scanInputRef.current?.click();
                }}
                className="island-interactive flex min-h-[42px] w-full items-center gap-3 rounded-[13px] px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--surface-2)] text-[var(--text)]">
                  <ScanLine className="h-4 w-4" />
                </span>
                <span className="truncate text-[13.5px] font-medium text-[var(--text)]">
                  Document Scan
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                data-testid="plus-item-voice-note"
                onClick={() => {
                  playTapTick();
                  setPlusOpen(false);
                  startSpeechDictation(true);
                }}
                className="island-interactive flex min-h-[42px] w-full items-center gap-3 rounded-[13px] px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--surface-2)] text-[var(--text)]">
                  <Mic className="h-4 w-4" />
                </span>
                <span className="truncate text-[13.5px] font-medium text-[var(--text)]">
                  Voice Note
                </span>
              </button>

              <div className="my-1.5 border-t border-[var(--glass-stroke)]" />
              <div className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
                Quick Tools
              </div>

              <button
                type="button"
                role="menuitem"
                data-testid="plus-item-location"
                onClick={() => {
                  playTapTick();
                  setPlusOpen(false);
                  handleInsertLocation();
                }}
                className="island-interactive flex min-h-[42px] w-full items-center gap-3 rounded-[13px] px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--surface-2)] text-[var(--text)]">
                  <MapPin className="h-4 w-4" />
                </span>
                <span className="truncate text-[13.5px] font-medium text-[var(--text)]">
                  {locating ? 'Getting location…' : 'Location'}
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                data-testid="plus-item-code"
                onClick={() => {
                  playTapTick();
                  setPlusOpen(false);
                  insertTextAndFocus('```\n\n```', 4);
                }}
                className="island-interactive flex min-h-[42px] w-full items-center gap-3 rounded-[13px] px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--surface-2)] text-[var(--text)]">
                  <Code2 className="h-4 w-4" />
                </span>
                <span className="truncate text-[13.5px] font-medium text-[var(--text)]">
                  Code Snippet
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                data-testid="plus-item-reminder"
                onClick={() => {
                  playTapTick();
                  setPlusOpen(false);
                  onSwitchMode?.('tasks');
                  if (!value.trim()) {
                    insertTextAndFocus('Remind me to ');
                  }
                }}
                className="island-interactive flex min-h-[42px] w-full items-center gap-3 rounded-[13px] px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--surface-2)] text-[var(--text)]">
                  <AlarmClock className="h-4 w-4" />
                </span>
                <span className="truncate text-[13.5px] font-medium text-[var(--text)]">
                  Create Reminder
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                data-testid="plus-item-summarize-link"
                onClick={() => {
                  playTapTick();
                  setPlusOpen(false);
                  insertTextAndFocus('Summarize this link: ');
                }}
                className="island-interactive flex min-h-[42px] w-full items-center gap-3 rounded-[13px] px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--surface-2)] text-[var(--text)]">
                  <Globe className="h-4 w-4" />
                </span>
                <span className="truncate text-[13.5px] font-medium text-[var(--text)]">
                  Summarize Link / Page
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                data-testid="plus-item-translate"
                onClick={() => {
                  playTapTick();
                  setPlusOpen(false);
                  insertTextAndFocus('Translate clearly to Hinglish / English: ');
                }}
                className="island-interactive flex min-h-[42px] w-full items-center gap-3 rounded-[13px] px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--surface-2)] text-[var(--text)]">
                  <Languages className="h-4 w-4" />
                </span>
                <span className="truncate text-[13.5px] font-medium text-[var(--text)]">
                  Translate
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                data-testid="plus-item-quick-image"
                onClick={() => {
                  playTapTick();
                  setPlusOpen(false);
                  onSwitchMode?.('image');
                  window.setTimeout(() => textareaRef.current?.focus(), 60);
                }}
                className="island-interactive flex min-h-[42px] w-full items-center gap-3 rounded-[13px] px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--primary-soft)] text-[var(--primary)]">
                  <Sparkles className="h-4 w-4" />
                </span>
                <span className="truncate text-[13.5px] font-medium text-[var(--text)]">
                  Quick Image Generate
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                data-testid="plus-item-2d-animation"
                onClick={() => {
                  playTapTick();
                  setPlusOpen(false);
                  if (mode !== 'chat') {
                    onSwitchMode?.('chat');
                  }
                  onChangeIntelligenceMode('max_ultra');
                  insertTextAndFocus('Create a 60-second cinematic 2D animation about: ');
                }}
                className="island-interactive flex min-h-[42px] w-full items-center gap-3 rounded-[13px] px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--primary-soft)] text-[var(--primary)]">
                  <Film className="h-4 w-4" />
                </span>
                <span className="truncate text-[13.5px] font-medium text-[var(--text)]">
                  2D Animation Director
                </span>
              </button>
            </div>
          )}

          {/* Compact floating 3-mode selector: Default / Fast / Max Ultra */}
          {modeMenuMounted && (
            <div
              role="listbox"
              aria-label="Quality mode"
              data-testid="composer-mode-menu"
              data-state={modeMenuOpen ? 'open' : 'closed'}
              className={`pointer-events-auto absolute bottom-[calc(100%+10px)] left-0 z-50 max-h-[220px] w-[240px] max-w-[calc(100vw-24px)] origin-bottom-left overflow-y-auto rounded-[18px] border border-[var(--border)] bg-[var(--glass-solid-3)] p-1.5 shadow-[var(--glass-shadow)] transition-[opacity,transform] duration-150 ease-out sm:left-11 ${
                modeMenuOpen
                  ? 'translate-y-0 scale-100 opacity-100'
                  : 'pointer-events-none translate-y-1.5 scale-[0.97] opacity-0'
              }`}
            >
              <div className="flex flex-col gap-0.5">
                {INTELLIGENCE_MODES.map((opt) => {
                  const selected = opt.id === intelligenceMode;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      data-testid={`composer-mode-option-${opt.id}`}
                      onClick={() => {
                        playTapTick();
                        onChangeIntelligenceMode(opt.id);
                        setModeMenuOpen(false);
                        modeBtnRef.current?.focus();
                      }}
                      className={`island-interactive flex h-[50px] w-full items-center gap-2.5 rounded-[12px] px-2.5 py-1.5 text-left transition-colors ${
                        selected
                          ? 'bg-[var(--primary-soft)] text-[var(--text)]'
                          : 'text-[var(--text)] hover:bg-[var(--surface-2)]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-semibold leading-[1.2] text-[var(--text)]">
                          {opt.label}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] leading-[1.25] text-[var(--muted)]">
                          {opt.description}
                        </div>
                      </div>
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center text-[var(--primary)]">
                        {selected && <Check className="h-3.5 w-3.5 stroke-[2.75]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Minimal bottom composer bar */}
          <div className="glass glass-2 pointer-events-auto relative min-h-[54px] rounded-[28px] px-2 py-1.5 transition-[border-color] duration-[180ms] focus-within:border-[var(--primary)]/50">
            {attachments.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-2 px-1 pt-0.5">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="glass-lite relative flex items-center gap-2 rounded-[12px] py-1.5 pl-2 pr-8 text-[12px] text-[var(--text)]"
                  >
                    {att.kind === 'image' && att.previewUrl ? (
                      <img
                        src={att.previewUrl}
                        alt={att.name}
                        className="h-7 w-7 rounded-[7px] object-cover"
                      />
                    ) : att.kind === 'video' ? (
                      <Film className="h-4 w-4 shrink-0 text-[var(--muted)]" />
                    ) : (
                      <FileText className="h-4 w-4 shrink-0 text-[var(--muted)]" />
                    )}
                    <span className="max-w-[140px] truncate font-medium">{att.name}</span>
                    <button
                      type="button"
                      onClick={() => onRemoveAttachment(att.id)}
                      aria-label={`Remove ${att.name}`}
                      className="island-interactive absolute right-1 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[var(--muted)] hover:text-[var(--text)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="relative flex flex-wrap items-center gap-1.5 sm:flex-nowrap sm:items-end">
              <button
                type="button"
                onClick={() => {
                  playTapTick();
                  setModeMenuOpen(false);
                  setPlusOpen((prev) => !prev);
                }}
                aria-expanded={plusOpen}
                aria-haspopup="menu"
                aria-label="Add attachment or tool"
                title="Add attachment or tool"
                data-testid="composer-plus-btn"
                className="island-interactive order-2 flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] sm:order-1"
              >
                <Plus
                  className={`h-[18px] w-[18px] transition-transform duration-[180ms] ${
                    plusOpen ? 'rotate-45' : ''
                  }`}
                />
              </button>

              {showModeSelector && (
                <button
                  ref={modeBtnRef}
                  type="button"
                  onClick={() => {
                    playTapTick();
                    setPlusOpen(false);
                    setModeMenuOpen((prev) => !prev);
                  }}
                  aria-expanded={modeMenuOpen}
                  aria-haspopup="listbox"
                  aria-label={`Quality mode: ${activeIntelligenceOption.label}`}
                  title={`${activeIntelligenceOption.label}: ${activeIntelligenceOption.description}`}
                  data-testid="composer-mode-btn"
                  data-intelligence-mode={intelligenceMode}
                  className={`island-interactive order-3 mr-auto flex h-[40px] shrink-0 items-center gap-1 rounded-full border px-3 text-[12.5px] font-semibold tracking-[0.01em] transition-colors sm:order-2 sm:mr-0 ${
                    intelligenceMode === 'max_ultra'
                      ? 'border-[var(--primary-border)] bg-[var(--primary-soft)] text-[var(--text)]'
                      : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]'
                  }`}
                >
                  <span>{activeIntelligenceOption.shortLabel}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-[var(--muted)] transition-transform duration-[180ms] ${
                      modeMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              )}

              <textarea
                ref={textareaRef}
                rows={1}
                value={value}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (!isStreaming && canSend) {
                      triggerSend();
                    }
                  }
                }}
                placeholder={
                  mode === 'image'
                    ? 'Describe the image you want…'
                    : mode === 'tasks'
                      ? 'Create a reminder or scheduled task…'
                      : t.composerPlaceholder
                }
                aria-label={t.composerPlaceholder}
                className={`order-1 min-h-[40px] max-h-[120px] w-full min-w-0 resize-none overflow-y-auto border-0 bg-transparent px-2 py-2 text-[15px] leading-[1.4] text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none sm:order-3 sm:w-auto sm:flex-1 sm:px-1.5 ${
                  !showModeSelector ? 'mr-auto' : ''
                }`}
              />

              {/* Voice Call button — transforms into live call control when active */}
              {voiceCallActive ? (
                <button
                  type="button"
                  onClick={() => {
                    playTapTick();
                    onCloseVoiceCall?.();
                  }}
                  aria-label="End active voice call"
                  title="End voice call"
                  data-testid="composer-voice-call-end-btn"
                  className="island-interactive order-4 flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full border border-white/25 bg-black text-white hover:bg-neutral-900"
                >
                  <PhoneOff className="h-[16px] w-[16px]" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    playTapTick();
                    onOpenVoiceCall();
                  }}
                  aria-label={t.voiceCallLabel}
                  title={t.voiceCallLabel}
                  data-testid="composer-voice-call-btn"
                  className="island-interactive order-4 flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full border border-white/15 bg-black text-white hover:bg-neutral-900"
                >
                  <AudioLines className="h-[17px] w-[17px]" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  playTapTick();
                  startSpeechDictation(false);
                }}
                aria-pressed={isListening}
                aria-label={isListening ? t.voiceInputStop : t.voiceInputStart}
                title={isListening ? t.voiceInputStop : t.voiceInputStart}
                className={`island-interactive order-5 flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full border border-[var(--border)] ${
                  isListening || isVoiceNoteActive
                    ? 'btn-mic-listening'
                    : 'bg-[var(--surface-2)] text-[var(--text)]'
                }`}
              >
                {isListening ? (
                  <MicOff className="h-[16px] w-[16px]" />
                ) : (
                  <Mic className="h-[16px] w-[16px]" />
                )}
              </button>

              {/* Intelligent Send Button: default / typing pulse / thinking-searching loader / speaking waveform / sent checkmark */}
              {isStreaming ? (
                <button
                  key="stop-btn"
                  type="button"
                  onClick={onStop}
                  aria-label={t.stop}
                  title={isSearching ? 'Searching… tap to stop' : 'Thinking… tap to stop'}
                  data-testid="composer-send-btn"
                  data-state={isSearching ? 'searching' : 'thinking'}
                  className="btn-send-primary btn-send-loading island-interactive relative order-6 flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full"
                >
                  <span aria-hidden="true" className="btn-send-spinner-ring" />
                  <Square className="h-3 w-3 fill-current" />
                </button>
              ) : isVoiceSpeaking ? (
                <button
                  key="speaking-btn"
                  type="button"
                  onClick={onOpenVoiceCall}
                  aria-label="Speaking in voice call"
                  title="Speaking"
                  data-testid="composer-send-btn"
                  data-state="speaking"
                  className="btn-send-primary btn-send-speaking island-interactive order-6 flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full"
                >
                  <span className="flex h-3.5 items-center gap-[2.5px]" aria-hidden="true">
                    <span className="voice-wave-bw voice-wave-bw-send-1" />
                    <span className="voice-wave-bw voice-wave-bw-send-2" />
                    <span className="voice-wave-bw voice-wave-bw-send-3" />
                  </span>
                </button>
              ) : justSent && !hasText ? (
                <button
                  key="sent-btn"
                  type="button"
                  disabled
                  aria-label="Sent"
                  data-testid="composer-send-btn"
                  data-state="sent"
                  className="btn-send-primary btn-send-sent order-6 flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full"
                >
                  <Check className="h-[18px] w-[18px] stroke-[2.6]" />
                </button>
              ) : (
                <button
                  key="send-btn"
                  type="button"
                  onClick={triggerSend}
                  disabled={!canSend}
                  aria-label={t.send}
                  title={t.send}
                  data-testid="composer-send-btn"
                  data-state={canSend ? 'typing' : 'idle'}
                  className={`btn-send-primary island-interactive order-6 flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full disabled:cursor-not-allowed ${
                    canSend ? 'btn-send-typing' : ''
                  }`}
                >
                  <ArrowUp className="h-[18px] w-[18px] stroke-[2.4]" />
                </button>
              )}
            </div>
          </div>
        </div>

        <p className="pointer-events-auto mt-1.5 text-center text-[12px] text-[var(--muted)]">
          {t.disclaimer}
        </p>
      </div>
    </div>
  );
};
