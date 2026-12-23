import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ANIMATION_LIBRARIES,
  buildAnimationDirectorInstruction,
  computeScenePlan,
  isAnimationRequest,
  parseRequestedDurationSec,
} from './animationDirector.ts';

test('isAnimationRequest detects English and Hinglish 2D animation requests without false positives', () => {
  assert.equal(isAnimationRequest('Create a 30s 2D animation of photosynthesis'), true);
  assert.equal(isAnimationRequest('Make a 2 minute motion graphics explainer on gravity'), true);
  assert.equal(isAnimationRequest('Ek cinematic 2D animation banao water cycle pe'), true);
  assert.equal(isAnimationRequest('Build a Remotion animation about AI'), true);

  // Normal chat & image requests must NOT hijack to animation director
  assert.equal(isAnimationRequest('Explain gravity in 2 lines'), false);
  assert.equal(isAnimationRequest('Generate an image of a mango'), false);
  assert.equal(isAnimationRequest('What is animation?'), false);
  assert.equal(isAnimationRequest('Fix my CSS animation bug'), false);
});

test('parseRequestedDurationSec handles seconds, minutes, combined, and clamps to 10s..600s', () => {
  assert.equal(parseRequestedDurationSec('Make a 5 second animation'), 10);
  assert.equal(parseRequestedDurationSec('Create a 15s animation'), 15);
  assert.equal(parseRequestedDurationSec('2 minute explainer animation'), 120);
  assert.equal(parseRequestedDurationSec('1.5 minutes motion graphic'), 90);
  assert.equal(parseRequestedDurationSec('2m 30s cinematic 2D animation'), 150);
  assert.equal(parseRequestedDurationSec('30 minute animation'), 600);
  assert.equal(parseRequestedDurationSec('Create a 2D animation of the solar system'), 60);
});

test('computeScenePlan generates balanced seamless windows from 10s to 600s', () => {
  const shortPlan = computeScenePlan(10);
  assert.equal(shortPlan.totalDurationSec, 10);
  assert.ok(shortPlan.sceneCount >= 2);
  assert.equal(shortPlan.scenes.at(-1)?.endSec, 10);

  const midPlan = computeScenePlan(60);
  assert.equal(midPlan.totalDurationSec, 60);
  assert.equal(midPlan.scenes.reduce((sum, s) => sum + s.durationSec, 0), 60);

  const longPlan = computeScenePlan(600);
  assert.equal(longPlan.totalDurationSec, 600);
  assert.ok(longPlan.sceneCount <= 20);
  assert.equal(longPlan.scenes.at(-1)?.endSec, 600);
});

test('buildAnimationDirectorInstruction includes Max Ultra, all 4 libraries, and strict 6-part structure', () => {
  const prompt = buildAnimationDirectorInstruction('Create a 90 second 2D animation about focus');
  assert.match(prompt, /Max Ultra/i);
  assert.match(prompt, /90 seconds/i);
  for (const lib of ANIMATION_LIBRARIES) {
    assert.ok(prompt.includes(lib), `Expected library reference: ${lib}`);
  }
  assert.match(prompt, /1\. Short Understanding/);
  assert.match(prompt, /2\. Total Duration \+ Number of Scenes/);
  assert.match(prompt, /3\. Overall Visual Style & Mood/);
  assert.match(prompt, /4\. Scene-by-Scene Breakdown/);
  assert.match(prompt, /5\. Technical Notes/);
  assert.match(prompt, /6\. Final Summary/);
  assert.match(prompt, /Particle System/i);
  assert.match(prompt, /Kinetic Typography/i);
  assert.match(prompt, /Smart Transition System/i);
  assert.match(prompt, /Character Consistency System/i);
});
