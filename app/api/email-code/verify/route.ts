import { verifyCode } from '../codes';

export async function POST(req: Request) {
  const { status, body } = await verifyCode(req);
  return Response.json(body, { status });
}
