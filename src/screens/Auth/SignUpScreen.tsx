'use client';

import Link from 'next/link';
import { useSignUp } from '@/src/features/SignUp';
import { Button, TextField } from '@/src/shared/ui';
import { AuthLink, AuthQuestion, AuthShell } from '@/src/widgets/AuthShell';
import styles from './Auth.module.css';

export function SignUpScreen({ email: initialEmail = '' }: { email?: string }) {
  const f = useSignUp(initialEmail);

  return (
    <AuthShell
      photo="signup"
      title="Create your account"
      lead="Start with your name and email."
      footer={
        <AuthQuestion question="Already have an account?">
          <AuthLink href="/sign-in">Sign in</AuthLink>
        </AuthQuestion>
      }
    >
      <form className={styles.form} onSubmit={f.submit} noValidate>
        <TextField label="First name" autoComplete="given-name" placeholder="What should we call you?" value={f.name} onChange={(e) => f.setName(e.target.value)} required />
        <TextField label="Email" type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" value={f.email} onChange={(e) => f.setEmail(e.target.value)} error={f.error} required />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          placeholder="Choose a password"
          hint="Use 8 characters or more."
          error={f.passwordError}
          value={f.password}
          onChange={(e) => f.setPassword(e.target.value)}
          required
        />
        <Button type="submit" loading={f.submitting}>
          {f.submitting ? 'Creating account' : 'Create account'}
        </Button>
        <p className={styles.small}>
          By creating an account you agree to our <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy Policy</Link>.
        </p>
      </form>
    </AuthShell>
  );
}
