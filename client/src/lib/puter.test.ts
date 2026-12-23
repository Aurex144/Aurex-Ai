import assert from 'node:assert/strict';
import test from 'node:test';
import {
  __resetPuterAuthForTest,
  dismissPuterSignInCard,
  ensureSignedIn,
  formatPuterAuthError,
  getPuterAuthSnapshot,
  isPuterSignedIn,
  signOutPuter,
  startPuterSignInFromClick,
} from './puter.ts';

function setMockWindow(puter?: unknown) {
  (globalThis as unknown as { window?: unknown }).window = { puter };
}

test('ensureSignedIn opens the sign-in card when signed out and runs continuation on sign-in', async () => {
  let signedIn = false;
  let continued = false;
  let signInCalledSync = false;

  setMockWindow({
    auth: {
      isSignedIn: () => signedIn,
      signIn: () => {
        signInCalledSync = true;
        signedIn = true;
        return Promise.resolve({ username: 'aarav_student' });
      },
      signOut: () => {
        signedIn = false;
      },
      getUser: () => Promise.resolve({ username: 'aarav_student' }),
    },
    ai: {
      txt2img: () => Promise.reject(new Error('not used')),
      chat: () => Promise.resolve(''),
    },
    kv: {
      get: () => Promise.resolve(0),
      set: () => Promise.resolve(true),
    },
  });

  __resetPuterAuthForTest();
  assert.equal(isPuterSignedIn(), false);

  const ensurePromise = ensureSignedIn(() => {
    continued = true;
  });

  // Allow microtask to evaluate isSignedIn
  await Promise.resolve();
  assert.equal(getPuterAuthSnapshot().promptOpen, true);

  // Trigger sign-in synchronously like a click handler
  startPuterSignInFromClick();
  assert.equal(signInCalledSync, true);

  const result = await ensurePromise;
  assert.equal(result, true);
  assert.equal(continued, true);
  assert.equal(getPuterAuthSnapshot().promptOpen, false);
  assert.equal(getPuterAuthSnapshot().isSignedIn, true);
  assert.equal(getPuterAuthSnapshot().user?.username, 'aarav_student');

  // Sign out resets state cleanly
  await signOutPuter();
  assert.equal(getPuterAuthSnapshot().isSignedIn, false);
  assert.equal(getPuterAuthSnapshot().user, null);
});

test('dismissing the sign-in card resolves ensureSignedIn to false without running action', async () => {
  let continued = false;

  setMockWindow({
    auth: {
      isSignedIn: () => false,
      signIn: () => Promise.reject(new Error('cancelled by user')),
      signOut: () => Promise.resolve(),
      getUser: () => Promise.resolve({}),
    },
  });

  __resetPuterAuthForTest();
  const promise = ensureSignedIn(() => {
    continued = true;
  });

  await Promise.resolve();
  assert.equal(getPuterAuthSnapshot().promptOpen, true);

  dismissPuterSignInCard();
  const ok = await promise;
  assert.equal(ok, false);
  assert.equal(continued, false);
  assert.equal(getPuterAuthSnapshot().promptOpen, false);
});

test('formatPuterAuthError returns friendly messages for cancel, popup, account error, and network errors', () => {
  assert.match(formatPuterAuthError(new Error('User cancelled sign-in')), /closed/i);
  assert.match(formatPuterAuthError(new Error('Popup window blocked')), /address bar/i);
  assert.match(
    formatPuterAuthError(new Error('Your account could not be created. Please contact support@puter.com and include this code: ERR123')),
    /follow the steps/i,
  );
  assert.match(formatPuterAuthError(new Error('Server 500')), /still work normally/i);
});

test('sign-in failure shows help card, passes supported option, extracts code, and tags global error handler as auth', async () => {
  let receivedOptions: unknown = 'not-called';
  let reportedMeta: { feature: string } | null = null;

  (globalThis as unknown as { window?: unknown }).window = {
    __aurexReportError: (_err: unknown, meta: { feature: string }) => {
      reportedMeta = meta;
    },
    puter: {
      auth: {
        isSignedIn: () => false,
        signIn: (opts?: unknown) => {
          receivedOptions = opts;
          return Promise.reject(
            new Error('Your account could not be created. Please contact support@puter.com and include this code: PUTER-9921'),
          );
        },
        signOut: () => Promise.resolve(),
        getUser: () => Promise.resolve({}),
      },
    },
  };

  __resetPuterAuthForTest();
  void ensureSignedIn();
  await Promise.resolve();
  startPuterSignInFromClick();
  await new Promise((r) => setTimeout(r, 10));

  const snap = getPuterAuthSnapshot();
  assert.deepEqual(receivedOptions, { attempt_temp_user_creation: false });
  assert.equal(snap.showHelpCard, true);
  assert.equal(snap.errorDetails?.code, 'PUTER-9921');
  assert.deepEqual(reportedMeta, { feature: 'auth' });
});

test('checkPuterAuthOnReturn resumes pending action after student signs in on puter.com', async () => {
  const { checkPuterAuthOnReturn } = await import('./puter.ts');
  let signedIn = false;
  let resumed = false;

  setMockWindow({
    auth: {
      isSignedIn: () => signedIn,
      signIn: () => Promise.reject(new Error('closed')),
      signOut: () => Promise.resolve(),
      getUser: () => Promise.resolve({ username: 'maya_student' }),
    },
  });

  __resetPuterAuthForTest();
  const pending = ensureSignedIn(() => {
    resumed = true;
  });
  await Promise.resolve();
  assert.equal(getPuterAuthSnapshot().promptOpen, true);

  // Student signs in on puter.com tab and switches back
  signedIn = true;
  const ok = await checkPuterAuthOnReturn();
  assert.equal(ok, true);
  assert.equal(await pending, true);
  assert.equal(resumed, true);
  assert.equal(getPuterAuthSnapshot().promptOpen, false);
  assert.equal(getPuterAuthSnapshot().isSignedIn, true);
});

test('auth_window_closed auto-recovers if sign-in actually succeeded on Android Chrome', async () => {
  let signedIn = false;
  let resumed = false;
  let reported = false;

  (globalThis as unknown as { window?: unknown }).window = {
    __aurexReportError: () => {
      reported = true;
    },
    puter: {
      auth: {
        isSignedIn: () => signedIn,
        signIn: () => {
          signedIn = true;
          return Promise.reject({ error: 'auth_window_closed' });
        },
        signOut: () => Promise.resolve(),
        getUser: () => Promise.resolve({ username: 'rohan_android' }),
      },
    },
  };

  __resetPuterAuthForTest();
  const pending = ensureSignedIn(() => {
    resumed = true;
  });
  await Promise.resolve();
  startPuterSignInFromClick();
  assert.equal(await pending, true);
  assert.equal(resumed, true);
  assert.equal(reported, false);
  assert.equal(getPuterAuthSnapshot().showHelpCard, false);
  assert.equal(getPuterAuthSnapshot().user?.username, 'rohan_android');
});

test('auth_window_closed while signed out shows mobile help card without triggering crash toast', async () => {
  let reported = false;

  (globalThis as unknown as { window?: unknown }).window = {
    __aurexReportError: () => {
      reported = true;
    },
    puter: {
      auth: {
        isSignedIn: () => false,
        signIn: () => Promise.reject({ error: 'auth_window_closed' }),
        signOut: () => Promise.resolve(),
        getUser: () => Promise.resolve({}),
      },
    },
  };

  __resetPuterAuthForTest();
  void ensureSignedIn();
  await Promise.resolve();
  startPuterSignInFromClick();
  await new Promise((r) => setTimeout(r, 15));

  const snap = getPuterAuthSnapshot();
  assert.equal(snap.showHelpCard, true);
  assert.match(snap.error ?? '', /puter\.com/i);
  assert.equal(reported, false);
});

