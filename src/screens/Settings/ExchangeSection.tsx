'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useCurrencyContext } from '@/src/core/shared/firestore/queries';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { againstMarket, dayKey, rateOn, type CurrencyContext } from '@/src/core/shared/firestore/currency';
import { CURRENCY_CODES, marketLine, rateLine, recordExchange, unitOf } from '@/src/entities/Currency';
import { amount, amountOfEntry, useWallets } from '@/src/entities/Money';
import { usePreview } from '@/src/shared/lib/usePreview';
import { Button, DateField, Select } from '@/src/shared/ui';
import styles from './Currency.module.css';

const SAMPLE_CTX: CurrencyContext = { base: 'XAF', display: 'XAF', rates: { EUR: 655.96, USD: 600, NGN: 0.4 } };
const SAMPLE_WALLETS = [
  { id: 'everyday', name: 'Everyday', currency: 'XAF' },
  { id: 'cash', name: 'Cash bag', currency: 'XAF' },
  { id: 'eurocash', name: 'Euro cash', currency: 'EUR' },
];

const typed = (v: string) => v.replace(/[^\d.,\s]/g, '');
const dateOf = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

/** Record an exchange (build brief D4): cash you changed yourself, at the
 *  rate you really got. Saving moves the money between the two wallets. */
export function ExchangeSection() {
  const router = useRouter();
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const { ctx: live } = useCurrencyContext();
  const { accounts } = useWallets();
  const ctx = preview ? SAMPLE_CTX : live;
  const wallets = useMemo(() => (preview ? SAMPLE_WALLETS : accounts.filter((a) => !a.archived).map((a) => ({ id: a.id, name: a.name, currency: a.currency || ctx.base }))), [preview, accounts, ctx.base]);
  const [today] = useState(() => new Date());
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const from = wallets.find((w) => w.id === fromId) ?? wallets[0];
  const to = wallets.find((w) => w.id === toId) ?? wallets.find((w) => w.id !== from?.id && w.currency !== from?.currency) ?? wallets[1];
  const [fromCurrency, setFromCurrency] = useState<string | null>(null);
  const [toCurrency, setToCurrency] = useState<string | null>(null);
  const gaveIn = fromCurrency ?? from?.currency ?? ctx.base;
  const gotIn = toCurrency ?? to?.currency ?? ctx.base;
  const [gave, setGave] = useState('');
  const [got, setGot] = useState('');
  const [day, setDay] = useState(() => dayKey(today));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const draft = { fromAmount: amountOfEntry(gave), fromCurrency: gaveIn, toAmount: amountOfEntry(got), toCurrency: gotIn };
  const isToday = day === dayKey(today);
  const marketTo = rateOn(ctx, gotIn, day);
  const marketFrom = rateOn(ctx, gaveIn, day);
  const market = marketTo != null && marketFrom ? marketTo / marketFrom : null;
  const yours = draft.fromAmount > 0 && draft.toAmount > 0 ? draft.fromAmount / draft.toAmount : null;
  const codes = (Array.from(new Set([ctx.base, ...CURRENCY_CODES])) as string[]).map((c) => ({ value: c, label: unitOf(c) }));
  const walletOptions = wallets.map((w) => ({ value: w.id, label: w.name }));

  const save = async () => {
    if (!from || !to || from.id === to.id) return setProblem('Choose two different wallets.');
    if (!(draft.fromAmount > 0) || !(draft.toAmount > 0)) return setProblem('Write what you gave and what you got.');
    if (gaveIn === gotIn) return setProblem('An exchange changes one currency into another.');
    setProblem(null);
    setBusy(true);
    try {
      if (!preview) {
        if (!user) throw new Error('Sign in again to save this.');
        await recordExchange(user.uid, { ...draft, date: dateOf(day), fromAccountId: from.id, toAccountId: to.id }, ctx);
      }
      router.push(`/settings/currency${preview ? '?preview' : ''}`);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'It did not save. Try again.');
      setBusy(false);
    }
  };

  if (wallets.length < 2) return <p className={styles.muted}>You need two wallets for an exchange: the one you paid from and the one the new cash went into.</p>;

  return (
    <form
      className={styles.page}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >

      <div className={styles.side}>
        <label className={styles.sideAmount}>
          <span className={styles.caption}>You gave</span>
          <input inputMode="decimal" placeholder="0" value={gave} onChange={(e) => setGave(typed(e.target.value))} aria-label={`You gave, in ${unitOf(gaveIn)}`} />
        </label>
        <Select label="Currency you gave" size="sm" value={gaveIn} options={codes} onChange={setFromCurrency} className={styles.sideCurrency} />
        <Select label="From wallet" size="sm" value={from.id} options={walletOptions} display={`From ${from.name}`} onChange={(id) => (setFromId(id), setFromCurrency(null))} className={styles.sideWallet} />
      </div>

      <div className={styles.side}>
        <label className={styles.sideAmount}>
          <span className={styles.caption}>You got</span>
          <input inputMode="decimal" placeholder="0" value={got} onChange={(e) => setGot(typed(e.target.value))} aria-label={`You got, in ${unitOf(gotIn)}`} />
        </label>
        <Select label="Currency you got" size="sm" value={gotIn} options={codes} onChange={setToCurrency} className={styles.sideCurrency} />
        <Select label="Into wallet" size="sm" value={to.id} options={walletOptions} display={`Into ${to.name}`} onChange={(id) => (setToId(id), setToCurrency(null))} className={styles.sideWallet} />
      </div>

      <div className={styles.rate} aria-live="polite">
        <span className={styles.caption}>Your rate</span>
        <strong>{yours ? rateLine(draft, amount) : 'Write both amounts to see it.'}</strong>
        {yours && <span className={styles.caption}>{marketLine(gotIn, gaveIn, market, againstMarket(yours, market), isToday)}</span>}
      </div>

      <DateField label="Date" value={day} onChange={(d) => d && setDay(d)} />

      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      <Button type="submit" loading={busy} block={false} className={styles.save}>
        Save exchange
      </Button>
    </form>
  );
}
