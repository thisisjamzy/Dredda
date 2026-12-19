'use client';

import { useForgotPassword } from '@/src/features/PasswordReset';
import { Button, TextField } from '@/src/shared/ui';
import { AuthLink, AuthNotice, AuthQuestion, AuthShell } from '@/src/widgets/AuthShell';
import styles from './Auth.module.css';

export function ForgotPasswordScreen({ email = '' }: { email?: string }) {
  const f = useForgotPassword(email);
  const footer = (
    <AuthQuestion question="Remembered it?">
      <AuthLink href="/sign-in">Sign in</AuthLink>
    </AuthQuestion>
  );

  if (f.sent)
    return (
      <AuthShell photo="forgot" title="Check your email" lead={`If ${f.email.trim()} has an account, a link is on its way.`} footer={footer}>
        {f.error && <AuthNotice>{f.error}</AuthNotice>}
        <Button variant="secondary" onClick={() => f.send()} loading={f.submitting} disabled={f.wait > 0}>
          {f.wait > 0 ? `Send it again in ${f.wait}s` : 'Send it again'}
        </Button>
      </AuthShell>
    );

  return (
    <AuthShell photo="forgot" title="Forgot your password?" lead="Enter your email and we will send you a link to choose a new one." footer={footer}>
      <form className={styles.form} onSubmit={f.send} noValidate>
        <TextField label="Email" type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" value={f.email} onChange={(e) => f.setEmail(e.target.value)} error={f.error} required />
        <Button type="submit" loading={f.submitting}>
          Send link
        </Button>
      </form>
    </AuthShell>
  );
}
