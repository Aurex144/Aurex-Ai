import type { ConnectorCredentials, ConnectorId } from '../../client/src/lib/connectors.ts';
import {
  isSafePublicUrl,
  safeFetch,
  wrapUntrustedExternalData,
} from '../intelligence/security.ts';

function isBlockedPrivateUrl(rawUrl: string): boolean {
  return !isSafePublicUrl(rawUrl);
}

async function fetchJsonWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 9000,
): Promise<{ ok: boolean; status: number; data: unknown; text: string }> {
  const headers: Record<string, string> = {};
  if (init.headers) {
    if (init.headers instanceof Headers) {
      init.headers.forEach((v, k) => {
        headers[k] = v;
      });
    } else if (Array.isArray(init.headers)) {
      for (const [k, v] of init.headers) headers[k] = v;
    } else {
      Object.assign(headers, init.headers);
    }
  }
  const res = await safeFetch(url, {
    method: init.method,
    headers,
    body: typeof init.body === 'string' ? init.body : undefined,
    timeoutMs,
    maxRedirects: 3,
    maxResponseBytes: 512 * 1024,
  });
  let data: unknown = null;
  try {
    data = JSON.parse(res.text);
  } catch {
    data = null;
  }
  return { ok: res.ok, status: res.status, data, text: res.text };
}

export async function verifyConnectorCredentials(
  id: ConnectorId,
  creds: ConnectorCredentials,
): Promise<{ ok: boolean; accountLabel?: string; error?: string }> {
  try {
    if (id === 'github') {
      const token = creds.token?.trim();
      if (!token) {
        return { ok: true, accountLabel: 'Public GitHub API' };
      }
      const res = await fetchJsonWithTimeout('https://api.github.com/user', {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'AUREX-Connector',
        },
      });
      if (!res.ok) {
        return { ok: false, error: `GitHub rejected token (HTTP ${res.status}).` };
      }
      const login = (res.data as { login?: string })?.login;
      return { ok: true, accountLabel: login ? `@${login}` : 'GitHub Connected' };
    }

    if (id === 'notion') {
      const token = creds.token?.trim();
      if (!token) return { ok: false, error: 'Notion integration token is required.' };
      const res = await fetchJsonWithTimeout('https://api.notion.com/v1/users/me', {
        headers: {
          Authorization: `Bearer ${token}`,
          'Notion-Version': '2022-06-28',
        },
      });
      if (!res.ok) {
        return { ok: false, error: `Notion verification failed (HTTP ${res.status}).` };
      }
      const name = (res.data as { name?: string })?.name;
      return { ok: true, accountLabel: name || 'Notion Connected' };
    }

    if (id === 'linear') {
      const token = creds.token?.trim();
      if (!token) return { ok: false, error: 'Linear API key is required.' };
      const res = await fetchJsonWithTimeout('https://api.linear.app/graphql', {
        method: 'POST',
        headers: {
          Authorization: token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: '{ viewer { id name email } }' }),
      });
      const viewer = (res.data as { data?: { viewer?: { name?: string; email?: string } } })?.data
        ?.viewer;
      if (!res.ok || !viewer) {
        return { ok: false, error: `Linear verification failed (HTTP ${res.status}).` };
      }
      return { ok: true, accountLabel: viewer.name || viewer.email || 'Linear Connected' };
    }

    if (id === 'slack') {
      const token = creds.token?.trim();
      if (!token) return { ok: false, error: 'Slack OAuth token is required.' };
      const res = await fetchJsonWithTimeout('https://slack.com/api/auth.test', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      });
      const slackData = res.data as { ok?: boolean; team?: string; user?: string; error?: string };
      if (!res.ok || !slackData?.ok) {
        return {
          ok: false,
          error: `Slack verification failed: ${slackData?.error || `HTTP ${res.status}`}`,
        };
      }
      return {
        ok: true,
        accountLabel: slackData.team ? `${slackData.team}` : 'Slack Connected',
      };
    }

    if (id === 'custom_api') {
      const rawUrl = creds.url?.trim() || '';
      if (!rawUrl || isBlockedPrivateUrl(rawUrl)) {
        return { ok: false, error: 'Please enter a valid public https:// endpoint URL.' };
      }
      const testUrl = rawUrl.replace(/\{query\}/g, 'test');
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (creds.token?.trim()) {
        headers.Authorization = `Bearer ${creds.token.trim()}`;
      }
      const res = await fetchJsonWithTimeout(testUrl, { headers });
      if (!res.ok) {
        return { ok: false, error: `Endpoint responded with HTTP ${res.status}.` };
      }
      const host = new URL(rawUrl).hostname;
      return { ok: true, accountLabel: host };
    }

    return { ok: true, accountLabel: 'Active' };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Verification request failed.',
    };
  }
}

export type GeminiToolDeclaration =
  | { type: 'google_search' }
  | { type: 'url_context' }
  | {
      type: 'function';
      name: string;
      description: string;
      parameters: {
        type: 'object';
        properties: Record<string, unknown>;
        required?: string[];
      };
    };

export function getGeminiToolDeclarations(
  enabledConnectors: ConnectorId[],
  options: { useFunctionFallbackForBuiltins?: boolean } = {},
): GeminiToolDeclaration[] {
  const set = new Set<ConnectorId>(enabledConnectors);
  const tools: GeminiToolDeclaration[] = [];

  if (set.has('web_search')) {
    if (options.useFunctionFallbackForBuiltins) {
      tools.push({
        type: 'function',
        name: 'search_live_web',
        description: 'Search the live web for current information, news, facts, and URLs.',
        parameters: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: 'Search query string.',
            },
          },
          required: ['query'],
        },
      });
    } else {
      tools.push({ type: 'google_search' });
    }
  }
  if (set.has('url_reader')) {
    if (options.useFunctionFallbackForBuiltins) {
      tools.push({
        type: 'function',
        name: 'read_web_page',
        description: 'Fetch and read the text content of a public HTTPS web page URL.',
        parameters: {
          type: 'object',
          properties: {
            url: {
              type: 'string',
              description: 'Full public https:// URL to read.',
            },
          },
          required: ['url'],
        },
      });
    } else {
      tools.push({ type: 'url_context' });
    }
  }

  if (set.has('github')) {
    tools.push({
      type: 'function',
      name: 'github_search',
      description: 'Search live GitHub repositories or fetch issues from a repository.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Search query (e.g. "react glassmorphism" or "owner/repo").',
          },
          repo: {
            type: 'string',
            description: 'Optional owner/repo to list open issues instead of searching repos.',
          },
        },
        required: ['query'],
      },
    });
  }

  if (set.has('weather')) {
    tools.push({
      type: 'function',
      name: 'get_live_weather',
      description: 'Get live current weather and multi-day forecast for any city.',
      parameters: {
        type: 'object',
        properties: {
          city: {
            type: 'string',
            description: 'City name (e.g. "Kathmandu", "New Delhi", "Tokyo").',
          },
        },
        required: ['city'],
      },
    });
  }

  if (set.has('wikipedia')) {
    tools.push({
      type: 'function',
      name: 'search_wikipedia',
      description: 'Search Wikipedia and get live encyclopedia article summaries.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Topic or article title to search on Wikipedia.',
          },
        },
        required: ['query'],
      },
    });
  }

  if (set.has('hackernews')) {
    tools.push({
      type: 'function',
      name: 'get_hackernews_stories',
      description: 'Fetch live top stories and links from Hacker News.',
      parameters: {
        type: 'object',
        properties: {
          limit: {
            type: 'number',
            description: 'Number of top stories to return (1 to 10).',
          },
        },
      },
    });
  }

  if (set.has('huggingface')) {
    tools.push({
      type: 'function',
      name: 'search_huggingface',
      description: 'Search live models or datasets on Hugging Face Hub.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Search keyword for models or datasets.',
          },
        },
        required: ['query'],
      },
    });
  }

  if (set.has('notion')) {
    tools.push({
      type: 'function',
      name: 'search_notion',
      description: 'Search connected Notion pages and databases.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Search text for Notion pages/databases.',
          },
        },
        required: ['query'],
      },
    });
  }

  if (set.has('linear')) {
    tools.push({
      type: 'function',
      name: 'search_linear_issues',
      description: 'Search issues in connected Linear workspace.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Issue title or keyword to search in Linear.',
          },
        },
        required: ['query'],
      },
    });
  }

  if (set.has('slack')) {
    tools.push({
      type: 'function',
      name: 'list_slack_channels',
      description: 'List public/private channels in connected Slack workspace.',
      parameters: {
        type: 'object',
        properties: {},
      },
    });
  }

  if (set.has('custom_api')) {
    tools.push({
      type: 'function',
      name: 'query_custom_api',
      description: 'Query the user-connected custom REST / MCP JSON endpoint.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Search query string to pass to the custom API endpoint.',
          },
        },
        required: ['query'],
      },
    });
  }

  return tools;
}

export async function executeConnectorTool(
  toolName: string,
  args: Record<string, unknown>,
  creds: Partial<Record<ConnectorId, ConnectorCredentials>>,
): Promise<unknown> {
  try {
    if (toolName === 'github_search') {
      const token = creds.github?.token?.trim();
      const headers: Record<string, string> = {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'AUREX-Assistant',
      };
      if (token) headers.Authorization = `Bearer ${token}`;

      const repo = typeof args.repo === 'string' ? args.repo.trim() : '';
      if (repo && repo.includes('/')) {
        const res = await fetchJsonWithTimeout(
          `https://api.github.com/repos/${encodeURIComponent(repo.split('/')[0])}/${encodeURIComponent(repo.split('/')[1])}/issues?per_page=6&state=open`,
          { headers },
        );
        if (!res.ok) return { error: `GitHub returned HTTP ${res.status}` };
        const issues = Array.isArray(res.data)
          ? res.data.slice(0, 6).map((i: Record<string, unknown>) => ({
              number: i.number,
              title: i.title,
              state: i.state,
              url: i.html_url,
            }))
          : [];
        return { repo, issues };
      }

      const q = String(args.query || 'ai').trim();
      const res = await fetchJsonWithTimeout(
        `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&per_page=5&sort=stars`,
        { headers },
      );
      if (!res.ok) return { error: `GitHub search failed (HTTP ${res.status})` };
      const items = ((res.data as { items?: Array<Record<string, unknown>> })?.items ?? [])
        .slice(0, 5)
        .map((r) => ({
          full_name: r.full_name,
          description: r.description,
          stars: r.stargazers_count,
          language: r.language,
          url: r.html_url,
        }));
      return { repositories: items };
    }

    if (toolName === 'get_live_weather') {
      const city = String(args.city || 'Kathmandu').trim();
      const geo = await fetchJsonWithTimeout(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`,
      );
      const place = (
        geo.data as {
          results?: Array<{ name: string; country: string; latitude: number; longitude: number }>;
        }
      )?.results?.[0];
      if (!place) return { error: `City "${city}" not found.` };

      const weather = await fetchJsonWithTimeout(
        `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=5`,
      );
      return {
        location: `${place.name}, ${place.country}`,
        ...(typeof weather.data === 'object' && weather.data ? weather.data : {}),
      };
    }

    if (toolName === 'search_wikipedia') {
      const q = String(args.query || '').trim();
      const search = await fetchJsonWithTimeout(
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&format=json&srlimit=3`,
        { headers: { 'User-Agent': 'AUREX-Assistant/1.0' } },
      );
      const hits =
        (search.data as { query?: { search?: Array<{ title: string }> } })?.query?.search ?? [];
      if (hits.length === 0) return { results: [] };
      const topTitle = hits[0].title;
      const summary = await fetchJsonWithTimeout(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topTitle)}`,
        { headers: { 'User-Agent': 'AUREX-Assistant/1.0' } },
      );
      const s = summary.data as {
        title?: string;
        extract?: string;
        content_urls?: { desktop?: { page?: string } };
      };
      return {
        title: s?.title || topTitle,
        summary: s?.extract || '',
        url: s?.content_urls?.desktop?.page,
        relatedTitles: hits.map((h) => h.title),
      };
    }

    if (toolName === 'get_hackernews_stories') {
      const limit = Math.min(Math.max(Number(args.limit) || 6, 1), 10);
      const idsRes = await fetchJsonWithTimeout(
        'https://hacker-news.firebaseio.com/v0/topstories.json',
      );
      const ids = Array.isArray(idsRes.data) ? (idsRes.data as number[]).slice(0, limit) : [];
      const stories = await Promise.all(
        ids.map(async (id) => {
          const item = await fetchJsonWithTimeout(
            `https://hacker-news.firebaseio.com/v0/item/${id}.json`,
          );
          const d = item.data as { title?: string; url?: string; score?: number; by?: string };
          return {
            title: d?.title,
            url: d?.url || `https://news.ycombinator.com/item?id=${id}`,
            score: d?.score,
            by: d?.by,
          };
        }),
      );
      return { topStories: stories };
    }

    if (toolName === 'search_huggingface') {
      const q = String(args.query || 'llm').trim();
      const res = await fetchJsonWithTimeout(
        `https://huggingface.co/api/models?search=${encodeURIComponent(q)}&limit=5&sort=downloads&direction=-1`,
      );
      const models = Array.isArray(res.data)
        ? res.data.slice(0, 5).map((m: Record<string, unknown>) => ({
            id: m.id,
            downloads: m.downloads,
            likes: m.likes,
            pipeline_tag: m.pipeline_tag,
            url: `https://huggingface.co/${String(m.id || '')}`,
          }))
        : [];
      return { models };
    }

    if (toolName === 'search_notion') {
      const token = creds.notion?.token?.trim();
      if (!token) return { error: 'Notion is not connected with an integration token yet.' };
      const res = await fetchJsonWithTimeout('https://api.notion.com/v1/search', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Notion-Version': '2022-06-28',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: String(args.query || ''), page_size: 6 }),
      });
      if (!res.ok) return { error: `Notion search failed (HTTP ${res.status})` };
      return res.data;
    }

    if (toolName === 'search_linear_issues') {
      const token = creds.linear?.token?.trim();
      if (!token) return { error: 'Linear API key is not configured.' };
      const q = String(args.query || '');
      const res = await fetchJsonWithTimeout('https://api.linear.app/graphql', {
        method: 'POST',
        headers: {
          Authorization: token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query: `query($filter: IssueFilter) { issues(first: 6, filter: $filter) { nodes { identifier title state { name } priority url } } }`,
          variables: q ? { filter: { title: { containsIgnoreCase: q } } } : {},
        }),
      });
      return res.data;
    }

    if (toolName === 'list_slack_channels') {
      const token = creds.slack?.token?.trim();
      if (!token) return { error: 'Slack token is not configured.' };
      const res = await fetchJsonWithTimeout(
        'https://slack.com/api/conversations.list?limit=15&types=public_channel,private_channel',
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      return res.data;
    }

    if (toolName === 'query_custom_api') {
      const rawUrl = creds.custom_api?.url?.trim() || '';
      if (!rawUrl || isBlockedPrivateUrl(rawUrl)) {
        return { error: 'No valid custom API URL connected.' };
      }
      const q = encodeURIComponent(String(args.query || ''));
      const targetUrl = rawUrl.includes('{query}')
        ? rawUrl.replace(/\{query\}/g, q)
        : `${rawUrl}${rawUrl.includes('?') ? '&' : '?'}q=${q}`;
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (creds.custom_api?.token?.trim()) {
        headers.Authorization = `Bearer ${creds.custom_api.token.trim()}`;
      }
      const res = await fetchJsonWithTimeout(targetUrl, { headers });
      return res.data ?? { text: res.text.slice(0, 3000) };
    }

    if (toolName === 'search_live_web') {
      const q = String(args.query || '').trim();
      if (!q) return { results: [] };

      const [ddgRes, wikiRes] = await Promise.all([
        fetchJsonWithTimeout(
          `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`,
        ).catch(() => null),
        fetchJsonWithTimeout(
          `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&format=json&srlimit=4`,
          { headers: { 'User-Agent': 'AUREX-Assistant/1.0' } },
        ).catch(() => null),
      ]);

      const ddg = (ddgRes?.data ?? {}) as {
        AbstractText?: string;
        AbstractURL?: string;
        Heading?: string;
        Answer?: string;
        RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
      };

      const wikiHits = (
        (wikiRes?.data as { query?: { search?: Array<{ title: string; snippet?: string }> } })
          ?.query?.search ?? []
      ).map((h) => ({
        title: h.title,
        snippet: String(h.snippet || '').replace(/<[^>]+>/g, ''),
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(h.title.replace(/ /g, '_'))}`,
      }));

      const related = (ddg.RelatedTopics ?? [])
        .filter((t) => t?.Text && t?.FirstURL)
        .slice(0, 4)
        .map((t) => ({ snippet: t.Text, url: t.FirstURL }));

      return {
        query: q,
        instantAnswer: ddg.Answer || ddg.AbstractText || undefined,
        instantUrl: ddg.AbstractURL || undefined,
        related,
        wikipedia: wikiHits,
      };
    }

    if (toolName === 'read_web_page') {
      const rawUrl = String(args.url || '').trim();
      if (!rawUrl || isBlockedPrivateUrl(rawUrl)) {
        return { error: 'Invalid or blocked private URL.' };
      }
      const res = await fetchJsonWithTimeout(rawUrl, {
        headers: { 'User-Agent': 'AUREX-Assistant/1.0', Accept: 'text/html,application/json,text/plain' },
      });
      if (!res.ok) return { error: `Failed to fetch URL (HTTP ${res.status}).` };
      const plain = res.text
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 8000);
      return {
        url: rawUrl,
        content: wrapUntrustedExternalData('read_web_page', plain, 8000),
      };
    }

    return { error: `Unknown connector tool: ${toolName}` };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Connector execution failed.' };
  }
}

export function getConnectorLabelForTool(toolName: string): string {
  switch (toolName) {
    case 'search_live_web':
      return 'Web Search';
    case 'read_web_page':
      return 'Web Page Reader';
    case 'github_search':
      return 'GitHub';
    case 'get_live_weather':
      return 'Live Weather';
    case 'search_wikipedia':
      return 'Wikipedia';
    case 'get_hackernews_stories':
      return 'Hacker News';
    case 'search_huggingface':
      return 'Hugging Face';
    case 'search_notion':
      return 'Notion';
    case 'search_linear_issues':
      return 'Linear';
    case 'list_slack_channels':
      return 'Slack';
    case 'query_custom_api':
      return 'Custom Endpoint';
    default:
      return toolName;
  }
}
