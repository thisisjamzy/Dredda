'use client';

import { useConfirmEmail } from '@/src/features/ConfirmEmail';
import { useFlowUser } from '@/src/entities/Session';
import { Button } from '@/src/shared/ui';
import { AuthLink, AuthNotice, AuthQuestion, AuthShell } from '@/src/widgets/AuthShell';

export function ConfirmEmailScreen() {
  const { user, preview } = useFlowUser();
  const f = useConfirmEmail(user);
  const email = user?.email ?? (preview ? 'ama@example.com' : 'your email');
  return (
    <AuthShell
      photo="signup"
      title="Check your email"
      lead={`We sent a link to ${email}. Open it to confirm your account.`}
      footer={
        <AuthQuestion question="Wrong email?">
          <AuthLink onClick={f.changeEmail}>Change it</AuthLink>
        </AuthQuestion>
      }
    >
      {f.error && <AuthNotice>{f.error}</AuthNotice>}
      <Button variant="secondary" onClick={f.resend} loading={f.sending} disabled={f.wait > 0}>
        {f.wait > 0 ? `Send it again in ${f.wait}s` : 'Send it again'}
      </Button>
    </AuthShell>
  );
}
