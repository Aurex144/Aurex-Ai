import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getConnectorLabelForTool,
  getGeminiToolDeclarations,
  verifyConnectorCredentials,
} from './connectors.ts';
import { sanitizeAttachments } from './limits.ts';

test('getGeminiToolDeclarations emits expected Gemini built-in and function tools', () => {
  const decls = getGeminiToolDeclarations(['web_search', 'url_reader', 'weather', 'github']);
  assert.equal(decls.some((d) => d.type === 'google_search'), true);
  assert.equal(decls.some((d) => d.type === 'url_context'), true);
  assert.equal(
    decls.some((d) => d.type === 'function' && d.name === 'get_live_weather'),
    true,
  );
  assert.equal(
    decls.some((d) => d.type === 'function' && d.name === 'github_search'),
    true,
  );
});

test('getConnectorLabelForTool maps tool names cleanly', () => {
  assert.equal(getConnectorLabelForTool('get_live_weather'), 'Live Weather');
  assert.equal(getConnectorLabelForTool('github_search'), 'GitHub');
  assert.equal(getConnectorLabelForTool('search_wikipedia'), 'Wikipedia');
});

test('verifyConnectorCredentials blocks private SSRF endpoints on custom_api', async () => {
  for (const url of [
    'http://localhost:3000/test',
    'http://127.0.0.1/admin',
    'https://192.168.1.10/api',
    'http://10.0.0.1/secret',
    'http://169.254.169.254/latest/meta-data',
  ]) {
    const res = await verifyConnectorCredentials('custom_api', { url });
    assert.equal(res.ok, false, `Expected ${url} to be blocked`);
  }
});

test('verifyConnectorCredentials rejects missing tokens for workspace connectors and allows public github', async () => {
  const notionRes = await verifyConnectorCredentials('notion', {});
  assert.equal(notionRes.ok, false);

  const linearRes = await verifyConnectorCredentials('linear', {});
  assert.equal(linearRes.ok, false);

  const slackRes = await verifyConnectorCredentials('slack', {});
  assert.equal(slackRes.ok, false);

  const ghRes = await verifyConnectorCredentials('github', {});
  assert.equal(ghRes.ok, true);
  assert.equal(ghRes.accountLabel, 'Public GitHub API');
});

test('sanitizeAttachments strips data URL prefix and validates kinds', () => {
  const result = sanitizeAttachments([
    {
      name: 'photo.png',
      mimeType: 'image/png',
      kind: 'image',
      data: 'data:image/png;base64,iVBORw0KGgo=',
    },
    {
      name: 'notes.txt',
      mimeType: 'text/plain',
      kind: 'text',
      data: 'Hello world',
    },
    {
      name: 'empty.pdf',
      mimeType: 'application/pdf',
      kind: 'document',
      data: '',
    },
  ]);

  assert.equal(result.length, 2);
  assert.equal(result[0].data, 'iVBORw0KGgo=');
  assert.equal(result[0].kind, 'image');
  assert.equal(result[1].kind, 'text');
  assert.equal(result[1].data, 'Hello world');
});
