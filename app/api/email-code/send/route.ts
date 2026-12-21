import { sendCode } from '../codes';

export async function POST(req: Request) {
  const { status, body } = await sendCode(req);
  return Response.json(body, { status });
}
