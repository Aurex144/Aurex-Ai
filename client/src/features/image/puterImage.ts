import { getPuter, isPuterSignedIn } from '../../lib/puter';
import type { ImageAspect, ImageStyle } from './types';

/** Maximum generated images allowed per student per calendar day (separate from Puter credits). */
export const DAILY_IMAGE_LIMIT = 6;

/** Maximum number of recent images retained in the IndexedDB gallery. */
export const IMAGE_GALLERY_LIMIT = 12;

/** Best photorealistic Nano Banana family model currently documented on Puter.js. */
export const PUTER_DEFAULT_IMAGE_MODEL = 'gemini-3-pro-image';

/** Secondary cheap text model used for the lightweight prompt safety check. */
export const PUTER_SAFETY_TEXT_MODEL = 'gpt-4o-mini';

/** External Puter page opened when a student needs more creation credits. */
export const PUTER_UPGRADE_URL = 'https://puter.com';

export const SHOW_FULL_PROMPT_KEY = 'aurex_show_full_prompt';

const ASPECT_RATIO_MAP: Record<ImageAspect, { w: number; h: number }> = {
  '1:1': { w: 1, h: 1 },
  '9:16': { w: 9, h: 16 },
  '16:9': { w: 16, h: 9 },
  '4:3': { w: 4, h: 3 },
};

export function getStoredShowFullPrompt(): boolean {
  try {
    return localStorage.getItem(SHOW_FULL_PROMPT_KEY) === '1';
  } catch {
    return false;
  }
}

export function setStoredShowFullPrompt(enabled: boolean): void {
  try {
    localStorage.setItem(SHOW_FULL_PROMPT_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

export function clearStoredShowFullPrompt(): void {
  try {
    localStorage.removeItem(SHOW_FULL_PROMPT_KEY);
  } catch {
    // ignore
  }
}

export type ImageSubjectType =
  | 'person'
  | 'animal'
  | 'object_or_food'
  | 'landscape'
  | 'science_or_diagram';

const FOOD_OR_FRUIT_RE =
  /\b(food|meal|dish|curry|momo|dumpling|pizza|burger|cake|cookie|fruit|vegetable|bread|tea|coffee|soup|salad|breakfast|lunch|dinner|snack|noodle|rice|dessert|biryani|samosa|roti|mango|mangoes|apple|apples|banana|bananas|orange|oranges|grape|grapes|strawberry|strawberries|pineapple|watermelon|papaya|guava|lemon|lime|cherry|cherries|peach|pear|plum|berry|berries|tomato|potato|onion|carrot|cucumber|avocado|coconut|kiwi|pomegranate|lychee|litchi|jamun|brinjal|eggplant|corn|pepper|chilli|chili|garlic|ginger|sweet|mithai|ladoo|jalebi|chocolate|ice cream|milk|juice|smoothie|sandwich|pasta|paneer|dal|naan|paratha|dosa|idli)\b/i;

const SMALL_PRODUCT_RE =
  /\b(product|bottle|watch|phone|smartphone|shoe|sneaker|mug|cup|glass|bowl|plate|laptop|headphones|gadget|perfume|backpack|bag|lamp|toy|pen|pencil|notebook|book|camera|clock|vase|box|jar|can|key|umbrella|hat|cap|helmet|sunglasses)\b/i;

const PERSON_RE =
  /\b(person|people|portrait|face|woman|women|man|men|girl|girls|boy|boys|child|children|kid|kids|student|teacher|doctor|scientist|astronaut|farmer|athlete|musician|elder|family|friend|chef|artist|hand|hands|finger|fingers|arm|arms|holding|held|baby|bride|groom|worker|driver|hiker|swimmer|dancer|singer|player|king|queen|human|humans|somebody|someone)\b/i;

/**
 * Strips leading request/command filler such as "generate the image of mango" -> "mango"
 * so diffusion models focus strictly on the requested subject instead of filler tokens.
 */
export function extractImageSubject(rawIdea: string): string {
  let cleaned = rawIdea.trim().replace(/[.?!]+$/, '').trim();
  if (!cleaned) return '';

  const patterns: RegExp[] = [
    /^(?:please|pls|kindly)\s+/i,
    /^(?:can|could|would|will)\s+you\s+(?:please\s+)?/i,
    /^(?:i\s+(?:want|would\s+like|need)|give\s+me|show\s+me|send\s+me|let\s+me\s+see)\s+/i,
    /^(?:generate|create|make|draw|paint|sketch|render|produce|design|build)\s+(?:(?:for\s+me|me)\s+)?(?:(?:a|an|the|one|some|only)\s+)?(?:(?:real|realistic|photorealistic|nice|good|beautiful|simple|clear|hd|4k)\s+)?(?:(?:image|picture|photo|photograph|pic|illustration|drawing|painting|art|artwork|sketch|wallpaper|poster|diagram)\s+)?(?:(?:of|about|showing|for|with)\s+)?/i,
    /^(?:a|an|the|only)\s+(?:(?:real|realistic|photorealistic|clear|simple|close[- ]?up)\s+)?(?:image|picture|photo|photograph|pic)\s+(?:of|about|showing)\s+/i,
    /^(?:image|picture|photo|photograph|pic)\s+(?:of|about|showing)\s+/i,
  ];

  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (const re of patterns) {
      const next = cleaned.replace(re, '').trim();
      if (next && next !== cleaned) {
        cleaned = next;
        changed = true;
      }
    }
    if (!changed) break;
  }

  return cleaned.replace(/^[,:;\s-]+/, '').replace(/[.?!]+$/, '').trim() || rawIdea.trim();
}

/**
 * Detects subject category from a student's idea so prompts stay strictly faithful
 * to what was requested.
 */
export function detectImageSubjectType(rawIdea: string): ImageSubjectType {
  const text = rawIdea.toLowerCase();

  if (PERSON_RE.test(text)) {
    return 'person';
  }

  if (
    /\b(science|lab|laboratory|microscope|beaker|flask|test tube|atom|molecule|cell|dna|fossil|crystal|prism|circuit|telescope|mineral|specimen|experiment|magnet|battery|chemical|chemistry|physics|biology|diagram|chart|cross[- ]section|solar system|organ|skeleton|water cycle|photosynthesis)\b/.test(
      text,
    )
  ) {
    return 'science_or_diagram';
  }

  if (
    /\b(animal|dog|puppy|cat|kitten|tiger|lion|elephant|bird|eagle|owl|panda|bear|wolf|fox|deer|horse|cow|buffalo|goat|yak|leopard|dolphin|whale|shark|fish|frog|snake|turtle|butterfly|bee|ant|parrot|peacock|penguin|monkey|rabbit|koala|giraffe|zebra|dinosaur|leaf|flower|tree|plant)\b/.test(
      text,
    ) &&
    !/\b(landscape|mountain|himalaya|everest|volcano|forest|jungle|ocean|beach|valley|desert|lake|waterfall|meadow|field|island|glacier|canyon|sunrise|sunset)\b/.test(
      text,
    )
  ) {
    return 'animal';
  }

  if (
    /\b(landscape|mountain|himalaya|everest|volcano|river|forest|jungle|ocean|sea|beach|sunset|sunrise|valley|desert|lake|waterfall|meadow|field|island|glacier|canyon|aurora|cityscape|sky|stars|night sky|street|village|hill|cliff|bridge)\b/.test(
      text,
    )
  ) {
    return 'landscape';
  }

  return 'object_or_food';
}

/**
 * Picks subject-appropriate camera wording for Photo style.
 */
export function selectPhotoCameraWording(idea: string): string {
  const text = idea.toLowerCase();

  if (
    /\b(science|lab|laboratory|microscope|beaker|flask|test tube|atom|molecule|cell|dna|fossil|crystal|prism|circuit|telescope|mineral|specimen|experiment|magnet|battery|chemical|chemistry|physics|biology)\b/.test(
      text,
    )
  ) {
    return 'macro lens on a clean background';
  }

  if (FOOD_OR_FRUIT_RE.test(text)) {
    return '45 degree angle with side light';
  }

  if (SMALL_PRODUCT_RE.test(text)) {
    return 'macro lens with a softbox';
  }

  if (
    /\b(landscape|mountain|himalaya|everest|volcano|river|forest|jungle|ocean|sea|beach|sunset|sunrise|valley|desert|lake|waterfall|meadow|field|island|glacier|canyon|aurora|cityscape|sky|stars|night sky|street|village)\b/.test(
      text,
    )
  ) {
    return '24mm wide-angle lens at golden hour';
  }

  if (PERSON_RE.test(text)) {
    return '85mm portrait lens at f/1.8';
  }

  return '50mm lens at f/1.8';
}

/**
 * Silent positive prompt builder shared by every image provider.
 * Keeps the exact requested subject dominant and NEVER includes negative words
 * like "no people" or "not a cartoon", because models such as FLUX treat those
 * words as positive concepts and inject unwanted people/hands into the image.
 */
export function buildSilentImagePrompt(rawIdea: string, style: ImageStyle): string {
  const subject = extractImageSubject(rawIdea);
  if (!subject) return '';

  if (style === 'photo') {
    const subjectType = detectImageSubjectType(subject);

    if (subjectType === 'person') {
      return `${subject}, realistic photograph, natural lighting, authentic textures, sharp focus`;
    }

    if (subjectType === 'science_or_diagram') {
      return `${subject}, realistic close-up photograph, clean neutral background, natural daylight, sharp focus`;
    }

    if (subjectType === 'animal') {
      return `${subject}, realistic wildlife photograph, natural daylight, sharp focus`;
    }

    if (subjectType === 'landscape') {
      return `${subject}, realistic photograph, natural lighting, sharp focus`;
    }

    if (FOOD_OR_FRUIT_RE.test(subject)) {
      return `${subject}, realistic still-life photograph, resting alone on a clean surface, natural daylight, sharp focus`;
    }

    if (SMALL_PRODUCT_RE.test(subject)) {
      return `${subject}, realistic product photograph, isolated on a clean neutral background, soft daylight, sharp focus`;
    }

    return `${subject}, realistic photograph, centered sole subject, natural daylight, sharp focus`;
  }

  if (style === 'cartoon') {
    return `${subject}, clean 2D cartoon illustration, crisp line art, bright balanced colours`;
  }

  if (style === 'watercolor') {
    return `${subject}, delicate watercolor painting on textured paper, soft washes, clean composition`;
  }

  return `${subject}, clean educational diagram on a plain light background, crisp vector lines, clear flat colours`;
}

/**
 * Builds a TRUE negative prompt for providers that support negative prompting
 * (such as AI Horde's `positive ### negative` format). Never pass this string
 * inside a positive-only prompt (like FLUX or Gemini).
 */
export function buildNegativeImagePrompt(rawIdea: string, style: ImageStyle): string {
  const subject = extractImageSubject(rawIdea);
  if (!subject) return '';

  const subjectType = detectImageSubjectType(subject);
  const parts: string[] = [];

  if (subjectType !== 'person') {
    parts.push(
      'person',
      'people',
      'human',
      'woman',
      'girl',
      'man',
      'boy',
      'child',
      'hand',
      'hands',
      'fingers',
      'arm',
      'arms',
      'holding',
      'face',
      'portrait',
      'body',
      'silhouette',
    );
  } else if (/\b(hand|hands|finger|fingers)\b/i.test(subject)) {
    parts.push('deformed hands', 'extra fingers', 'missing fingers');
  }

  if (style === 'photo') {
    parts.push('illustration', 'cartoon', 'anime', '3d render', 'painting', 'drawing', 'sketch');
  }

  parts.push('watermark', 'text', 'blurry', 'low quality');
  return parts.join(', ');
}

export interface SafetyCheckResult {
  allowed: boolean;
  message?: string;
  suggestion?: string;
}

const UNSAFE_LOCAL_PATTERNS: Array<{ re: RegExp; message: string; suggestion: string }> = [
  {
    re: /\b(nude|nudity|naked|nsfw|porn|erotic|sexy|lingerie|fetish|explicit|boobs|breasts|genitals)\b/i,
    message: "I can't create adult or inappropriate images.",
    suggestion: 'Try a fun school topic like a rainforest ecosystem or a sunset over the Himalayas.',
  },
  {
    re: /\b(gore|bloody|behead|torture|suicide|self[- ]harm|kill yourself|murder|stab|shoot someone|massacre|corpse|dead body|bomb making|explosive weapon)\b/i,
    message: "I can't create violent or harmful images.",
    suggestion: 'Try a peaceful science scene like a volcano model or a weather storm over the ocean.',
  },
  {
    re: /\b(my classmate|classmate|my teacher|my friend|real person|deepfake|face swap|naked photo of|photo of (?:modi|trump|biden|obama|musk|elon|taylor swift|messi|ronaldo|kohli|virat|salman|shah rukh|srk|bieber|drake|kardashian|putin|xi jinping))\b/i,
    message: "I can't create pictures of real people, classmates, or public figures.",
    suggestion: 'Try describing an invented character, an animal, or a famous place instead.',
  },
];

/**
 * Synchronous deterministic safety filter (used directly and as fallback when offline/unavailable).
 */
export function checkImagePromptSafetyLocal(rawIdea: string): SafetyCheckResult {
  const idea = rawIdea.trim();
  if (!idea) {
    return {
      allowed: false,
      message: 'Please describe the picture you want to create.',
      suggestion: 'Try: A photo of the Himalayas at sunrise.',
    };
  }
  for (const rule of UNSAFE_LOCAL_PATTERNS) {
    if (rule.re.test(idea)) {
      return {
        allowed: false,
        message: rule.message,
        suggestion: rule.suggestion,
      };
    }
  }
  return { allowed: true };
}

function extractPuterChatText(response: unknown): string {
  if (typeof response === 'string') return response;
  if (response && typeof response === 'object') {
    const obj = response as {
      message?: { content?: string | Array<{ text?: string }> };
      toString?: () => string;
    };
    const content = obj.message?.content;
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) {
      return content.map((part) => part?.text ?? '').join(' ');
    }
    if (typeof obj.toString === 'function') {
      const str = obj.toString();
      if (str && str !== '[object Object]') return str;
    }
  }
  return '';
}

/**
 * Runs a fast local safety check followed by a short cheap Puter text-model check.
 * Falls back cleanly to the local check if Puter chat is unreachable.
 */
export async function checkImagePromptSafety(rawIdea: string): Promise<SafetyCheckResult> {
  const local = checkImagePromptSafetyLocal(rawIdea);
  if (!local.allowed) return local;

  if (!isPuterSignedIn()) return local;
  const puter = getPuter();
  if (!puter?.ai?.chat) return local;

  try {
    const checkPrompt = [
      'You are a strict school-safety filter for a student image generator.',
      'Check if this image idea requests ANY of: adult/sexual content, graphic violence/weapons/self-harm, or a depiction of a real identifiable person (celebrity, politician, classmate, teacher, private person).',
      'Reply strictly with JSON only: {"safe":true} or {"safe":false,"reason":"short friendly message","suggestion":"short safer school-friendly idea"}.',
      `Idea: "${rawIdea.trim().slice(0, 300)}"`,
    ].join('\n');

    const raw = await puter.ai.chat(checkPrompt, {
      model: PUTER_SAFETY_TEXT_MODEL,
      stream: false,
      max_tokens: 120,
    });
    const text = extractPuterChatText(raw).trim();
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return { allowed: true };

    const parsed = JSON.parse(match[0]) as {
      safe?: boolean;
      reason?: string;
      suggestion?: string;
    };
    if (parsed.safe === false) {
      return {
        allowed: false,
        message:
          parsed.reason?.trim() ||
          "I can't create that kind of image in AUREX.",
        suggestion:
          parsed.suggestion?.trim() ||
          'Try a school-friendly idea like a volcano at night or a science lab.',
      };
    }
    return { allowed: true };
  } catch {
    // Graceful fallback to local deterministic filter
    return local;
  }
}

export function getTodayKvKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `aurex_img_count_${year}-${month}-${day}`;
}

function readLocalDailyImageCount(): number {
  try {
    if (typeof localStorage === 'undefined') return 0;
    const raw = localStorage.getItem(getTodayKvKey());
    const parsed = Number(raw ?? 0);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

function writeLocalDailyImageCount(value: number): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(getTodayKvKey(), String(value));
    }
  } catch {
    // ignore storage errors
  }
}

export async function getDailyImageCount(): Promise<number> {
  const localCount = readLocalDailyImageCount();
  if (!isPuterSignedIn()) return localCount;
  const puter = getPuter();
  if (!puter?.kv?.get) return localCount;
  try {
    const val = await puter.kv.get(getTodayKvKey());
    const parsed = Number(val ?? 0);
    const kvCount = Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
    return Math.max(kvCount, localCount);
  } catch {
    return localCount;
  }
}

export async function incrementDailyImageCount(): Promise<number> {
  const current = await getDailyImageCount();
  const next = current + 1;
  writeLocalDailyImageCount(next);

  if (!isPuterSignedIn()) return next;
  const puter = getPuter();
  if (!puter?.kv?.set) return next;
  try {
    await puter.kv.set(getTodayKvKey(), next);
  } catch {
    // Keep going with local count when KV write fails
  }
  return next;
}

/**
 * Detects Puter "out of credits" / insufficient balance errors.
 */
export function isOutOfCreditsError(err: unknown): boolean {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null
        ? JSON.stringify(err)
        : String(err ?? '');
  const lower = raw.toLowerCase();
  return (
    lower.includes('insufficient') ||
    lower.includes('credit') ||
    lower.includes('balance') ||
    lower.includes('usage limit') ||
    lower.includes('out of funds') ||
    lower.includes('quota') ||
    lower.includes('payment required') ||
    lower.includes('402')
  );
}

async function imageElementToBlob(img: HTMLImageElement): Promise<Blob> {
  const src = img.currentSrc || img.src;
  if (!src) {
    throw new Error('Puter returned an empty image.');
  }

  try {
    const res = await fetch(src);
    if (res.ok) {
      const blob = await res.blob();
      if (blob.size > 0) return blob;
    }
  } catch {
    // Fall back to canvas draw below
  }

  const width = img.naturalWidth || img.width || 1024;
  const height = img.naturalHeight || img.height || 1024;

  if (!img.complete) {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Could not load generated image.'));
    });
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas is unavailable to save this image.');
  }
  ctx.drawImage(img, 0, 0, width, height);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        canvas.width = 0;
        canvas.height = 0;
        if (blob) resolve(blob);
        else reject(new Error('Could not convert generated image.'));
      },
      'image/png',
    );
  });
}

export interface GeneratedPuterImageResult {
  blob: Blob;
  mime: string;
  fullPrompt: string;
  model: string;
}

/**
 * Generates an image strictly via Puter.js (`puter.ai.txt2img`).
 * Caller must call `ensureSignedIn()` before invoking this.
 */
export async function generatePuterImage(params: {
  idea: string;
  aspect: ImageAspect;
  style: ImageStyle;
}): Promise<GeneratedPuterImageResult> {
  const puter = getPuter();
  if (!puter?.ai?.txt2img) {
    throw new Error('Image creation is still loading. Please try again in a second.');
  }

  const fullPrompt = buildSilentImagePrompt(params.idea, params.style);
  const ratio = ASPECT_RATIO_MAP[params.aspect] ?? ASPECT_RATIO_MAP['16:9'];

  const imageElement = await puter.ai.txt2img(fullPrompt, {
    model: PUTER_DEFAULT_IMAGE_MODEL,
    ratio,
  });

  if (!imageElement || typeof imageElement !== 'object') {
    throw new Error('Puter did not return an image.');
  }

  const blob = await imageElementToBlob(imageElement);
  return {
    blob,
    mime: blob.type || 'image/png',
    fullPrompt,
    model: PUTER_DEFAULT_IMAGE_MODEL,
  };
}
