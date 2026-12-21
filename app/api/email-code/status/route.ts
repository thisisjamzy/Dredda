import { codesReady } from '../codes';

/** Whether Dredda emails a code here, or falls back to the email link. */
export async function GET() {
  return Response.json({ codes: codesReady() }, { headers: { 'Cache-Control': 'no-store' } });
}
