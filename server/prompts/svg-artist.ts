import type { ImageAspect, ImageStyle } from './image-prompt.ts';

export const ASPECT_VIEWBOX_MAP: Record<ImageAspect, string> = {
  '16:9': '0 0 1280 720',
  '1:1': '0 0 1024 1024',
  '9:16': '0 0 720 1280',
};

const STYLE_LINES: Record<ImageStyle, string> = {
  cartoon:
    'Style: 2D cartoon — expressive clean outlines, charming proportions, warm highlights, and playful visual storytelling.',
  flat:
    'Style: Flat geometric — crisp clean edges, layered color planes without heavy outlines, balanced modern composition.',
  doodle:
    'Style: Hand-drawn ink doodle — lively organic linework, charming sketch accents, selective warm watercolor-like fills.',
  minimal:
    'Style: Minimalist editorial — restrained harmonious palette, pure iconic silhouettes, generous breathing space.',
};

export function buildSvgArtistSystemPrompt(aspect: ImageAspect, style: ImageStyle): string {
  const viewBox = ASPECT_VIEWBOX_MAP[aspect] ?? ASPECT_VIEWBOX_MAP['16:9'];
  return [
    `You are a vector illustrator. Output only the raw <svg> element (no prose, no markdown fences).`,
    `ViewBox "0 0 1280 720" for 16:9, "0 0 1024 1024" for 1:1, "0 0 720 1280" for 9:16. For this request use viewBox="${viewBox}".`,
    `Rich layered flat 2D illustration: sky or backdrop, mid-ground, main subject, small foreground details.`,
    `Warm cohesive palette, soft gradients (<defs><linearGradient>), rounded shapes, clean paths, crisp shading, under 25KB.`,
    STYLE_LINES[style] ?? STYLE_LINES.cartoon,
    'Use only standard SVG shape primitives and gradients (<svg>, <g>, <defs>, <linearGradient>, <radialGradient>, <stop>, <path>, <rect>, <circle>, <ellipse>, <line>, <polyline>, <polygon>, <clipPath>, <mask>, <use href="#...">, <title>). Never include <script>, <foreignObject>, <image>, event handlers, or external URLs.',
  ].join(' ');
}
