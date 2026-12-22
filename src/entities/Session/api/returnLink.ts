import { env } from '@/src/core/shared/config/env';

/** Whether Firebase lets an email lead back to `host`: a listed domain, or
 *  a subdomain of one. Tested in test/sessionConfirmLink.test.ts. */
export function isAuthorisedHost(host: string, domains: string[]): boolean {
  return domains.some((d) => host === d || host.endsWith(`.${d}`));
}

/** Asks Firebase for its authorised domains (public settings, the same call
 *  its own SDK makes). Without a clear yes the email goes without a way
 *  back: the link still confirms, and the open page still moves on. */
export async function canReturnHere(): Promise<boolean> {
  if (env.firebase.useEmulator) return true;
  try {
    const res = await fetch(`https://identitytoolkit.googleapis.com/v1/projects?key=${env.firebase.apiKey}`, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return false;
    const { authorizedDomains = [] } = (await res.json()) as { authorizedDomains?: string[] };
    return isAuthorisedHost(window.location.hostname, authorizedDomains);
  } catch {
    return false;
  }
}
