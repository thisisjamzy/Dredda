import type { Metadata } from 'next';
import { SignInScreen } from '@/src/screens/Auth';

export const metadata: Metadata = { title: 'Sign in' };

export default async function Page({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  return <SignInScreen email={email ?? ''} />;
}
