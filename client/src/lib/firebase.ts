import type { FirebaseApp } from 'firebase/app';
import type { Auth, Unsubscribe, User } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import firebaseConfig from '../../../firebase-applet-config.json';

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

export async function signInWithGoogle(): Promise<User> {
  const { auth, authMod } = await getFirebaseAuth();
  const provider = new authMod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await authMod.signInWithPopup(auth, provider);
  return result.user;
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
