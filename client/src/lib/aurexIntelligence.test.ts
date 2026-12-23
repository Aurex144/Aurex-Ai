import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceEmotionState,
  buildMemoryMirrorSummary,
  buildTurnIntelligenceContext,
  createEmptyIntelligenceState,
  detectSilentIntent,
  detectSoftContradictions,
  extractMemoryFacts,
  isMemoryMirrorQuery,
  mergeMemories,
  selectRelevantMemories,
} from './aurexIntelligence';

test('emotion timeline maintains active mood across neutral turns and shifts on strong signal', () => {
  let state = createEmptyIntelligenceState().emotion;
  state = advanceEmotionState(state, 'I am really stressed about my math exam tomorrow', 1000);
  assert.equal(state.activeMood, 'stressed');
  assert.equal(state.repliesInMood, 1);

  // Neutral follow-up keeps the stressed mood steady (mood continuation)
  state = advanceEmotionState(state, 'Chapter 5 quadratic equations', 2000);
  assert.equal(state.activeMood, 'stressed');
  assert.equal(state.repliesInMood, 2);

  // Clear shift transitions cleanly
  state = advanceEmotionState(state, 'Yay I finally passed my test and I am so excited!', 3000);
  assert.equal(state.activeMood, 'excited');
  assert.equal(state.repliesInMood, 1);
  assert.equal(state.timeline.length, 3);
});

test('memory mirror extracts English and Hinglish goals without storing secrets', () => {
  const enMemories = extractMemoryFacts('I want to start gym next week and my exam is on Friday', 1000);
  assert.ok(enMemories.some((m) => m.category === 'goal' && /gym/i.test(m.summary)));
  assert.ok(enMemories.some((m) => m.category === 'schedule' && /friday/i.test(m.summary)));

  const hiMemories = extractMemoryFacts('Main coding start karna chahta hoon', 2000);
  assert.ok(hiMemories.some((m) => m.category === 'goal' && /coding/i.test(m.summary)));

  const secretMemories = extractMemoryFacts('My password is secret123 and I want to start gym', 3000);
  assert.equal(secretMemories.length, 0);

  const merged = mergeMemories(enMemories, hiMemories);
  const relevant = selectRelevantMemories(merged, 'Hi, today update', 4000);
  assert.ok(relevant.length >= 1);
});

test('silent intent detects image-only, link-only, and unclear short notes', () => {
  const imgOnly = detectSilentIntent({
    text: '',
    attachments: [{ kind: 'image', name: 'math.jpg' }],
    recentMode: 'homework',
  });
  assert.equal(imgOnly.isSilentOrUnclear, true);
  assert.equal(imgOnly.kind, 'image_only');

  const linkOnly = detectSilentIntent({
    text: 'https://example.com/article',
  });
  assert.equal(linkOnly.isSilentOrUnclear, true);
  assert.equal(linkOnly.kind, 'link_only');

  const shortUnclear = detectSilentIntent({
    text: 'dekho',
    lastAssistantMessage: 'Here is step 1 of the formula.',
  });
  assert.equal(shortUnclear.isSilentOrUnclear, true);
  assert.equal(shortUnclear.kind, 'short_unclear');

  const normal = detectSilentIntent({
    text: 'Explain photosynthesis in simple Hinglish for class 9',
  });
  assert.equal(normal.isSilentOrUnclear, false);
  assert.equal(normal.kind, 'normal');
});

test('soft contradiction catcher spots moved exam dates and preference flips gently', () => {
  const base = extractMemoryFacts('My exam is on Friday', 1000);
  const notes = detectSoftContradictions(base, 'My exam is on Tuesday so I need help');
  assert.equal(notes.length, 1);
  assert.match(notes[0].gentlePrompt, /Tuesday/i);

  const dislike = extractMemoryFacts('I hate coffee', 2000);
  const flip = detectSoftContradictions(dislike, 'I love coffee every morning');
  assert.equal(flip.length, 1);
  assert.match(flip[0].gentlePrompt, /coffee/i);
});

test('buildTurnIntelligenceContext updates state and bundles all four signals', () => {
  const initial = createEmptyIntelligenceState();
  const turn1 = buildTurnIntelligenceContext({
    state: initial,
    userText: 'I want to start gym and my exam is on Friday',
    recentMode: 'chat',
  });
  assert.ok(turn1.nextState.memories.length >= 2);

  const turn2 = buildTurnIntelligenceContext({
    state: turn1.nextState,
    userText: 'My exam is on Monday now, feeling stressed',
    recentMode: 'chat',
  });
  assert.equal(turn2.context.activeMood, 'stressed');
  assert.equal(turn2.context.contradictions.length, 1);
  assert.ok(turn2.context.relevantMemories.length >= 1);
});

test('memory mirror detects English/Hinglish queries and builds organized summary', () => {
  assert.equal(isMemoryMirrorQuery('What do you remember about me?'), true);
  assert.equal(isMemoryMirrorQuery('Mere baare mein kya yaad hai?'), true);
  assert.equal(isMemoryMirrorQuery('Show my memories'), true);
  assert.equal(isMemoryMirrorQuery('Explain Newton second law'), false);

  const empty = createEmptyIntelligenceState();
  const emptySummary = buildMemoryMirrorSummary(empty);
  assert.match(emptySummary, /Memory Mirror/);
  assert.match(emptySummary, /haven't saved/i);

  const populated = buildTurnIntelligenceContext({
    state: empty,
    userText: 'My name is Aarav. I want to learn Python and my exam is on Friday.',
    recentMode: 'chat',
  }).nextState;
  const summary = buildMemoryMirrorSummary(populated);
  assert.match(summary, /\*\*Identity\*\*/);
  assert.match(summary, /Aarav/);
  assert.match(summary, /\*\*Mood Timeline\*\*/);
});
