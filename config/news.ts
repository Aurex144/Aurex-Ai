import type { SupportedLang } from '../server/lib/limits.ts';

export type NewsRegion = 'nepal' | 'india' | 'world';

export const DEFAULT_NEWS_REGION: NewsRegion = 'nepal';
export const GROUNDING_ENABLED = false;
export const NEWS_FETCH_TIMEOUT_MS = 4000;
export const NEWS_CACHE_TTL_MS = 15 * 60 * 1000;
export const NEWS_MAX_ITEMS = 12;

export interface NewsFeedConfig {
  id: string;
  name: string;
  url: string;
  region: NewsRegion;
  lang: SupportedLang;
}

// Every feed URL below was verified live (HTTP 200 valid RSS/Atom XML); dead feeds were dropped.
export const NEWS_FEEDS: Record<NewsRegion, NewsFeedConfig[]> = {
  nepal: [
    {
      id: 'bbc_nepali',
      name: 'BBC Nepali',
      url: 'https://feeds.bbci.co.uk/nepali/rss.xml',
      region: 'nepal',
      lang: 'ne',
    },
    {
      id: 'onlinekhabar_ne',
      name: 'Onlinekhabar',
      url: 'https://www.onlinekhabar.com/feed',
      region: 'nepal',
      lang: 'ne',
    },
    {
      id: 'kathmandu_post',
      name: 'The Kathmandu Post',
      url: 'https://kathmandupost.com/rss',
      region: 'nepal',
      lang: 'en',
    },
    {
      id: 'onlinekhabar_en',
      name: 'Onlinekhabar English',
      url: 'https://english.onlinekhabar.com/feed',
      region: 'nepal',
      lang: 'en',
    },
    {
      id: 'google_news_np',
      name: 'Google News Nepal',
      url: 'https://news.google.com/rss?hl=en-NP&gl=NP&ceid=NP:en',
      region: 'nepal',
      lang: 'en',
    },
  ],
  india: [
    {
      id: 'bbc_hindi',
      name: 'BBC Hindi',
      url: 'https://feeds.bbci.co.uk/hindi/rss.xml',
      region: 'india',
      lang: 'hi',
    },
    {
      id: 'google_news_in_hi',
      name: 'Google News Hindi',
      url: 'https://news.google.com/rss?hl=hi&gl=IN&ceid=IN:hi',
      region: 'india',
      lang: 'hi',
    },
    {
      id: 'the_hindu',
      name: 'The Hindu',
      url: 'https://www.thehindu.com/news/national/feeder/default.rss',
      region: 'india',
      lang: 'en',
    },
    {
      id: 'ndtv_india',
      name: 'NDTV',
      url: 'https://feeds.feedburner.com/ndtvnews-india-news',
      region: 'india',
      lang: 'en',
    },
    {
      id: 'google_news_in_en',
      name: 'Google News India',
      url: 'https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en',
      region: 'india',
      lang: 'en',
    },
  ],
  world: [
    {
      id: 'bbc_world',
      name: 'BBC World',
      url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
      region: 'world',
      lang: 'en',
    },
    {
      id: 'google_news_world',
      name: 'Google News World',
      url: 'https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en',
      region: 'world',
      lang: 'en',
    },
  ],
};

export function buildGoogleNewsSearchFeed(
  topicQuery: string,
  region: NewsRegion,
  lang: SupportedLang,
): NewsFeedConfig {
  const encoded = encodeURIComponent(topicQuery.trim());
  let localeParams = 'hl=en-US&gl=US&ceid=US:en';
  if (lang === 'hi') {
    localeParams = 'hl=hi&gl=IN&ceid=IN:hi';
  } else if (region === 'nepal') {
    localeParams = 'hl=en-NP&gl=NP&ceid=NP:en';
  } else if (region === 'india') {
    localeParams = 'hl=en-IN&gl=IN&ceid=IN:en';
  }

  return {
    id: `google_search_${region}_${lang}`,
    name: 'Google News',
    url: `https://news.google.com/rss/search?q=${encoded}&${localeParams}`,
    region,
    lang,
  };
}
