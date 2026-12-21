'use client';

import { Check } from 'lucide-react';
import { PIN_LENGTH } from '@/src/entities/Session';
import { Button, Dialog, PinDots, PinPad, PressLink } from '@/src/shared/ui';
import { useChangePin, type ChangeStage } from './useChangePin';
import styles from './ChangePin.module.css';

const WORDS: Record<ChangeStage, { title: string; lead: string }> = {
  current: { title: 'Enter your PIN', lead: 'The one you use to open Dredda now.' },
  new: { title: 'Pick a new PIN', lead: '5 digits you will remember.' },
  confirm: { title: 'Enter it once more', lead: 'This makes sure there are no slips.' },
  done: { title: 'PIN changed', lead: 'Use your new PIN to open Dredda on every phone and computer.' },
};

/** Change your PIN: current, new, new again, done. Full screen on phones. */
export function ChangePinDialog({ uid, preview, onClose }: { uid: string | null; preview: boolean; onClose: () => void }) {
  const f = useChangePin(uid, preview);
  const w = WORDS[f.stage];
  return (
    <Dialog open onClose={onClose} title="Change your PIN" phone="page">
      <div className={styles.body}>
        <div className={styles.top}>
          <h3 className={styles.title}>{w.title}</h3>
          <p className={styles.lead}>{w.lead}</p>
        </div>
        {f.stage === 'done' ? (
          <>
            <span className={styles.tick} aria-hidden>
              <Check size={28} />
            </span>
            <Button onClick={onClose}>Done</Button>
          </>
        ) : (
          <>
            <div className={styles.dots}>
              {f.notice && (
                <p className={styles.notice} role="alert">
                  {f.notice}
                </p>
              )}
              <PinDots length={PIN_LENGTH} filled={f.digits.length} shakeKey={f.shakeKey} label={f.stage === 'current' ? 'Your PIN' : 'New PIN'} />
              {f.stage === 'current' && (
                <PressLink href="/forgot-pin" className={styles.link}>
                  Forgot your PIN?
                </PressLink>
              )}
              {f.stage === 'confirm' && (
                <button type="button" className={styles.link} onClick={f.startOver}>
                  Start over
                </button>
              )}
            </div>
            <PinPad onDigit={f.onDigit} onBack={f.onBack} disabled={f.busy} />
          </>
        )}
      </div>
    </Dialog>
  );
}
