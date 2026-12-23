export const APP_NAME = 'AUREX';

export const DAILY_MESSAGES_PER_DEVICE = 50;
export const DAILY_MESSAGES_PER_IP = 150;
export const MAX_INPUT_CHARS = 4000;
export const MAX_HISTORY_MESSAGES = 20;
export const MAX_OUTPUT_TOKENS = 1024;
export const MODEL_NAME = 'gemini-3.5-flash-lite';
export const REQUEST_TIMEOUT_MS = 60_000;
export const LIMIT_TIMEZONE = 'Asia/Kathmandu';

export const HOMEWORK_MODEL_NAME = MODEL_NAME;
export const HOMEWORK_TEMPERATURE = 0.3;
export const HOMEWORK_MAX_OUTPUT_TOKENS = 1500;
export const HOMEWORK_THINKING = 'low';

// Stage 4: Image Mode (free-first cascade; swap to 'gemini-nano-banana-2.1' or 'gemini-3.1-flash-image' anytime)
export const IMAGE_MODEL_NAME = 'gemini-3.1-flash-lite-image';
export const IMAGE_PROVIDER_ORDER = ['gemini', 'svg'] as const;
export const IMAGES_PER_DEVICE_PER_DAY = 10;
export const IMAGES_PER_IP_PER_DAY = 40;
export const IMAGE_PROMPT_MAX_CHARS = 500;
export const IMAGE_TIMEOUT_MS = 60_000;
export const PROVIDER_COOLDOWN_MINUTES = 30;

