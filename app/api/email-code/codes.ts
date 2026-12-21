// The server half of the email code (build brief A1). Codes live in the
// top-level `emailCodes/{uid}`, which no client can read or write.
import { createHash, randomInt } from 'node:crypto';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { checkCode, CODE_LENGTH, EMAIL_CODES_ON, DEAD_CODE, digitsOf, isCode, newCodeDoc, resendWait, WRONG_CODE, type EmailCodeDoc } from '@/src/entities/Session/model/emailCode';
import { adminApp, serverSecret } from '@/src/shared/server/firebaseAdmin';
import { emailConfigured, sendEmail } from '@/src/shared/server/email';

/** Whether this server can send codes; without it the page uses the email link. */
export const codesReady = () => EMAIL_CODES_ON && Boolean(adminApp() && emailConfigured() && serverSecret());

const hashOf = (uid: string, code: string) => createHash('sha256').update(`${uid}:${code}:${serverSecret()}`).digest('hex');

type Reply = { status: number; body: Record<string, unknown> };
const reply = (status: number, body: Record<string, unknown>): Reply => ({ status, body });

/** The signed-in person from `Authorization: Bearer <ID token>`. */
async function caller(req: Request): Promise<{ uid: string; email: string; verified: boolean } | null> {
  const app = adminApp();
  const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!app || !token) return null;
  try {
    const t = await getAuth(app).verifyIdToken(token);
    return { uid: t.uid, email: t.email ?? '', verified: Boolean(t.email_verified) };
  } catch {
    return null;
  }
}

const spaced = (code: string) => `${code.slice(0, 2)} ${code.slice(2)}`;

export async function sendCode(req: Request): Promise<Reply> {
  if (!codesReady()) return reply(503, { fallback: true });
  const who = await caller(req);
  if (!who || !who.email) return reply(401, { error: 'Sign in again to get a code.' });
  if (who.verified) return reply(200, { verified: true });
  const ref = getFirestore(adminApp()!).collection('emailCodes').doc(who.uid);
  const now = Date.now();
  const last = (await ref.get()).data() as EmailCodeDoc | undefined;
  const wait = resendWait(last ?? null, now);
  if (wait > 0) return reply(429, { wait, error: `Send a new code in ${wait} seconds.` });
  const code = String(randomInt(0, 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, '0');
  await ref.set(newCodeDoc(hashOf(who.uid, code), now));
  const text = `Your code is ${spaced(code)}. It works for 10 minutes.\n\nIf you did not make a Dredda account, you can ignore this email.`;
  const html = `<div style="font-family:Inter,Arial,sans-serif;color:#000"><p style="font-weight:600;font-size:20px">Dredda</p><p>Your code is <strong style="font-size:24px;letter-spacing:4px">${spaced(code)}</strong>.</p><p>It works for 10 minutes.</p><p style="color:#6a6b70">If you did not make a Dredda account, you can ignore this email.</p></div>`;
  try {
    await sendEmail(who.email, 'Your Dredda code', text, html);
  } catch {
    await ref.delete();
    return reply(502, { error: 'The email did not go. Try again in a moment.' });
  }
  return reply(200, { sent: true });
}

export async function verifyCode(req: Request): Promise<Reply> {
  if (!codesReady()) return reply(503, { fallback: true });
  const who = await caller(req);
  if (!who) return reply(401, { error: 'Sign in again to confirm your email.' });
  const body = (await req.json().catch(() => ({}))) as { code?: unknown };
  const code = digitsOf(String(body.code ?? ''));
  if (!isCode(code)) return reply(400, { error: WRONG_CODE });
  const app = adminApp()!;
  const ref = getFirestore(app).collection('emailCodes').doc(who.uid);
  const now = Date.now();
  const doc = ((await ref.get()).data() as EmailCodeDoc | undefined) ?? null;
  const check = checkCode(doc, hashOf(who.uid, code), now);
  if (check.result === 'dead') {
    if (doc) await ref.set({ ...doc, tries: Math.max(doc.tries, 3) });
    return reply(410, { dead: true, error: DEAD_CODE });
  }
  if (check.result === 'wrong') {
    await ref.set(check.doc);
    return reply(400, { error: WRONG_CODE });
  }
  await getAuth(app).updateUser(who.uid, { emailVerified: true });
  await ref.delete();
  return reply(200, { verified: true });
}
