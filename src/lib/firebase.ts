import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  deleteUser,
  getAuth,
  getRedirectResult,
  reauthenticateWithPopup,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const NAMED_DATABASE_ID = 'ai-studio-android-asolas-62c8ad85-b6e7-49e7-b7e4-955733f6a88a';

const app = initializeApp(firebaseConfig);

function createFirestoreDb() {
  const databaseId = firebaseConfig.firestoreDatabaseId || NAMED_DATABASE_ID;
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      databaseId
    );
  } catch {
    return getFirestore(app, databaseId);
  }
}

export const db = createFirestoreDb();
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();

function isIOSSafariStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return isIOS && isStandalone;
}

const REDIRECT_PENDING_KEY = 'asolas_auth_redirect_pending';

function markRedirectPending(pending: boolean) {
  try {
    if (pending) {
      sessionStorage.setItem(REDIRECT_PENDING_KEY, '1');
    } else {
      sessionStorage.removeItem(REDIRECT_PENDING_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function isRedirectPending(): boolean {
  try {
    return sessionStorage.getItem(REDIRECT_PENDING_KEY) === '1';
  } catch {
    return false;
  }
}

export async function signInWithGoogle(): Promise<User | null> {
  if (isIOSSafariStandalone()) {
    markRedirectPending(true);
    try {
      await signInWithRedirect(auth, googleProvider);
      return null;
    } catch (err) {
      markRedirectPending(false);
      throw err;
    }
  }
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      markRedirectPending(true);
      try {
        await signInWithRedirect(auth, googleProvider);
        return null;
      } catch (redirectErr) {
        markRedirectPending(false);
        throw redirectErr;
      }
    }
    throw err;
  }
}

export async function resolveRedirectSignIn(): Promise<User | null> {
  if (!isRedirectPending()) {
    return null;
  }
  markRedirectPending(false);
  try {
    const res = await getRedirectResult(auth);
    return res?.user ?? null;
  } catch (err) {
    console.warn('Redirect sign-in check:', err);
    return null;
  }
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function ensureRecentSignInForDeletion(): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Debes tener una sesión activa para eliminar tu cuenta.');
  }
  const lastSignInMs = currentUser.metadata?.lastSignInTime
    ? Date.parse(currentUser.metadata.lastSignInTime)
    : 0;
  const needsFreshLogin = !lastSignInMs || Date.now() - lastSignInMs > 4 * 60 * 1000;
  if (!needsFreshLogin) return;

  try {
    await reauthenticateWithPopup(currentUser, googleProvider);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Se canceló la verificación con Google. Tu cuenta no fue eliminada.');
    }
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      throw new Error(
        'Por seguridad de Google, cierra sesión, vuelve a iniciar sesión y luego presiona Eliminar cuenta.'
      );
    }
    throw new Error('No pudimos verificar tu identidad con Google. Cierra sesión, vuelve a entrar e intenta de nuevo.');
  }
}

export async function reauthenticateWithGoogleForPinReset(): Promise<User> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    const signedIn = await signInWithGoogle();
    if (!signedIn) {
      throw new Error('Completa el inicio de sesión con Google y vuelve a intentar.');
    }
    return signedIn;
  }
  try {
    const result = await reauthenticateWithPopup(currentUser, googleProvider);
    return result.user;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Se canceló la verificación con Google.');
    }
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      throw new Error('Tu navegador bloqueó la ventana de Google. Habilita ventanas emergentes e intenta de nuevo.');
    }
    if (code === 'auth/user-mismatch') {
      throw new Error('Debes elegir la misma cuenta de Google con la que iniciaste sesión.');
    }
    throw new Error('No pudimos verificar tu cuenta de Google. Intenta de nuevo.');
  }
}

export async function deleteCurrentFirebaseUser(): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) return;
  try {
    await deleteUser(currentUser);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/requires-recent-login') {
      await reauthenticateWithPopup(currentUser, googleProvider);
      await deleteUser(currentUser);
      return;
    }
    throw err;
  }
}

