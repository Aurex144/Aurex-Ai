import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildHomeworkSystemPrompt,
  validateHomeworkLevel,
  validateHomeworkMode,
  validateHomeworkStyle,
  validateHomeworkSubject,
} from './homework.ts';

test('homework server validators enforce allowlists with safe defaults', () => {
  assert.equal(validateHomeworkMode('homework'), 'homework');
  assert.equal(validateHomeworkMode('bad'), 'chat');

  assert.equal(validateHomeworkLevel('5-8'), '5-8');
  assert.equal(validateHomeworkLevel('college'), 'college');
  assert.equal(validateHomeworkLevel('bad'), '9-10');

  assert.equal(validateHomeworkStyle('hint'), 'hint');
  assert.equal(validateHomeworkStyle('bad'), 'full');

  assert.equal(validateHomeworkSubject('math'), 'math');
  assert.equal(validateHomeworkSubject('hacked'), undefined);
});

test('buildHomeworkSystemPrompt builds full and hint prompts cleanly', () => {
  const fullPrompt = buildHomeworkSystemPrompt({
    lang: 'en',
    level: '5-8',
    style: 'full',
    subject: 'math',
  });
  assert.match(fullPrompt, /AUREX in Homework mode/);
  assert.match(fullPrompt, /Class 5–8/);
  assert.match(fullPrompt, /Mathematics/);
  assert.match(fullPrompt, /\[\[OFFTOPIC\]\]/);
  assert.match(fullPrompt, /:::answer/);
  assert.match(fullPrompt, /\$\$?\.\.\.\$\$?/);

  const hintPrompt = buildHomeworkSystemPrompt({
    lang: 'hi',
    level: 'college',
    style: 'hint',
  });
  assert.match(hintPrompt, /College/);
  assert.match(hintPrompt, /do not reveal the final answer/i);
  assert.doesNotMatch(hintPrompt, /ACTIVE ANSWER STYLE: FULL SOLUTION/);
});
