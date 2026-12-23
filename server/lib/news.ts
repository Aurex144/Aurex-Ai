import { LIMIT_TIMEZONE } from '../../config/limits.ts';
import {
  buildGoogleNewsSearchFeed,
  DEFAULT_NEWS_REGION,
  NEWS_CACHE_TTL_MS,
  NEWS_FEEDS,
  NEWS_FETCH_TIMEOUT_MS,
  NEWS_MAX_ITEMS,
  type NewsFeedConfig,
  type NewsRegion,
} from '../../config/news.ts';
import type { SupportedLang } from './limits.ts';

export interface NewsItem {
  title: string;
  link: string;
  pubDate: string;
  publishedAt: number;
  source: string;
  ageLabel: string;
  summary: string;
}

export interface NewsSourcePayload {
  url: string;
  title: string;
  sourceName: string;
  ageLabel: string;
  publishedAt: number;
}

export interface NewsFetchResult {
  items: NewsItem[];
  sources: NewsSourcePayload[];
  topicQuery: string;
  queryLang: SupportedLang;
  region: NewsRegion;
  cacheHits: number;
  networkFetches: number;
}

const NEWS_ENGLISH_RE =
  /\b(news|headlines?|top\s+stories|breaking\s+news|latest\s+news|current\s+affairs|today'?s\s+news|today'?s\s+top\s+news|news\s+about|news\s+on|world\s+news|nepal\s+news|india\s+news)\b/i;

const NEWS_INDIC_SCRIPT_RE =
  /(समाचार|खबर|खबरें|ख़बर|ताजा\s*खबर|ताज़ा\s*खबर|आज\s*की\s*खबर|आजको\s*समाचार|मुख्य\s*समाचार|ताजा\s*समाचार|सुर्खियां|ब्रेकिंग)/i;

const NEWS_ROMANIZED_RE =
  /\b(aaj\s+ki\s+khabar|aaj\s+ke\s+samachar|aaj\s+ki\s+news|taza\s+khabar|taaza\s+khabar|mukhya\s+samachar|aajako\s+samachar|aaja\s+ko\s+samachar|taja\s+samachar|taaja\s+samachar|aaja\s+ko\s+khabar|khabar|khabrein|samachar)\b/i;

const NEWS_FILLER_WORDS = new Set([
  'news',
  'headline',
  'headlines',
  'top',
  'latest',
  'today',
  'todays',
  'breaking',
  'current',
  'affairs',
  'story',
  'stories',
  'update',
  'updates',
  'recent',
  'tell',
  'give',
  'show',
  'what',
  'whats',
  'is',
  'are',
  'the',
  'a',
  'an',
  'in',
  'on',
  'of',
  'for',
  'to',
  'about',
  'around',
  'from',
  'me',
  'please',
  'aaj',
  'aaja',
  'aajako',
  'ki',
  'ka',
  'ke',
  'ko',
  'khabar',
  'khabrein',
  'samachar',
  'taza',
  'taaza',
  'mukhya',
  'batao',
  'bataiye',
  'kya',
  'hai',
  'chha',
  'छ',
  'के',
  'क्या',
  'है',
  'हैं',
  'की',
  'का',
  'को',
  'आज',
  'आजको',
  'ताजा',
  'ताज़ा',
  'खबर',
  'खबरें',
  'ख़बर',
  'समाचार',
  'मुख्य',
  'सुनाओ',
  'बताओ',
  'बताइए',
  'भन्नुहोस्',
  'बारेमा',
  'बारे',
]);

export function normalizeNewsRegion(raw: unknown): NewsRegion {
  if (raw === 'nepal' || raw === 'india' || raw === 'world') {
    return raw;
  }
  return DEFAULT_NEWS_REGION;
}

export function detectNewsIntent(query: string): boolean {
  const trimmed = query.trim();
  if (!trimmed) return false;
  return (
    NEWS_ENGLISH_RE.test(trimmed) ||
    NEWS_INDIC_SCRIPT_RE.test(trimmed) ||
    NEWS_ROMANIZED_RE.test(trimmed)
  );
}

export function inferNewsQueryLanguage(query: string, fallbackLang: SupportedLang): SupportedLang {
  const q = query.trim();
  if (!q) return fallbackLang;

  const hasDevanagari = /[\u0900-\u097F]/.test(q);
  if (hasDevanagari) {
    if (/(आजको|को\s|छ\b|भन्नुहोस्|नेपाल|ताजा\s*समाचार|मुख्य\s*समाचार)/.test(q)) {
      return 'ne';
    }
    if (/(आज\s*की|की\s|के\s|है|हैं|बता|खबर)/.test(q)) {
      return 'hi';
    }
    return fallbackLang === 'ne' ? 'ne' : 'hi';
  }

  if (/\b(aajako|aaja\s+ko|taja\s+samachar|taaja\s+samachar|samachar)\b/i.test(q)) {
    return 'ne';
  }
  if (/\b(aaj\s+ki|taza\s+khabar|taaza\s+khabar|khabar|khabrein)\b/i.test(q)) {
    return 'hi';
  }
  return fallbackLang;
}

export function extractNewsTopicWords(query: string): string[] {
  const normalized = query
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .replace(/[^\p{L}\p{M}\p{N}\s-]+/gu, ' ')
    .trim();
  if (!normalized) return [];

  const tokens = normalized.split(/\s+/).filter(Boolean);
  return tokens.filter((tok) => tok.length >= 2 && !NEWS_FILLER_WORDS.has(tok));
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function stripTags(input: string): string {
  return decodeHtmlEntities(input)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTagValue(block: string, tagName: string): string {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i');
  const m = block.match(re);
  return m ? m[1].trim() : '';
}

function extractAtomLink(block: string): string {
  const m = block.match(/<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\/?>/i);
  return m ? decodeHtmlEntities(m[1].trim()) : '';
}

function parseTimestampFromUrl(url: string): number | null {
  const m = url.match(/\/(20\d{2})\/(\d{2})\/(\d{2})\//);
  if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}T06:00:00+05:45`;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : null;
}

export function getKathmanduDateStr(timestampMs: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: LIMIT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(timestampMs));
  const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function getKathmanduNowLabel(nowMs = Date.now()): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: LIMIT_TIMEZONE,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(nowMs));
}

export function formatKathmanduRelativeAge(publishedAtMs: number, nowMs = Date.now()): string {
  const diffMs = Math.max(0, nowMs - publishedAtMs);
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;

  const diffHours = Math.floor(diffMins / 60);
  const todayNpt = getKathmanduDateStr(nowMs);
  const pubNpt = getKathmanduDateStr(publishedAtMs);
  if (diffHours < 24 && (todayNpt === pubNpt || diffHours < 18)) {
    return `${diffHours}h ago`;
  }

  const diffDays = Math.max(1, Math.floor(diffHours / 24));
  return `${diffDays}d ago`;
}

export function parseRssXml(
  xml: string,
  fallbackSource: string,
  nowMs = Date.now(),
): Omit<NewsItem, 'ageLabel'>[] {
  if (!xml || typeof xml !== 'string') return [];

  const blocks: string[] = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi);
  if (itemMatches && itemMatches.length > 0) {
    blocks.push(...itemMatches);
  } else {
    const entryMatches = xml.match(/<entry\b[\s\S]*?<\/entry>/gi);
    if (entryMatches) blocks.push(...entryMatches);
  }

  const results: Omit<NewsItem, 'ageLabel'>[] = [];
  for (const block of blocks) {
    let rawTitle = stripTags(extractTagValue(block, 'title'));
    if (!rawTitle) continue;

    let link = decodeHtmlEntities(extractTagValue(block, 'link'));
    if (!link) {
      link = extractAtomLink(block);
    }
    if (!link || !/^https?:\/\//i.test(link)) continue;

    const sourceTag = stripTags(extractTagValue(block, 'source'));
    let source = sourceTag || fallbackSource;

    // Clean Google News trailing " - Source Name" when source tag exists
    if (sourceTag) {
      const suffix = ` - ${sourceTag}`;
      if (rawTitle.endsWith(suffix)) {
        rawTitle = rawTitle.slice(0, -suffix.length).trim();
      }
    } else if (fallbackSource.startsWith('Google News')) {
      const dashIdx = rawTitle.lastIndexOf(' - ');
      if (dashIdx > 12) {
        source = rawTitle.slice(dashIdx + 3).trim() || fallbackSource;
        rawTitle = rawTitle.slice(0, dashIdx).trim();
      }
    }

    const rawPubDate =
      extractTagValue(block, 'pubDate') ||
      extractTagValue(block, 'dc:date') ||
      extractTagValue(block, 'published') ||
      extractTagValue(block, 'updated');
    const cleanPubDate = stripTags(rawPubDate);

    let publishedAt = cleanPubDate ? Date.parse(cleanPubDate) : Number.NaN;
    if (!Number.isFinite(publishedAt)) {
      publishedAt = parseTimestampFromUrl(link) ?? nowMs;
    }

    const rawSummary =
      extractTagValue(block, 'description') || extractTagValue(block, 'summary');
    const summary = stripTags(rawSummary).slice(0, 320);

    results.push({
      title: rawTitle,
      link,
      pubDate: cleanPubDate || new Date(publishedAt).toISOString(),
      publishedAt,
      source,
      summary,
    });
  }

  return results;
}

function tokenizeTitleForDedup(title: string): string[] {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]+/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function areTitlesSimilar(aTokens: string[], bTokens: string[]): boolean {
  if (aTokens.length === 0 || bTokens.length === 0) return false;
  const setA = new Set(aTokens);
  const setB = new Set(bTokens);
  let overlap = 0;
  for (const t of setA) {
    if (setB.has(t)) overlap++;
  }
  const union = setA.size + setB.size - overlap;
  const jaccard = union > 0 ? overlap / union : 0;
  const containment = overlap / Math.min(setA.size, setB.size);
  return jaccard >= 0.65 || (overlap >= 4 && containment >= 0.8);
}

export function deduplicateNewsItems<T extends { title: string; link: string }>(items: T[]): T[] {
  const kept: Array<{ item: T; tokens: string[] }> = [];
  const seenLinks = new Set<string>();

  for (const item of items) {
    const cleanLink = item.link.trim();
    if (seenLinks.has(cleanLink)) continue;

    const tokens = tokenizeTitleForDedup(item.title);
    const isDup = kept.some((existing) => areTitlesSimilar(existing.tokens, tokens));
    if (isDup) continue;

    seenLinks.add(cleanLink);
    kept.push({ item, tokens });
  }

  return kept.map((entry) => entry.item);
}

export function selectFeedsForQuery(
  region: NewsRegion,
  queryLang: SupportedLang,
  topicWords: string[],
): NewsFeedConfig[] {
  const regionalFeeds = [...(NEWS_FEEDS[region] ?? NEWS_FEEDS.nepal)];

  // Ensure appropriate language coverage for Hindi/Nepali queries even if region differs
  if (queryLang === 'hi') {
    for (const hiFeed of NEWS_FEEDS.india.filter((f) => f.lang === 'hi')) {
      if (!regionalFeeds.some((f) => f.id === hiFeed.id)) {
        regionalFeeds.push(hiFeed);
      }
    }
  } else if (queryLang === 'ne') {
    for (const neFeed of NEWS_FEEDS.nepal.filter((f) => f.lang === 'ne')) {
      if (!regionalFeeds.some((f) => f.id === neFeed.id)) {
        regionalFeeds.push(neFeed);
      }
    }
  }

  // Prioritize feeds matching the user's query language first
  regionalFeeds.sort((a, b) => {
    const aMatch = a.lang === queryLang ? 0 : 1;
    const bMatch = b.lang === queryLang ? 0 : 1;
    return aMatch - bMatch;
  });

  if (topicWords.length > 0) {
    regionalFeeds.unshift(buildGoogleNewsSearchFeed(topicWords.join(' '), region, queryLang));
  }

  return regionalFeeds;
}

export interface NewsServiceOptions {
  fetchFn?: typeof fetch;
  nowFn?: () => number;
  timeoutMs?: number;
  cacheTtlMs?: number;
}

interface CacheEntry {
  items: Omit<NewsItem, 'ageLabel'>[];
  fetchedAt: number;
}

export class NewsService {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly fetchFn: typeof fetch;
  private readonly nowFn: () => number;
  private readonly timeoutMs: number;
  private readonly cacheTtlMs: number;

  constructor(options: NewsServiceOptions = {}) {
    this.fetchFn = options.fetchFn ?? fetch;
    this.nowFn = options.nowFn ?? (() => Date.now());
    this.timeoutMs = options.timeoutMs ?? NEWS_FETCH_TIMEOUT_MS;
    this.cacheTtlMs = options.cacheTtlMs ?? NEWS_CACHE_TTL_MS;
  }

  clearCache(): void {
    this.cache.clear();
  }

  private async fetchSingleFeed(
    feed: NewsFeedConfig,
  ): Promise<{ items: Omit<NewsItem, 'ageLabel'>[]; fromCache: boolean }> {
    const now = this.nowFn();
    const cached = this.cache.get(feed.url);
    if (cached && now - cached.fetchedAt < this.cacheTtlMs) {
      return { items: cached.items, fromCache: true };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await this.fetchFn(feed.url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'AUREX-News/1.0' },
      });
      if (!res.ok) {
        return { items: cached?.items ?? [], fromCache: false };
      }
      const xml = await res.text();
      const parsed = parseRssXml(xml, feed.name, now);
      if (parsed.length > 0) {
        this.cache.set(feed.url, { items: parsed, fetchedAt: now });
      }
      return { items: parsed, fromCache: false };
    } catch {
      return { items: cached?.items ?? [], fromCache: false };
    } finally {
      clearTimeout(timer);
    }
  }

  async getNewsForQuery(params: {
    query: string;
    region: NewsRegion;
    lang: SupportedLang;
  }): Promise<NewsFetchResult> {
    const now = this.nowFn();
    const queryLang = inferNewsQueryLanguage(params.query, params.lang);
    const topicWords = extractNewsTopicWords(params.query);
    const feeds = selectFeedsForQuery(params.region, queryLang, topicWords);

    const feedResults = await Promise.all(feeds.map((feed) => this.fetchSingleFeed(feed)));

    let cacheHits = 0;
    let networkFetches = 0;
    const rawItems: Omit<NewsItem, 'ageLabel'>[] = [];
    for (const r of feedResults) {
      if (r.fromCache) cacheHits++;
      else networkFetches++;
      rawItems.push(...r.items);
    }

    // Sort newest first across all feeds
    rawItems.sort((a, b) => b.publishedAt - a.publishedAt);

    // Filter by query topic words when user asked about a specific topic
    let filtered = rawItems;
    if (topicWords.length > 0) {
      const minMatches = topicWords.length >= 3 ? 2 : topicWords.length;
      filtered = rawItems.filter((item) => {
        const haystack = `${item.title} ${item.summary} ${item.source}`.toLowerCase();
        let hits = 0;
        for (const word of topicWords) {
          if (haystack.includes(word)) hits++;
        }
        return hits >= minMatches;
      });
    }

    const deduped = deduplicateNewsItems(filtered).slice(0, NEWS_MAX_ITEMS);
    const items: NewsItem[] = deduped.map((item) => ({
      ...item,
      ageLabel: formatKathmanduRelativeAge(item.publishedAt, now),
    }));

    const sources: NewsSourcePayload[] = items.map((item) => ({
      url: item.link,
      title: item.title,
      sourceName: item.source,
      ageLabel: item.ageLabel,
      publishedAt: item.publishedAt,
    }));

    return {
      items,
      sources,
      topicQuery: topicWords.join(' '),
      queryLang,
      region: params.region,
      cacheHits,
      networkFetches,
    };
  }
}

export const newsService = new NewsService();

export const STRICT_NEWS_SYSTEM_RULE =
  "Answer ONLY from these items. Summarize each in 1-2 sentences in your own words, in the user's language, mention the source name and how old the item is. If nothing relevant is found, say so. Never invent news. Never copy article text.";

export function buildNewsContextMessage(params: {
  items: NewsItem[];
  region: NewsRegion;
  queryLang: SupportedLang;
  nowMs?: number;
}): string {
  const nowStr = getKathmanduNowLabel(params.nowMs ?? Date.now());
  const regionLabel =
    params.region === 'nepal' ? 'Nepal' : params.region === 'india' ? 'India' : 'World';

  if (params.items.length === 0) {
    return [
      `Current time (${LIMIT_TIMEZONE}): ${nowStr}. Selected News region: ${regionLabel}. Preferred response language: ${params.queryLang}.`,
      STRICT_NEWS_SYSTEM_RULE,
      'AVAILABLE NEWS ITEMS: NONE (0 recent matching items were found in the feeds). State clearly in the user’s language that no recent news items were found for this topic right now.',
    ].join('\n\n');
  }

  const lines = params.items.map((item, idx) => {
    const contextPart = item.summary ? ` | Context: ${item.summary}` : '';
    return `[${idx + 1}] Title: ${item.title} | Source: ${item.source} | Age: ${item.ageLabel} | Link: ${item.link}${contextPart}`;
  });

  return [
    `Current time (${LIMIT_TIMEZONE}): ${nowStr}. Selected News region: ${regionLabel}. Preferred response language: ${params.queryLang}.`,
    STRICT_NEWS_SYSTEM_RULE,
    'AVAILABLE NEWS ITEMS:',
    ...lines,
  ].join('\n');
}
