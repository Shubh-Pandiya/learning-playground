interface AuthSdk {
  start(): Promise<void>;
  signIn(): Promise<void>;
}

interface SignInState {
  phase: 'loading' | 'signed-out' | 'error';
  error: string | null;
}

function errorCode(error: unknown): string {
  return typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
}

function signInError(error: unknown): string {
  switch (errorCode(error)) {
    case 'auth/popup-blocked':
      return 'Your browser blocked Google sign-in. Allow pop-ups for this site, then try Sign in again.';
    case 'auth/operation-not-supported-in-this-environment':
      return 'Google sign-in is not supported in this browser. Open this site in Safari, Chrome or Firefox and try again.';
    case 'auth/unauthorized-domain':
      return 'This site is not authorized for Google sign-in. The site owner must add this hostname in Firebase Authentication > Settings > Authorized domains.';
    case 'auth/web-storage-unsupported':
      return 'Google sign-in could not access browser storage. Check site storage permissions or try another browser.';
    case 'auth/network-request-failed':
      return 'Could not connect to Google sign-in. Check your connection and try again.';
    default:
      return error instanceof Error ? error.message : String(error);
  }
}

function bounded<T>(operation: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    operation.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/** Prepare before the gesture: awaiting the SDK download inside a click can block mobile pop-ups. */
export function createSignInFlow(load: () => Promise<AuthSdk>, set: (state: SignInState) => void) {
  let ready: AuthSdk | null = null;
  let preparation: Promise<void> | null = null;
  let signingIn = false;

  function prepare(): Promise<void> {
    if (ready) return Promise.resolve();
    if (preparation) return preparation;
    set({ phase: 'loading', error: null });
    preparation = bounded(
      load().then(async (sdk) => {
        await sdk.start();
        return sdk;
      }),
      20_000,
      'Google sign-in could not connect. Check your connection, then try Sign in again.',
    )
      .then((sdk) => {
        ready = sdk;
        set({ phase: 'signed-out', error: null });
      })
      .catch((error: unknown) => set({ phase: 'error', error: signInError(error) }))
      .finally(() => { preparation = null; });
    return preparation;
  }

  async function signIn(): Promise<void> {
    if (signingIn) return;
    // A retry after a failed download only prepares; the next tap opens Google with a fresh gesture.
    if (!ready) return prepare();
    signingIn = true;
    set({ phase: 'loading', error: null });
    try {
      await bounded(
        ready.signIn(),
        120_000,
        'Google sign-in did not finish. Close the sign-in window and try again. If it keeps happening, open this site in your browser rather than an in-app browser.',
      );
    } catch (error) {
      const code = errorCode(error);
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        set({ phase: 'signed-out', error: null });
      } else {
        set({ phase: 'error', error: signInError(error) });
      }
    } finally {
      signingIn = false;
    }
  }

  return { prepare, signIn };
}
