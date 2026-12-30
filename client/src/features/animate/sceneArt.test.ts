import assert from 'node:assert/strict';
import test from 'node:test';
import { detectSceneTheme, pickCameraMotion } from './sceneArt.ts';

test('detectSceneTheme selects rich animated world themes from prompt topics', () => {
  assert.equal(detectSceneTheme(undefined, 'How photosynthesis makes food'), 'nature');
  assert.equal(detectSceneTheme(undefined, 'The water cycle and rain formation'), 'water_cycle');
  assert.equal(detectSceneTheme(undefined, 'Rocket launch to Mars orbit'), 'space');
  assert.equal(detectSceneTheme(undefined, 'Coral reef fish underwater'), 'ocean');
  assert.equal(detectSceneTheme(undefined, 'Atomic structure and electrons'), 'science');
  assert.equal(detectSceneTheme(undefined, 'City traffic and skyline at dusk'), 'city');
  assert.equal(detectSceneTheme(undefined, 'A calm motivational story'), 'story');
  assert.equal(detectSceneTheme('space', 'random text'), 'space');
});

test('pickCameraMotion cycles smoothly across cinematic movements', () => {
  assert.equal(pickCameraMotion('pan_left', 0), 'pan_left');
  assert.equal(pickCameraMotion(undefined, 0), 'push_in');
  assert.equal(pickCameraMotion(undefined, 1), 'pan_right');
  assert.equal(pickCameraMotion(undefined, 2), 'pull_out');
  assert.equal(pickCameraMotion(undefined, 3), 'pan_left');
});
