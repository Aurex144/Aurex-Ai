import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildNewsContextMessage,
  deduplicateNewsItems,
  detectNewsIntent,
  extractNewsTopicWords,
  formatKathmanduRelativeAge,
  inferNewsQueryLanguage,
  NewsService,
  parseRssXml,
  STRICT_NEWS_SYSTEM_RULE,
} from './news.ts';

test('detectNewsIntent detects English, Hindi, Hinglish, and Nepali news queries without breaking normal chat', () => {
  assert.equal(detectNewsIntent("Today's top news"), true);
  assert.equal(detectNewsIntent('aaj ki khabar'), true);
  assert.equal(detectNewsIntent('आजको ताजा समाचार के छ?'), true);
  assert.equal(detectNewsIntent('latest news about Nepal budget'), true);
  assert.equal(detectNewsIntent('आज की मुख्य खबरें बताओ'), true);

  assert.equal(detectNewsIntent('Explain how solar panels generate electricity.'), false);
  assert.equal(detectNewsIntent('Suggest 3 vegetarian meals I can cook today.'), false);
  assert.equal(detectNewsIntent('Help me debug this TypeScript error.'), false);
});

test('inferNewsQueryLanguage detects Hinglish/Hindi and Nepali accurately', () => {
  assert.equal(inferNewsQueryLanguage('aaj ki khabar', 'en'), 'hi');
  assert.equal(inferNewsQueryLanguage('आजको ताजा समाचार के छ?', 'en'), 'ne');
  assert.equal(inferNewsQueryLanguage("Today's top news", 'en'), 'en');
});

test('extractNewsTopicWords strips generic news filler words and keeps specific topics', () => {
  assert.deepEqual(extractNewsTopicWords("Today's top news"), []);
  assert.deepEqual(extractNewsTopicWords('aaj ki khabar'), []);
  assert.deepEqual(extractNewsTopicWords('आजको ताजा समाचार के छ?'), []);
  assert.deepEqual(extractNewsTopicWords('latest news about xyzzzyplugh99'), ['xyzzzyplugh99']);
  assert.deepEqual(extractNewsTopicWords('Nepal cricket news'), ['nepal', 'cricket']);
});

test('parseRssXml parses CDATA, entities, source tags, and deduplicates similar headlines', () => {
  const now = Date.parse('2026-12-16T12:00:00Z');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0"><channel>
    <item>
      <title><![CDATA[Kathmandu metro plan moves forward &amp; gains cabinet approval - The Kathmandu Post]]></title>
      <link>https://example.com/1</link>
      <pubDate>Wed, 16 Dec 2026 10:00:00 +0000</pubDate>
      <source url="https://kathmandupost.com">The Kathmandu Post</source>
      <description><![CDATA[<p>Cabinet approved the initial feasibility budget.</p>]]></description>
    </item>
    <item>
      <title>Kathmandu metro plan moves forward and gains cabinet approval</title>
      <link>https://example.com/2</link>
      <pubDate>Wed, 16 Dec 2026 09:30:00 +0000</pubDate>
      <description>Duplicate story from another feed.</description>
    </item>
  </channel></rss>`;

  const parsed = parseRssXml(xml, 'Google News', now);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].source, 'The Kathmandu Post');
  assert.equal(
    parsed[0].title,
    'Kathmandu metro plan moves forward & gains cabinet approval',
  );

  const deduped = deduplicateNewsItems(parsed);
  assert.equal(deduped.length, 1);
  assert.equal(formatKathmanduRelativeAge(parsed[0].publishedAt, now), '2h ago');
});

test('NewsService tolerates failed feeds and continues serving working feeds', async () => {
  const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0"><channel>
    <item>
      <title>Parliament opens winter session in Kathmandu</title>
      <link>https://feeds.example.org/nepal-1</link>
      <pubDate>Wed, 16 Dec 2026 10:00:00 +0000</pubDate>
      <description>Lawmakers gathered for the opening session.</description>
    </item>
  </channel></rss>`;

  const mockFetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('onlinekhabar')) {
      throw new Error('ECONNRESET');
    }
    return new Response(sampleXml, { status: 200 });
  }) as typeof fetch;

  const service = new NewsService({
    fetchFn: mockFetch,
    nowFn: () => Date.parse('2026-12-16T12:00:00Z'),
  });

  const res = await service.getNewsForQuery({
    query: "Today's top news",
    region: 'nepal',
    lang: 'en',
  });
  assert.ok(res.items.length >= 1);
  assert.ok(res.sources.length >= 1);
});

test('NewsService caches feeds for 15 minutes without refetching and isolates unknown topics', async () => {
  let currentNow = Date.parse('2026-12-16T12:00:00Z');
  let fetchCalls = 0;

  const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0"><channel>
    <item>
      <title>Parliament opens winter session in Kathmandu</title>
      <link>https://feeds.example.org/nepal-1</link>
      <pubDate>Wed, 16 Dec 2026 10:00:00 +0000</pubDate>
      <description>Lawmakers gathered for the opening session.</description>
    </item>
    <item>
      <title>Pokhara solar grid expands capacity by 40MW</title>
      <link>https://feeds.example.org/nepal-2</link>
      <pubDate>Wed, 16 Dec 2026 09:00:00 +0000</pubDate>
      <description>Clean energy milestone in western Nepal.</description>
    </item>
  </channel></rss>`;

  const mockFetch = (async (input: RequestInfo | URL) => {
    fetchCalls++;
    const url = String(input);
    if (url.includes('search?q=')) {
      return new Response('<rss><channel></channel></rss>', { status: 200 });
    }
    return new Response(sampleXml, { status: 200 });
  }) as typeof fetch;

  const service = new NewsService({
    fetchFn: mockFetch,
    nowFn: () => currentNow,
    cacheTtlMs: 15 * 60 * 1000,
  });

  const first = await service.getNewsForQuery({
    query: "Today's top news",
    region: 'nepal',
    lang: 'en',
  });
  assert.ok(first.items.length >= 2);
  const callsAfterFirst = fetchCalls;
  assert.ok(callsAfterFirst > 0);

  // Second news request within 15 minutes must NOT refetch cached feeds
  currentNow += 5 * 60 * 1000;
  const second = await service.getNewsForQuery({
    query: "Today's top news",
    region: 'nepal',
    lang: 'en',
  });
  assert.equal(fetchCalls, callsAfterFirst);
  assert.equal(second.networkFetches, 0);
  assert.ok(second.cacheHits > 0);

  // Unknown topic yields 0 items and builds strict empty-items instruction
  const unknown = await service.getNewsForQuery({
    query: 'latest news about xyzzzyplugh99',
    region: 'nepal',
    lang: 'en',
  });
  assert.equal(unknown.items.length, 0);
  const ctx = buildNewsContextMessage({
    items: unknown.items,
    region: 'nepal',
    queryLang: 'en',
    nowMs: currentNow,
  });
  assert.ok(ctx.includes(STRICT_NEWS_SYSTEM_RULE));
  assert.match(ctx, /NONE/);
});
