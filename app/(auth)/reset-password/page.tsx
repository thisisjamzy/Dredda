import type { Metadata } from 'next';
import { ResetPasswordScreen } from '@/src/screens/Auth';

export const metadata: Metadata = { title: 'Choose a new password' };

/** Firebase's email links land here: ?mode=resetPassword|verifyEmail&oobCode=... */
export default async function Page({ searchParams }: { searchParams: Promise<{ mode?: string; oobCode?: string }> }) {
  const { mode, oobCode } = await searchParams;
  return <ResetPasswordScreen mode={mode ?? null} code={oobCode ?? null} />;
}
