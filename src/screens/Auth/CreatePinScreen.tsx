'use client';

import { useCreatePin } from '@/src/features/CreatePin';
import { PIN_LENGTH } from '@/src/entities/Session';
import { useFlowUser } from '@/src/entities/Session';
import { ButtonLink, PinDots, PinPad } from '@/src/shared/ui';
import { AuthLink, AuthNotice, AuthShell } from '@/src/widgets/AuthShell';
import styles from './Auth.module.css';

/** Create your PIN; from Sign in on an account with no PIN, "Set a PIN for
 *  this device" (Login section 5) ending on "Your PIN is set". */
export function CreatePinScreen({ fromSignIn = false }: { fromSignIn?: boolean }) {
  const { user } = useFlowUser();
  const f = useCreatePin(user?.uid ?? null, fromSignIn);
  const confirming = f.stage === 'confirm';
  if (f.stage === 'done') {
    return (
      <AuthShell photo="signup" centred title="Your PIN is set" lead="Next time, open Dredda with your PIN.">
        <ButtonLink href="/home">Go to Home</ButtonLink>
      </AuthShell>
    );
  }
  const title = fromSignIn ? (confirming ? 'Enter it once more' : 'Set a PIN for this device') : confirming ? 'Enter your PIN again' : 'Create your PIN';
  const lead = confirming ? 'This makes sure there are no slips.' : fromSignIn ? 'You will use it to open Dredda here.' : 'Pick 5 digits to open Dredda.';
  return (
    <AuthShell photo="signup" centred title={title} lead={lead}>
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
