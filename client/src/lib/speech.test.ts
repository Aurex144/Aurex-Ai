import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import { plainTextForSpeech, stripStatusAnnouncements } from './speech.ts';

describe('Gemini-only TTS contract', () => {
  it('contains zero local/browser speechSynthesis references across speech.ts, VoiceCallModal.tsx, and tts.ts', () => {
    const files = [
      'client/src/lib/speech.ts',
      'client/src/components/VoiceCallModal.tsx',
      'server/routes/tts.ts',
    ];
    for (const file of files) {
      const src = fs.readFileSync(file, 'utf8');
      assert.equal(/speechSynthesis|SpeechSynthesisUtterance|fallbackBrowserSpeak|X-TTS-Fallback/.test(src), false, `${file} must not reference browser TTS`);
    }
  });

  it('strips markdown cleanly for spoken Gemini TTS output', () => {
    const out = plainTextForSpeech('## Hello **AUREX**\nCheck [this](https://example.com) and `code`');
    assert.equal(out, 'Hello AUREX Check this and code');
  });

  it('never allows spoken Listening or Speaking status announcements', () => {
    assert.equal(stripStatusAnnouncements('Listening'), '');
    assert.equal(stripStatusAnnouncements('Listening...'), '');
    assert.equal(stripStatusAnnouncements('Speaking…'), '');
    assert.equal(stripStatusAnnouncements('Speaking: Hello there!'), 'Hello there!');
    assert.equal(stripStatusAnnouncements('Listening... Sure, I can help.'), 'Sure, I can help.');
    assert.equal(plainTextForSpeech('Speaking'), '');
  });
});
