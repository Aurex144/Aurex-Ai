import crypto from 'node:crypto';
import type { LocalExecutionResult } from './types.ts';

/**
 * Safe recursive-descent arithmetic expression evaluator.
 * Strictly forbids eval() / new Function().
 * Supports: +, -, *, /, %, ^, parentheses, unary +/-, and safe math functions.
 */
export function evaluateSafeArithmetic(rawExpr: string): { ok: true; value: number } | { ok: false } {
  const expr = rawExpr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/\bpi\b/gi, String(Math.PI))
    .replace(/\s+/g, '');

  if (!expr || expr.length > 160) return { ok: false };
  // Must only contain allowed arithmetic tokens
  if (!/^[0-9a-zA-Z+\-*/%^().,]+$/.test(expr)) return { ok: false };

  let pos = 0;

  const peek = () => expr[pos] ?? '';
  const consume = () => expr[pos++] ?? '';

  const parseNumberOrFunc = (): number => {
    if (peek() === '(') {
      consume();
      const v = parseAddSub();
      if (consume() !== ')') throw new Error('Unmatched parenthesis');
      return v;
    }

    if (/[a-zA-Z]/.test(peek())) {
      let ident = '';
      while (/[a-zA-Z]/.test(peek())) ident += consume();
      const lower = ident.toLowerCase();
      if (lower === 'e') return Math.E;
      if (peek() !== '(') throw new Error('Unexpected identifier');
      consume();
      const args: number[] = [parseAddSub()];
      while (peek() === ',') {
        consume();
        args.push(parseAddSub());
      }
      if (consume() !== ')') throw new Error('Unclosed function call');
      switch (lower) {
        case 'sqrt':
          if (args.length !== 1 || args[0] < 0) throw new Error('Invalid sqrt');
          return Math.sqrt(args[0]);
        case 'abs':
          return Math.abs(args[0]);
        case 'round':
          return Math.round(args[0]);
        case 'floor':
          return Math.floor(args[0]);
        case 'ceil':
          return Math.ceil(args[0]);
        case 'sin':
          return Math.sin(args[0]);
        case 'cos':
          return Math.cos(args[0]);
        case 'tan':
          return Math.tan(args[0]);
        case 'log':
          if (args[0] <= 0) throw new Error('Invalid log');
          return Math.log10(args[0]);
        case 'ln':
          if (args[0] <= 0) throw new Error('Invalid ln');
          return Math.log(args[0]);
        case 'pow':
          if (args.length !== 2) throw new Error('Invalid pow');
          return Math.pow(args[0], args[1]);
        default:
          throw new Error('Unsupported function');
      }
    }

    let numStr = '';
    while (/[0-9.]/.test(peek())) numStr += consume();
    if (!numStr) throw new Error('Expected number');
    const num = Number(numStr);
    if (!Number.isFinite(num)) throw new Error('Invalid number');
    return num;
  };

  const parseUnary = (): number => {
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    return parseNumberOrFunc();
  };

  const parsePower = (): number => {
    let base = parseUnary();
    if (peek() === '^') {
      consume();
      const exp = parsePower();
      if (Math.abs(exp) > 1000) throw new Error('Exponent out of range');
      base = Math.pow(base, exp);
    }
    return base;
  };

  const parseMulDiv = (): number => {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('Division by zero');
        left /= right;
      } else {
        if (right === 0) throw new Error('Modulo by zero');
        left %= right;
      }
    }
    return left;
  };

  const parseAddSub = (): number => {
    let left = parseMulDiv();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseMulDiv();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  try {
    const value = parseAddSub();
    if (pos !== expr.length || !Number.isFinite(value)) return { ok: false };
    return { ok: true, value };
  } catch {
    return { ok: false };
  }
}

function formatNumber(n: number): string {
  if (Number.isInteger(n)) return n.toLocaleString('en-US');
  const rounded = Number(n.toFixed(8));
  return String(rounded);
}

function tryArithmetic(text: string): LocalExecutionResult | null {
  const start = performance.now();
  const trimmed = text.trim();

  // Percentage query: "15% of 200" or "what is 18% of 4500"
  const pctMatch = trimmed.match(
    /^(?:what\s+is\s+|calculate\s+|compute\s+|find\s+)?(\d+(?:\.\d+)?)\s*%\s+of\s+(\d+(?:\.\d+)?)\s*\??$/i,
  );
  if (pctMatch) {
    const pct = Number(pctMatch[1]);
    const base = Number(pctMatch[2]);
    const result = (pct / 100) * base;
    return {
      handled: true,
      kind: 'arithmetic',
      answer: `**${formatNumber(result)}**\n\nComputed locally: ${pct}% of ${formatNumber(base)} = (${pct} / 100) × ${formatNumber(base)} = ${formatNumber(result)}.`,
      confidence: 1,
      durationMs: performance.now() - start,
      details: { expression: `${pct}% of ${base}`, value: result },
    };
  }

  // Strip natural lead-ins for pure arithmetic questions
  const stripped = trimmed
    .replace(
      /^(?:what(?:'s|\s+is)|calculate|compute|evaluate|solve|find|=)\s+/i,
      '',
    )
    .replace(/[?=.\s]+$/, '')
    .trim();

  if (!stripped || !/[+\-*/%^×÷]|sqrt\(|abs\(|round\(|floor\(|ceil\(|pow\(|log\(|ln\(|sin\(|cos\(|tan\(/i.test(stripped)) {
    return null;
  }
  // Require at least one digit and no stray natural words
  if (!/\d/.test(stripped)) return null;
  // Avoid hijacking dates like "2025-12-01" or "12/05/2026"
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(stripped) || /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(stripped)) {
    return null;
  }

  const evalRes = evaluateSafeArithmetic(stripped);
  if (!evalRes.ok) return null;

  return {
    handled: true,
    kind: 'arithmetic',
    answer: `**${formatNumber(evalRes.value)}**\n\nComputed locally: \`${stripped}\` = \`${formatNumber(evalRes.value)}\`.`,
    confidence: 1,
    durationMs: performance.now() - start,
    details: { expression: stripped, value: evalRes.value },
  };
}

const LENGTH_TO_METERS: Record<string, number> = {
  mm: 0.001,
  millimeter: 0.001,
  millimeters: 0.001,
  cm: 0.01,
  centimeter: 0.01,
  centimeters: 0.01,
  m: 1,
  meter: 1,
  meters: 1,
  metre: 1,
  metres: 1,
  km: 1000,
  kilometer: 1000,
  kilometers: 1000,
  kilometre: 1000,
  kilometres: 1000,
  in: 0.0254,
  inch: 0.0254,
  inches: 0.0254,
  ft: 0.3048,
  foot: 0.3048,
  feet: 0.3048,
  yd: 0.9144,
  yard: 0.9144,
  yards: 0.9144,
  mi: 1609.344,
  mile: 1609.344,
  miles: 1609.344,
};

const MASS_TO_KG: Record<string, number> = {
  mg: 1e-6,
  milligram: 1e-6,
  milligrams: 1e-6,
  g: 0.001,
  gram: 0.001,
  grams: 0.001,
  kg: 1,
  kilogram: 1,
  kilograms: 1,
  lb: 0.45359237,
  lbs: 0.45359237,
  pound: 0.45359237,
  pounds: 0.45359237,
  oz: 0.028349523125,
  ounce: 0.028349523125,
  ounces: 0.028349523125,
};

const DATA_TO_BYTES: Record<string, number> = {
  b: 1,
  byte: 1,
  bytes: 1,
  kb: 1024,
  mb: 1024 ** 2,
  gb: 1024 ** 3,
  tb: 1024 ** 4,
};

const TIME_TO_SEC: Record<string, number> = {
  ms: 0.001,
  s: 1,
  sec: 1,
  second: 1,
  seconds: 1,
  min: 60,
  mins: 60,
  minute: 60,
  minutes: 60,
  h: 3600,
  hr: 3600,
  hrs: 3600,
  hour: 3600,
  hours: 3600,
  day: 86400,
  days: 86400,
  week: 604800,
  weeks: 604800,
};

function convertTemp(value: number, from: string, to: string): number | null {
  const norm = (u: string) => {
    const l = u.toLowerCase();
    if (l === 'c' || l === 'celsius' || l === 'degc') return 'c';
    if (l === 'f' || l === 'fahrenheit' || l === 'degf') return 'f';
    if (l === 'k' || l === 'kelvin') return 'k';
    return null;
  };
  const f = norm(from);
  const t = norm(to);
  if (!f || !t) return null;
  let c = value;
  if (f === 'f') c = ((value - 32) * 5) / 9;
  else if (f === 'k') c = value - 273.15;
  if (t === 'c') return c;
  if (t === 'f') return (c * 9) / 5 + 32;
  return c + 273.15;
}

function tryUnitConversion(text: string): LocalExecutionResult | null {
  const start = performance.now();
  const m = text
    .trim()
    .match(
      /^(?:convert\s+|what\s+is\s+)?(-?\d+(?:\.\d+)?)\s*°?\s*([a-zA-Z]+)\s+(?:to|in|into)\s+°?\s*([a-zA-Z]+)\s*\??$/i,
    );
  if (!m) return null;
  const value = Number(m[1]);
  const fromRaw = m[2];
  const toRaw = m[3];
  const from = fromRaw.toLowerCase();
  const to = toRaw.toLowerCase();

  let result: number | null = null;
  if (from in LENGTH_TO_METERS && to in LENGTH_TO_METERS) {
    result = (value * LENGTH_TO_METERS[from]) / LENGTH_TO_METERS[to];
  } else if (from in MASS_TO_KG && to in MASS_TO_KG) {
    result = (value * MASS_TO_KG[from]) / MASS_TO_KG[to];
  } else if (from in DATA_TO_BYTES && to in DATA_TO_BYTES) {
    result = (value * DATA_TO_BYTES[from]) / DATA_TO_BYTES[to];
  } else if (from in TIME_TO_SEC && to in TIME_TO_SEC) {
    result = (value * TIME_TO_SEC[from]) / TIME_TO_SEC[to];
  } else {
    result = convertTemp(value, from, to);
  }

  if (result === null || !Number.isFinite(result)) return null;
  return {
    handled: true,
    kind: 'unit_conversion',
    answer: `**${formatNumber(value)} ${fromRaw} = ${formatNumber(result)} ${toRaw}**\n\nConverted locally.`,
    confidence: 1,
    durationMs: performance.now() - start,
    details: { value, from: fromRaw, to: toRaw, result },
  };
}

function tryDateCalc(text: string): LocalExecutionResult | null {
  const start = performance.now();
  const trimmed = text.trim();

  // Days between two ISO dates
  const between = trimmed.match(
    /^(?:how\s+many\s+)?days?\s+between\s+(\d{4}-\d{2}-\d{2})\s+and\s+(\d{4}-\d{2}-\d{2})\s*\??$/i,
  );
  if (between) {
    const d1 = Date.parse(`${between[1]}T00:00:00Z`);
    const d2 = Date.parse(`${between[2]}T00:00:00Z`);
    if (Number.isFinite(d1) && Number.isFinite(d2)) {
      const days = Math.round(Math.abs(d2 - d1) / 86_400_000);
      return {
        handled: true,
        kind: 'date_calc',
        answer: `**${days.toLocaleString('en-US')} days** between ${between[1]} and ${between[2]}.\n\nCalculated locally.`,
        confidence: 1,
        durationMs: performance.now() - start,
        details: { from: between[1], to: between[2], days },
      };
    }
  }

  // What date is N days from today / ago
  const rel = trimmed.match(
    /^(?:what\s+date\s+is\s+)?(\d{1,5})\s+days?\s+(from\s+(?:today|now)|ago)\s*\??$/i,
  );
  if (rel) {
    const n = Number(rel[1]);
    const isPast = /^ago$/i.test(rel[2]);
    const target = new Date(Date.now() + (isPast ? -1 : 1) * n * 86_400_000);
    const formatted = target.toISOString().slice(0, 10);
    const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(
      target,
    );
    return {
      handled: true,
      kind: 'date_calc',
      answer: `**${weekday}, ${formatted}** (${n} day${n === 1 ? '' : 's'} ${isPast ? 'ago' : 'from today'}).\n\nCalculated locally.`,
      confidence: 1,
      durationMs: performance.now() - start,
      details: { daysOffset: isPast ? -n : n, date: formatted },
    };
  }

  return null;
}

function tryJsonUtility(text: string): LocalExecutionResult | null {
  const start = performance.now();
  const m = text
    .trim()
    .match(/^(?:validate|format|prettify|beautify|minify)\s+json\s*:?\s*([\s\S]+)$/i);
  if (!m) return null;
  const raw = m[1].trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const isMinify = /^minify/i.test(text.trim());
  try {
    const parsed = JSON.parse(raw);
    const out = isMinify ? JSON.stringify(parsed) : JSON.stringify(parsed, null, 2);
    return {
      handled: true,
      kind: 'json_utility',
      answer: `Valid JSON (${isMinify ? 'minified' : 'formatted'} locally):\n\n\`\`\`json\n${out.slice(0, 3200)}\n\`\`\``,
      confidence: 1,
      durationMs: performance.now() - start,
      details: { valid: true, mode: isMinify ? 'minify' : 'format' },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid JSON syntax';
    return {
      handled: true,
      kind: 'json_utility',
      answer: `**Invalid JSON** (checked locally):\n\n\`${msg}\``,
      confidence: 1,
      durationMs: performance.now() - start,
      details: { valid: false, error: msg },
    };
  }
}

function tryEncodingHash(text: string): LocalExecutionResult | null {
  const start = performance.now();
  const trimmed = text.trim();

  const b64Enc = trimmed.match(/^base64\s+encode\s*:?\s*([\s\S]+)$/i);
  if (b64Enc) {
    const encoded = Buffer.from(b64Enc[1], 'utf8').toString('base64');
    return {
      handled: true,
      kind: 'encoding_hash',
      answer: `Base64 encoded locally:\n\n\`\`\`\n${encoded}\n\`\`\``,
      confidence: 1,
      durationMs: performance.now() - start,
    };
  }

  const b64Dec = trimmed.match(/^base64\s+decode\s*:?\s*([A-Za-z0-9+/=\s]+)$/i);
  if (b64Dec) {
    const decoded = Buffer.from(b64Dec[1].trim(), 'base64').toString('utf8');
    return {
      handled: true,
      kind: 'encoding_hash',
      answer: `Base64 decoded locally:\n\n\`\`\`\n${decoded}\n\`\`\``,
      confidence: 1,
      durationMs: performance.now() - start,
    };
  }

  const sha = trimmed.match(/^sha-?256\s+(?:hash\s+)?(?:of\s+)?:?\s*([\s\S]+)$/i);
  if (sha) {
    const hash = crypto.createHash('sha256').update(sha[1].trim(), 'utf8').digest('hex');
    return {
      handled: true,
      kind: 'encoding_hash',
      answer: `SHA-256 hash (computed locally):\n\n\`${hash}\``,
      confidence: 1,
      durationMs: performance.now() - start,
    };
  }

  return null;
}

function tryTextUtility(text: string): LocalExecutionResult | null {
  const start = performance.now();
  const trimmed = text.trim();

  const wc = trimmed.match(/^(?:count\s+words|word\s+count)\s*(?:in|of|:)\s*([\s\S]+)$/i);
  if (wc) {
    const target = wc[1].trim().replace(/^["']|["']$/g, '');
    const words = target ? target.split(/\s+/).filter(Boolean).length : 0;
    const chars = target.length;
    const charsNoSpaces = target.replace(/\s+/g, '').length;
    return {
      handled: true,
      kind: 'text_utility',
      answer: `Computed locally:\n- **Words:** ${words}\n- **Characters:** ${chars} (${charsNoSpaces} without spaces)`,
      confidence: 1,
      durationMs: performance.now() - start,
      details: { words, chars, charsNoSpaces },
    };
  }

  return null;
}

function tryRegexUtility(text: string): LocalExecutionResult | null {
  const start = performance.now();
  const m = text
    .trim()
    .match(/^test\s+regex\s+\/([^/]{1,120})\/([gimsuy]*)\s+on\s+([\s\S]{1,1000})$/i);
  if (!m) return null;
  const [, pattern, rawFlags, input] = m;
  // Guard against simple catastrophic backtracking patterns like (a+)+
  if (/(\([^)]*[+*][^)]*\))[+*]/.test(pattern)) {
    return {
      handled: true,
      kind: 'regex_utility',
      answer: 'Skipped locally because that pattern contains nested quantifiers that can run slowly.',
      confidence: 1,
      durationMs: performance.now() - start,
    };
  }
  try {
    const flags = rawFlags.replace(/[^gimsuy]/g, '');
    const re = new RegExp(pattern, flags);
    const matches = flags.includes('g') ? input.match(re) : re.exec(input)?.slice(0, 1);
    const ok = Boolean(matches && matches.length > 0);
    return {
      handled: true,
      kind: 'regex_utility',
      answer: ok
        ? `**Match found** (tested locally): ${matches!.slice(0, 10).map((x) => `\`${x}\``).join(', ')}`
        : '**No match** (tested locally).',
      confidence: 1,
      durationMs: performance.now() - start,
      details: { matched: ok, count: matches?.length ?? 0 },
    };
  } catch (err) {
    return {
      handled: true,
      kind: 'regex_utility',
      answer: `**Invalid regex** (checked locally): \`${err instanceof Error ? err.message : 'syntax error'}\``,
      confidence: 1,
      durationMs: performance.now() - start,
    };
  }
}

/**
 * Local-first deterministic execution layer.
 * Handles exact calculations, conversions, date math, JSON/regex/encoding/text stats
 * with ZERO Gemini API calls.
 */
export function tryLocalExecution(userMessage: string): LocalExecutionResult {
  const start = performance.now();
  if (!userMessage || !userMessage.trim()) {
    return { handled: false, durationMs: performance.now() - start };
  }

  return (
    tryArithmetic(userMessage) ??
    tryUnitConversion(userMessage) ??
    tryDateCalc(userMessage) ??
    tryJsonUtility(userMessage) ??
    tryEncodingHash(userMessage) ??
    tryRegexUtility(userMessage) ??
    tryTextUtility(userMessage) ?? {
      handled: false,
      durationMs: performance.now() - start,
    }
  );
}
