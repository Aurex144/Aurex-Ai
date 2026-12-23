import type { ChatAttachmentInput, ChatMessageInput } from '../lib/limits.ts';
import type { KnowledgeGraphEdge, KnowledgeGraphNode, TokenBudget } from './types.ts';

function tokenize(text: string): string[] {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

/** Approximate token count (~4 chars/token conservative heuristic for budget clamping). */
export function estimateTokens(text: string): number {
  return Math.ceil(String(text || '').length / 3.6);
}

/**
 * Semantic Search Engine (local TF-IDF + cosine similarity).
 * Zero external API calls; fast, deterministic, privacy-preserving.
 */
export function rankBySemanticSimilarity(
  query: string,
  documents: Array<{ id: string; text: string }>,
  topK = 5,
): Array<{ id: string; text: string; score: number }> {
  if (!query.trim() || documents.length === 0) return [];
  const qTokens = tokenize(query);
  if (qTokens.length === 0) return [];

  const docTokens = documents.map((d) => tokenize(d.text));
  const df = new Map<string, number>();
  for (const tokens of docTokens) {
    for (const unique of new Set(tokens)) {
      df.set(unique, (df.get(unique) ?? 0) + 1);
    }
  }
  const N = documents.length + 1;
  const idf = (term: string) => Math.log((N + 1) / ((df.get(term) ?? 0) + 1)) + 1;

  const vectorize = (tokens: string[]): Map<string, number> => {
    const tf = new Map<string, number>();
    for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
    const vec = new Map<string, number>();
    for (const [term, count] of tf.entries()) {
      vec.set(term, (1 + Math.log(count)) * idf(term));
    }
    return vec;
  };

  const qVec = vectorize(qTokens);
  const qNorm = Math.sqrt(Array.from(qVec.values()).reduce((s, v) => s + v * v, 0)) || 1;

  const scored = documents.map((doc, idx) => {
    const dVec = vectorize(docTokens[idx]);
    let dot = 0;
    let dNormSq = 0;
    for (const [term, w] of dVec.entries()) {
      dNormSq += w * w;
      const qw = qVec.get(term);
      if (qw) dot += w * qw;
    }
    const score = dot / (qNorm * (Math.sqrt(dNormSq) || 1));
    return { id: doc.id, text: doc.text, score };
  });

  return scored
    .filter((s) => s.score > 0.05)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

/**
 * Lightweight per-user in-memory Knowledge Graph connecting entities across conversation turns.
 */
export class UserKnowledgeGraph {
  private readonly nodes = new Map<string, KnowledgeGraphNode>();
  private readonly edges: KnowledgeGraphEdge[] = [];
  private readonly maxNodes = 80;

  private upsertNode(label: string, type: KnowledgeGraphNode['type'], now: number): string {
    const id = `${type}:${label.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32)}`;
    const existing = this.nodes.get(id);
    if (existing) {
      existing.mentions += 1;
      existing.lastSeenAt = now;
    } else {
      if (this.nodes.size >= this.maxNodes) {
        const oldest = Array.from(this.nodes.values()).sort((a, b) => a.lastSeenAt - b.lastSeenAt)[0];
        if (oldest) this.nodes.delete(oldest.id);
      }
      this.nodes.set(id, { id, label: label.slice(0, 48), type, mentions: 1, lastSeenAt: now });
    }
    return id;
  }

  ingestTurn(text: string, now = Date.now()): void {
    const foundIds: string[] = [];

    const tools = text.match(/\b(React|TypeScript|JavaScript|Python|Firebase|Firestore|Node\.js|Vite|Tailwind|MiniMax|Gemini|Express|SQL|GitHub)\b/g) ?? [];
    for (const t of new Set(tools)) {
      foundIds.push(this.upsertNode(t, 'tool', now));
    }

    const dates = text.match(/\b(202[4-9]-\d{2}-\d{2}|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow)\b/gi) ?? [];
    for (const d of new Set(dates.slice(0, 4))) {
      foundIds.push(this.upsertNode(d, 'date', now));
    }

    const projMatch = text.match(/\b(?:project|app|exam|course)\s+(?:called\s+|named\s+)?([A-Z][a-zA-Z0-9_-]{2,24})/);
    if (projMatch?.[1]) {
      foundIds.push(this.upsertNode(projMatch[1], 'project', now));
    }

    for (let i = 0; i < foundIds.length; i++) {
      for (let j = i + 1; j < foundIds.length; j++) {
        const existing = this.edges.find(
          (e) =>
            (e.from === foundIds[i] && e.to === foundIds[j]) ||
            (e.from === foundIds[j] && e.to === foundIds[i]),
        );
        if (existing) existing.weight += 1;
        else if (this.edges.length < 160) {
          this.edges.push({ from: foundIds[i], to: foundIds[j], relation: 'co_mentioned', weight: 1 });
        }
      }
    }
  }

  getRelatedSummary(query: string): string | undefined {
    const qTokens = new Set(tokenize(query));
    const matches = Array.from(this.nodes.values()).filter((n) =>
      qTokens.has(n.label.toLowerCase()),
    );
    if (matches.length === 0) return undefined;
    const relatedIds = new Set<string>();
    for (const m of matches) {
      for (const e of this.edges) {
        if (e.from === m.id) relatedIds.add(e.to);
        if (e.to === m.id) relatedIds.add(e.from);
      }
    }
    const labels = Array.from(relatedIds)
      .map((id) => this.nodes.get(id)?.label)
      .filter((x): x is string => Boolean(x))
      .slice(0, 6);
    if (labels.length === 0) return undefined;
    return `Related context entities from earlier turns: ${labels.join(', ')}.`;
  }
}

const userGraphs = new Map<string, UserKnowledgeGraph>();

export function getUserKnowledgeGraph(userKey: string): UserKnowledgeGraph {
  let g = userGraphs.get(userKey);
  if (!g) {
    if (userGraphs.size > 200) {
      const firstKey = userGraphs.keys().next().value;
      if (firstKey) userGraphs.delete(firstKey);
    }
    g = new UserKnowledgeGraph();
    userGraphs.set(userKey, g);
  }
  return g;
}

/**
 * Document Intelligence: chunks attached text documents and retrieves the most relevant passages.
 */
export function extractRelevantDocumentPassages(
  query: string,
  attachments: ChatAttachmentInput[],
  maxTotalChars = 12_000,
): { summaryNotes: string[]; processedAttachments: ChatAttachmentInput[] } {
  const summaryNotes: string[] = [];
  const processedAttachments: ChatAttachmentInput[] = [];

  for (const att of attachments) {
    if (att.kind !== 'text' || att.data.length <= 4000) {
      processedAttachments.push(att);
      continue;
    }

    // Chunk long document into overlapping ~900-char sections with section numbers
    const chunkSize = 900;
    const overlap = 120;
    const chunks: Array<{ id: string; text: string }> = [];
    for (let i = 0, idx = 1; i < att.data.length && idx <= 60; i += chunkSize - overlap, idx++) {
      chunks.push({
        id: `Section ${idx}`,
        text: att.data.slice(i, i + chunkSize),
      });
    }

    const ranked = rankBySemanticSimilarity(query, chunks, 5);
    const chosen =
      ranked.length > 0
        ? ranked.sort((a, b) => Number(a.id.split(' ')[1]) - Number(b.id.split(' ')[1]))
        : chunks.slice(0, 3);

    const stitched = chosen
      .map((c) => `[${c.id}]\n${c.text}`)
      .join('\n\n---\n\n')
      .slice(0, maxTotalChars);

    summaryNotes.push(
      `Long document "${att.name}" (${att.data.length} chars) indexed into ${chunks.length} sections; top ${chosen.length} relevant sections selected.`,
    );
    processedAttachments.push({ ...att, data: stitched });
  }

  return { summaryNotes, processedAttachments };
}

/**
 * Context Intelligence Manager + Relevance Scorer + Token Budget enforcement.
 * Preserves the most recent turns plus highest-relevance older turns without exceeding token budget.
 */
export function optimizeConversationContext(params: {
  messages: ChatMessageInput[];
  budget: TokenBudget;
  maxMessages: number;
}): {
  messages: ChatMessageInput[];
  compressedNote?: string;
} {
  const all = params.messages;
  if (all.length === 0) return { messages: [] };
  const lastUser = all[all.length - 1];
  const recentKeep = Math.min(all.length, Math.max(4, Math.min(params.maxMessages, 10)));
  const recentSlice = all.slice(-recentKeep);
  const olderSlice = all.slice(0, -recentKeep);

  let selected: ChatMessageInput[] = [...recentSlice];
  let droppedCount = 0;

  if (olderSlice.length > 0 && params.maxMessages > recentKeep) {
    const remainingSlots = Math.max(0, params.maxMessages - recentKeep);
    const rankedOlder = rankBySemanticSimilarity(
      lastUser.content,
      olderSlice.map((m, idx) => ({ id: String(idx), text: m.content })),
      remainingSlots,
    );
    const keptIdx = new Set(rankedOlder.map((r) => Number(r.id)));
    const keptOlder = olderSlice.filter((_, idx) => keptIdx.has(idx));
    droppedCount = olderSlice.length - keptOlder.length;
    selected = [...keptOlder, ...recentSlice];
  }

  // Enforce token budget conservatively from oldest to newest (always keep final user message)
  while (
    selected.length > 1 &&
    selected.reduce((sum, m) => sum + estimateTokens(m.content), 0) >
      params.budget.availableHistoryTokens
  ) {
    selected.shift();
    droppedCount++;
  }

  return {
    messages: selected,
    compressedNote:
      droppedCount > 0
        ? `Context manager trimmed ${droppedCount} lower-relevance older message${droppedCount === 1 ? '' : 's'} to stay within the active token budget.`
        : undefined,
  };
}
