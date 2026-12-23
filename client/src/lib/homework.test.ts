import assert from 'node:assert/strict';
import test from 'node:test';
import {
  containsMathExpression,
  normalizeHomeworkLevel,
  normalizeHomeworkStyle,
  processHomeworkStreamText,
  splitAnswerBlocks,
} from './homework.ts';

test('homework config normalizers validate fields and fall back to defaults', () => {
  assert.equal(normalizeHomeworkLevel('5-8'), '5-8');
  assert.equal(normalizeHomeworkLevel('college'), 'college');
  assert.equal(normalizeHomeworkLevel('invalid'), '9-10');

  assert.equal(normalizeHomeworkStyle('hint'), 'hint');
  assert.equal(normalizeHomeworkStyle('full'), 'full');
  assert.equal(normalizeHomeworkStyle('unknown'), 'full');
});

test('processHomeworkStreamText buffers first 12 chars and strips [[OFFTOPIC]]', () => {
  const partial = processHomeworkStreamText('[[OFFTO', false);
  assert.equal(partial.ready, false);

  const partialNormal = processHomeworkStreamText('**Underst', false);
  assert.equal(partialNormal.ready, false);

  const readyNormal = processHomeworkStreamText('**Understanding**: Solve x.', false);
  assert.equal(readyNormal.ready, true);
  assert.equal(readyNormal.offTopic, false);
  assert.equal(readyNormal.displayText, '**Understanding**: Solve x.');

  const offTopic = processHomeworkStreamText('[[OFFTOPIC]] Homework mode is only for study questions.', false);
  assert.equal(offTopic.ready, true);
  assert.equal(offTopic.offTopic, true);
  assert.equal(offTopic.displayText, 'Homework mode is only for study questions.');

  const shortComplete = processHomeworkStreamText('OK', true);
  assert.equal(shortComplete.ready, true);
  assert.equal(shortComplete.offTopic, false);
  assert.equal(shortComplete.displayText, 'OK');
});

test('splitAnswerBlocks extracts closed and streaming unclosed :::answer blocks', () => {
  const closed = splitAnswerBlocks(
    '**Understanding**: Solve $2x+5=17$.\n\n:::answer\n$x = 6$\n:::\n\n**Check**: $2(6)+5=17$.',
  );
  assert.equal(closed.length, 3);
  assert.equal(closed[0].type, 'markdown');
  assert.equal(closed[1].type, 'answer');
  if (closed[1].type === 'answer') {
    assert.equal(closed[1].text, '$x = 6$');
    assert.equal(closed[1].closed, true);
  }
  assert.equal(closed[2].type, 'markdown');

  const openStreaming = splitAnswerBlocks('**Steps**:\n1. Subtract 5.\n:::answer\n$x = 6');
  assert.equal(openStreaming.length, 2);
  assert.equal(openStreaming[1].type, 'answer');
  if (openStreaming[1].type === 'answer') {
    assert.equal(openStreaming[1].text, '$x = 6');
    assert.equal(openStreaming[1].closed, false);
  }

  const indentedListAnswer = splitAnswerBlocks(
    'Steps:\r\n  - :::answer\r\n  $y = 5$\r\n  :::\r\nCheck: ok',
  );
  assert.equal(indentedListAnswer.length, 3);
  assert.equal(indentedListAnswer[1].type, 'answer');
  if (indentedListAnswer[1].type === 'answer') {
    assert.equal(indentedListAnswer[1].text, '$y = 5$');
    assert.equal(indentedListAnswer[1].closed, true);
  }
});

test('containsMathExpression detects dollar delimiters cleanly', () => {
  assert.equal(containsMathExpression('Solve $x = 6$'), true);
  assert.equal(containsMathExpression('Plain explanation without formulas'), false);
});
