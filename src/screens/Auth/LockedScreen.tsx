'use client';

import { useRouter } from 'next/navigation';
import { signOut } from '@/src/entities/Session';
import { useFlowUser } from '@/src/entities/Session';
import { Button } from '@/src/shared/ui';
import { AuthShell } from '@/src/widgets/AuthShell';

/** After 5 wrong PINs: sign in with the password again. */
export function LockedScreen() {
  const router = useRouter();
  const { user } = useFlowUser();

  async function toPassword() {
    const email = user?.email ?? '';
    await signOut();
    router.replace(`/sign-in${email ? `?email=${encodeURIComponent(email)}` : ''}`);
  }

  return (
    <AuthShell photo="return" title="Let us check it is you" lead="We pause the PIN after 5 tries. Sign in with your password to carry on.">
      <Button onClick={toPassword}>Sign in with password</Button>
    </AuthShell>
  );
}
