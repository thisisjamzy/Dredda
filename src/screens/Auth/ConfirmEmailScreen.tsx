'use client';

import { CircleAlert, Clock } from 'lucide-react';
import { useConfirmEmail } from '@/src/features/ConfirmEmail';
import { useFlowUser } from '@/src/entities/Session';
import { Button, CodeBoxes } from '@/src/shared/ui';
import { AuthLink, AuthNotice, AuthQuestion, AuthShell } from '@/src/widgets/AuthShell';
import styles from './Auth.module.css';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Check your email (Login frames 58665, 470006, 470165): five boxes for
 *  the code, or the link page where this server cannot send codes. */
export function ConfirmEmailScreen() {
  const { user, preview, leave } = useFlowUser();
  const f = useConfirmEmail(user, preview, leave);
  const email = user?.email ?? (preview ? 'ama@example.com' : 'your email');
  const footer = (
    <AuthQuestion question="Wrong email?">
      <AuthLink onClick={f.changeEmail}>Change it</AuthLink>
    </AuthQuestion>
  );

  if (f.way !== 'code') {
    return (
      <AuthShell photo="signup" title="Check your email" lead={f.notSent ? `Your account is ready, but the link to ${email} has not gone yet.` : `We sent a link to ${email}. Open it to confirm your account.`} footer={footer}>
        {f.error && <AuthNotice>{f.error}</AuthNotice>}
        {f.way === 'link' && (
          <Button variant="secondary" onClick={f.resend} loading={f.sending} disabled={f.wait > 0}>
            {f.wait > 0 ? `Send it again in ${f.wait}s` : 'Send it again'}
          </Button>
        )}
      </AuthShell>
    );
  }

  const Icon = f.dead ? Clock : CircleAlert;
  return (
    <AuthShell photo="signup" title="Check your email" lead={`We sent a 5-digit code to ${email}. It works for 10 minutes.`} footer={footer}>
      <div className={styles.code}>
        <CodeBoxes value={f.code} onChange={f.type} invalid={Boolean(f.error) && !f.dead} disabled={f.checking || f.dead} label="The 5-digit code" describedBy={f.error ? 'code-problem' : undefined} />
        {f.error && (
          <p id="code-problem" className={styles.codeProblem} role="alert">
            <Icon size={14} aria-hidden />
            {f.error}
          </p>
        )}
      </div>
      <Button variant={f.dead && f.wait === 0 ? 'primary' : 'secondary'} onClick={f.resend} loading={f.sending || f.checking} disabled={f.wait > 0}>
        {f.wait > 0 ? `Send a new code in ${clock(f.wait)}` : 'Send a new code'}
      </Button>
    </AuthShell>
  );
}
