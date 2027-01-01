'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Link2, Pencil, Share, Trash2, TrendingUp, X } from 'lucide-react';
import { DEBT_WORD, UNPLANNED_WHY, amount, budgetKindOf, BUDGET_KIND_LONG, EntryIcon, listedAmount, signed, useLedgerEntry, type LedgerNames, type LedgerRow, unit, useDone } from '@/src/entities/Money';
import { AddToBasket } from '@/src/features/AddToBasket';
import { DeleteDialog } from '@/src/features/DeleteEntries';
import { FromExpenseDialog } from '@/src/features/Investments';
import { PaymentLinkDialog } from '@/src/features/LinkPayments';
import { ShareDialog } from '@/src/features/ShareEntries';
import { clockTime, dayMonthYear } from '@/src/shared/lib/dates';
import { ButtonLink, Button, PressButton } from '@/src/shared/ui';
import styles from './EntryDetails.module.css';

type Props = {
  id: string;
  names: LedgerNames;
  owner: string;
  now: Date;
  onClose: () => void;
  /** After a delete: close and go back to the list. */
  onDeleted: () => void;
};

const TYPE = { expense: 'Expense', income: 'Income', savings: 'Savings', transfer: 'Transfer' } as const;

function Fields({ row, balanceAfter }: { row: LedgerRow; balanceAfter: number | null }) {
  const date = `${row.date.toLocaleString('en-GB', { weekday: 'short' })} ${dayMonthYear(row.date)}`;
  const fields: [string, string][] = [['Type', TYPE[row.kind]]];
  if (row.kind === 'transfer') {
    fields.push(['From', row.wallet], ['To', row.toWallet]);
    if (row.charge > 0) fields.push(['Charge', `${amount(row.charge)} ${unit()}`]);
  } else {
    const why = UNPLANNED_WHY.find((w) => w.value === row.why);
    if (why) fields.push(['Not planned', why.label]);
    if (row.charge > 0) fields.push(['Charges', `${amount(row.charge)} ${unit()}`]);
    fields.push(['Basket', row.bucketId ? row.basket : row.kind === 'income' ? 'Income' : 'Not in a basket']);
    if (row.bucketId) fields.push(['Basket item', row.title]);
    if (row.category) fields.push(['Category', row.category]);
    fields.push(['Wallet', row.wallet]);
  }
  fields.push(['Date', date], ['Time', clockTime(row.date)]);
  if (row.note) fields.push(['Note', row.note]);
  if (balanceAfter !== null) fields.push([`${row.wallet} after this`, `${amount(balanceAfter)} ${unit()}`]);
  return (
    <dl className={styles.fields}>
      {fields.map(([label, value]) => (
        <div key={label} className={styles.field}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One transaction: everything about it, where it sits in its basket, and
 *  what can be done with it (edit, share, delete, add it to a basket). */
export function EntryDetails({ id, names, owner, now, onClose, onDeleted }: Props) {
  const { entry, loading, missing } = useLedgerEntry(id, names);
  const [sharing, setSharing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [linking, setLinking] = useState(false);
  const [investing, setInvesting] = useState(false);
  const { done, toast } = useDone();

  const head = (
    <div className={styles.head}>
      <PressButton className={`${styles.round} ${styles.phoneOnly}`} aria-label="Back to transactions" onClick={onClose}>
        <ArrowLeft size={20} aria-hidden />
      </PressButton>
      <h2 className={styles.heading}>Transaction</h2>
      <PressButton className={`${styles.round} ${styles.wideOnly}`} aria-label="Close" onClick={onClose}>
        <X size={20} aria-hidden />
      </PressButton>
    </div>
  );

  if (!entry) {
    return (
      <div className={styles.details}>
        {head}
        <p className={styles.muted} role="status">
          {loading ? 'Loading this transaction...' : missing ? 'This transaction is no longer here. It may have been deleted.' : ''}
        </p>
      </div>
    );
  }

  const { row, doc, basket, balanceAfter } = entry;
  const kind = budgetKindOf(row);
  const figure = row.kind === 'income' ? signed(row.amount) : amount(listedAmount(row));
  const share = Math.min(1, basket && basket.planned > 0 ? basket.paid / basket.planned : 0);

  return (
    <div className={styles.details}>
      {head}
      <div className={styles.who}>
        <EntryIcon row={row} size="lg" />
        <div>
          <p className={styles.title}>{row.title}</p>
          {row.note && <p className={styles.muted}>{row.note}</p>}
        </div>
      </div>
      <div className={styles.money}>
        <p className={styles.amount}>
          {figure}
          <span className={styles.currency}>{unit()}</span>
        </p>
        {kind && <span className={`${styles.pill} ${kind === 'notPlanned' || kind === 'emergency' ? styles.pillOff : ''}`}>{BUDGET_KIND_LONG[kind]}</span>}
        {row.debt && <span className={styles.pill}>{row.debt === 'lent' ? 'Lent, coming back' : DEBT_WORD[row.debt]}</span>}
      </div>

      <Fields row={row} balanceAfter={balanceAfter} />

      {row.assignable && <AddToBasket row={row} doc={doc} />}

      {row.kind === 'expense' && !row.debt && doc && !doc.excluded && (
        <Button variant="outline" onClick={() => setLinking(true)}>
          <Link2 size={18} aria-hidden />
          Change what it paid for
        </Button>
      )}

      {basket && row.bucketId && (
        <div className={styles.basket}>
          <div className={styles.basketHead}>
            <p className={styles.basketTitle}>In the {row.basket} basket</p>
            <p className={styles.caption}>
              {amount(basket.paid)} of {amount(basket.planned)} paid
            </p>
          </div>
          <svg className={styles.bar} viewBox="0 0 100 2" preserveAspectRatio="none" role="img" aria-label={`${Math.round(share * 100)} percent paid`}>
            <rect width="100" height="2" rx="1" className={styles.barTrack} />
            <rect width={share * 100} height="2" rx="1" className={styles.barFill} />
          </svg>
          {row.itemId && (
            <Link className={styles.link} href={`/transactions?bucket=${encodeURIComponent(row.bucketId)}&item=${encodeURIComponent(row.itemId)}`}>
              See every {row.title} payment
            </Link>
          )}
        </div>
      )}

      {/* An expense in an investments category can become an investment's capital (James, 25 December 2026). */}
      {row.kind === 'expense' && !row.investment && doc && !doc.excluded && (row.categoryId === 'investments' || /invest/i.test(names.category(row.categoryId))) && (
        <Button variant="outline" onClick={() => setInvesting(true)}>
          <TrendingUp size={18} aria-hidden />
          Turn into an investment
        </Button>
      )}

      {row.investment && (
        <Link className={styles.link} href={`/investments/${encodeURIComponent(row.investment.id)}`}>
          See the investment
        </Link>
      )}

      <div className={styles.actions}>
        <ButtonLink variant="outline" href={`/edit/${encodeURIComponent(row.id)}${row.record === 'transfer' ? '?kind=transfer' : ''}`}>
          <Pencil size={18} aria-hidden />
          Edit
        </ButtonLink>
        <Button variant="outline" onClick={() => setSharing(true)}>
          <Share size={18} aria-hidden />
          Share
        </Button>
        <Button variant="outline" onClick={() => setDeleting(true)}>
          <Trash2 size={18} aria-hidden />
          Delete
        </Button>
      </div>

      {linking && doc && (
        <PaymentLinkDialog
          onClose={() => setLinking(false)}
          payment={{ id: row.id, name: row.title, date: row.date, amount: Math.abs(row.amount), item: doc.bucketItem ?? null, incomeId: doc.fundingLineId, said: !doc.fundingSource }}
          onDone={done}
        />
      )}
      {investing && (
        <FromExpenseDialog
          onClose={() => setInvesting(false)}
          expense={{ id: row.id, title: row.title, amount: Math.abs(listedAmount(row)), date: row.date, walletName: names.wallet(row.walletIds[0] ?? '') }}
          onDone={done}
        />
      )}
      {toast}
      <ShareDialog what={{ kind: 'single', row }} owner={owner} now={now} open={sharing} onClose={() => setSharing(false)} />
      <DeleteDialog
        rows={[row]}
        open={deleting}
        onClose={() => setDeleting(false)}
        onDeleted={() => {
          setDeleting(false);
          onDeleted();
        }}
      />
    </div>
  );
}
