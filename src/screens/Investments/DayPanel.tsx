'use client';

// A day on an investment's calendar or in its History (James, 27 December
// 2026): what was due, and each record for it, to open and edit, or take back.

import { amount, ENTRY_TITLE_OF, isSettled, shortDay, STATE_WORDS, type DayRecord, type InvestmentEntry } from '@/src/entities/Money';
import { recordStyles as styles } from '@/src/widgets/MoneyRecord';
import { Button, Dialog, PressButton } from '@/src/shared/ui';
import own from './Investments.module.css';

type Props = {
  record: DayRecord;
  walletName: (id: string | null) => string;
  onClose: () => void;
  onEdit: (e: InvestmentEntry) => void;
  onTakeBack: (e: InvestmentEntry) => void;
  /** Missed: expect the return again. */
  onExpectAgain: (key: string) => void;
  onRecord: (() => void) | null;
};

export function DayPanel({ record, walletName, onClose, onEdit, onTakeBack, onExpectAgain, onRecord }: Props) {
  const { due, entries } = record;
  const line = due
    ? `${STATE_WORDS[due.state]}${due.paidOn ? `, on ${shortDay(due.paidOn)}` : ''}. ${amount(due.amount)} was due.`
    : entries.length
      ? 'Nothing was due this day.'
      : 'Nothing was due or recorded this day.';
  return (
    <Dialog open onClose={onClose} title={shortDay(record.date)} phone="sheet">
      <div className={own.dayPanel}>
        <p className={styles.muted}>{line}</p>
        {entries.length > 0 && (
          <ul className={own.dayEntries}>
            {entries.map((e) => {
              const settled = isSettled(e);
              const made = shortDay(e.date);
              return (
                <li key={e.id} className={own.dayEntry}>
                  <span className={styles.rowText}>
                    <span className={styles.strong}>
                      {ENTRY_TITLE_OF[e.part]}, {amount(e.amount)}
                    </span>
                    <span className={styles.muted}>
                      {settled ? 'Already in your wallets, no entry' : `${made}, ${e.part === 'return' || e.part === 'closing' ? 'into' : 'from'} ${walletName(e.walletId)}`}
                      {e.note ? `. ${e.note}` : ''}
                    </span>
                  </span>
                  <span className={own.dayActions}>
                    {!settled && (
                      <PressButton className={styles.link} onClick={() => onEdit(e)}>
                        Edit
                      </PressButton>
                    )}
                    <PressButton className={styles.link} onClick={() => onTakeBack(e)}>
                      Take it back
                    </PressButton>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {due?.state === 'missed' && entries.length === 0 && (
          <Button variant="secondary" onClick={() => onExpectAgain(record.key)}>
            Expect it again
          </Button>
        )}
        {onRecord && entries.length === 0 && due && due.state !== 'before' && (
          <Button variant="accent" onClick={onRecord}>
            Record {record.side === 'return' ? 'this return' : 'this payment'}
          </Button>
        )}
      </div>
    </Dialog>
  );
}
