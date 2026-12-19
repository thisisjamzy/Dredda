'use client';

import { useCreatePin } from '@/src/features/CreatePin';
import { PIN_LENGTH } from '@/src/entities/Session';
import { useFlowUser } from '@/src/entities/Session';
import { PinDots, PinPad } from '@/src/shared/ui';
import { AuthLink, AuthNotice, AuthShell } from '@/src/widgets/AuthShell';
import styles from './Auth.module.css';

export function CreatePinScreen() {
  const { user } = useFlowUser();
  const f = useCreatePin(user?.uid ?? null);
  const confirming = f.stage === 'confirm';
  return (
    <AuthShell
      photo="signup"
      centred
      title={confirming ? 'Enter your PIN again' : 'Create your PIN'}
      lead={confirming ? 'This makes sure there are no slips.' : 'Pick 5 digits to open Dredda.'}
    >
      <div className={styles.pin}>
        <div className={styles.pinTop}>
          {f.mismatch && <AuthNotice>Those two PINs do not match. Try again.</AuthNotice>}
          {f.error && <AuthNotice>{f.error}</AuthNotice>}
          <PinDots length={PIN_LENGTH} filled={f.digits.length} shakeKey={f.shakeKey} label="PIN" />
          {confirming && <AuthLink onClick={f.startOver}>Start over</AuthLink>}
        </div>
        <PinPad onDigit={f.onDigit} onBack={f.onBack} disabled={f.saving} />
      </div>
    </AuthShell>
  );
}
