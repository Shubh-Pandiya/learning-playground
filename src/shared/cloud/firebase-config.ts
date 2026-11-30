/**
 * Firebase web config for optional cloud sync, read from build-time env vars so no real
 * values live in this repo or on any development machine.
 *
 * - Hosted site: GitHub → Settings → Secrets and variables → Actions → Variables
 *   (passed to the build by .github/workflows/pages.yml).
 * - Local machine (optional): a git-ignored `.env.local` with the same names.
 *
 * These values are public by design: they ship inside the JavaScript of the site, and
 * access is enforced by Firebase Auth + `firestore.rules`. Never put a service-account
 * key, password or login token here or anywhere in the repo.
 * While a required value is missing, cloud sync is hidden and the app is local-only.
 */
const env = import.meta.env;
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** Local testing against the Firebase emulators: `VITE_LP_FIREBASE_EMULATOR=1`. */
export const useEmulator = env.VITE_LP_FIREBASE_EMULATOR === '1';

const projectId = str(env.VITE_FIREBASE_PROJECT_ID);
const projectConfig = {
  apiKey: str(env.VITE_FIREBASE_API_KEY),
  authDomain: str(env.VITE_FIREBASE_AUTH_DOMAIN) || (projectId ? `${projectId}.firebaseapp.com` : ''),
  projectId,
  appId: str(env.VITE_FIREBASE_APP_ID),
};

export const firebaseConfig = useEmulator
  ? { apiKey: 'demo-key', authDomain: 'demo-learning-playground.firebaseapp.com', projectId: 'demo-learning-playground', appId: 'demo-app' }
  : projectConfig;

/**
 * Google account emails that may open /admin (comma-separated `VITE_LP_ADMIN_EMAILS`).
 * This only shows the admin link; the list in `firestore.rules` is what enforces access.
 */
export const adminEmails: string[] = str(env.VITE_LP_ADMIN_EMAILS)
  .split(',')
  .map((e) => e.trim())
  .filter(Boolean);

export const isCloudConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId,
);

export const isAdminEmail = (email: string | null | undefined): boolean =>
  !!email && adminEmails.map((e) => e.toLowerCase()).includes(email.toLowerCase());
