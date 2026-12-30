import type { ChatMode } from './homework';

export type SilentDetectedMode = 'chat' | 'classwork' | 'animate' | 'tasks';

const ANIMATE_INTENT_RE: RegExp[] = [
  /\b2d\s+animat(?:ion|e|ed|ing)\b/i,
  /\bmotion\s+graph(?:ic|ics)\b/i,
  /\b(?:create|make|build|design|direct|generate|show|draw)\b.{0,40}\banimat(?:ion|e|ed\s+(?:video|scene|story|explainer|clip))\b/i,
  /\banimat(?:e|ion)\s+(?:video|scene|explainer|story|reel|short|clip|film|lesson)\b/i,
  /\banimat(?:e|ion)\b.{0,40}\b(?:about|on|of|showing|explaining|banao|bana\s*do|bna\s*do)\b/i,
  /\b(?:banao|bana\s*do|bna\s*do|tayyar\s*karo)\b.{0,40}\banimat(?:ion|e)\b/i,
];

const ANIMATE_EXCLUDE_RE: RegExp[] = [
  /\b(?:what|who|define|meaning)\s+is\s+(?:an?\s+)?animation\b/i,
  /\bcss\s+animation\b/i,
  /\bkeyframe(?:s)?\s+(?:bug|error|css)\b/i,
];

const TASK_INTENT_RE: RegExp[] = [
  /\bremind\s+me\b/i,
  /\bset\s+(?:a\s+)?reminder\b/i,
  /\bcreate\s+(?:a\s+)?(?:task|reminder|to-?do)\b/i,
  /\badd\s+(?:a\s+)?(?:task|reminder|to-?do)\b/i,
  /\bmy\s+(?:tasks?|to-?do\s+list|reminders?)\b/i,
  /\b(?:every\s+(?:day|morning|evening|night|monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b.{0,40}\b(?:remind|make|send|run|check|revise|study)\b/i,
  /\b(?:yaad\s+dila|reminder\s+laga|task\s+(?:add|banao|bana\s*do)|to-?do\s+(?:add|banao|list))\b/i,
];

const TASK_EXCLUDE_RE: RegExp[] = [
  /\b(?:what\s+is|define|explain)\s+(?:a\s+)?(?:task|reminder|to-?do)\b/i,
];

const CLASSWORK_INTENT_RE: RegExp[] = [
  /\b(?:homework|classwork|assignment|school\s+project|worksheet|textbook|syllabus|curriculum|exam\s+prep|board\s+exam|revision\s+notes|chapter\s+\d+|study\s+notes|quiz\s+me|practice\s+questions|mcq|numerical\s+problem|formula\s+for)\b/i,
  /\b(?:class|grade|std)\s*(?:[1-9]|1[0-2])(?:th|st|nd|rd)?\b/i,
  /\b(?:solve|derive|factori[sz]e|differentiate|integrate|prove\s+that|calculate)\b/i,
  /\b(?:theorem|quadratic\s+equation|linear\s+equation|trigonometry|algebra|calculus|geometry|polynomial|probability|matrix|physics|chemistry|biology|economics|vyakaran)\b/i,
  /\b(?:photosynthesis|mitosis|meiosis|respiration|cell\s+division|ecosystem|dna|rna|genetics|newton'?s\s+law|thermodynamics|kinematics|ohms?\s+law|periodic\s+table|chemical\s+equation|molarity|stoichiometry|acid\s+and\s+base)\b/i,
  /\b(?:essay\s+on|paragraph\s+on|grammar\s+rule|tense\s+rules|active\s+and\s+passive\s+voice|direct\s+and\s+indirect\s+speech|moral\s+of\s+the\s+story|summary\s+of\s+chapter)\b/i,
  /\b(?:padhai|classwork|homework|ganit|vigyan|samjhao|question\s+answer|prashn|uttar)\b/i,
  /\b\d+\s*[xX*×]\s*[+\-=]|=\s*\d+|[a-zA-Z]\^2\s*[+\-]/,
];

/**
 * Silently classifies user intent when sending a message from normal Chat mode.
 * Returns the target mode without emitting any UI toast or notification.
 * Only switches automatically when the user is in 'chat' mode so explicit user
 * selections (image, animate, tasks, classwork, homework) are always respected.
 */
export function detectSilentMode(
  rawText: string,
  currentMode: ChatMode,
): SilentDetectedMode {
  if (currentMode !== 'chat') {
    if (
      currentMode === 'classwork' ||
      currentMode === 'animate' ||
      currentMode === 'tasks'
    ) {
      return currentMode;
    }
    return 'chat';
  }

  const text = rawText.trim();
  if (text.length < 4) return 'chat';

  if (
    !ANIMATE_EXCLUDE_RE.some((re) => re.test(text)) &&
    ANIMATE_INTENT_RE.some((re) => re.test(text))
  ) {
    return 'animate';
  }

  if (
    !TASK_EXCLUDE_RE.some((re) => re.test(text)) &&
    TASK_INTENT_RE.some((re) => re.test(text))
  ) {
    return 'tasks';
  }

  if (CLASSWORK_INTENT_RE.some((re) => re.test(text))) {
    return 'classwork';
  }

  return 'chat';
}
