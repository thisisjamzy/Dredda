'use client';

import { useSignIn } from '@/src/features/SignIn';
import { Button, TextField } from '@/src/shared/ui';
import { AuthLink, AuthQuestion, AuthShell } from '@/src/widgets/AuthShell';
import styles from './Auth.module.css';

export function SignInScreen({ email: initialEmail = '' }: { email?: string }) {
  const f = useSignIn(initialEmail);
  return (
    <AuthShell
      photo="signin"
      mobileTop="logo"
      title="Welcome back!"
      lead="Let's go back to tracking your money."
      footer={
        <AuthQuestion question="New to Dredda?">
          <AuthLink href="/sign-up">Create an account</AuthLink>
        </AuthQuestion>
      }
    >
      <form className={styles.form} onSubmit={f.submit} noValidate>
        <TextField label="Email" type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" value={f.email} onChange={(e) => f.setEmail(e.target.value)} required />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          placeholder="Your password"
          value={f.password}
          onChange={(e) => f.setPassword(e.target.value)}
          error={f.error}
          required
        />
        <div className={styles.row}>
          <label className={styles.check}>
            <input type="checkbox" checked={f.remember} onChange={(e) => f.setRemember(e.target.checked)} />
            Remember me
          </label>
          <AuthLink href={`/forgot-password${f.email ? `?email=${encodeURIComponent(f.email)}` : ''}`}>Forgot Password?</AuthLink>
        </div>
        <Button type="submit" loading={f.submitting} className={styles.submit}>
          {f.submitting ? 'Signing in' : 'Sign in'}
        </Button>
      </form>
    </AuthShell>
  );
}
