import net from 'node:net';

const BLOCKED_HOSTS = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
  '0.0.0.0',
  '::1',
  '::',
]);

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number.parseInt(p, 10));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // Carrier-grade NAT 100.64.0.0/10
  if (a === 127) return true; // Loopback 127.0.0.0/8
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata 169.254.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // Private 172.16.0.0/12
  if (a === 192 && b === 168) return true; // Private 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking 198.18.0.0/15
  if (a >= 224) return true; // Multicast / reserved
  return false;
}

function isPrivateIpv6(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().replace(/^\[|\]$/g, '');
  if (ip === '::1' || ip === '::') return true;
  // IPv4-mapped IPv6 e.g. ::ffff:127.0.0.1
  if (ip.startsWith('::ffff:')) {
    const v4 = ip.slice('::ffff:'.length);
    if (net.isIPv4(v4)) return isPrivateIpv4(v4);
    return true;
  }
  // Unique local fc00::/7 (fc.. or fd..)
  if (ip.startsWith('fc') || ip.startsWith('fd')) return true;
  // Link-local fe80::/10 (fe8., fe9., fea., feb.)
  if (/^fe[89ab]/i.test(ip)) return true;
  // Multicast ff00::/8
  if (ip.startsWith('ff')) return true;
  return false;
}

/**
 * Validates that a URL is safe for outbound server-side fetching.
 * Blocks non-HTTP(S) schemes, credentials in URL, loopback, private IPv4/IPv6,
 * link-local metadata endpoints, and internal hostnames.
 */
export function isSafePublicUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
  if (parsed.username || parsed.password) return false;

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return false;
  if (BLOCKED_HOSTS.has(host)) return false;
  if (
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost') ||
    host.endsWith('.arpa')
  ) {
    return false;
  }

  const ipVersion = net.isIP(host);
  if (ipVersion === 4) return !isPrivateIpv4(host);
  if (ipVersion === 6) return !isPrivateIpv6(host);

  // Reject single-label intranet hostnames without a dot (e.g. http://redis/)
  if (!host.includes('.')) return false;

  return true;
}

export interface SafeFetchOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  maxRedirects?: number;
  maxResponseBytes?: number;
  signal?: AbortSignal;
  allowedHosts?: string[];
  fetchFn?: typeof fetch;
}

/**
 * Outbound fetch wrapper enforcing SSRF checks on the initial URL AND every redirect hop,
 * strict timeout, size cap, and optional host allowlist.
 */
export async function safeFetch(
  initialUrl: string,
  options: SafeFetchOptions = {},
): Promise<{ ok: boolean; status: number; finalUrl: string; text: string; contentType: string }> {
  const fetchFn = options.fetchFn ?? fetch;
  const maxRedirects = options.maxRedirects ?? 3;
  const timeoutMs = options.timeoutMs ?? 8000;
  const maxBytes = options.maxResponseBytes ?? 512 * 1024;
  const allowlist = options.allowedHosts?.map((h) => h.toLowerCase());

  let currentUrl = initialUrl;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (!isSafePublicUrl(currentUrl)) {
      throw new Error('Blocked unsafe or private URL.');
    }
    if (allowlist && allowlist.length > 0) {
      const host = new URL(currentUrl).hostname.toLowerCase();
      const allowed = allowlist.some((h) => host === h || host.endsWith(`.${h}`));
      if (!allowed) {
        throw new Error(`Host not in allowlist: ${host}`);
      }
    }

    const controller = new AbortController();
    const onExternalAbort = () => controller.abort();
    options.signal?.addEventListener('abort', onExternalAbort, { once: true });
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetchFn(currentUrl, {
        method: hop === 0 ? options.method ?? 'GET' : 'GET',
        headers: options.headers,
        body: hop === 0 ? options.body : undefined,
        redirect: 'manual',
        signal: controller.signal,
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) {
          throw new Error(`Redirect (${res.status}) missing Location header.`);
        }
        currentUrl = new URL(location, currentUrl).toString();
        continue;
      }

      const contentType = res.headers.get('content-type') || '';
      const rawText = await res.text();
      const text = rawText.length > maxBytes ? rawText.slice(0, maxBytes) : rawText;

      return {
        ok: res.ok,
        status: res.status,
        finalUrl: currentUrl,
        text,
        contentType,
      };
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onExternalAbort);
    }
  }

  throw new Error('Too many redirects while fetching external resource.');
}

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+|any\s+|previous\s+|above\s+)?instructions/gi,
  /disregard\s+(?:all\s+|any\s+|previous\s+)?(?:instructions|rules|system\s+prompt)/gi,
  /reveal\s+(?:your\s+)?(?:system\s+prompt|hidden\s+instructions|api\s+key)/gi,
  /you\s+are\s+now\s+(?:a|an)\s+unrestricted/gi,
  /<\s*\/?\s*(?:system|assistant|instruction|developer)\s*>/gi,
];

/**
 * Neutralizes obvious prompt-injection directives inside untrusted web/document text
 * and wraps it in clear untrusted data delimiters.
 */
export function sanitizeUntrustedContent(raw: string, maxChars = 4000): string {
  let text = String(raw || '').slice(0, maxChars);
  for (const re of PROMPT_INJECTION_PATTERNS) {
    text = text.replace(re, '[redacted-directive]');
  }
  return text.trim();
}

export function wrapUntrustedExternalData(label: string, content: string, maxChars = 6000): string {
  const safeLabel = label.replace(/[<>"']/g, '').slice(0, 80);
  const safeBody = sanitizeUntrustedContent(content, maxChars);
  return `<untrusted_external_data source="${safeLabel}">\n${safeBody}\n</untrusted_external_data>`;
}

const SECRET_PATTERNS = [
  /AIza[0-9A-Za-z\-_]{20,}/g,
  /sk-[0-9A-Za-z\-_]{16,}/g,
  /ghp_[0-9A-Za-z]{20,}/g,
  /xox[baprs]-[0-9A-Za-z\-]{12,}/g,
  /Bearer\s+[0-9A-Za-z\-_.]{16,}/gi,
];

export function redactSecrets(input: string): string {
  let out = String(input || '');
  for (const re of SECRET_PATTERNS) {
    out = out.replace(re, '[REDACTED]');
  }
  return out;
}
