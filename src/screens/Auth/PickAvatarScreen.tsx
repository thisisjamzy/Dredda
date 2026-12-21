'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import { motion } from 'motion/react';
import { authErrorMessage, Avatar, AVATARS, FIRST_AVATAR, hasPin, saveAvatar, useFlowUser, type AvatarId } from '@/src/entities/Session';
import { spring } from '@/src/shared/motion/tokens';
import { Button, PressButton } from '@/src/shared/ui';
import { AuthNotice, AuthShell } from '@/src/widgets/AuthShell';
import styles from './Auth.module.css';

/** Pick your avatar (Login frames 470309, 470504, 470699): after the email
 *  is confirmed and before the PIN. One is already chosen. */
export function PickAvatarScreen() {
  const router = useRouter();
  const { user, preview } = useFlowUser();
  const [chosen, setChosen] = useState<AvatarId>(FIRST_AVATAR);
  const [error, setError] = useState<string | null>(null);

  async function next() {
    if (preview) return;
    if (!user) return;
    setError(null);
    try {
      await saveAvatar(user.uid, chosen);
      const from = new URLSearchParams(window.location.search).get('from') === 'sign-in' ? '?from=sign-in' : '';
      router.replace((await hasPin(user.uid).catch(() => false)) ? '/home' : `/create-pin${from}`);
    } catch (err) {
      setError(authErrorMessage(err));
    }
  }

  return (
    <AuthShell photo="signup" title="Pick your avatar" lead="It shows on your profile and on what you share. You can change it in Settings.">
      {error && <AuthNotice>{error}</AuthNotice>}
      <div className={styles.avatarGrid} role="radiogroup" aria-label="Your avatar">
        {AVATARS.map((a, i) => (
          <PressButton key={a} role="radio" aria-checked={a === chosen} aria-label={`Avatar ${i + 1}`} className={styles.avatarPick} onClick={() => setChosen(a)}>
            <Avatar id={a} size="fill" />
            {a === chosen && (
              <motion.span layoutId="avatar-ring" transition={spring} className={styles.avatarRing}>
                <span className={styles.avatarTick}>
                  <Check size={12} strokeWidth={3} aria-hidden />
                </span>
              </motion.span>
            )}
          </PressButton>
        ))}
      </div>
      <Button onClick={next}>Continue</Button>
    </AuthShell>
  );
}
