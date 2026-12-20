'use client';

import { useState, type ReactNode } from 'react';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { amountOfEntry, chooseNumberStyle, NUMBER_STYLES, readNumberStyle, savePreferences, typedAmount, useDone, usePreferences, type PreferencesData } from '@/src/entities/Money';
import { usePreview } from '@/src/shared/lib/usePreview';
import { Button, Select, Switch, TextField } from '@/src/shared/ui';
import styles from './Settings.module.css';

/** Preferences: how Dredda counts and shows money. Only what Dredda does
 *  can be changed; the rest is shown as it is. */
export function PreferencesSection() {
  const prefs = usePreferences();
  if (prefs.loading) return <div className={styles.loading} aria-label="Loading your preferences" />;
  return <PreferencesForm prefs={prefs} />;
}

function Row({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return (
    <div className={styles.prefRow}>
      <span className={styles.listLabel}>
        <span>{label}</span>
        {note && <span className={styles.caption}>{note}</span>}
      </span>
      <span className={styles.prefControl}>{children}</span>
    </div>
  );
}

const Fixed = ({ children }: { children: ReactNode }) => <span className={styles.fixed}>{children}</span>;

function PreferencesForm({ prefs }: { prefs: PreferencesData }) {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const [cushion, setCushion] = useState(prefs.cushion == null ? '' : String(prefs.cushion));
  const [style, setStyle] = useState(readNumberStyle);
  const [hide, setHide] = useState(prefs.hideAmounts);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { done, toast } = useDone();

  const save = async () => {
    setError(null);
    const restyled = style !== readNumberStyle();
    chooseNumberStyle(style);
    if (!preview && user) {
      setBusy(true);
      try {
        await savePreferences(user.uid, { hideAmounts: hide, cushion: cushion ? amountOfEntry(cushion) : null });
      } catch {
        setError('Your preferences could not be saved. Check your connection and try again.');
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    // Every amount on screen follows a new number style.
    if (restyled) window.location.reload();
    else done('Changes saved');
  };

  return (
    <div className={styles.form}>
      <div className={styles.prefRows}>
        <Row label="Currency" note="Dredda works in FCFA for now.">
          <Fixed>FCFA</Fixed>
        </Row>
        <Row label="Your month starts on" note="Budgets run from the 1st to the end of the month.">
          <Fixed>The 1st</Fixed>
        </Row>
        <Row label="Your cushion" note="Forecast warns you before your money drops below it. Empty: a month of must-have spending.">
          <TextField label="Your cushion" className={styles.hideLabel} inputMode="numeric" autoComplete="off" placeholder="A month" suffix="FCFA" value={cushion} onChange={(e) => setCushion(typedAmount(e.target.value).split('.')[0])} />
        </Row>
        <Row label="Language">
          <Fixed>English</Fixed>
        </Row>
        <Row label="Numbers look like" note="On this device.">
          <Select label="Numbers look like" value={style} options={NUMBER_STYLES} onChange={setStyle} />
        </Row>
      </div>
      <div className={styles.switches}>
        <Switch
          checked={hide}
          onChange={setHide}
          label={
            <span className={styles.listLabel}>
              <span>Hide amounts when Dredda opens</span>
              <span className={styles.caption}>Tap the eye on any page to show them.</span>
            </span>
          }
        />
        <Switch
          checked
          disabled
          onChange={() => {}}
          label={
            <span className={styles.listLabel}>
              <span>Count money in only once it arrives</span>
              <span className={styles.caption}>Expected income stays out of what you can spend. Dredda always works this way.</span>
            </span>
          }
        />
      </div>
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
