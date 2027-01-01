import type { FirebaseApp } from 'firebase/app';
import type { Auth, Unsubscribe, User } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import firebaseConfig from '../../../firebase-applet-config.json';
import { resolveGoogleAuthFallbackAction } from './googleIdentity';

let appPromise: Promise<FirebaseApp> | null = null;
let dbPromise: Promise<Firestore> | null = null;
let authPromise: Promise<{ auth: Auth; authMod: typeof import('firebase/auth') }> | null = null;
let cachedAuth: Auth | null = null;

async function getFirebaseApp(): Promise<FirebaseApp> {
  if (!appPromise) {
    appPromise = import('firebase/app').then(({ initializeApp }) => initializeApp(firebaseConfig));
  }
  return appPromise;
}

export async function getFirebaseDb(): Promise<Firestore> {
  if (!dbPromise) {
    dbPromise = Promise.all([getFirebaseApp(), import('firebase/firestore')]).then(
      ([app, { getFirestore }]) => getFirestore(app, firebaseConfig.firestoreDatabaseId),
    );
  }
  return dbPromise;
}

async function getFirebaseAuth(): Promise<{ auth: Auth; authMod: typeof import('firebase/auth') }> {
  if (!authPromise) {
    authPromise = Promise.all([getFirebaseApp(), import('firebase/auth')]).then(
      ([app, authMod]) => {
        const auth = authMod.getAuth(app);
        cachedAuth = auth;
        return { auth, authMod };
      },
    );
  }
  return authPromise;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const user = cachedAuth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user?.uid,
      email: user?.email,
      emailVerified: user?.emailVerified,
      isAnonymous: user?.isAnonymous,
      tenantId: user?.tenantId,
      providerInfo:
        user?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    const [db, { doc, getDocFromServer }] = await Promise.all([
      getFirebaseDb(),
      import('firebase/firestore'),
    ]);
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function subscribeToAuth(callback: (user: User | null) => void): Unsubscribe {
  let cancelled = false;
  let innerUnsub: Unsubscribe | null = null;

  void getFirebaseAuth()
    .then(({ auth, authMod }) => {
      if (cancelled) return;
      innerUnsub = authMod.onAuthStateChanged(auth, callback);
    })
    .catch((err) => {
      console.error('Firebase Auth initialization failed:', err);
      if (!cancelled) {
        callback(null);
      }
    });

  return () => {
    cancelled = true;
    innerUnsub?.();
  };
}

export function getGoogleOAuthClientId(): string {
  return typeof firebaseConfig.oAuthClientId === 'string'
    ? firebaseConfig.oAuthClientId.trim()
    : '';
}

export interface GoogleSignInFlowResult {
  user: User | null;
  redirected: boolean;
  cancelled: boolean;
}

let redirectResultPromise: Promise<{ user: User | null; error: unknown | null }> | null = null;

export function completeGoogleRedirectIfPending(): Promise<{
  user: User | null;
  error: unknown | null;
}> {
  if (redirectResultPromise) return redirectResultPromise;
  redirectResultPromise = (async () => {
    try {
      const { auth, authMod } = await getFirebaseAuth();
      const result = await authMod.getRedirectResult(auth);
      return { user: result?.user ?? null, error: null };
    } catch (err) {
      return { user: null, error: err };
    }
  })();
  return redirectResultPromise;
}

export async function signInWithGoogleIdToken(idToken: string): Promise<User> {
  const { auth, authMod } = await getFirebaseAuth();
  const credential = authMod.GoogleAuthProvider.credential(idToken);
  const result = await authMod.signInWithCredential(auth, credential);
  return result.user;
}

export async function signInWithGoogleFlow(options?: {
  allowRedirectFallback?: boolean;
}): Promise<GoogleSignInFlowResult> {
  const { auth, authMod } = await getFirebaseAuth();
  const provider = new authMod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const result = await authMod.signInWithPopup(auth, provider);
    return { user: result.user, redirected: false, cancelled: false };
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    const action = resolveGoogleAuthFallbackAction(code, {
      alreadyTriedRedirect: options?.allowRedirectFallback === false,
    });
    if (action === 'cancelled') {
      return { user: null, redirected: false, cancelled: true };
    }
    if (action === 'redirect') {
      await authMod.signInWithRedirect(auth, provider);
      return { user: null, redirected: true, cancelled: false };
    }
    throw err;
  }
}

export async function signInWithGoogle(): Promise<User> {
  const outcome = await signInWithGoogleFlow({ allowRedirectFallback: false });
  if (!outcome.user) {
    const cancelErr = new Error('Sign-in cancelled') as Error & { code: string };
    cancelErr.code = 'auth/popup-closed-by-user';
    throw cancelErr;
  }
  return outcome.user;
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName?: string,
): Promise<User> {
  const { auth, authMod } = await getFirebaseAuth();
  const result = await authMod.createUserWithEmailAndPassword(auth, email.trim(), password);
  const trimmedName = displayName?.trim();
  if (trimmedName) {
    try {
      await authMod.updateProfile(result.user, { displayName: trimmedName.slice(0, 80) });
    } catch {
      // non-fatal display name update failure
    }
  }
  try {
    await authMod.sendEmailVerification(result.user);
  } catch {
    // non-fatal verification email failure
  }
  return result.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const { auth, authMod } = await getFirebaseAuth();
  const result = await authMod.signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

export async function sendPasswordReset(email: string): Promise<void> {
  const { auth, authMod } = await getFirebaseAuth();
  await authMod.sendPasswordResetEmail(auth, email.trim());
}

export async function getCurrentIdToken(forceRefresh = false): Promise<string | null> {
  try {
    const { auth } = await getFirebaseAuth();
    const user = auth.currentUser;
    if (!user) return null;
    return await user.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export function getCurrentFirebaseUser(): User | null {
  return cachedAuth?.currentUser ?? null;
}

export async function signOutFirebase(): Promise<void> {
  const { auth, authMod } = await getFirebaseAuth();
  await authMod.signOut(auth);
}
