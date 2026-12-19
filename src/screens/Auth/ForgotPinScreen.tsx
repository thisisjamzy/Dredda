'use client';

import { useForgotPin } from '@/src/features/ForgotPin';
import { useFlowUser } from '@/src/entities/Session';
import { Button, TextField } from '@/src/shared/ui';
import { AuthLink, AuthQuestion, AuthShell } from '@/src/widgets/AuthShell';
import styles from './Auth.module.css';

export function ForgotPinScreen() {
  const { user } = useFlowUser();
  const f = useForgotPin(user);
  return (
    <AuthShell
      photo="return"
      title="Forgot your PIN?"
      lead="Enter your password, then choose a new PIN."
      footer={
        <AuthQuestion question="Remembered it?">
          <AuthLink href="/unlock">Enter PIN</AuthLink>
        </AuthQuestion>
      }
    >
      <form className={styles.form} onSubmit={f.submit} noValidate>
        <input type="email" autoComplete="username" value={user?.email ?? ''} readOnly hidden />
        <TextField label="Password" type="password" autoComplete="current-password" placeholder="Your password" value={f.password} onChange={(e) => f.setPassword(e.target.value)} error={f.error} />
        <div>
          <AuthLink href={`/forgot-password${user?.email ? `?email=${encodeURIComponent(user.email)}` : ''}`}>Forgot your password?</AuthLink>
        </div>
        <Button type="submit" loading={f.submitting}>
          Continue
        </Button>
      </form>
    </AuthShell>
  );
}
