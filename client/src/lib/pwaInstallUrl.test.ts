import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolvePwaInstallTarget } from './pwaInstallUrl.ts';

describe('resolvePwaInstallTarget', () => {
  it('flags private ais-dev- preview URLs so dead/auth-gated links are never opened directly', () => {
    const res = resolvePwaInstallTarget(
      'https://ais-dev-zw5nkfgbqk46qlwohjy7il-862605131845.asia-southeast1.run.app',
    );
    assert.equal(res.isPrivatePreview, true);
    assert.equal(res.externalUrl, null);
    assert.equal(
      res.copyableUrl,
      'https://ais-pre-zw5nkfgbqk46qlwohjy7il-862605131845.asia-southeast1.run.app/',
    );
  });

  it('returns direct externalUrl for published/shared domains and localhost', () => {
    const pub = resolvePwaInstallTarget(
      'https://ais-pre-zw5nkfgbqk46qlwohjy7il-862605131845.asia-southeast1.run.app/',
    );
    assert.equal(pub.isPrivatePreview, false);
    assert.equal(
      pub.externalUrl,
      'https://ais-pre-zw5nkfgbqk46qlwohjy7il-862605131845.asia-southeast1.run.app/',
    );

    const custom = resolvePwaInstallTarget('https://aurex.app');
    assert.equal(custom.isPrivatePreview, false);
    assert.equal(custom.externalUrl, 'https://aurex.app/');
  });
});
