'use client';

import { useEffect, useState } from 'react';
import { KeyRound, Lock, Timer } from 'lucide-react';
import { authErrorMessage, DEFAULT_LOCK_MINUTES, isLockMinutes, LOCK_CHOICES, lockMinutes, lockWords, MAX_PIN_TRIES, sendPasswordLink, setLockMinutes, useAuthUser, type LockMinutes } from '@/src/entities/Session';
import { useDone } from '@/src/entities/Money';
import { ChangePinDialog } from '@/src/features/ChangePin';
import { usePreview } from '@/src/shared/lib/usePreview';
import { PressButton, Select } from '@/src/shared/ui';
import styles from './Settings.module.css';

const SAMPLE_EMAIL = 'ama@example.com';
const LOCK_OPTIONS = LOCK_CHOICES.map((m) => ({ value: String(m), label: lockWords(m) }));

/** Security: the PIN, when Dredda locks itself, and the password. There is
 *  no design for this section; it follows the other Settings lists. */
export function SecuritySection() {
  const preview = usePreview();
  const auth = useAuthUser();
  const uid = auth.user?.uid ?? null;
  const email = preview ? SAMPLE_EMAIL : (auth.user?.email ?? '');
  const [changing, setChanging] = useState(false);
  const [minutes, setMinutes] = useState<LockMinutes>(DEFAULT_LOCK_MINUTES);
  const [sending, setSending] = useState(false);
  const { done, toast } = useDone();

  // The time is kept on this device, so it is read once the page is open.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is only readable after mount
    if (uid) setMinutes(lockMinutes(uid));
  }, [uid]);

  const chooseMinutes = (value: string) => {
    const m = Number(value);
    if (!isLockMinutes(m)) return;
    setMinutes(m);
    if (uid && !preview) setLockMinutes(uid, m);
    done(`Dredda will lock after ${lockWords(m)} away`);
  };

  const changePassword = async () => {
    if (!email) return;
    if (preview) return done(`A link to change your password went to ${email}`);
    setSending(true);
    try {
      await sendPasswordLink(email);
      done(`A link to change your password went to ${email}`);
    } catch (err) {
      done(authErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={styles.form}>
      <ul className={styles.countList}>
        <li className={styles.archivedRow}>
          <span className={styles.checkIcon} aria-hidden>
            <KeyRound size={18} />
          </span>
          <span className={styles.listLabel}>
            <span className={styles.strong}>PIN</span>
            <span className={styles.caption}>5 digits that open Dredda on every phone and computer you sign in on. After {MAX_PIN_TRIES} wrong tries, Dredda asks for your password.</span>
          </span>
          <span className={styles.archivedActions}>
            <PressButton className={styles.restore} onClick={() => setChanging(true)} disabled={!preview && !uid}>
              Change PIN
            </PressButton>
          </span>
        </li>

        <li className={styles.archivedRow}>
          <span className={styles.checkIcon} aria-hidden>
            <Timer size={18} />
          </span>
          <span className={styles.listLabel}>
            <span className={styles.strong}>Lock after time away</span>
            <span className={styles.caption}>When Dredda has been in the background this long, it asks for your PIN again. This is set for this phone or computer only.</span>
          </span>
          <span className={styles.archivedActions}>
            <Select label="Lock after" value={String(minutes)} options={LOCK_OPTIONS} onChange={chooseMinutes} size="sm" />
          </span>
        </li>

        <li className={styles.archivedRow}>
          <span className={styles.checkIcon} aria-hidden>
            <Lock size={18} />
          </span>
          <span className={styles.listLabel}>
            <span className={styles.strong}>Password</span>
            <span className={styles.caption}>{email ? `You sign in with ${email}. Dredda sends a link there to set a new password.` : 'Dredda sends a link to your email to set a new password.'}</span>
          </span>
          <span className={styles.archivedActions}>
            <PressButton className={styles.restore} onClick={() => void changePassword()} disabled={sending || !email}>
              Change password
            </PressButton>
          </span>
        </li>
      </ul>

      {changing && <ChangePinDialog uid={uid} preview={Boolean(preview)} onClose={() => setChanging(false)} />}
      {toast}
    </div>
  );
}
