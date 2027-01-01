'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeftRight, Check, ChevronDown, CircleCheck, HelpCircle, Wallet } from 'lucide-react';
import {
  amount,
  coverFrom,
  payAll,
  readyPlan,
  shortDay,
  spendableOf,
  sumOf,
  unpaid,
  useDone,
  usePayments,
  useWalletWriter,
  walletUses,
  type HomeWallet,
  type PayGap,
  type ReadyPlan,
  type ReadyRow,
} from '@/src/entities/Money';
import { AnchoredMenu, Button, ButtonLink, Checkbox, PressButton } from '@/src/shared/ui';
import { BudgetCard } from '@/src/widgets/BudgetMonth';
import { PageHead } from '@/src/widgets/PageHeader';
import { DateTile, Note } from './PaymentRow';
import styles from './Payments.module.css';

const payments = (n: number) => `${n} ${n === 1 ? 'payment' : 'payments'}`;

/** The wallet one payment comes out of, and the others it could. */
function WalletChoice({ row, wallets, gaps, name, onChoose, disabled }: { row: ReadyRow; wallets: HomeWallet[]; gaps: PayGap[]; name: string; onChoose: (id: string) => void; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const choices = wallets.filter((w) => w.id === row.walletId || spendableOf(w) > 0).map((w) => ({ id: w.id, name: w.name, note: amount(w.balance), icon: Wallet }));
  // A repayment is recorded on its debt, which needs a real wallet.
  if (row.payment.kind === 'item') for (const g of gaps) if (g.missing >= row.payment.amount) choices.push({ id: g.id, name: g.name, note: `${amount(g.missing)} missing. Its balance stays as you counted it`, icon: HelpCircle });
  return (
    <span className={styles.anchor}>
      <PressButton className={styles.wallet} disabled={disabled} aria-haspopup="menu" aria-expanded={open} aria-label={`Wallet for ${row.payment.name}: ${name}`} onClick={() => setOpen((o) => !o)}>
        {name}
        <ChevronDown size={14} aria-hidden />
      </PressButton>
      <AnchoredMenu open={open} onClose={() => setOpen(false)} label={`Wallet for ${row.payment.name}`} className={`${styles.menu} ${styles.walletMenu}`}>
        {choices.map((c) => {
          const on = c.id === row.walletId;
          return (
            <PressButton
              key={c.id}
              role="menuitemradio"
              aria-checked={on}
              className={`${styles.choice} ${on ? styles.choiceOn : ''}`}
              onClick={() => {
                setOpen(false);
                onChoose(c.id);
              }}
            >
              <c.icon size={18} aria-hidden className={styles.red} />
              <span className={styles.rowText}>
                <span>{c.name}</span>
                <span className={styles.caption}>
                  {c.note}
                  {on ? ', chosen' : ''}
                </span>
              </span>
              {on && <Check size={18} aria-hidden />}
            </PressButton>
          );
        })}
      </AnchoredMenu>
    </span>
  );
}

/** Ready to pay (design page Payments calendar, section 3): what the money you have covers, paid in one go. */
export function ReadyScreen() {
  const data = usePayments(null);
  const { wallets, loading } = data;
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [left, setLeft] = useState<string[]>([]);
  const live = useMemo(() => readyPlan(data.payments, wallets, chosen, data.gaps), [data.payments, wallets, chosen, data.gaps]);
  // While they are being saved the figures underneath change one by one, so the page holds still.
  const [held, setHeld] = useState<{ plan: ReadyPlan; wallets: HomeWallet[]; count: number } | null>(null);
  const [paid, setPaid] = useState<string[] | null>(null);
  const [stopped, setStopped] = useState<string | null>(null);
  const { run, busy, error } = useWalletWriter();
  const { done, toast } = useDone();

  const count = held?.count ?? unpaid(data.payments).filter((p) => p.kind !== 'move').length;
  const plan = held?.plan ?? live;
  const rows = paid ? plan.ready.filter((r) => paid.includes(r.payment.key)) : plan.ready;
  const ticked = paid ? rows : rows.filter((r) => !left.includes(r.payment.key));
  const total = sumOf(ticked.map((r) => r.payment));
  const uses = walletUses(ticked, held?.wallets ?? wallets);
  const walletName = (id: string | null) => (data.gaps.find((g) => g.id === id)?.name ?? (id ? data.walletName(id) : 'Choose a wallet'));
  const choose = (key: string) => (id: string) => setChosen((c) => ({ ...c, [key]: id }));

  const pay = async () => {
    setStopped(null);
    setHeld({ plan, wallets, count });
    const { ok, value } = await run((uid, ctx) => payAll(uid, ticked.map((r) => ({ payment: r.payment, walletId: r.walletId! })), new Date(), ctx));
    const keys = value ? value.paid : ok ? ticked.map((r) => r.payment.key) : [];
    if (!keys.length) {
      setHeld(null);
      setStopped(value?.problem ?? null);
      return;
    }
    setPaid(keys);
    if (value?.problem) setStopped(`${keys.length} of ${ticked.length} were recorded, then this stopped: ${value.problem}`);
    done(
      `${payments(keys.length)} recorded, ${amount(sumOf(ticked.filter((r) => keys.includes(r.payment.key)).map((r) => r.payment)))}`,
      value
        ? async (uid) => {
            await value.undo(uid);
            setPaid(null);
            setHeld(null);
            setStopped(null);
          }
        : undefined,
    );
  };

  const head = <PageHead title="Ready to pay" sub={loading ? undefined : paid ? 'Recorded just now' : `${ticked.length} of ${payments(count)} this month`} back="/payments" backLabel="Back to the Payments calendar" />;

  if (data.failed || (loading && !held))
    return (
      <div className={`container ${styles.page}`}>
        {head}
        {data.failed ? <p>Your payments could not be loaded. Check your connection, then open this page again.</p> : <div className={styles.loading} aria-label="Loading payments" />}
      </div>
    );

  if (count === 0)
    return (
      <div className={`container ${styles.page}`}>
        {head}
        <section className={styles.empty} aria-labelledby="all-paid">
          <span className={styles.emptyIcon} aria-hidden>
            <CircleCheck size={28} />
          </span>
          <h2 id="all-paid" className={styles.h2}>
            Nothing left to pay this month
          </h2>
          <p className={styles.muted}>Payments from your baskets and debts show here when they are due.</p>
          <ButtonLink block={false} variant="secondary" href="/payments">
            Open the calendar
          </ButtonLink>
        </section>
        {toast}
      </div>
    );

  return (
    <div className={`container ${styles.page}`}>
      {head}
      <div className={styles.columns}>
        <div className={styles.side}>
          <BudgetCard
            card={{ tone: 'brand', label: paid ? 'Paid' : 'Ready to pay', figure: total, rows: uses.map((u) => ({ label: `From ${walletName(u.walletId)}`, value: u.amount })), line: null, share: null }}
            picker={<span className={styles.cardNote}>{paid ? 'Each one is in Transactions' : 'Money you already have covers these'}</span>}
          />
          {uses.some((u) => u.after !== null) && (
            <section aria-labelledby="after-paying">
              <h2 id="after-paying" className={styles.small2}>
                {paid ? 'Now in your wallets' : 'After paying'}
              </h2>
              <dl className={styles.after}>
                {uses.map(
                  (u) =>
                    u.after !== null && (
                      <div key={u.walletId}>
                        <dt>{walletName(u.walletId)}</dt>
                        <dd>{amount(u.after)} left</dd>
                      </div>
                    ),
                )}
              </dl>
            </section>
          )}
        </div>
        <div className={styles.main}>
          {rows.length === 0 && <p className={styles.muted}>No wallet has enough for a payment yet.</p>}
          {rows.length > 0 && (
            <ul>
              {rows.map((r) => {
                const p = r.payment;
                const on = !left.includes(p.key);
                return (
                  <li key={p.key} className={`${styles.readyRow} ${on || paid ? '' : styles.out}`}>
                    {paid ? (
                      <Check size={20} aria-label="Paid" className={styles.red} />
                    ) : (
                      <Checkbox checked={on} label={`Pay ${p.name}, ${(p.date ? shortDay(p.date) : 'this month')}`} onChange={(next) => !busy && setLeft((l) => (next ? l.filter((k) => k !== p.key) : [...l, p.key]))} />
                    )}
                    <span className={styles.readyText}>
                      <span className={styles.strong}>{p.name}</span>
                      {p.overdue && !paid ? <Note>Overdue since {(p.date ? shortDay(p.date) : 'this month')}</Note> : <span className={styles.muted}>Due {(p.date ? shortDay(p.date) : 'this month')}</span>}
                    </span>
                    {paid ? <span className={`${styles.muted} ${styles.readyWallet}`}>{walletName(r.walletId)}</span> : <span className={styles.readyWallet}><WalletChoice row={r} wallets={wallets} gaps={data.gaps} name={walletName(r.walletId)} onChoose={choose(p.key)} disabled={busy} /></span>}
                    <span className={styles.amount}>{amount(p.amount)}</span>
                  </li>
                );
              })}
            </ul>
          )}
          {plan.notCovered.length > 0 && !paid && (
            <section aria-labelledby="not-covered">
              <h2 id="not-covered" className={styles.h2}>
                Not covered yet
              </h2>
              <ul>
                {plan.notCovered.map((r) => {
                  const from = r.walletId ? coverFrom(r, plan, wallets) : null;
                  return (
                    <li key={r.payment.key} className={styles.row}>
                      <DateTile date={r.payment.date!} dark={r.payment.overdue} />
                      <div className={styles.rowBody}>
                        <span className={styles.rowText}>
                          <span className={styles.strong}>{r.payment.name}</span>
                          <Note>{r.walletId ? `${walletName(r.walletId)} is ${amount(r.short)} short` : 'No wallet chosen'}</Note>
                          {from && (
                            <Link href={`/new?type=transfer&from=${encodeURIComponent(from.id)}&to=${encodeURIComponent(r.walletId!)}&amount=${Math.ceil(r.short)}`} className={`${styles.link} ${styles.withIcon}`}>
                              <ArrowLeftRight size={14} aria-hidden /> Record a move from {from.name}
                            </Link>
                          )}
                          {(!r.walletId || chosen[r.payment.key]) && <WalletChoice row={r} wallets={wallets} gaps={data.gaps} name={walletName(r.walletId)} onChoose={choose(r.payment.key)} disabled={busy} />}
                        </span>
                        <span className={styles.amount}>{amount(r.payment.amount)}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          {(stopped ?? error) && (
            <p className={styles.strong} role="alert">
              {stopped ?? error}
            </p>
          )}
          {paid ? (
            <ButtonLink variant="secondary" href="/payments">
              Back to the calendar
            </ButtonLink>
          ) : (
            <div className={styles.payAll}>
              <Button onClick={pay} loading={busy} disabled={ticked.length === 0}>
                {ticked.length ? `Pay ${payments(ticked.length)}, ${amount(total)}` : 'Tick what to pay'}
              </Button>
              <p className={styles.caption}>Each one is saved as an expense from its wallet. You can undo for a few seconds.</p>
            </div>
          )}
        </div>
      </div>
      {toast}
    </div>
  );
}
