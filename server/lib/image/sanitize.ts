import { ASPECT_VIEWBOX_MAP } from '../../prompts/svg-artist.ts';
import type { ImageAspect } from '../../prompts/image-prompt.ts';

export const SVG_MAX_BYTES = 60 * 1024; // 60KB

export const ALLOWED_SVG_ELEMENTS = new Set([
  'svg',
  'g',
  'defs',
  'lineargradient',
  'radialgradient',
  'stop',
  'path',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'clippath',
  'mask',
  'use',
  'title',
]);

const STRIP_WHOLE_SUBTREE_TAGS = new Set(['script', 'foreignobject', 'image', 'style', 'iframe', 'object', 'embed']);

const CANONICAL_TAG_CASE: Record<string, string> = {
  svg: 'svg',
  g: 'g',
  defs: 'defs',
  lineargradient: 'linearGradient',
  radialgradient: 'radialGradient',
  stop: 'stop',
  path: 'path',
  rect: 'rect',
  circle: 'circle',
  ellipse: 'ellipse',
  line: 'line',
  polyline: 'polyline',
  polygon: 'polygon',
  clippath: 'clipPath',
  mask: 'mask',
  use: 'use',
  title: 'title',
};

const ALLOWED_ATTRS = new Set([
  'xmlns',
  'viewbox',
  'width',
  'height',
  'id',
  'class',
  'd',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'dx',
  'dy',
  'fx',
  'fy',
  'points',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-opacity',
  'opacity',
  'transform',
  'gradientunits',
  'gradienttransform',
  'spreadmethod',
  'offset',
  'stop-color',
  'stop-opacity',
  'clip-path',
  'clip-rule',
  'mask',
  'preserveaspectratio',
  'style',
  'href',
  'xlink:href',
  'aria-label',
  'role',
]);

const CANONICAL_ATTR_CASE: Record<string, string> = {
  viewbox: 'viewBox',
  gradientunits: 'gradientUnits',
  gradienttransform: 'gradientTransform',
  spreadmethod: 'spreadMethod',
  preserveaspectratio: 'preserveAspectRatio',
};

export class SvgSanitizeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SvgSanitizeError';
  }
}

export function extractSvgCandidate(raw: string): string {
  const cleaned = raw
    .replace(/```(?:svg|xml|html)?\s*/gi, '')
    .replace(/```/g, '')
    .trim();

  const start = cleaned.search(/<svg\b/i);
  const end = cleaned.toLowerCase().lastIndexOf('</svg>');
  if (start === -1 || end === -1 || end <= start) {
    throw new SvgSanitizeError('Missing <svg> root element.');
  }
  return cleaned.slice(start, end + 6);
}

function sanitizeStyleAttribute(val: string): string | null {
  if (/url\s*\(/i.test(val) || /javascript\s*:/i.test(val) || /data\s*:/i.test(val) || /expression\s*\(/i.test(val)) {
    return null;
  }
  const declarations = val
    .split(';')
    .map((d) => d.trim())
    .filter(Boolean)
    .filter((d) => !/url\s*\(|javascript\s*:|data\s*:|expression\s*\(/i.test(d));
  return declarations.length > 0 ? declarations.join('; ') : null;
}

function sanitizeAttributes(rawAttrs: string, tagNameLower: string, expectedViewBox: string): string {
  const attrRegex = /([a-zA-Z_:][\w:.-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  const kept: string[] = [];
  const seenNames = new Set<string>();

  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(rawAttrs)) !== null) {
    const rawName = match[1];
    const lowerName = rawName.toLowerCase();
    const rawValue = match[2] ?? match[3] ?? match[4] ?? '';

    if (lowerName.startsWith('on')) continue;
    if (lowerName.startsWith('xmlns:')) continue; // drop xmlns:xlink etc. unless needed
    if (!ALLOWED_ATTRS.has(lowerName)) continue;

    if (lowerName === 'href' || lowerName === 'xlink:href') {
      if (!/^#[a-zA-Z_][\w:-]*$/.test(rawValue.trim())) {
        continue;
      }
      const canonical = lowerName === 'xlink:href' ? 'href' : 'href';
      if (!seenNames.has(canonical)) {
        seenNames.add(canonical);
        kept.push(`${canonical}="${rawValue.trim()}"`);
      }
      continue;
    }

    if (/javascript\s*:|data\s*:|vbscript\s*:/i.test(rawValue)) {
      continue;
    }

    if (lowerName === 'style') {
      const safeStyle = sanitizeStyleAttribute(rawValue);
      if (!safeStyle) continue;
      if (!seenNames.has('style')) {
        seenNames.add('style');
        kept.push(`style="${safeStyle.replace(/"/g, '&quot;')}"`);
      }
      continue;
    }

    // Disallow url(...) inside presentation attributes unless strictly referencing internal #id (e.g. fill="url(#grad)")
    if (/url\s*\(/i.test(rawValue)) {
      const isInternalOnly = /^url\(\s*#[a-zA-Z_][\w:-]*\s*\)$/.test(rawValue.trim());
      if (!isInternalOnly) continue;
    }

    const finalName = CANONICAL_ATTR_CASE[lowerName] ?? lowerName;
    if (seenNames.has(finalName)) continue;
    seenNames.add(finalName);

    let finalVal = rawValue.replace(/"/g, '&quot;');
    if (tagNameLower === 'svg' && finalName === 'viewBox') {
      finalVal = expectedViewBox;
    }
    kept.push(`${finalName}="${finalVal}"`);
  }

  if (tagNameLower === 'svg') {
    if (!seenNames.has('xmlns')) {
      kept.unshift('xmlns="http://www.w3.org/2000/svg"');
    }
    if (!seenNames.has('viewBox')) {
      kept.push(`viewBox="${expectedViewBox}"`);
    }
  }

  return kept.length > 0 ? ` ${kept.join(' ')}` : '';
}

export function sanitizeSvg(rawInput: string, aspect: ImageAspect = '16:9'): string {
  const expectedViewBox = ASPECT_VIEWBOX_MAP[aspect] ?? ASPECT_VIEWBOX_MAP['16:9'];
  const candidate = extractSvgCandidate(rawInput)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '');

  if (Buffer.byteLength(candidate, 'utf8') > SVG_MAX_BYTES * 2) {
    throw new SvgSanitizeError('SVG input exceeds maximum size.');
  }

  // Tokenize tags and text nodes safely
  const tokenRegex = /<\/?[^>]+>/g;
  const stack: Array<{ lower: string; kept: boolean }> = [];
  let skipDepth = 0;
  let output = '';
  let lastIndex = 0;
  let sawRootSvg = false;
  let closedRootSvg = false;

  let m: RegExpExecArray | null;
  while ((m = tokenRegex.exec(candidate)) !== null) {
    const textChunk = candidate.slice(lastIndex, m.index);
    lastIndex = tokenRegex.lastIndex;

    if (skipDepth === 0 && textChunk) {
      const top = stack[stack.length - 1];
      if (top?.kept && top.lower === 'title') {
        output += textChunk.replace(/[<>&]/g, (ch) =>
          ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : '&amp;',
        );
      } else if (/[^\s]/.test(textChunk) && top?.kept && top.lower !== 'title') {
        // Ignore stray prose text outside <title>
      } else if (textChunk.includes('\n')) {
        output += '\n';
      }
    }

    const token = m[0];
    const isClosing = token.startsWith('</');
    const isSelfClosing = !isClosing && token.endsWith('/>');
    const inner = token.slice(isClosing ? 2 : 1, isSelfClosing ? -2 : -1).trim();

    if (!inner || inner.includes('<')) {
      throw new SvgSanitizeError('Malformed XML tag in SVG.');
    }

    const spaceIdx = inner.search(/[\s/]/);
    const rawTagName = spaceIdx === -1 ? inner : inner.slice(0, spaceIdx);
    const tagLower = rawTagName.toLowerCase();
    const rawAttrs = spaceIdx === -1 ? '' : inner.slice(spaceIdx);

    if (!/^[a-zA-Z][\w:-]*$/.test(rawTagName)) {
      throw new SvgSanitizeError(`Invalid XML tag name: ${rawTagName}`);
    }

    if (isClosing) {
      const popped = stack.pop();
      if (!popped || popped.lower !== tagLower) {
        throw new SvgSanitizeError(`Mismatched closing tag </${rawTagName}>.`);
      }
      if (STRIP_WHOLE_SUBTREE_TAGS.has(tagLower)) {
        skipDepth = Math.max(0, skipDepth - 1);
        continue;
      }
      if (skipDepth === 0 && popped.kept) {
        const canonical = CANONICAL_TAG_CASE[tagLower] ?? tagLower;
        output += `</${canonical}>`;
        if (tagLower === 'svg' && stack.length === 0) {
          closedRootSvg = true;
        }
      }
      continue;
    }

    if (STRIP_WHOLE_SUBTREE_TAGS.has(tagLower)) {
      if (!isSelfClosing) {
        stack.push({ lower: tagLower, kept: false });
        skipDepth += 1;
      }
      continue;
    }

    const allowed = ALLOWED_SVG_ELEMENTS.has(tagLower);
    if (!allowed) {
      if (!isSelfClosing) {
        stack.push({ lower: tagLower, kept: false });
      }
      continue;
    }

    if (tagLower === 'svg') {
      if (sawRootSvg && stack.length === 0) {
        throw new SvgSanitizeError('Multiple root <svg> elements.');
      }
      sawRootSvg = true;
    } else if (!sawRootSvg) {
      throw new SvgSanitizeError('Element found before root <svg>.');
    }

    if (skipDepth === 0) {
      const canonical = CANONICAL_TAG_CASE[tagLower] ?? tagLower;
      const cleanAttrs = sanitizeAttributes(rawAttrs, tagLower, expectedViewBox);
      output += `<${canonical}${cleanAttrs}${isSelfClosing ? '/>' : '>'}`;
      if (tagLower === 'svg' && isSelfClosing) {
        closedRootSvg = true;
      }
    }

    if (!isSelfClosing) {
      stack.push({ lower: tagLower, kept: true });
    }
  }

  if (stack.length > 0 || !sawRootSvg || !closedRootSvg) {
    throw new SvgSanitizeError('Unclosed XML tags in SVG.');
  }

  const trimmedOutput = output.trim();
  if (Buffer.byteLength(trimmedOutput, 'utf8') > SVG_MAX_BYTES) {
    throw new SvgSanitizeError('Sanitized SVG exceeds 60KB limit.');
  }

  // Must contain at least one visible graphic shape inside <svg>
  if (!/<(path|rect|circle|ellipse|polygon|polyline|line|use)\b/i.test(trimmedOutput)) {
    throw new SvgSanitizeError('SVG contains no visible vector shapes.');
  }

  return trimmedOutput;
}
