import DOMPurify from 'dompurify';
import { Marked } from 'marked';
import type { KatexRenderer } from './katexLoader';

let hookRegistered = false;

function isAllowedExternalUrl(href: string): boolean {
  try {
    const parsed = new URL(href);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'puter.com' || host.endsWith('.puter.com');
  } catch {
    return false;
  }
}

function ensurePurifyHook() {
  if (hookRegistered || typeof window === 'undefined') return;
  hookRegistered = true;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      const href = node.getAttribute('href') || '';
      if (isAllowedExternalUrl(href)) {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      } else {
        node.removeAttribute('href');
        node.removeAttribute('target');
        node.removeAttribute('rel');
      }
    }
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface ExtractedMath {
  token: string;
  expr: string;
  displayMode: boolean;
}

/**
 * Extracts $$...$$ and $...$ math expressions outside fenced or inline code blocks
 * so Markdown formatting (like underscores in x_1) does not corrupt LaTeX, and
 * KaTeX output can be injected safely after DOMPurify sanitization.
 */
function extractMathPlaceholders(markdown: string): {
  masked: string;
  expressions: ExtractedMath[];
} {
  const expressions: ExtractedMath[] = [];
  const codeSegments: string[] = [];

  // Temporarily protect fenced code blocks and inline code spans
  const withoutCode = markdown.replace(
    /(```[\s\S]*?```|`[^`\n]+`)/g,
    (match) => {
      const idx = codeSegments.length;
      codeSegments.push(match);
      return `\u0000CODE_${idx}\u0000`;
    },
  );

  // Extract display math $$...$$ first, then inline math $...$
  const withDisplayMasked = withoutCode.replace(/\$\$([\s\S]+?)\$\$/g, (_m, expr: string) => {
    const token = `OPEXKATEXD${expressions.length}TOKEN`;
    expressions.push({ token, expr: expr.trim(), displayMode: true });
    return token;
  });

  const withInlineMasked = withDisplayMasked.replace(
    /(?<!\\)\$([^\n$]+?)(?<!\\)\$/g,
    (full, expr: string) => {
      const trimmed = expr.trim();
      if (!trimmed) return full;
      // Avoid treating currency ranges like "$5 and $10" as a single math formula unless single expression
      if (/^\d[\d,.]*(?:\s+(?:and|to|or)\s+.*)?$/i.test(trimmed) && trimmed.includes(' ')) {
        return full;
      }
      const token = `OPEXKATEXI${expressions.length}TOKEN`;
      expressions.push({ token, expr: trimmed, displayMode: false });
      return token;
    },
  );

  // Restore protected code blocks
  const restoredCode = withInlineMasked.replace(
    /\u0000CODE_(\d+)\u0000/g,
    (_m, idx: string) => codeSegments[Number(idx)] ?? '',
  );

  return { masked: restoredCode, expressions };
}

export function renderSafeMarkdown(
  markdown: string,
  copyLabel: string,
  katex?: KatexRenderer | null,
): string {
  ensurePurifyHook();

  const useMath = Boolean(katex && markdown.includes('$'));
  const extracted = useMath ? extractMathPlaceholders(markdown) : null;
  const sourceForMarkdown = extracted ? extracted.masked : markdown;

  const renderer = new Marked({
    gfm: true,
    breaks: true,
  });

  renderer.use({
    renderer: {
      code({ text, lang }: { text: string; lang?: string }) {
        const cleanLang = (lang || 'code').replace(/[^a-zA-Z0-9_+-]/g, '').slice(0, 24) || 'code';
        return `<div class="opex-code-block"><div class="opex-code-header"><span>${escapeHtml(
          cleanLang,
        )}</span><button type="button" class="opex-code-copy" data-copy-code="1">${escapeHtml(
          copyLabel,
        )}</button></div><pre><code>${escapeHtml(text)}</code></pre></div>`;
      },
    },
  });

  const rawHtml = renderer.parse(sourceForMarkdown, { async: false }) as string;

  let sanitized = DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    ADD_TAGS: ['button'],
    ADD_ATTR: ['data-copy-code', 'type', 'target', 'rel'],
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input'],
  });

  if (extracted && katex) {
    for (const item of extracted.expressions) {
      let rendered = '';
      try {
        rendered = katex.renderToString(item.expr, {
          throwOnError: false,
          displayMode: item.displayMode,
          strict: false,
        });
      } catch {
        rendered = escapeHtml(item.displayMode ? `$$${item.expr}$$` : `$${item.expr}$`);
      }
      sanitized = sanitized.replaceAll(item.token, rendered);
    }
  }

  return sanitized;
}
