import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ACCENT_COLORS, DEFAULT_ACCENT, normalizeAccentColor } from './theme.ts';

test('normalizeAccentColor validates all curated presets and falls back to ocean', () => {
  assert.equal(DEFAULT_ACCENT, 'ocean');
  assert.deepEqual([...ACCENT_COLORS], ['ocean', 'emerald', 'violet', 'amber', 'rose']);
  for (const preset of ACCENT_COLORS) {
    assert.equal(normalizeAccentColor(preset), preset);
  }
  assert.equal(normalizeAccentColor('unknown'), 'ocean');
  assert.equal(normalizeAccentColor(null), 'ocean');
  assert.equal(normalizeAccentColor(undefined), 'ocean');
});

test('tokens.css defines light/dark overrides and swatch classes for every accent preset', () => {
  const tokensCss = fs.readFileSync(
    path.join(process.cwd(), 'client/src/styles/tokens.css'),
    'utf8',
  );
  const indexHtml = fs.readFileSync(path.join(process.cwd(), 'client/index.html'), 'utf8');

  for (const preset of ACCENT_COLORS) {
    assert.match(tokensCss, new RegExp(`\\.accent-swatch-${preset}\\b`));
    assert.match(tokensCss, new RegExp(`\\.dark \\.accent-swatch-${preset}\\b`));
    if (preset !== 'ocean') {
      assert.match(tokensCss, new RegExp(`:root\\[data-accent='${preset}'\\]`));
      assert.match(tokensCss, new RegExp(`\\.dark\\[data-accent='${preset}'\\]`));
    }
    assert.ok(indexHtml.includes(`'${preset}'`), `index.html boot script missing ${preset}`);
  }
});
