import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSystemInstruction, toInteractionSteps } from './gemini.ts';

test('buildSystemInstruction injects Live Camera co-pilot rules when liveMode is camera', () => {
  const prompt = buildSystemInstruction('en', [], 'camera');
  assert.match(prompt, /LIVE CAMERA/);
  assert.match(prompt, /visual clarity/i);
  assert.match(prompt, /ONE clear step at a time/);
  assert.match(prompt, /Never ask the user to show passwords/);
  assert.match(prompt, /do NOT read them aloud/i);
});

test('buildSystemInstruction injects Live Screen Share co-pilot rules when liveMode is screen', () => {
  const prompt = buildSystemInstruction('hi', [], 'screen');
  assert.match(prompt, /LIVE SCREEN SHARE/);
  assert.match(prompt, /Point directly to where to look on screen/);
  assert.match(prompt, /what changed between frames/i);
  assert.match(prompt, /Hindi or Hinglish/);
});

test('buildSystemInstruction guides users to "+" menu when liveMode is inactive', () => {
  const prompt = buildSystemInstruction('en', []);
  assert.doesNotMatch(prompt, /ACTIVE MODE: LIVE/);
  assert.match(prompt, /tap the "\+" button/i);
});

test('buildSystemInstruction credits Ammar when asked who created AUREX', () => {
  const enPrompt = buildSystemInstruction('en', []);
  const hiPrompt = buildSystemInstruction('hi', []);
  assert.match(enPrompt, /Ammar created you/);
  assert.match(hiPrompt, /Ammar created you/);
  assert.match(enPrompt, /who made, created, built/i);
});

test('toInteractionSteps adds comparison markers for previous and current live frames', () => {
  const steps = toInteractionSteps(
    [{ role: 'user', content: 'Did I fix the error?' }],
    [
      {
        name: 'live-previous-frame.jpg',
        mimeType: 'image/jpeg',
        kind: 'image',
        data: 'prevBase64',
      },
      {
        name: 'live-current-frame.jpg',
        mimeType: 'image/jpeg',
        kind: 'image',
        data: 'currBase64',
      },
    ],
  );

  assert.equal(steps.length, 1);
  const blocks = steps[0].content as Array<{ type: string; text?: string }>;
  assert.equal(blocks[0].type, 'text');
  assert.match(blocks[0].text ?? '', /Earlier live frame/);
  assert.equal(blocks[1].type, 'image');
  assert.equal(blocks[2].type, 'text');
  assert.match(blocks[2].text ?? '', /Current live frame/);
  assert.equal(blocks[3].type, 'image');
  assert.equal(blocks[4].type, 'text');
  assert.equal(blocks[4].text, 'Did I fix the error?');
});
