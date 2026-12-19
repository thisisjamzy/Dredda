import type { Metadata } from 'next';
import { ForgotPasswordScreen } from '@/src/screens/Auth';

export const metadata: Metadata = { title: 'Forgot your password?' };

export default async function Page({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  return <ForgotPasswordScreen email={email ?? ''} />;
}
