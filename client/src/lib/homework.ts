export type ChatMode = 'chat' | 'homework' | 'classwork' | 'image' | 'animate' | 'tasks';
export type HomeworkLevel = '5-8' | '9-10' | '11-12' | 'college';
export type HomeworkStyle = 'full' | 'hint';
export type HomeworkSubjectId =
  | 'math'
  | 'science'
  | 'english'
  | 'hindi'
  | 'nepali'
  | 'social'
  | 'computer'
  | 'other';

export const DEFAULT_HW_LEVEL: HomeworkLevel = '9-10';
export const DEFAULT_HW_STYLE: HomeworkStyle = 'full';

export const HOMEWORK_SUBJECTS: HomeworkSubjectId[] = [
  'math',
  'science',
  'english',
  'hindi',
  'nepali',
  'social',
  'computer',
  'other',
];

const HW_LEVEL_KEY = 'opex_hw_level';
const HW_STYLE_KEY = 'opex_hw_style';
const OFFTOPIC_TOKEN = '[[OFFTOPIC]]';

export function normalizeHomeworkLevel(raw: unknown): HomeworkLevel {
  if (raw === '5-8' || raw === '9-10' || raw === '11-12' || raw === 'college') {
    return raw;
  }
  return DEFAULT_HW_LEVEL;
}

export function normalizeHomeworkStyle(raw: unknown): HomeworkStyle {
  if (raw === 'full' || raw === 'hint') {
    return raw;
  }
  return DEFAULT_HW_STYLE;
}

export function normalizeHomeworkSubject(raw: unknown): HomeworkSubjectId | undefined {
  if (typeof raw === 'string' && HOMEWORK_SUBJECTS.includes(raw as HomeworkSubjectId)) {
    return raw as HomeworkSubjectId;
  }
  return undefined;
}

export function getStoredHwLevel(): HomeworkLevel {
  try {
    return normalizeHomeworkLevel(localStorage.getItem(HW_LEVEL_KEY));
  } catch {
    return DEFAULT_HW_LEVEL;
  }
}

export function setStoredHwLevel(level: HomeworkLevel): void {
  try {
    localStorage.setItem(HW_LEVEL_KEY, level);
  } catch {
    // ignore
  }
}

export function getStoredHwStyle(): HomeworkStyle {
  try {
    return normalizeHomeworkStyle(localStorage.getItem(HW_STYLE_KEY));
  } catch {
    return DEFAULT_HW_STYLE;
  }
}

export function setStoredHwStyle(style: HomeworkStyle): void {
  try {
    localStorage.setItem(HW_STYLE_KEY, style);
  } catch {
    // ignore
  }
}

export function clearStoredHomeworkPrefs(): void {
  try {
    localStorage.removeItem(HW_LEVEL_KEY);
    localStorage.removeItem(HW_STYLE_KEY);
  } catch {
    // ignore
  }
}

export interface HomeworkStreamState {
  ready: boolean;
  offTopic: boolean;
  displayText: string;
}

/**
 * Buffers the first 12 characters of a homework reply while streaming so
 * [[OFFTOPIC]] never flashes on screen. Once 12 chars arrive (or stream finishes),
 * strips [[OFFTOPIC]] and marks offTopic=true, or flushes immediately otherwise.
 */
export function processHomeworkStreamText(
  rawText: string,
  isComplete: boolean,
): HomeworkStreamState {
  const trimmedStart = rawText.replace(/^\s+/, '');
  if (!isComplete && trimmedStart.length < OFFTOPIC_TOKEN.length) {
    return {
      ready: false,
      offTopic: false,
      displayText: '',
    };
  }

  if (trimmedStart.startsWith(OFFTOPIC_TOKEN)) {
    return {
      ready: true,
      offTopic: true,
      displayText: trimmedStart.slice(OFFTOPIC_TOKEN.length).replace(/^\s+/, ''),
    };
  }

  return {
    ready: true,
    offTopic: false,
    displayText: rawText,
  };
}

export type HomeworkSegment =
  | { type: 'markdown'; text: string }
  | { type: 'answer'; text: string; closed: boolean };

/**
 * Splits assistant text containing :::answer ... ::: blocks into ordered segments.
 * Renders the Answer card even while streaming before the closing ::: arrives.
 */
export function splitAnswerBlocks(input: string): HomeworkSegment[] {
  if (!input.includes(':::answer')) {
    return input ? [{ type: 'markdown', text: input }] : [];
  }

  const segments: HomeworkSegment[] = [];
  const openRegex = /(?:^|\r?\n)[ \t]*(?:[-*+]|\d+[.)])?[ \t]*:::answer\b[^\n]*(?:\r?\n|$)/;
  let remaining = input;

  while (remaining.length > 0) {
    const match = openRegex.exec(remaining);
    if (!match) {
      if (remaining.trim().length > 0) {
        segments.push({ type: 'markdown', text: remaining });
      }
      break;
    }

    const beforeText = remaining.slice(0, match.index);
    if (beforeText.trim().length > 0) {
      segments.push({ type: 'markdown', text: beforeText });
    }

    const afterOpen = remaining.slice(match.index + match[0].length);
    const closeRegex = /(?:^|\r?\n)[ \t]*(?:[-*+]|\d+[.)])?[ \t]*:::[ \t]*(?:\r?\n|$)/;
    const closeMatch = closeRegex.exec(afterOpen);

    if (!closeMatch) {
      segments.push({
        type: 'answer',
        text: afterOpen.trim(),
        closed: false,
      });
      break;
    }

    const answerBody = afterOpen.slice(0, closeMatch.index).trim();
    segments.push({
      type: 'answer',
      text: answerBody,
      closed: true,
    });

    remaining = afterOpen.slice(closeMatch.index + closeMatch[0].length);
  }

  return segments;
}

export function containsMathExpression(text: string): boolean {
  return text.includes('$');
}
