import assert from 'node:assert/strict';
import test from 'node:test';
import type { GoogleGenAI } from '@google/genai';
import { parseRefinerJson } from '../../prompts/image-prompt.ts';
import { generateImageWithCascade, ProviderCooldownRegistry } from './index.ts';
import { generateWithSvgArtist } from './svg.ts';

test('generateImageWithCascade falls back to svg on 429/403/limit:0 and caches gemini cooldown for 30 minutes', async () => {
  const cooldowns = new ProviderCooldownRegistry(30);
  let clock = 1_000_000;
  let geminiCalls = 0;
  let svgCalls = 0;

  const runners = {
    gemini: async () => {
      geminiCalls += 1;
      if (clock < 1_000_000 + 30 * 60_000) {
        const err = new Error('Quota exceeded: limit: 0');
        (err as { status?: number }).status = 429;
        throw err;
      }
      return { mime: 'image/png', data: 'R0VNSU5J' };
    },
    svg: async () => {
      svgCalls += 1;
      return { mime: 'image/svg+xml', data: 'U1ZH' };
    },
  };

  // First call: gemini throws 429 -> falls back to svg with fallbackFromGemini=true
  const r1 = await generateImageWithCascade({
    prompt: 'A red kite',
    aspect: '16:9',
    style: 'cartoon',
    signal: new AbortController().signal,
    cooldowns,
    now: () => clock,
    runners,
  });
  assert.equal(r1.provider, 'svg');
  assert.equal(r1.fallbackFromGemini, true);
  assert.equal(geminiCalls, 1);
  assert.equal(svgCalls, 1);

  // Second call 5 minutes later: gemini is skipped without being called
  clock += 5 * 60_000;
  const r2 = await generateImageWithCascade({
    prompt: 'A blue boat',
    aspect: '1:1',
    style: 'flat',
    signal: new AbortController().signal,
    cooldowns,
    now: () => clock,
    runners,
  });
  assert.equal(r2.provider, 'svg');
  assert.equal(r2.fallbackFromGemini, true);
  assert.equal(geminiCalls, 1);
  assert.equal(svgCalls, 2);

  // After 30 minutes total elapsed: cooldown expires and gemini succeeds cleanly
  clock += 26 * 60_000;
  const r3 = await generateImageWithCascade({
    prompt: 'A bright sun',
    aspect: '16:9',
    style: 'minimal',
    signal: new AbortController().signal,
    cooldowns,
    now: () => clock,
    runners,
  });
  assert.equal(r3.provider, 'gemini');
  assert.equal(r3.fallbackFromGemini, false);
  assert.equal(geminiCalls, 2);
});

test('generateWithSvgArtist retries once on invalid SVG XML and sanitizes output', async () => {
  let attempts = 0;
  const mockAi = {
    interactions: {
      create: async () => {
        attempts += 1;
        const text =
          attempts === 1
            ? '<svg><rect width="10" height="10"</svg>' // broken XML on first attempt
            : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="500" cy="360" r="120" fill="#e53935"/></svg>';
        return {
          outputs: [{ type: 'text', text }],
        };
      },
    },
  } as unknown as GoogleGenAI;

  const result = await generateWithSvgArtist({
    ai: mockAi,
    prompt: 'A red sun',
    aspect: '16:9',
    style: 'cartoon',
    signal: new AbortController().signal,
  });

  assert.equal(attempts, 2);
  assert.equal(result.mime, 'image/svg+xml');
  const decoded = Buffer.from(result.data, 'base64').toString('utf8');
  assert.ok(decoded.includes('viewBox="0 0 1280 720"'));
  assert.ok(decoded.includes('<circle'));
});

test('parseRefinerJson handles disallowed refusal JSON and valid English visual prompt JSON', () => {
  const refused = parseRefinerJson(
    '{"allowed":false,"refusal":"Sorry, I cannot depict real people."}',
    'Portrait of celebrity',
    'cartoon',
    'en',
  );
  assert.equal(refused.allowed, false);
  assert.match(refused.refusalMessage ?? '', /cannot depict real people/);

  const accepted = parseRefinerJson(
    '```json\n{"allowed":true,"prompt":"A crimson diamond kite soaring over emerald hills in Kathmandu"}\n```',
    'लाल चंगा',
    'cartoon',
    'ne',
  );
  assert.equal(accepted.allowed, true);
  assert.match(accepted.prompt, /crimson diamond kite/);
});
