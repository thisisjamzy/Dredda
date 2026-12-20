'use client';

import { useState } from 'react';
import { Lock } from 'lucide-react';
import { authErrorMessage, Avatar, AVATARS, saveProfile, sendPasswordLink, useProfile, type AvatarId, type Profile } from '@/src/entities/Session';
import { useDone } from '@/src/entities/Money';
import { usePreview } from '@/src/shared/lib/usePreview';
import { Button, PressButton, TextField } from '@/src/shared/ui';
import styles from './Settings.module.css';

/** Profile: an avatar from Dredda's own (no photos), the name, username, email and phone. */
export function ProfileSection() {
  const p = useProfile();
  if (p.loading) return <div className={styles.loading} aria-label="Loading your profile" />;
  return <ProfileForm key={`${p.name}|${p.email}|${p.avatar}|${p.username}|${p.phone}`} p={p} />;
}

const USERNAME = /^[a-z0-9._]{0,30}$/;

function ProfileForm({ p }: { p: Profile }) {
  const preview = usePreview();
  const [avatar, setAvatar] = useState<AvatarId | null>(p.avatar);
  const [name, setName] = useState(p.name);
  const [username, setUsername] = useState(p.username);
  const [email, setEmail] = useState(p.email);
  const [phone, setPhone] = useState(p.phone);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { done, toast } = useDone();

  const problem = !name.trim() ? 'Type your name.' : !USERNAME.test(username) ? 'A username uses small letters, numbers, dots and underscores.' : !/^\S+@\S+\.\S+$/.test(email.trim()) ? 'Type a full email address.' : null;

  const save = async () => {
    if (problem) return setError(problem);
    setError(null);
    if (preview) return done('Changes saved');
    setBusy(true);
    try {
      const { emailSent } = await saveProfile(p, { name, username, phone, avatar, email });
      done(emailSent ? `Changes saved. Open the link sent to ${email.trim()} to change your email` : 'Changes saved');
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async () => {
    if (preview) return done(`A link to change your password went to ${p.email}`);
    try {
      await sendPasswordLink(p.email);
      done(`A link to change your password went to ${p.email}`);
    } catch (e) {
      setError(authErrorMessage(e));
    }
  };

  return (
    <div className={styles.form}>
      <div className={styles.avatarHead}>
        <Avatar id={avatar} size="lg" className={styles.bigAvatar} />
        <span className={styles.listLabel}>
          <span className={styles.strong}>Your avatar</span>
          <span className={styles.muted}>Pick one. Photos are not used.</span>
        </span>
      </div>
      <div className={styles.avatars} role="radiogroup" aria-label="Your avatar">
        {AVATARS.map((a, i) => (
          <PressButton key={a} role="radio" aria-checked={avatar === a} aria-label={`Avatar ${i + 1}`} className={`${styles.avatarChoice} ${avatar === a ? styles.avatarOn : ''}`} onClick={() => setAvatar(a)}>
            <Avatar id={a} />
          </PressButton>
        ))}
      </div>
      <div className={styles.pair}>
        <TextField label="Full name" value={name} autoComplete="name" onChange={(e) => setName(e.target.value)} />
        <TextField label="Username" value={username} autoComplete="username" placeholder="ama.mbah" onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ''))} />
        <TextField label="Email" type="email" value={email} autoComplete="email" hint={email.trim() !== p.email ? 'Dredda sends a link to the new address. It changes once you open it.' : undefined} onChange={(e) => setEmail(e.target.value)} />
        <TextField label="Phone" type="tel" value={phone} autoComplete="tel" placeholder="+237" onChange={(e) => setPhone(e.target.value)} />
      </div>
      <PressButton className={styles.redLink} onClick={() => void changePassword()}>
        <Lock size={16} aria-hidden /> Change your password
      </PressButton>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <Button variant="accent" block={false} className={styles.save} disabled={busy} onClick={() => void save()}>
        {busy ? 'Saving...' : 'Save changes'}
      </Button>
      {toast}
    </div>
  );
}
