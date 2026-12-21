// The Admin SDK, for server routes only (app/api). Never import this from
// client code. It starts only with a service account for Dredda's own
// project, so it can never reach Dreda's.
import { cert, getApp, getApps, initializeApp, type App } from 'firebase-admin/app';

export const DREDDA_PROJECT = 'dredda-2bcb5';

type ServiceAccount = { project_id?: string; client_email?: string; private_key?: string };

function serviceAccount(): ServiceAccount | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as ServiceAccount;
    return parsed.project_id === DREDDA_PROJECT && parsed.client_email && parsed.private_key ? parsed : null;
  } catch {
    return null;
  }
}

/** The admin app, or null when no service account for dredda-2bcb5 is set. */
export function adminApp(): App | null {
  const account = serviceAccount();
  if (!account) return null;
  if (getApps().length) return getApp();
  return initializeApp({ credential: cert({ projectId: account.project_id, clientEmail: account.client_email, privateKey: account.private_key }), projectId: DREDDA_PROJECT });
}

/** A secret only the server knows, for hashing codes. */
export function serverSecret(): string {
  return process.env.EMAIL_CODE_SECRET || serviceAccount()?.private_key || '';
}
