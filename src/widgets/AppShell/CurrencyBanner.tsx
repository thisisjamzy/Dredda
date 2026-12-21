'use client';

import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { useCurrencyContext } from '@/src/core/shared/firestore/queries';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { bannerLine, setDisplayCurrency, unitOf, useDailyRates } from '@/src/entities/Currency';
import { setDisplayUnit } from '@/src/entities/Money';
import { usePreview } from '@/src/shared/lib/usePreview';
import styles from './AppShell.module.css';

/** The display currency over every page (build brief D4): sets the unit
 *  after each amount before the page draws, fetches the day's rates once,
 *  and shows the banner while amounts are not in the home currency. In
 *  ?preview, &currency=NGN shows the banner (the sample is not converted). */
export function CurrencyScope({ children }: { children: ReactNode }) {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const { ctx, loading } = useCurrencyContext();
  const [sample, setSample] = useState<string | null>(null);
  useEffect(() => {
    if (!preview) return;
    const id = requestAnimationFrame(() => setSample(new URLSearchParams(window.location.search).get('currency')));
    return () => cancelAnimationFrame(id);
  }, [preview]);
  useDailyRates(loading ? null : ctx.base);

  const home = preview ? 'XAF' : ctx.base;
  const display = preview ? (sample ?? 'XAF') : ctx.display;
  // Idempotent, and must run before the page below draws its amounts.
  setDisplayUnit(unitOf(display));
  const [busy, setBusy] = useState(false);

  const back = async () => {
    if (preview) {
      const url = new URL(window.location.href);
      url.searchParams.delete('currency');
      window.history.replaceState(null, '', url);
      setSample(null);
      return;
    }
    if (!user) return;
    setBusy(true);
    try {
      await setDisplayCurrency(user.uid, home);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {display !== home && (
        <p className={styles.currencyBanner} role="status">
          <span>{bannerLine(display)}</span>
          <button type="button" className={styles.currencyBack} onClick={back} disabled={busy}>
            Back to {unitOf(home)}
          </button>
        </p>
      )}
      <Fragment key={display}>{children}</Fragment>
    </>
  );
}
