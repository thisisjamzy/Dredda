'use client';

import { useMemo, useState } from 'react';
import { Banknote, Check, ChevronRight, CreditCard, Plus, Repeat, Search } from 'lucide-react';
import { useCurrencyContext } from '@/src/core/shared/firestore/queries';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { choiceName, currencyChoices, currencyName, rateLine, setDisplayCurrency, unitOf, useExchanges, whereYouAre, type Exchange } from '@/src/entities/Currency';
import { amount, shortDay, useWallets } from '@/src/entities/Money';
import { usePreview } from '@/src/shared/lib/usePreview';
import { AnchoredMenu, Button, PressLink } from '@/src/shared/ui';
import styles from './Currency.module.css';

const SAMPLE: Exchange[] = [
  { id: 'x1', date: new Date(2026, 11, 12), fromAccountId: 'everyday', fromAmount: 14000, fromCurrency: 'XAF', toAccountId: 'eurocash', toAmount: 20, toCurrency: 'EUR', rateToBase: 700, transferId: 't1' },
  { id: 'x2', date: new Date(2026, 8, 7), fromAccountId: 'cash', fromAmount: 29500, fromCurrency: 'XAF', toAccountId: 'dollarcash', toAmount: 50, toCurrency: 'USD', rateToBase: 590, transferId: 't2' },
];
const SAMPLE_NAMES: Record<string, string> = { everyday: 'Everyday', eurocash: 'Euro cash', cash: 'Cash bag', dollarcash: 'Dollar cash' };

const money = (n: number, code: string) => `${n >= 100 ? amount(n) : String(n)} ${unitOf(code)}`;

/** Settings, Currency (build brief D4): what amounts show in, the home
 *  currency, the two rules, and the exchanges recorded. */
export function CurrencySection() {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const { ctx } = useCurrencyContext();
  const { wallets } = useWallets();
  const { rows } = useExchanges(SAMPLE);
  const [sampleDisplay, setSampleDisplay] = useState('XAF');
  const display = preview ? sampleDisplay : ctx.display;
  const home = preview ? 'XAF' : ctx.base;
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const here = useMemo(() => whereYouAre(Intl.DateTimeFormat().resolvedOptions().timeZone), []);
  const choices = currencyChoices(display, here?.code ?? null, search);
  const walletName = (id: string) => (preview ? SAMPLE_NAMES[id] : undefined) ?? wallets.find((w) => w.id === id)?.name ?? 'A wallet';

  const choose = async (code: string) => {
    setOpen(false);
    setSearch('');
    if (code === display) return;
    if (preview) return setSampleDisplay(code);
    if (!user) return;
    setBusy(true);
    try {
      await setDisplayCurrency(user.uid, code);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.page}>

      <div className={styles.showCard}>
        <span className={styles.code} aria-hidden>
          {display}
        </span>
        <span className={styles.showText}>
          <span className={styles.caption}>Show amounts in</span>
          <strong className={styles.showName}>{choiceName(display)}</strong>
        </span>
        <div className={styles.anchor}>
          <Button className={styles.change} onClick={() => setOpen((o) => !o)} loading={busy} block={false} aria-expanded={open}>
            Change
          </Button>
          <AnchoredMenu open={open} onClose={() => setOpen(false)} align="end" label="Choose a currency" role="dialog" className={styles.picker}>
            <label className={styles.search}>
              <Search size={16} aria-hidden />
              <input autoFocus placeholder="Search currencies" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search currencies" />
            </label>
            {here && !search && <p className={styles.here}>Where you are: {here.place}</p>}
            <ul className={styles.choices}>
              {choices.map((c) => (
                <li key={c}>
                  <button type="button" className={`${styles.choice} ${c === here?.code && c !== display ? styles.suggested : ''}`} onClick={() => choose(c)} aria-current={c === display}>
                    <span className={styles.choiceCode}>{c}</span>
                    <span className={styles.choiceName}>{currencyName(c)}</span>
                    {c === display && <Check size={16} className={styles.tick} aria-label="In use" />}
                  </button>
                </li>
              ))}
              {choices.length === 0 && <li className={styles.here}>No currency by that name.</li>}
            </ul>
          </AnchoredMenu>
        </div>
      </div>

      <div className={styles.homeRow}>
        <span className={styles.muted}>Home currency</span>
        <span className={styles.homeValue}>
          {unitOf(home)}
          <ChevronRight size={16} aria-hidden />
        </span>
      </div>

      <h3 className={styles.groupLabel}>Exchange rates</h3>
      <ul className={styles.rules}>
        <li className={styles.rule}>
          <CreditCard size={20} className={styles.ruleIcon} aria-hidden />
          <span>
            <span className={styles.ruleTitle}>Card and bank spending</span>
            <span className={styles.caption}>The market rate on the day you spent it, updated daily.</span>
          </span>
        </li>
        <li className={styles.rule}>
          <Banknote size={20} className={styles.ruleIcon} aria-hidden />
          <span>
            <span className={styles.ruleTitle}>Cash you exchanged</span>
            <span className={styles.caption}>The rate you actually got, from the exchange you recorded.</span>
          </span>
        </li>
      </ul>

      <div className={styles.groupHead}>
        <h3 className={styles.groupLabel}>Your exchanges</h3>
        <PressLink href={`/settings/currency/exchange${preview ? '?preview' : ''}`} className={styles.add}>
          <Plus size={16} aria-hidden /> Record an exchange
        </PressLink>
      </div>
      {rows.length === 0 ? (
        <p className={styles.muted}>No exchanges yet. Record one when you change cash, so spending from it uses the rate you got.</p>
      ) : (
        <ul className={styles.rules}>
          {rows.map((x) => (
            <li key={x.id} className={styles.exchange}>
              <span className={styles.exIcon} aria-hidden>
                <Repeat size={18} />
              </span>
              <span className={styles.exText}>
                <span>
                  {money(x.toAmount, x.toCurrency)} for {money(x.fromAmount, x.fromCurrency)}
                </span>
                <span className={styles.caption}>
                  {shortDay(x.date)}, cash, {walletName(x.fromAccountId)} to {walletName(x.toAccountId)}
                </span>
              </span>
              <span className={styles.exRate}>{rateLine(x, amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
