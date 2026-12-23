export type ImageAspect = '1:1' | '9:16' | '16:9' | '4:3';
export type ImageStyle = 'photo' | 'cartoon' | 'watercolor' | 'diagram';
export type ImageProvider = 'puter' | 'fallback' | 'gemini' | 'svg';

export const DEFAULT_IMG_ASPECT: ImageAspect = '16:9';
export const DEFAULT_IMG_STYLE: ImageStyle = 'photo';

export const IMAGE_ASPECTS: readonly ImageAspect[] = ['1:1', '9:16', '16:9', '4:3'] as const;
export const IMAGE_STYLES: readonly ImageStyle[] = ['photo', 'cartoon', 'watercolor', 'diagram'] as const;

export const IMAGE_ASPECT_DIMENSIONS: Record<ImageAspect, { width: number; height: number; cssRatio: string }> = {
  '1:1': { width: 1024, height: 1024, cssRatio: '1 / 1' },
  '9:16': { width: 720, height: 1280, cssRatio: '9 / 16' },
  '16:9': { width: 1280, height: 720, cssRatio: '16 / 9' },
  '4:3': { width: 1152, height: 864, cssRatio: '4 / 3' },
};

const IMG_ASPECT_KEY = 'opex_img_aspect';
const IMG_STYLE_KEY = 'opex_img_style';
const VIDEO_START_IMAGE_KEY = 'aurex_video_start_image_id';

export function normalizeImgAspect(raw: unknown): ImageAspect {
  if (raw === '1:1' || raw === '9:16' || raw === '16:9' || raw === '4:3') return raw;
  return DEFAULT_IMG_ASPECT;
}

export function normalizeImgStyle(raw: unknown): ImageStyle {
  if (raw === 'photo' || raw === 'cartoon' || raw === 'watercolor' || raw === 'diagram') return raw;
  return DEFAULT_IMG_STYLE;
}

export function getStoredImgAspect(): ImageAspect {
  try {
    return normalizeImgAspect(localStorage.getItem(IMG_ASPECT_KEY));
  } catch {
    return DEFAULT_IMG_ASPECT;
  }
}

export function setStoredImgAspect(aspect: ImageAspect): void {
  try {
    localStorage.setItem(IMG_ASPECT_KEY, aspect);
  } catch {
    // ignore
  }
}

export function getStoredImgStyle(): ImageStyle {
  try {
    return normalizeImgStyle(localStorage.getItem(IMG_STYLE_KEY));
  } catch {
    return DEFAULT_IMG_STYLE;
  }
}

export function setStoredImgStyle(style: ImageStyle): void {
  try {
    localStorage.setItem(IMG_STYLE_KEY, style);
  } catch {
    // ignore
  }
}

export function getStoredVideoStartImageId(): string | null {
  try {
    return localStorage.getItem(VIDEO_START_IMAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredVideoStartImageId(imageId: string | null): void {
  try {
    if (imageId) {
      localStorage.setItem(VIDEO_START_IMAGE_KEY, imageId);
    } else {
      localStorage.removeItem(VIDEO_START_IMAGE_KEY);
    }
  } catch {
    // ignore
  }
}

export function clearStoredImagePrefs(): void {
  try {
    localStorage.removeItem(IMG_ASPECT_KEY);
    localStorage.removeItem(IMG_STYLE_KEY);
    localStorage.removeItem(VIDEO_START_IMAGE_KEY);
  } catch {
    // ignore
  }
}
