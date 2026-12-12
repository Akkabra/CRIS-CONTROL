import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  browserPopupRedirectResolver,
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type UserCredential,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const GOOGLE_REDIRECT_PENDING_KEY = 'cris_google_redirect_pending';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
auth.languageCode = 'es';

export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.addScope('email');
googleAuthProvider.addScope('profile');
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isStandalonePWA(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    nav.standalone === true
  );
}

export function wasGoogleRedirectPending(): boolean {
  try {
    return window.sessionStorage.getItem(GOOGLE_REDIRECT_PENDING_KEY) === '1';
  } catch {
    return false;
  }
}

function markGoogleRedirectPending(): void {
  try {
    window.sessionStorage.setItem(GOOGLE_REDIRECT_PENDING_KEY, '1');
  } catch {
    // Ignore storage restriction errors
  }
}

export function clearGoogleRedirectPending(): void {
  try {
    window.sessionStorage.removeItem(GOOGLE_REDIRECT_PENDING_KEY);
  } catch {
    // Ignore storage restriction errors
  }
}

export interface MappedGoogleAuthError {
  message: string;
  showOpenTabHint: boolean;
  suggestEmailFallback: boolean;
}

export function mapGoogleAuthError(
  err: unknown,
  options: { isInIframe?: boolean } = {},
): MappedGoogleAuthError {
  const isInIframe = options.isInIframe ?? isEmbeddedIframe();
  const code = (err as { code?: string })?.code || '';

  if (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment'
  ) {
    return {
      message:
        'Tu navegador bloqueó la ventana emergente de Google. Ábrela en una pestaña nueva o usa tu correo.',
      showOpenTabHint: true,
      suggestEmailFallback: false,
    };
  }

  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return {
      message: `Este enlace (${host}) aún no está autorizado en Firebase para Google. Agrega este dominio en Firebase Auth o entra con tu correo abajo.`,
      showOpenTabHint: false,
      suggestEmailFallback: true,
    };
  }

  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request'
  ) {
    return {
      message:
        'La ventana de Google se cerró antes de terminar. Intenta de nuevo o abre la app en una pestaña nueva.',
      showOpenTabHint: isInIframe,
      suggestEmailFallback: false,
    };
  }

  if (code === 'auth/missing-initial-state') {
    return {
      message:
        'El navegador restringió el estado temporal al volver de Google. Intenta de nuevo en una pestaña directa o usa tu correo.',
      showOpenTabHint: isInIframe,
      suggestEmailFallback: true,
    };
  }

  if (code === 'auth/account-exists-with-different-credential') {
    return {
      message:
        'Ya existe una cuenta registrada con ese correo usando contraseña. Entra abajo con tu correo y contraseña.',
      showOpenTabHint: false,
      suggestEmailFallback: true,
    };
  }

  if (code === 'auth/operation-not-allowed') {
    return {
      message:
        'El acceso con Google debe estar habilitado en Firebase Authentication, o puedes entrar con correo y contraseña.',
      showOpenTabHint: false,
      suggestEmailFallback: true,
    };
  }

  if (code === 'auth/user-disabled') {
    return {
      message: 'Esta cuenta se encuentra deshabilitada temporalmente.',
      showOpenTabHint: false,
      suggestEmailFallback: false,
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      message:
        'No pudimos conectar con Google. Revisa tu conexión a internet o desactiva el bloqueador de ventanas.',
      showOpenTabHint: false,
      suggestEmailFallback: false,
    };
  }

  return {
    message: `No se pudo iniciar sesión con Google${code ? ` (${code})` : ''}. Prueba abrir en pestaña nueva o usar correo.`,
    showOpenTabHint: isInIframe,
    suggestEmailFallback: false,
  };
}

export const signInWithGoogle = () =>
  signInWithPopup(auth, googleAuthProvider, browserPopupRedirectResolver);

export const signInWithGoogleRedirect = async () => {
  markGoogleRedirectPending();
  try {
    await signInWithRedirect(auth, googleAuthProvider, browserPopupRedirectResolver);
  } catch (err) {
    clearGoogleRedirectPending();
    throw err;
  }
};

export interface GoogleRedirectOutcome {
  credential: UserCredential | null;
  error: MappedGoogleAuthError | null;
  staleRedirect: boolean;
}

let redirectResultPromise: Promise<GoogleRedirectOutcome> | null = null;

export function consumeGoogleRedirectResult(): Promise<GoogleRedirectOutcome> {
  if (redirectResultPromise) {
    return redirectResultPromise;
  }

  redirectResultPromise = (async () => {
    const hadPendingRedirect = wasGoogleRedirectPending();
    try {
      await auth.authStateReady();
      const credential = await getRedirectResult(auth, browserPopupRedirectResolver);
      clearGoogleRedirectPending();

      if (credential?.user) {
        return { credential, error: null, staleRedirect: false };
      }

      if (hadPendingRedirect && !auth.currentUser) {
        return {
          credential: null,
          error: {
            message:
              'No se pudo completar el regreso desde Google en este navegador. Intenta de nuevo o usa tu correo abajo.',
            showOpenTabHint: isEmbeddedIframe(),
            suggestEmailFallback: true,
          },
          staleRedirect: true,
        };
      }

      return { credential: null, error: null, staleRedirect: false };
    } catch (err) {
      clearGoogleRedirectPending();
      console.error('Google redirect result error:', err);
      return {
        credential: null,
        error: mapGoogleAuthError(err),
        staleRedirect: false,
      };
    }
  })();

  return redirectResultPromise;
}

export const signInWithEmail = (email: string, password: string) =>
  signInWithEmailAndPassword(auth, email, password);

export const registerWithEmail = async (email: string, password: string, fullName: string) => {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  if (fullName.trim()) {
    await updateProfile(cred.user, { displayName: fullName.trim() });
  }
  return cred;
};

export const logOut = () => {
  clearGoogleRedirectPending();
  return signOut(auth);
};

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Debes iniciar sesión para continuar.');
  }

  const executeWithToken = async (forceRefresh: boolean) => {
    const token = await user.getIdToken(forceRefresh);
    const headers = new Headers(init.headers);
    headers.set('X-Firebase-Auth', token);
    if (typeof init.body === 'string' && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return fetch(input, { cache: 'no-store', ...init, headers });
  };

  const res = await executeWithToken(false);
  if (res.status === 401) {
    return executeWithToken(true);
  }
  return res;
}
