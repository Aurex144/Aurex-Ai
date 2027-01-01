import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getFriendlyFirebaseAuthError,
  isMobileUserAgent,
  resolveGoogleAuthFallbackAction,
  shouldFallbackFromPromptMoment,
} from './googleIdentity.ts';

describe('Google Identity Services & Firebase fallback helpers', () => {
  it('treats popup close and cancel as silent cancellation', () => {
    assert.equal(resolveGoogleAuthFallbackAction('auth/popup-closed-by-user'), 'cancelled');
    assert.equal(resolveGoogleAuthFallbackAction('auth/cancelled-popup-request'), 'cancelled');
  });

  it('redirects when popup is blocked or unsupported on first attempt, never loops after redirect', () => {
    assert.equal(resolveGoogleAuthFallbackAction('auth/popup-blocked'), 'redirect');
    assert.equal(
      resolveGoogleAuthFallbackAction('auth/operation-not-supported-in-this-environment'),
      'redirect',
    );
    assert.equal(
      resolveGoogleAuthFallbackAction('auth/popup-blocked', { alreadyTriedRedirect: true }),
      'error',
    );
  });

  it('never redirects on unauthorized-domain or config errors', () => {
    assert.equal(resolveGoogleAuthFallbackAction('auth/unauthorized-domain'), 'error');
    assert.equal(resolveGoogleAuthFallbackAction('auth/internal-error'), 'error');
    assert.equal(resolveGoogleAuthFallbackAction('auth/network-request-failed'), 'error');
  });

  it('classifies GIS prompt moment outcomes cleanly for auto vs manual trigger', () => {
    assert.equal(
      shouldFallbackFromPromptMoment({ isNotDisplayed: () => true }, false),
      'fallback',
    );
    assert.equal(
      shouldFallbackFromPromptMoment(
        { isSkippedMoment: () => true, getSkippedReason: () => 'user_cancel' },
        false,
      ),
      'cancelled',
    );
    assert.equal(
      shouldFallbackFromPromptMoment(
        { isSkippedMoment: () => true, getSkippedReason: () => 'user_cancel' },
        true,
      ),
      'fallback',
    );
    assert.equal(
      shouldFallbackFromPromptMoment(
        { isDismissedMoment: () => true, getDismissedReason: () => 'credential_returned' },
        true,
      ),
      'handled',
    );
    assert.equal(
      shouldFallbackFromPromptMoment(
        { isDismissedMoment: () => true, getDismissedReason: () => 'tap_outside' },
        false,
      ),
      'cancelled',
    );
  });

  it('formats actionable Firebase Auth errors with exact hostname', () => {
    const unauthorized = getFriendlyFirebaseAuthError(
      { code: 'auth/unauthorized-domain' },
      'aurex-ai-tm7b.onrender.com',
    );
    assert.match(unauthorized, /aurex-ai-tm7b\.onrender\.com/);
    assert.match(unauthorized, /Authorized domains/);
    assert.equal(
      getFriendlyFirebaseAuthError({ code: 'auth/popup-closed-by-user' }),
      '',
    );
    assert.match(
      getFriendlyFirebaseAuthError({ code: 'auth/account-exists-with-different-credential' }),
      /different sign-in method/,
    );
  });

  it('detects mobile user agents accurately', () => {
    assert.equal(isMobileUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130.0'), true);
    assert.equal(isMobileUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'), true);
    assert.equal(isMobileUserAgent('Mozilla/5.0 (X11; Linux x86_64) Chrome/130.0'), false);
  });
});
