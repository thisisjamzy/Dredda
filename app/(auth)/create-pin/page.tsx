import type { Metadata } from 'next';
import { CreatePinScreen } from '@/src/screens/Auth';

export const metadata: Metadata = { title: 'Create your PIN' };

export default async function Page({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from } = await searchParams;
  return <CreatePinScreen fromSignIn={from === 'sign-in'} />;
}
