import {
  DAILY_MESSAGES_PER_DEVICE,
  DAILY_MESSAGES_PER_IP,
  IMAGE_PROMPT_MAX_CHARS,
  IMAGES_PER_DEVICE_PER_DAY,
  IMAGES_PER_IP_PER_DAY,
  LIMIT_TIMEZONE,
  MAX_HISTORY_MESSAGES,
  MAX_INPUT_CHARS,
} from '../../config/limits.ts';

export type SupportedLang = 'en' | 'hi' | 'ne';

export interface ChatMessageInput {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatAttachmentInput {
  name: string;
  mimeType: string;
  data: string; // base64 payload (no data: prefix) or UTF-8 text for text files
  kind: 'image' | 'video' | 'document' | 'text';
}

export interface LimitCheckResult {
  allowed: boolean;
  reason?: 'device' | 'ip';
  used: number;
  limit: number;
  dayKey: string;
}

export function getKathmanduDayKey(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: LIMIT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function sanitizeMessages(
  rawMessages: unknown,
): { ok: true; messages: ChatMessageInput[] } | { ok: false; code: 'INVALID_MESSAGES' | 'INPUT_TOO_LONG' } {
  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    return { ok: false, code: 'INVALID_MESSAGES' };
  }

  const trimmed = rawMessages.slice(-MAX_HISTORY_MESSAGES);
  const parsed: ChatMessageInput[] = [];

  for (const item of trimmed) {
    if (!item || typeof item !== 'object') {
      return { ok: false, code: 'INVALID_MESSAGES' };
    }
    const record = item as { role?: unknown; content?: unknown };
    if (record.role !== 'user' && record.role !== 'assistant') {
      return { ok: false, code: 'INVALID_MESSAGES' };
    }
    if (typeof record.content !== 'string') {
      return { ok: false, code: 'INVALID_MESSAGES' };
    }
    const content = record.content.trim();
    if (!content) {
      return { ok: false, code: 'INVALID_MESSAGES' };
    }
    if (content.length > MAX_INPUT_CHARS) {
      return { ok: false, code: 'INPUT_TOO_LONG' };
    }
    parsed.push({ role: record.role, content });
  }

  const last = parsed[parsed.length - 1];
  if (!last || last.role !== 'user') {
    return { ok: false, code: 'INVALID_MESSAGES' };
  }

  return { ok: true, messages: parsed };
}

const MAX_ATTACHMENTS = 5;
const MAX_ATTACHMENT_CHARS = 12 * 1024 * 1024; // ~9MB binary encoded as base64

export function sanitizeAttachments(rawAttachments: unknown): ChatAttachmentInput[] {
  if (!Array.isArray(rawAttachments) || rawAttachments.length === 0) {
    return [];
  }

  const out: ChatAttachmentInput[] = [];
  for (const item of rawAttachments.slice(0, MAX_ATTACHMENTS)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as {
      name?: unknown;
      mimeType?: unknown;
      data?: unknown;
      kind?: unknown;
    };
    if (typeof rec.data !== 'string' || rec.data.length === 0 || rec.data.length > MAX_ATTACHMENT_CHARS) {
      continue;
    }
    const mimeType = typeof rec.mimeType === 'string' && rec.mimeType.trim()
      ? rec.mimeType.trim().slice(0, 100)
      : 'application/octet-stream';
    const name = typeof rec.name === 'string' && rec.name.trim()
      ? rec.name.trim().slice(0, 120)
      : 'attachment';

    let kind: ChatAttachmentInput['kind'] = 'document';
    if (rec.kind === 'image' || mimeType.startsWith('image/')) {
      kind = 'image';
    } else if (rec.kind === 'video' || mimeType.startsWith('video/')) {
      kind = 'video';
    } else if (rec.kind === 'text' || mimeType.startsWith('text/') || mimeType === 'application/json') {
      kind = 'text';
    }

    const cleanData = rec.data.includes(',') && rec.data.startsWith('data:')
      ? rec.data.slice(rec.data.indexOf(',') + 1)
      : rec.data;

    out.push({ name, mimeType, data: cleanData, kind });
  }

  return out;
}

export class DailyRateLimiter {
  private currentDayKey: string;
  private deviceCounts = new Map<string, number>();
  private ipCounts = new Map<string, number>();
  private readonly perDeviceLimit: number;
  private readonly perIpLimit: number;

  constructor(
    perDeviceLimit = DAILY_MESSAGES_PER_DEVICE,
    perIpLimit = DAILY_MESSAGES_PER_IP,
    now: Date = new Date(),
  ) {
    this.perDeviceLimit = perDeviceLimit;
    this.perIpLimit = perIpLimit;
    this.currentDayKey = getKathmanduDayKey(now);
  }

  private rollDayIfNeeded(now: Date = new Date()): string {
    const key = getKathmanduDayKey(now);
    if (key !== this.currentDayKey) {
      this.currentDayKey = key;
      this.deviceCounts.clear();
      this.ipCounts.clear();
    }
    return key;
  }

  getUsage(deviceId: string, now: Date = new Date()): { used: number; limit: number; dayKey: string } {
    const dayKey = this.rollDayIfNeeded(now);
    const used = this.deviceCounts.get(deviceId) ?? 0;
    return { used, limit: this.perDeviceLimit, dayKey };
  }

  checkOnly(deviceId: string, ip: string, now: Date = new Date()): LimitCheckResult {
    const dayKey = this.rollDayIfNeeded(now);
    const deviceUsed = this.deviceCounts.get(deviceId) ?? 0;
    const ipUsed = this.ipCounts.get(ip) ?? 0;

    if (deviceUsed >= this.perDeviceLimit) {
      return {
        allowed: false,
        reason: 'device',
        used: deviceUsed,
        limit: this.perDeviceLimit,
        dayKey,
      };
    }

    if (ipUsed >= this.perIpLimit) {
      return {
        allowed: false,
        reason: 'ip',
        used: ipUsed,
        limit: this.perIpLimit,
        dayKey,
      };
    }

    return {
      allowed: true,
      used: deviceUsed,
      limit: this.perDeviceLimit,
      dayKey,
    };
  }

  checkAndConsume(deviceId: string, ip: string, now: Date = new Date()): LimitCheckResult {
    const dayKey = this.rollDayIfNeeded(now);
    const deviceUsed = this.deviceCounts.get(deviceId) ?? 0;
    const ipUsed = this.ipCounts.get(ip) ?? 0;

    if (deviceUsed >= this.perDeviceLimit) {
      return {
        allowed: false,
        reason: 'device',
        used: deviceUsed,
        limit: this.perDeviceLimit,
        dayKey,
      };
    }

    if (ipUsed >= this.perIpLimit) {
      return {
        allowed: false,
        reason: 'ip',
        used: ipUsed,
        limit: this.perIpLimit,
        dayKey,
      };
    }

    this.deviceCounts.set(deviceId, deviceUsed + 1);
    this.ipCounts.set(ip, ipUsed + 1);

    return {
      allowed: true,
      used: deviceUsed + 1,
      limit: this.perDeviceLimit,
      dayKey,
    };
  }
}

export const rateLimiter = new DailyRateLimiter();
export const imageRateLimiter = new DailyRateLimiter(
  IMAGES_PER_DEVICE_PER_DAY,
  IMAGES_PER_IP_PER_DAY,
);

export function getFriendlyServerError(
  lang: SupportedLang,
  code:
    | 'RATE_LIMIT'
    | 'IMAGE_RATE_LIMIT'
    | 'IMAGE_PROMPT_TOO_LONG'
    | 'IMAGE_INVALID_REQUEST'
    | 'IMAGE_FAILED'
    | 'QUOTA'
    | 'INPUT_TOO_LONG'
    | 'INVALID_MESSAGES'
    | 'TIMEOUT'
    | 'SERVER_KEY_MISSING'
    | 'INVALID_API_KEY'
    | 'UPSTREAM_ERROR',
): string {
  const messages: Record<SupportedLang, Record<typeof code, string>> = {
    en: {
      RATE_LIMIT: "You've reached today's free message limit. Please come back tomorrow!",
      IMAGE_RATE_LIMIT: "You've reached today's free image limit (10 per day). Please come back tomorrow!",
      IMAGE_PROMPT_TOO_LONG: `Image prompt is too long. Please keep it under ${IMAGE_PROMPT_MAX_CHARS} characters.`,
      IMAGE_INVALID_REQUEST: 'Please describe the picture you want me to draw.',
      IMAGE_FAILED: 'Could not draw that picture right now. Please try again.',
      QUOTA: 'AUREX is temporarily busy right now. Please try again in a moment.',
      INPUT_TOO_LONG: `Message is too long. Please keep it under ${MAX_INPUT_CHARS} characters.`,
      INVALID_MESSAGES: 'Please enter a valid message before sending.',
      TIMEOUT: 'The response took too long and timed out. Please try again.',
      SERVER_KEY_MISSING: 'Server setup incomplete: add GEMINI_API_KEY in your hosting Environment Variables and redeploy.',
      INVALID_API_KEY: 'Your GEMINI_API_KEY was rejected by Google. Check the key in your hosting Environment Variables.',
      UPSTREAM_ERROR: 'Something went wrong while generating a reply. Please try again.',
    },
    hi: {
      RATE_LIMIT: 'आपने आज की मुफ़्त संदेश सीमा पूरी कर ली है। कृपया कल फिर आएं!',
      IMAGE_RATE_LIMIT: 'आपने आज की मुफ़्त इमेज सीमा (दिन में 10) पूरी कर ली है। कृपया कल फिर आएं!',
      IMAGE_PROMPT_TOO_LONG: `इमेज विवरण बहुत लंबा है। कृपया इसे ${IMAGE_PROMPT_MAX_CHARS} अक्षरों से कम रखें।`,
      IMAGE_INVALID_REQUEST: 'कृपया बताएं कि आप कौन-सी तस्वीर बनवाना चाहते हैं।',
      IMAGE_FAILED: 'अभी वह तस्वीर नहीं बन सकी। कृपया फिर प्रयास करें।',
      QUOTA: 'AUREX अभी थोड़ा व्यस्त है। कृपया एक पल बाद फिर प्रयास करें।',
      INPUT_TOO_LONG: `संदेश बहुत लंबा है। कृपया इसे ${MAX_INPUT_CHARS} अक्षरों से कम रखें।`,
      INVALID_MESSAGES: 'भेजने से पहले कृपया एक मान्य संदेश लिखें।',
      TIMEOUT: 'उत्तर आने में बहुत समय लग गया। कृपया फिर से प्रयास करें।',
      SERVER_KEY_MISSING: 'सर्वर सेटअप अधूरा है: अपनी होस्टिंग के Environment Variables में GEMINI_API_KEY जोड़कर दोबारा deploy करें।',
      INVALID_API_KEY: 'आपकी GEMINI_API_KEY Google ने अस्वीकार कर दी। कृपया होस्टिंग सेटिंग्स में सही key डालें।',
      UPSTREAM_ERROR: 'उत्तर बनाते समय कोई समस्या आई। कृपया पुनः प्रयास करें।',
    },
    ne: {
      RATE_LIMIT: 'तपाईंले आजको नि:शुल्क सन्देश सीमा पूरा गर्नुभएको छ। कृपया भोलि फेरि आउनुहोस्!',
      IMAGE_RATE_LIMIT: 'तपाईंले आजको नि:शुल्क तस्वीर सीमा (दिनको १०) पूरा गर्नुभएको छ। कृपया भोलि फेरि आउनुहोस्!',
      IMAGE_PROMPT_TOO_LONG: `तस्वीर विवरण धेरै लामो भयो। कृपया ${IMAGE_PROMPT_MAX_CHARS} अक्षरभित्र राख्नुहोस्।`,
      IMAGE_INVALID_REQUEST: 'कृपया के तस्वीर बनाउने हो लेख्नुहोस्।',
      IMAGE_FAILED: 'अहिले त्यो तस्वीर बनाउन सकिएन। कृपया फेरि प्रयास गर्नुहोस्।',
      QUOTA: 'AUREX अहिले एकछिन व्यस्त छ। कृपया एकछिन पछि फेरि प्रयास गर्नुहोस्।',
      INPUT_TOO_LONG: `सन्देश धेरै लामो भयो। कृपया ${MAX_INPUT_CHARS} अक्षरभित्र राख्नुहोस्।`,
      INVALID_MESSAGES: 'पठाउनु अघि कृपया मान्य सन्देश लेख्नुहोस्।',
      TIMEOUT: 'जवाफ आउन धेरै समय लाग्यो। कृपया फेरि प्रयास गर्नुहोस्।',
      SERVER_KEY_MISSING: 'सर्भर सेटअप अपूर्ण छ: होस्टिङको Environment Variables मा GEMINI_API_KEY थपेर फेरि deploy गर्नुहोस्।',
      INVALID_API_KEY: 'तपाईंको GEMINI_API_KEY Google ले अस्वीकार गर्‍यो। कृपया होस्टिङ सेटिङ्स जाँच गर्नुहोस्।',
      UPSTREAM_ERROR: 'जवाफ तयार गर्दा समस्या आयो। कृपया फेरि प्रयास गर्नुहोस्।',
    },
  };

  return messages[lang]?.[code] ?? messages.en[code];
}
