// The Admin SDK, for server routes only (app/api). Never import this from
// client code. It starts only with a service account for Dredda's own
// project, so it can never reach Dreda's.
import { cert, getApp, getApps, initializeApp, type App } from 'firebase-admin/app';

export const DREDDA_PROJECT = 'dredda-2bcb5';

type ServiceAccount = { project_id?: string; client_email?: string; private_key?: string };

/** The service account in FIREBASE_SERVICE_ACCOUNT, or null when it is
 *  missing or for another project. A key pasted into a hosting dashboard
 *  often keeps its line breaks as the two characters backslash and n;
 *  they are turned back into line breaks, or the key cannot be read. */
export function parseServiceAccount(raw: string | undefined): ServiceAccount | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw.trim()) as ServiceAccount;
    if (parsed.project_id !== DREDDA_PROJECT || !parsed.client_email || !parsed.private_key) return null;
    return { ...parsed, private_key: parsed.private_key.replace(/\\n/g, '\n') };
  } catch {
    return null;
  }
}

const serviceAccount = () => parseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT);
let broken = false;

/** The admin app, or null when no service account for dredda-2bcb5 is set. */
export function adminApp(): App | null {
  const account = serviceAccount();
  if (!account || broken) return null;
  if (getApps().length) return getApp();
  try {
    return initializeApp({ credential: cert({ projectId: account.project_id, clientEmail: account.client_email, privateKey: account.private_key }), projectId: DREDDA_PROJECT });
  } catch (e) {
    // A key that cannot be read: sign up falls back to the email link
    // rather than failing. The message names the problem, never the key.
    broken = true;
    console.error(`FIREBASE_SERVICE_ACCOUNT could not be used: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

/** A secret only the server knows, for hashing codes. */
export function serverSecret(): string {
  return process.env.EMAIL_CODE_SECRET || serviceAccount()?.private_key || '';
}
