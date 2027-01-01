'use client';

import { useEffect, useState } from 'react';
import { ChartNoAxesColumn, Check } from 'lucide-react';
import { acceptUnexplained, Actions, amount, gapId, Amount, checkLine, monthName, revertCheck, revertPreview, shortDay, Sums, unaccountedReport, closeMoveNotes, moveNotes, type Assumed, useBalanceChecks, useDone, useWallets, useWalletWriter, type CheckSummary, type RevertWords } from '@/src/entities/Money';
import { unexplainedIn } from '@/src/core/ledger';
import { useLedgerData } from '@/src/core/ledger/client';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { usePreview } from '@/src/shared/lib/usePreview';
import { Button, ButtonLink, Dialog, PressLink } from '@/src/shared/ui';
import styles from './Settings.module.css';

const mon = (d: Date) => monthName(d).slice(0, 3);
const fullDate = (d: Date) => `${d.getDate()} ${mon(d)} ${d.getFullYear()}`;
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Balance checks (design page Settings, section 7): every count, each one revertible. */
export function ChecksSection() {
  const { loading, failed, checks } = useBalanceChecks();
  const [reverting, setReverting] = useState<CheckSummary | null>(null);
  const { done, toast } = useDone();
  if (loading) return <div className={styles.loading} aria-label="Loading your balance checks" />;
  if (failed) return <p className={styles.muted}>Your balance checks could not be loaded. Check your connection and open this page again.</p>;
  return (
    <div className={styles.form}>
      {checks.length === 0 ? (
        <p className={styles.muted}>
          No checks yet.{' '}
          <PressLink href="/settings/reconcile" className={styles.redLink}>
            Reconcile your wallets
          </PressLink>
        </p>
      ) : (
        <ul className={styles.countList}>
          {checks.map((c) => (
            <li key={c.id} className={styles.countRow}>
              <span className={styles.checkIcon} aria-hidden>
                <Check size={18} />
              </span>
              <span className={styles.listLabel}>
                <span className={styles.strong}>{fullDate(c.date)}</span>
                <span className={styles.caption}>{checkLine(c, amount)}</span>
              </span>
              <Button variant="secondary" block={false} className={styles.small} onClick={() => setReverting(c)} aria-label={`Revert the check of ${fullDate(c.date)}`}>
                Revert
              </Button>
            </li>
          ))}
        </ul>
      )}
      <PressLink href="/settings/unaccounted" className={styles.redLink}>
        <ChartNoAxesColumn size={16} aria-hidden /> Open the unexplained money report
      </PressLink>
      {reverting && <RevertDialog check={reverting} onClose={() => setReverting(null)} onDone={() => done(`The check of ${fullDate(reverting.date)} is reverted`)} />}
      {toast}
    </div>
  );
}

function RevertDialog({ check: c, onClose, onDone }: { check: CheckSummary; onClose: () => void; onDone: () => void }) {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const [read, setWords] = useState<RevertWords | null>(null);
  // The sample has nothing logged after its checks.
  const words = preview ? { entries: 0, laterChecks: 0, wallets: c.wallets } : read;
  const [failed, setFailed] = useState(false);
  const { run, busy, error } = useWalletWriter();
  useEffect(() => {
    if (preview || !user) return;
    let live = true;
    revertPreview(user.uid, c.id)
      .then((w) => live && setWords(w))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [preview, user, c.id]);

  const revert = async () => {
    const { ok } = await run((uid, ctx) => revertCheck(uid, c.id, ctx));
    if (!ok) return;
    onDone();
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Revert this check?">
      <div className={styles.form}>
        <p className={styles.muted}>
          {shortDay(c.date)} {c.date.getFullYear()}, {count(c.wallets, 'wallet')}
        </p>
        <div>
          <p className={styles.label}>What changes</p>
          <Sums
            lines={[
              ['Unexplained spending removed', c.out],
              ['Unexplained money in removed', c.in],
              ['Wallets go back to', `Before ${c.date.getDate()} ${mon(c.date)}`],
            ]}
          />
        </div>
        {failed ? (
          <p className={styles.error}>What reverting would do could not be read. Check your connection and try again.</p>
        ) : !words ? (
          <p className={styles.muted}>Reading what changed since...</p>
        ) : (
          <p className={styles.caption}>
            The {count(c.wallets, 'wallet')} show the balances Dredda expected before the check. You can count again at any time.
            {words.laterChecks > 0 && ` The ${count(words.laterChecks, 'check')} after it ${words.laterChecks === 1 ? 'is' : 'are'} reverted too.`}
            {words.entries > 0 && ` The ${count(words.entries, 'entry', 'entries')} added since ${words.entries === 1 ? 'is' : 'are'} deleted.`}
          </p>
        )}
        <Actions onCancel={onClose} onSave={() => void revert()} busy={busy} error={error} disabled={!words}>
          Revert check
        </Actions>
      </div>
    </Dialog>
  );
}

/** The unexplained money report (design page Settings, section 2). */
export function UnaccountedSection() {
  const { loading, checks } = useBalanceChecks();
  const { wallets, now } = useWallets();
  if (loading) return <div className={styles.loading} aria-label="Loading the report" />;
  const r = unaccountedReport(checks, now);
  const name = (id: string) => wallets.find((w) => w.id === id)?.name ?? 'A closed wallet';
  return (
    <div className={styles.report}>
      <div className={styles.reportTop}>
        <div className={styles.darkCard}>
          <span className={styles.strong}>Unexplained spending</span>
          <span className={styles.cardNote}>
            This year, {count(r.counts, 'reconciliation')}
          </span>
          <span className={styles.cardFigure}>
            <Amount value={r.spending} currency />
          </span>
        </div>
        <dl className={styles.reportFigures}>
          <div>
            <dt>Money in</dt>
            <dd className={styles.figure}>
              <Amount value={r.moneyIn} />
            </dd>
            <dd className={styles.caption}>From {count(r.inCounts, 'count')}</dd>
          </div>
          <div>
            <dt>Biggest gap</dt>
            <dd className={styles.figure}>{r.biggest ? <Amount value={r.biggest.amount} /> : 'None'}</dd>
            <dd className={styles.caption}>{r.biggest?.month ?? 'No gaps this year'}</dd>
          </div>
          <div>
            <dt>Last count</dt>
            <dd className={styles.figure}>{r.last ? `${r.last.date.getDate()} ${mon(r.last.date)}` : 'Never'}</dd>
            <dd className={styles.caption}>{r.last ? (r.last.days === 0 ? 'Today' : `${count(r.last.days, 'day')} ago`) : 'Reconcile to start'}</dd>
          </div>
          <div>
            <dt>Most often</dt>
            <dd className={styles.figure}>{r.often ? name(r.often.walletId) : 'None'}</dd>
            <dd className={styles.caption}>{r.often ? `${r.often.times} of ${count(r.often.of, 'count')}` : 'Every wallet matched'}</dd>
          </div>
        </dl>
      </div>
      <MoveNotes />
      <Unexplained />
      <section aria-labelledby="every-count">
        <h3 id="every-count" className={styles.h3}>
          Every count
        </h3>
        {checks.length === 0 && <p className={styles.muted}>No counts yet.</p>}
        <ul className={styles.countList}>
          {checks.map((c) => (
            <li key={c.id} className={styles.countRow}>
              <span className={styles.listLabel}>
                <span>{fullDate(c.date)}</span>
                <span className={styles.caption}>{count(c.wallets, 'wallet')}</span>
              </span>
              <span className={styles.end}>
                <span>
                  <Amount value={c.out} /> out
                </span>
                <span className={styles.caption}>
                  <Amount value={c.in} /> in
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** What the update to the ledger settled without asking. Gone once the person has looked. */
function MoveNotes() {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const [notes, setNotes] = useState<Assumed[]>([]);
  useEffect(() => {
    if (preview || !user) return;
    let live = true;
    moveNotes(user.uid).then((n) => live && setNotes(n), () => {});
    return () => {
      live = false;
    };
  }, [preview, user]);
  if (!user || !notes.length) return null;
  return (
    <section aria-labelledby="move-notes">
      <h3 id="move-notes" className={styles.h3}>
        Worth a look
      </h3>
      <p className={styles.muted}>Dredda was updated, and your old records left {count(notes.length, 'thing')} open. This is how each was settled. Every wallet balance stayed the same.</p>
      <ul className={styles.countList}>
        {notes.map((n) => (
          <li key={n.words} className={styles.countRow}>
            <span className={styles.listLabel}>
              <span>{n.words}</span>
              <span className={styles.caption}>{n.did}</span>
            </span>
            {n.entryId && (
              <PressLink href={`/transactions/${n.entryId}`} className={styles.redLink}>
                Open
              </PressLink>
            )}
          </li>
        ))}
      </ul>
      <Button
        variant="secondary"
        onClick={() => {
          setNotes([]);
          void closeMoveNotes(user.uid);
        }}
      >
        These are fine
      </Button>
    </section>
  );
}

/** What no entry explains yet, by wallet: explain it with an entry, or say to stop asking. */
function Unexplained() {
  const l = useLedgerData();
  const { run, busy, error } = useWalletWriter();
  const { done, toast } = useDone();
  if (l.status !== 'ready') return null;
  const rows = [...unexplainedIn(l.book)].filter(([, n]) => Math.abs(n) > 0.5).map(([id, n]) => ({ id, n, name: l.book.wallet.get(id)?.name ?? 'A closed wallet' }));
  const accept = async (r: (typeof rows)[number]) => {
    const ids = l.book.active.filter((e) => e.reason === 'unexplained' && e.walletIds[0] === r.id).map((e) => e.id);
    const { ok, value } = await run(() => acceptUnexplained(ids));
    if (ok) done(`Dredda will not ask about ${r.name} again`, value ?? undefined);
  };
  return (
    <section aria-labelledby="still-unexplained">
      <h3 id="still-unexplained" className={styles.h3}>
        Still unexplained
      </h3>
      {rows.length === 0 && <p className={styles.muted}>Nothing. Every wallet&apos;s money has a record.</p>}
      <ul className={styles.countList}>
        {rows.map((r) => (
          <li key={r.id} className={styles.countRow}>
            <span className={styles.listLabel}>
              <span>{r.name}</span>
              <span className={styles.caption}>
                <Amount value={Math.abs(r.n)} /> {r.n < 0 ? 'missing' : 'extra'}
              </span>
            </span>
            <ButtonLink variant="secondary" block={false} className={styles.small} href={r.n < 0 ? `/new?type=expense&from=${encodeURIComponent(gapId(r.id))}` : `/new?type=income&to=${encodeURIComponent(gapId(r.id))}`} aria-label={`Explain ${r.name}`}>
              Explain
            </ButtonLink>
            <Button variant="secondary" block={false} className={styles.small} disabled={busy} onClick={() => void accept(r)} aria-label={`Stop asking about ${r.name}`}>
              Accept
            </Button>
          </li>
        ))}
      </ul>
      {rows.length > 0 && <p className={styles.caption}>Explain it when you remember what it was. Accept it to stop being asked: it stays in your history.</p>}
      {error && <p className={styles.error}>{error}</p>}
      {toast}
    </section>
  );
}
