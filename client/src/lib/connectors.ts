export type ConnectorId =
  | 'web_search'
  | 'url_reader'
  | 'github'
  | 'weather'
  | 'wikipedia'
  | 'hackernews'
  | 'huggingface'
  | 'notion'
  | 'linear'
  | 'slack'
  | 'custom_api';

export type ConnectorCategory = 'all' | 'connected' | 'search' | 'knowledge' | 'developer' | 'productivity';

export interface ConnectorDefinition {
  id: ConnectorId;
  name: string;
  description: string;
  category: Exclude<ConnectorCategory, 'all' | 'connected'>;
  requiresToken?: boolean;
  optionalToken?: boolean;
  requiresUrl?: boolean;
  tokenLabel?: string;
  tokenPlaceholder?: string;
  urlLabel?: string;
  urlPlaceholder?: string;
  setupHint?: string;
}

export interface ConnectorCredentials {
  token?: string;
  url?: string;
  accountLabel?: string;
}

export interface SkillDefinition {
  id: string;
  name: string;
  description: string;
  category: 'writing' | 'coding' | 'learning' | 'analysis';
  instruction: string;
}

export const CONNECTOR_CATALOG: ConnectorDefinition[] = [
  {
    id: 'web_search',
    name: 'Web Search',
    description: 'Live Google Search grounding with real-time web answers and citations.',
    category: 'search',
  },
  {
    id: 'url_reader',
    name: 'Web Page Reader',
    description: 'Fetch and analyze live web pages from any URL pasted in chat.',
    category: 'search',
  },
  {
    id: 'github',
    name: 'GitHub',
    description: 'Search repositories, inspect issues, and browse open-source projects live.',
    category: 'developer',
    optionalToken: true,
    tokenLabel: 'Personal Access Token (optional)',
    tokenPlaceholder: 'ghp_... or github_pat_...',
    setupHint: 'Works immediately on public repos. Add a token for private repos & higher limits.',
  },
  {
    id: 'weather',
    name: 'Live Weather',
    description: 'Real-time weather conditions and 5-day forecasts for any city via Open-Meteo.',
    category: 'knowledge',
  },
  {
    id: 'wikipedia',
    name: 'Wikipedia',
    description: 'Look up verified encyclopedic summaries and topics live from Wikipedia.',
    category: 'knowledge',
  },
  {
    id: 'hackernews',
    name: 'Hacker News',
    description: 'Browse live top and trending tech discussions, launches, and links.',
    category: 'knowledge',
  },
  {
    id: 'huggingface',
    name: 'Hugging Face Hub',
    description: 'Search open-source AI models, downloads, and datasets in real time.',
    category: 'developer',
  },
  {
    id: 'notion',
    name: 'Notion',
    description: 'Search pages and databases inside your Notion workspace.',
    category: 'productivity',
    requiresToken: true,
    tokenLabel: 'Notion Internal Integration Token',
    tokenPlaceholder: 'ntn_... or secret_...',
    setupHint: 'Create an internal integration at notion.so/my-integrations and share pages with it.',
  },
  {
    id: 'linear',
    name: 'Linear',
    description: 'Search live Linear issues, priorities, and team roadmaps.',
    category: 'productivity',
    requiresToken: true,
    tokenLabel: 'Linear Personal API Key',
    tokenPlaceholder: 'lin_api_...',
    setupHint: 'Generate a personal API key under Linear Settings → Security & access.',
  },
  {
    id: 'slack',
    name: 'Slack',
    description: 'List Slack channels and inspect recent workspace conversations.',
    category: 'productivity',
    requiresToken: true,
    tokenLabel: 'Slack Bot / User OAuth Token',
    tokenPlaceholder: 'xoxb-... or xoxp-...',
    setupHint: 'Paste a Slack token with channels:read scope to connect your workspace.',
  },
  {
    id: 'custom_api',
    name: 'Custom REST / MCP Endpoint',
    description: 'Connect any live HTTPS JSON API or MCP search endpoint with optional Bearer auth.',
    category: 'developer',
    requiresUrl: true,
    optionalToken: true,
    urlLabel: 'Endpoint URL (use {query} placeholder or ?q=)',
    urlPlaceholder: 'https://api.example.com/search?q={query}',
    tokenLabel: 'Bearer Token (optional)',
    tokenPlaceholder: 'Optional API bearer token',
    setupHint: 'AUREX tests the URL live and queries it whenever relevant to your prompt.',
  },
];

export const SKILL_CATALOG: SkillDefinition[] = [
  {
    id: 'executive_brief',
    name: 'Executive Brief',
    description: 'High-signal answers with crisp bullets and zero filler.',
    category: 'writing',
    instruction: 'Lead with a direct 1-sentence bottom line, then use crisp bullet points with bold key takeaways.',
  },
  {
    id: 'step_tutor',
    name: 'Step-by-Step Tutor',
    description: 'Breaks down math, science, and concepts intuitively step by step.',
    category: 'learning',
    instruction: 'Teach step by step with clear intuition, numbered reasoning steps, and a quick sanity check.',
  },
  {
    id: 'code_architect',
    name: 'Code Architect',
    description: 'Clean, modular, production-grade TypeScript, Python, and system design.',
    category: 'coding',
    instruction: 'Prioritize clean modular architecture, explicit edge-case handling, and idiomatic production code.',
  },
  {
    id: 'polyglot_bridge',
    name: 'Multilingual Bridge',
    description: 'Fluid adaptation and phrasing across English, Hindi, and Nepali.',
    category: 'learning',
    instruction: 'When translating or explaining across English, Hindi, and Nepali, preserve natural cultural tone and provide phonetic/usage clarity if helpful.',
  },
  {
    id: 'decision_analyst',
    name: 'Decision Analyst',
    description: 'Structured trade-off matrices, pros/cons, and clear recommendations.',
    category: 'analysis',
    instruction: 'Structure comparisons using a concise Markdown table of trade-offs, followed by a clear recommendation.',
  },
];

const CONNECTORS_KEY = 'aurex_connectors_v1';
const SKILLS_KEY = 'aurex_skills_v1';
const CREDS_KEY = 'aurex_connector_creds_v1';

export function getStoredEnabledConnectors(): ConnectorId[] {
  try {
    const raw = localStorage.getItem(CONNECTORS_KEY);
    if (!raw) return ['web_search', 'weather', 'wikipedia'];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // ignore
  }
  return ['web_search', 'weather', 'wikipedia'];
}

export function setStoredEnabledConnectors(ids: ConnectorId[]): void {
  try {
    localStorage.setItem(CONNECTORS_KEY, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

export function getStoredEnabledSkills(): string[] {
  try {
    const raw = localStorage.getItem(SKILLS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // ignore
  }
  return [];
}

export function setStoredEnabledSkills(ids: string[]): void {
  try {
    localStorage.setItem(SKILLS_KEY, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

export function getStoredConnectorCreds(): Partial<Record<ConnectorId, ConnectorCredentials>> {
  try {
    const raw = localStorage.getItem(CREDS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed;
  } catch {
    // ignore
  }
  return {};
}

export function setStoredConnectorCreds(
  creds: Partial<Record<ConnectorId, ConnectorCredentials>>,
): void {
  try {
    localStorage.setItem(CREDS_KEY, JSON.stringify(creds));
  } catch {
    // ignore
  }
}
