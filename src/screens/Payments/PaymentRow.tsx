'use client';

import { useState, type ReactNode } from 'react';
import { CalendarClock, Check, CircleAlert, FolderOpen, Lock, MoreHorizontal } from 'lucide-react';
import { amount, lateWords, payLink, returnLateWords, returnLink, type MonthReturn, type PlannedPayment } from '@/src/entities/Money';
import { AnchoredMenu, IconButton, PressLink } from '@/src/shared/ui';
import { MenuRow } from '@/src/widgets/PageHeader';
import styles from './Payments.module.css';

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function DateTile({ date, dark = false }: { date: Date; dark?: boolean }) {
  return (
    <span className={`${styles.tile} ${dark ? styles.tileDark : ''}`}>
      <span className={styles.strong}>{date.getDate()}</span>
      <span className={styles.tileWord}>{WEEKDAY[date.getDay()]}</span>
    </span>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return (
    <span className={styles.note}>
      <CircleAlert size={14} aria-hidden />
      {children}
    </span>
  );
}

type Props = {
  payment: PlannedPayment;
  now: Date;
  walletName: string;
  /** "MTN Mobile Money is 26 000 short" */
  short: string | null;
  canPay: boolean;
  onCloseMonth: () => void;
  onPostpone: () => void;
};

/** One payment: its day, where it comes from, Pay, and a menu for the rest. */
export function PaymentRow({ payment: p, now, walletName, short, canPay, onCloseMonth, onPostpone }: Props) {
  const [open, setOpen] = useState(false);
  const act = (run: () => void) => () => {
    setOpen(false);
    run();
  };
  const move = p.kind === 'move';
  const opens = p.debtId ? `/debts/${encodeURIComponent(p.debtId)}` : `/budget/${encodeURIComponent(p.bucketId!)}/${encodeURIComponent(p.itemId!)}?month=${p.month}`;
  return (
    <li className={styles.row}>
      <DateTile date={p.date!} dark={!p.paid && p.overdue} />
      <div className={styles.rowBody}>
        <span className={styles.rowText}>
          <span className={styles.strong}>{p.name}</span>
          <span className={styles.muted}>{[p.group, walletName].filter(Boolean).join(', ')}</span>
          {p.paid ? (
            <span className={styles.note}>
              <Check size={14} aria-hidden />
              Paid
            </span>
          ) : (
            <>
              {p.overdue && <Note>{lateWords(p, now)}</Note>}
              {short && <Note>{short}</Note>}
            </>
          )}
        </span>
        <span className={styles.rowEnd}>
          <span className={styles.amount}>{amount(p.amount)}</span>
          {!p.paid && canPay && (
            <PressLink href={payLink(p)} className={styles.pay} aria-label={move ? `Record ${p.name}` : `Pay ${p.name}`}>
              {move ? 'Move' : 'Pay'}
            </PressLink>
          )}
          <span className={styles.anchor}>
            <IconButton icon={MoreHorizontal} size="md" label={`Options for ${p.name}, ${p.date!.getDate()}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} />
            <AnchoredMenu open={open} onClose={() => setOpen(false)} label={`Options for ${p.name}`} align="end" className={styles.menu}>
              {!p.paid && canPay && <MenuRow icon={Check} title={move ? 'Record the move' : 'Pay'} note={move ? 'On Money to move' : 'Opens the filled in expense'} href={payLink(p)} />}
              {!p.paid && p.item && <MenuRow icon={Lock} title="Close for this month" note="At what is paid so far" onClick={act(onCloseMonth)} />}
              {!p.paid && p.canMove && <MenuRow icon={CalendarClock} title="Postpone" note="Move it to another date" onClick={act(onPostpone)} />}
              <MenuRow icon={FolderOpen} title={p.debtId ? 'Open debt' : 'Open basket item'} href={opens} />
            </AnchoredMenu>
          </span>
        </span>
      </div>
    </li>
  );
}

/** One investment return: money coming in. Record opens the filled in income;
 *  the money put in coming back is recorded on the investment. */
export function ReturnRow({ item: r, now, walletName, canRecord }: { item: MonthReturn; now: Date; walletName: string; canRecord: boolean }) {
  const title = r.capital ? `${r.name}, money back` : r.name;
  return (
    <li className={styles.row}>
      <DateTile date={r.date} dark={!r.paid && r.overdue} />
      <div className={styles.rowBody}>
        <span className={styles.rowText}>
          <span className={styles.strong}>{title}</span>
          <span className={styles.muted}>{[r.capital ? 'Investment' : 'Investment return', walletName && `into ${walletName}`].filter(Boolean).join(', ')}</span>
          {r.paid ? (
            <span className={styles.note}>
              <Check size={14} aria-hidden />
              Received
            </span>
          ) : (
            r.overdue && <Note>{returnLateWords(r, now)}</Note>
          )}
        </span>
        <span className={styles.rowEnd}>
          <span className={styles.amount}>+{amount(r.amount)}</span>
          {!r.paid && canRecord ? (
            <PressLink href={returnLink(r)} className={styles.returnLink} aria-label={`Record ${title}`}>
              Record
            </PressLink>
          ) : (
            <PressLink href={`/investments/${encodeURIComponent(r.investmentId)}`} className={`${styles.returnLink} ${styles.returnOpen}`} aria-label={`Open ${r.name}`}>
              Open
            </PressLink>
          )}
        </span>
      </div>
    </li>
  );
}
