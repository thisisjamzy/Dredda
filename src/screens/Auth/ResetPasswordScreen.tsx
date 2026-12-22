'use client';

import { useResetPassword } from '@/src/features/PasswordReset';
import { Button, ButtonLink, TextField } from '@/src/shared/ui';
import { AuthNotice, AuthShell } from '@/src/widgets/AuthShell';
import styles from './Auth.module.css';

/** Opened from the links in Firebase's emails. */
export function ResetPasswordScreen({ mode, code }: { mode: string | null; code: string | null }) {
  const f = useResetPassword(mode, code);

  if (f.stage === 'done')
    return (
      <AuthShell photo="forgot" title="Your password is changed" lead="Sign in with the new one to carry on.">
        <ButtonLink href="/sign-in">Sign in</ButtonLink>
      </AuthShell>
    );
  if (f.stage === 'emailConfirmed')
    return (
      <AuthShell photo="signup" title="Your email is confirmed" lead="Carry on to finish setting up your account.">
        <ButtonLink href="/confirm-email">Carry on</ButtonLink>
      </AuthShell>
    );
  if (f.stage === 'broken')
    return (
      <AuthShell photo="forgot" title="This link does not work" lead={f.error}>
        <ButtonLink href={mode === 'verifyEmail' ? '/confirm-email' : '/forgot-password'}>Ask for a new link</ButtonLink>
      </AuthShell>
    );

  return (
    <AuthShell photo="forgot" title="Choose a new password" lead="Pick one you do not use anywhere else.">
      {f.stage === 'checking' ? (
        <AuthNotice>Checking the link</AuthNotice>
      ) : (
        <form className={styles.form} onSubmit={f.save} noValidate>
          <TextField
            label="New password"
            type="password"
            autoComplete="new-password"
            placeholder="Choose a password"
            hint="Use 8 characters or more."
            error={f.error}
            value={f.password}
            onChange={(e) => f.setPassword(e.target.value)}
          />
          <Button type="submit" loading={f.submitting}>
            Save password
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
