import assert from 'node:assert/strict';
import test from 'node:test';
import { detectSilentMode } from './silentModeRouter.ts';

test('detectSilentMode routes animation requests silently to animate', () => {
  assert.equal(detectSilentMode('Create a 2D animation of photosynthesis', 'chat'), 'animate');
  assert.equal(detectSilentMode('Water cycle ka animation bana do', 'chat'), 'animate');
  assert.equal(detectSilentMode('Make an animated explainer video about gravity', 'chat'), 'animate');
  assert.equal(detectSilentMode('What is animation?', 'chat'), 'chat');
  assert.equal(detectSilentMode('Fix my CSS animation bug', 'chat'), 'chat');
});

test('detectSilentMode routes reminders and todos silently to tasks', () => {
  assert.equal(detectSilentMode('Remind me to revise physics at 6 pm', 'chat'), 'tasks');
  assert.equal(detectSilentMode('Set a reminder for tomorrow morning', 'chat'), 'tasks');
  assert.equal(detectSilentMode('Add task submit lab report', 'chat'), 'tasks');
  assert.equal(detectSilentMode('Kal 7 baje yaad dila dena', 'chat'), 'tasks');
});

test('detectSilentMode routes study/school/subject queries silently to classwork', () => {
  assert.equal(detectSilentMode('Solve 2x + 5 = 15 step by step', 'chat'), 'classwork');
  assert.equal(detectSilentMode('Explain photosynthesis for class 10', 'chat'), 'classwork');
  assert.equal(detectSilentMode('Write a short essay on climate change', 'chat'), 'classwork');
  assert.equal(detectSilentMode('Help me with my math homework chapter 4', 'chat'), 'classwork');
});

test('detectSilentMode keeps normal conversation in chat mode', () => {
  assert.equal(detectSilentMode('Hey how are you today?', 'chat'), 'chat');
  assert.equal(detectSilentMode('Plan a quick dinner under 20 minutes', 'chat'), 'chat');
  assert.equal(detectSilentMode('Write a polite message to my manager', 'chat'), 'chat');
});

test('detectSilentMode respects already-selected non-chat modes', () => {
  assert.equal(detectSilentMode('Hey there', 'animate'), 'animate');
  assert.equal(detectSilentMode('Remind me at 5', 'classwork'), 'classwork');
  assert.equal(detectSilentMode('Solve x^2 = 9', 'tasks'), 'tasks');
});
