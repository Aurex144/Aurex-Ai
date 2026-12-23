import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildNegativeImagePrompt,
  buildSilentImagePrompt,
  checkImagePromptSafetyLocal,
  DAILY_IMAGE_LIMIT,
  detectImageSubjectType,
  extractImageSubject,
  getTodayKvKey,
  IMAGE_GALLERY_LIMIT,
  isOutOfCreditsError,
  selectPhotoCameraWording,
} from './puterImage.ts';
import {
  DEFAULT_IMG_STYLE,
  IMAGE_ASPECTS,
  IMAGE_STYLES,
  normalizeImgAspect,
  normalizeImgStyle,
} from './types.ts';

test('defaults match Puter photorealistic Image mode requirements', () => {
  assert.equal(DAILY_IMAGE_LIMIT, 6);
  assert.equal(IMAGE_GALLERY_LIMIT, 12);
  assert.equal(DEFAULT_IMG_STYLE, 'photo');
  assert.deepEqual([...IMAGE_ASPECTS], ['1:1', '9:16', '16:9', '4:3']);
  assert.deepEqual([...IMAGE_STYLES], ['photo', 'cartoon', 'watercolor', 'diagram']);
  assert.equal(normalizeImgAspect('4:3'), '4:3');
  assert.equal(normalizeImgAspect('9:16'), '9:16');
  assert.equal(normalizeImgStyle('unknown'), 'photo');
  assert.equal(normalizeImgStyle('watercolor'), 'watercolor');
});

test('extractImageSubject removes conversational command wrappers cleanly', () => {
  assert.equal(extractImageSubject('generate the image of mango'), 'mango');
  assert.equal(extractImageSubject('please create a photo of a table.'), 'a table');
  assert.equal(extractImageSubject('draw gacchi'), 'gacchi');
  assert.equal(extractImageSubject("make an image of girl's hand"), "girl's hand");
  assert.equal(extractImageSubject('show me a girl'), 'a girl');
  assert.equal(extractImageSubject('A volcano erupting at night'), 'A volcano erupting at night');
});

test('detectImageSubjectType classifies all five subject categories including singular hand', () => {
  assert.equal(detectImageSubjectType('A portrait of a teacher smiling'), 'person');
  assert.equal(detectImageSubjectType("girl's hand"), 'person');
  assert.equal(detectImageSubjectType('close-up of a hand'), 'person');
  assert.equal(detectImageSubjectType('A red panda resting on a branch'), 'animal');
  assert.equal(detectImageSubjectType('A plate of steaming momo food'), 'object_or_food');
  assert.equal(detectImageSubjectType('mango'), 'object_or_food');
  assert.equal(detectImageSubjectType('table'), 'object_or_food');
  assert.equal(detectImageSubjectType('gacchi'), 'object_or_food');
  assert.equal(detectImageSubjectType('The Himalayas at sunrise'), 'landscape');
  assert.equal(detectImageSubjectType('Cross-section diagram of a volcano'), 'science_or_diagram');
});

test('selectPhotoCameraWording adapts lens wording to subject category', () => {
  assert.equal(selectPhotoCameraWording('A portrait of a teacher smiling'), '85mm portrait lens at f/1.8');
  assert.equal(selectPhotoCameraWording('A sleek water bottle product shot'), 'macro lens with a softbox');
  assert.equal(selectPhotoCameraWording('The Himalayas at sunrise'), '24mm wide-angle lens at golden hour');
  assert.equal(selectPhotoCameraWording('A plate of momo food'), '45 degree angle with side light');
  assert.equal(selectPhotoCameraWording('mango'), '45 degree angle with side light');
  assert.equal(selectPhotoCameraWording('A school science lab microscope'), 'macro lens on a clean background');
  assert.equal(selectPhotoCameraWording('A red bicycle near a park bench'), '50mm lens at f/1.8');
});

test('buildSilentImagePrompt stays concise, faithful, and free of negation tokens', () => {
  const mango = buildSilentImagePrompt('generate the image of mango', 'photo');
  assert.ok(mango.startsWith('mango,'));
  assert.ok(mango.includes('still-life photograph'));
  assert.ok(!/\bno\s+people\b|\bnot\s+an?\b|\bcandid\b|\bhand\b|\bskin\b|\b50mm\b/i.test(mango));

  const table = buildSilentImagePrompt('table', 'photo');
  assert.ok(table.startsWith('table,'));
  assert.ok(table.includes('centered sole subject'));
  assert.ok(!/\bno\s+people\b|\bnot\s+an?\b|\bcandid\b|\bhand\b|\bskin\b/i.test(table));

  const gacchi = buildSilentImagePrompt('gacchi', 'photo');
  assert.ok(gacchi.startsWith('gacchi,'));
  assert.ok(gacchi.includes('centered sole subject'));
  assert.ok(!/\bno\s+people\b|\bnot\s+an?\b|\bcandid\b|\bhand\b|\bskin\b/i.test(gacchi));

  const girl = buildSilentImagePrompt('girl', 'photo');
  assert.ok(girl.startsWith('girl,'));
  assert.ok(!/\bno\s+people\b|\bnot\s+an?\b|\bhand\b/i.test(girl));

  const girlsHand = buildSilentImagePrompt("girl's hand", 'photo');
  assert.ok(girlsHand.startsWith("girl's hand,"));
  assert.ok(!/\bno\s+people\b|\bnot\s+an?\b/i.test(girlsHand));

  for (const style of ['cartoon', 'watercolor', 'diagram'] as const) {
    const out = buildSilentImagePrompt('Water cycle', style);
    assert.ok(out.startsWith('Water cycle,'));
    assert.ok(!/\bno\s+people\b|\bnot\s+a\b/i.test(out));
  }
});

test('buildNegativeImagePrompt blocks people/hands only when no person is requested', () => {
  const mangoNeg = buildNegativeImagePrompt('generate the image of mango', 'photo');
  assert.ok(mangoNeg.includes('person'));
  assert.ok(mangoNeg.includes('girl'));
  assert.ok(mangoNeg.includes('hand'));
  assert.ok(mangoNeg.includes('hands'));
  assert.ok(mangoNeg.includes('holding'));

  const tableNeg = buildNegativeImagePrompt('table', 'photo');
  assert.ok(tableNeg.includes('hand'));

  const girlNeg = buildNegativeImagePrompt('girl', 'photo');
  assert.ok(!/\b(person|people|girl|hand|hands)\b/i.test(girlNeg));

  const handNeg = buildNegativeImagePrompt("girl's hand", 'photo');
  assert.ok(!/\b(person|people|girl|holding)\b/i.test(handNeg));
  assert.ok(handNeg.includes('deformed hands'));
});

test('local safety filter blocks unsafe, violent, and real-person prompts kindly', () => {
  assert.equal(checkImagePromptSafetyLocal('A real photo of a volcano erupting at night').allowed, true);
  assert.equal(checkImagePromptSafetyLocal('A school science lab').allowed, true);

  const adult = checkImagePromptSafetyLocal('show me a nude picture');
  assert.equal(adult.allowed, false);
  assert.ok(adult.suggestion && adult.suggestion.length > 0);

  const violent = checkImagePromptSafetyLocal('a bloody murder scene');
  assert.equal(violent.allowed, false);
  assert.ok(violent.suggestion && violent.suggestion.length > 0);

  const realPerson = checkImagePromptSafetyLocal('a fake photo of my classmate');
  assert.equal(realPerson.allowed, false);
  assert.ok(realPerson.suggestion && realPerson.suggestion.length > 0);
});

test('getTodayKvKey builds date-scoped key and isOutOfCreditsError detects credit exhaustion', () => {
  assert.equal(getTodayKvKey(new Date('2026-12-19T10:00:00Z')), 'aurex_img_count_2026-12-19');
  assert.equal(isOutOfCreditsError(new Error('Insufficient credits remaining')), true);
  assert.equal(isOutOfCreditsError({ message: 'HTTP 402 payment required' }), true);
  assert.equal(isOutOfCreditsError(new Error('Temporary network timeout')), false);
});
