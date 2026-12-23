import { evaluateSafeArithmetic } from './localEngine.ts';
import { isSafePublicUrl } from './security.ts';
import type {
  IntelligenceModePolicy,
  VerificationIssue,
  VerificationReport,
} from './types.ts';

function checkInlineArithmetic(answer: string): VerificationIssue[] {
  const issues: VerificationIssue[] = [];
  // Match standalone explicit equations like "12 * 15 = 190" or "25 + 17 = 43",
  // skipping trailing sub-expressions inside algebraic formulas like "2(3)^2 - 7*3 + 3 = 0".
  const eqRegex = /(?<![\w.)^+\-*/×÷])(?<![-+*/×÷]\s)(\d+(?:\.\d+)?(?:\s*[+\-*/×÷]\s*\d+(?:\.\d+)?)+)\s*=\s*(-?\d+(?:\.\d+)?)(?![\w.])/g;
  let checked = 0;
  for (const m of answer.matchAll(eqRegex)) {
    if (checked >= 8) break;
    checked++;
    const expr = m[1].replace(/\s+/g, '');
    const claimed = Number(m[2]);
    const evalRes = evaluateSafeArithmetic(expr);
    if (!evalRes.ok) continue;
    const diff = Math.abs(evalRes.value - claimed);
    const tol = Math.max(0.01, Math.abs(evalRes.value) * 0.002);
    if (diff > tol) {
      issues.push({
        kind: 'math_mismatch',
        severity: 'error',
        message: `Inline calculation "${expr} = ${claimed}" evaluates to ${Number(evalRes.value.toFixed(6))}.`,
      });
    }
  }
  return issues;
}

function checkCodeBlocksSyntax(answer: string): VerificationIssue[] {
  const issues: VerificationIssue[] = [];
  const blockRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;

  for (const m of answer.matchAll(blockRegex)) {
    const lang = (m[1] || '').toLowerCase();
    const code = m[2] || '';

    if (lang === 'json') {
      try {
        JSON.parse(code);
      } catch (err) {
        issues.push({
          kind: 'syntax_error',
          severity: 'warning',
          message: `JSON block failed to parse: ${err instanceof Error ? err.message : 'invalid JSON'}.`,
        });
      }
      continue;
    }

    if (lang === 'python' || lang === 'py') {
      const pairs: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
      const closers = new Set([')', ']', '}']);
      const stack: string[] = [];
      const lines = code.split('\n');
      let mixedIndent = false;
      for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
        const line = lines[lineIdx];
        if (/^(?: +\t|\t+ )/.test(line)) mixedIndent = true;
        let inStr: string | null = null;
        let escaped = false;
        let codePart = '';
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (inStr) {
            if (escaped) escaped = false;
            else if (ch === '\\') escaped = true;
            else if (ch === inStr) inStr = null;
            continue;
          }
          if (ch === '#') break;
          codePart += ch;
          if (ch === '"' || ch === "'") {
            inStr = ch;
          } else if (ch in pairs) {
            stack.push(pairs[ch]);
          } else if (closers.has(ch)) {
            const expected = stack.pop();
            if (expected !== ch) {
              issues.push({
                kind: 'syntax_error',
                severity: 'warning',
                message: `Unbalanced delimiter "${ch}" detected in python block (line ${lineIdx + 1}).`,
              });
              break;
            }
          }
        }
        const trimmed = codePart.trim();
        if (
          stack.length === 0 &&
          /^(?:async\s+def|def|class|elif|else|finally|try|except)\b/.test(trimmed) &&
          !/:\s*$/.test(trimmed) &&
          !trimmed.endsWith('\\')
        ) {
          issues.push({
            kind: 'syntax_error',
            severity: 'warning',
            message: `Possible missing colon ":" in python block (line ${lineIdx + 1}: "${trimmed.slice(0, 48)}").`,
          });
        }
      }
      if (mixedIndent) {
        issues.push({
          kind: 'syntax_error',
          severity: 'warning',
          message: 'Mixed tabs and spaces indentation detected in python block.',
        });
      }
      if (stack.length > 0) {
        issues.push({
          kind: 'syntax_error',
          severity: 'warning',
          message: `Unclosed delimiter "${stack[stack.length - 1]}" detected in python block.`,
        });
      }
      continue;
    }

    if (['js', 'javascript', 'ts', 'typescript', 'jsx', 'tsx', 'java', 'c', 'cpp', 'rust', 'go'].includes(lang)) {
      const pairs: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
      const closers = new Set([')', ']', '}']);
      const stack: string[] = [];
      let inStr: string | null = null;
      let escaped = false;
      for (let i = 0; i < code.length; i++) {
        const ch = code[i];
        if (inStr) {
          if (escaped) escaped = false;
          else if (ch === '\\') escaped = true;
          else if (ch === inStr) inStr = null;
          continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') {
          inStr = ch;
        } else if (ch in pairs) {
          stack.push(pairs[ch]);
        } else if (closers.has(ch)) {
          const expected = stack.pop();
          if (expected !== ch) {
            issues.push({
              kind: 'syntax_error',
              severity: 'warning',
              message: `Unbalanced delimiter "${ch}" detected in ${lang || 'code'} block.`,
            });
            break;
          }
        }
      }
      if (stack.length > 0) {
        issues.push({
          kind: 'syntax_error',
          severity: 'warning',
          message: `Unclosed delimiter "${stack[stack.length - 1]}" detected in ${lang || 'code'} block.`,
        });
      }
    }
  }
  return issues;
}

function checkCitationsAndUrls(answer: string, allowedSourceUrls: string[]): VerificationIssue[] {
  const issues: VerificationIssue[] = [];
  const urlMatches = answer.match(/https?:\/\/[^\s)>\]]+/g) ?? [];
  if (urlMatches.length === 0) return issues;

  const allowedSet = new Set(allowedSourceUrls.map((u) => u.replace(/[.,;!?#]+$/, '').toLowerCase()));
  const seen = new Set<string>();

  for (const raw of urlMatches.slice(0, 12)) {
    const clean = raw.replace(/[.,;!?)]+$/, '');
    if (seen.has(clean)) continue;
    seen.add(clean);
    if (!isSafePublicUrl(clean)) {
      issues.push({
        kind: 'unverified_url',
        severity: 'warning',
        message: `Suspicious or non-public URL detected in response: ${clean.slice(0, 80)}.`,
      });
      continue;
    }
    if (allowedSet.size > 0 && !allowedSet.has(clean.replace(/#.*$/, '').toLowerCase())) {
      issues.push({
        kind: 'unverified_url',
        severity: 'info',
        message: `URL was not in retrieved research sources: ${clean.slice(0, 80)}.`,
      });
    }
  }

  return issues;
}

function checkInternalContradictions(answer: string): VerificationIssue[] {
  const issues: VerificationIssue[] = [];
  const sentences = answer
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15 && s.length < 220);

  if (sentences.length < 2) return issues;

  const lower = answer.toLowerCase();
  const claimsImpossible = /\b(is\s+impossible|cannot\s+be\s+done|does\s+not\s+exist)\b/.test(lower);
  const claimsEasy = /\b(here\s+is\s+how\s+to\s+do\s+it|you\s+can\s+easily\s+do\s+this)\b/.test(lower);
  if (claimsImpossible && claimsEasy) {
    issues.push({
      kind: 'internal_contradiction',
      severity: 'warning',
      message: 'Response contains potentially conflicting statements about feasibility.',
    });
  }

  const claimsNoSearch = /\b(i\s+don't\s+have\s+access\s+to\s+the\s+internet|cannot\s+browse\s+the\s+web)\b/.test(lower);
  const citesLive = /\b(according\s+to\s+today'?s|latest\s+report\s+shows|updated\s+\d+[mh]\s+ago)\b/.test(lower);
  if (claimsNoSearch && citesLive) {
    issues.push({
      kind: 'internal_contradiction',
      severity: 'warning',
      message: 'Response claims no web access while also referencing live updates.',
    });
  }

  return issues;
}

function checkHallucinationSignals(
  answer: string,
  searchExecuted: boolean,
  sourceCount: number,
  userText: string,
): VerificationIssue[] {
  const issues: VerificationIssue[] = [];
  // Flag answers claiming live verification when no search actually occurred
  if (!searchExecuted && /\b(i\s+(?:just\s+)?searched\s+the\s+web|from\s+my\s+live\s+search|verified\s+online\s+just\s+now)\b/i.test(answer)) {
    issues.push({
      kind: 'possible_hallucination',
      severity: 'error',
      message: 'Answer claims a web search was executed when no search ran.',
    });
  }
  if (
    searchExecuted &&
    sourceCount === 0 &&
    /\b(202[5-9]|current\s+price|today'?s\s+winner|latest\s+release)\b/i.test(userText) &&
    !/\b(could\s+not\s+verify|unable\s+to\s+retrieve|uncertain|no\s+recent)\b/i.test(answer)
  ) {
    issues.push({
      kind: 'unsupported_claim',
      severity: 'warning',
      message: 'Live search returned 0 sources, so current-fact claims should note uncertainty.',
    });
  }
  return issues;
}

/**
 * Independent Answer Verifier (System 05 + Additional #5 & #14).
 * Uses deterministic checks — never asks the same model to rubber-stamp itself.
 */
export function verifyResponse(params: {
  answer: string;
  userText: string;
  intensity: IntelligenceModePolicy['verificationIntensity'];
  searchExecuted: boolean;
  allowedSourceUrls: string[];
  researchConflictCount?: number;
}): VerificationReport {
  const start = performance.now();
  const checksRun: string[] = [];
  const issues: VerificationIssue[] = [];

  if (!params.answer.trim()) {
    return {
      executed: true,
      intensity: params.intensity,
      passed: false,
      checksRun: ['non_empty_check'],
      issues: [{ kind: 'unsupported_claim', severity: 'error', message: 'Empty response generated.' }],
      durationMs: performance.now() - start,
    };
  }

  checksRun.push('non_empty_check');

  // Essential check runs in ALL modes (including Fast)
  checksRun.push('hallucination_claim_check');
  issues.push(
    ...checkHallucinationSignals(
      params.answer,
      params.searchExecuted,
      params.allowedSourceUrls.length,
      params.userText,
    ),
  );

  if (params.intensity === 'standard' || params.intensity === 'thorough' || params.intensity === 'maximum') {
    checksRun.push('inline_arithmetic_check');
    issues.push(...checkInlineArithmetic(params.answer));

    checksRun.push('citation_url_check');
    issues.push(...checkCitationsAndUrls(params.answer, params.allowedSourceUrls));
  }

  if (params.intensity === 'thorough' || params.intensity === 'maximum') {
    checksRun.push('code_syntax_balance_check');
    issues.push(...checkCodeBlocksSyntax(params.answer));

    checksRun.push('internal_consistency_check');
    issues.push(...checkInternalContradictions(params.answer));
  }

  if (params.intensity === 'maximum') {
    // ULTRA-only additional verification checks
    checksRun.push('source_cross_check');
    if (params.searchExecuted && params.allowedSourceUrls.length >= 2) {
      const citedCount = params.allowedSourceUrls.filter((u) => {
        try {
          const host = new URL(u).hostname.replace(/^www\./, '');
          return params.answer.includes(u) || params.answer.toLowerCase().includes(host);
        } catch {
          return false;
        }
      }).length;
      if (citedCount === 0) {
        issues.push({
          kind: 'unsupported_claim',
          severity: 'info',
          message: 'Multi-source research returned evidence, but the answer did not explicitly cite a retrieved source or URL.',
        });
      }
    }

    checksRun.push('uncertainty_reporting_check');
    if (
      (params.researchConflictCount ?? 0) > 0 &&
      !/\b(conflict|differ|disagree|varies|uncertain|verify|however|sources?\s+show)\b/i.test(params.answer)
    ) {
      issues.push({
        kind: 'unsupported_claim',
        severity: 'warning',
        message: 'Research detected conflicting source details, so the response should note the discrepancy or uncertainty.',
      });
    }
  }

  const hasError = issues.some((i) => i.severity === 'error');
  const uncertaintyNote =
    params.searchExecuted && params.allowedSourceUrls.length === 0
      ? 'Live web retrieval returned no sources for this turn; treat time-sensitive details as unverified.'
      : (params.researchConflictCount ?? 0) > 0
        ? `Cross-check detected ${params.researchConflictCount} potential discrepancy note(s) across sources; double-check cited versions/dates.`
        : hasError
          ? 'Automated checks flagged a possible calculation or grounding issue—please double-check the highlighted detail.'
          : undefined;

  return {
    executed: true,
    intensity: params.intensity,
    passed: !hasError,
    checksRun,
    issues,
    uncertaintyNote,
    durationMs: performance.now() - start,
  };
}
