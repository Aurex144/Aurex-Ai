import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeSvg, SvgSanitizeError } from './sanitize.ts';

test('sanitizeSvg preserves valid vector shapes and enforces exact aspect viewBox', () => {
  const input = `\`\`\`svg
  <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
    <title>Kite &amp; Sky</title>
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#87CEEB"/>
        <stop offset="100%" stop-color="#E0F7FA"/>
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="1280" height="720" fill="url(#sky)"/>
    <path d="M200 120 L260 180 L200 260 L140 180 Z" fill="#D9534F" stroke="#222" stroke-width="4"/>
  </svg>
  \`\`\``;

  const out = sanitizeSvg(input, '16:9');
  assert.match(out, /^<svg\b[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]*viewBox="1280 720"|^<svg\b/);
  // Note: ASPECT_VIEWBOX_MAP uses "0 0 1280 720"
  assert.ok(out.includes('viewBox="0 0 1280 720"'));
  assert.ok(out.includes('<linearGradient id="sky"'));
  assert.ok(out.includes('fill="url(#sky)"'));
  assert.ok(out.includes('<path d="M200 120 L260 180 L200 260 L140 180 Z"'));

  const squareOut = sanitizeSvg(input, '1:1');
  assert.ok(squareOut.includes('viewBox="0 0 1024 1024"'));

  const portraitOut = sanitizeSvg(input, '9:16');
  assert.ok(portraitOut.includes('viewBox="0 0 720 1280"'));
});

test('sanitizeSvg strips scripts, foreignObject, image, style tags, event handlers, and external URLs', () => {
  const dirty = `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" onload="alert(1)">
    <script>alert('xss')</script>
    <style>@import url('https://evil.com/a.css');</style>
    <foreignObject width="100" height="100"><div onclick="evil()">hi</div></foreignObject>
    <image href="https://evil.com/x.png" width="50" height="50"/>
    <use href="https://evil.com/sprite.svg#a"/>
    <use href="#good-shape" style="fill: url(https://evil.com/x); stroke: red"/>
    <circle id="good-shape" cx="500" cy="300" r="80" fill="#ff0000" onclick="steal()" href="javascript:alert(1)"/>
  </svg>`;

  const clean = sanitizeSvg(dirty, '16:9');
  assert.equal(/<script/i.test(clean), false);
  assert.equal(/<style/i.test(clean), false);
  assert.equal(/foreignObject/i.test(clean), false);
  assert.equal(/<image/i.test(clean), false);
  assert.equal(/onload|onclick|alert\(|evil\.com|javascript:/i.test(clean), false);
  assert.ok(clean.includes('<use href="#good-shape"'));
  assert.ok(clean.includes('<circle id="good-shape"'));
});

test('sanitizeSvg rejects unclosed tags, missing shapes, and > 60KB SVG output', () => {
  assert.throws(
    () => sanitizeSvg('<svg><g><rect width="10" height="10"/></svg>', '1:1'),
    SvgSanitizeError,
  );
  assert.throws(
    () => sanitizeSvg('<svg><title>Only text</title></svg>', '1:1'),
    SvgSanitizeError,
  );
  const giantPaths = '<path d="M0 0 L10 10"/>'.repeat(3500);
  assert.throws(
    () => sanitizeSvg(`<svg>${giantPaths}</svg>`, '16:9'),
    SvgSanitizeError,
  );
});
