import type { Metadata } from 'next';
import { SignUpScreen } from '@/src/screens/Auth';

export const metadata: Metadata = { title: 'Create your account' };

export default async function Page({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  return <SignUpScreen email={email ?? ''} />;
}
