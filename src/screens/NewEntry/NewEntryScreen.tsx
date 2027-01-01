'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Actions, amountOfEntry, balanceAfter, dayOf, defaultForMonth, draftOfStored, editableTypes, editElsewhere, emptyEntry, entryFromLink, fcfa, fillLinkedInvestment, fillLinkedItem, itemOf, justSaved, longDayOf, readEntry, sampleStoredEntry, saveEdit, saveEntry, SAVED_TITLE, storedTime, useEntryOptions, useLedgerEntry, useLedgerLookups, useWalletWriter, type EntryDraft, type StoredEntry } from '@/src/entities/Money';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { DeleteDialog } from '@/src/features/DeleteEntries';
import { EditEntryForm, EntryForm, SavedDialog } from '@/src/features/NewEntry';
import { usePreview } from '@/src/shared/lib/usePreview';
import { ButtonLink, Dialog, IconButton, SidePanel } from '@/src/shared/ui';
import styles from './NewEntry.module.css';

/** New entry (design page Forms, section 0): every add button opens this
 *  one page. A link can fill it: ?type=transfer&from=&to=&amount=, or ?wallet=. */
export function NewEntryScreen() {
  const preview = usePreview();
  // The page waits for preview to be known, so the form starts on the right day.
  if (preview === null) return <div className={styles.page} />;
  return <NewEntry preview={preview} />;
}

/** Edit entry (/edit/{id}, ?kind=transfer for a transfer): its own address, so the menu does not show Add entry as open. */
export function EditEntryScreen({ id, record }: { id: string; record: StoredEntry['record'] }) {
  const preview = usePreview();
  if (preview === null) return <div className={styles.page} />;
  return <EditEntry id={id} record={record} preview={preview} />;
}

/** Edit transaction (build brief B3): a side window from the right over the
 *  list on tablets and computers, the whole screen on phones. Filled from the
 *  saved entry and saved over it with Dreda's own edits. */
function EditEntry({ id, record, preview }: { id: string; record: StoredEntry['record']; preview: boolean }) {
  const router = useRouter();
  const { user } = useFirebaseUser();
  const uid = user?.uid ?? null;
  const [now] = useState(() => (preview ? new Date(2026, 11, 15, 9, 12) : new Date()));
  const [state, setState] = useState<{ original: StoredEntry; start: EntryDraft; draft: EntryDraft } | 'loading' | 'gone'>(() => {
    if (!preview) return 'loading';
    const original = sampleStoredEntry(id);
    if (!original) return 'gone';
    const start = draftOfStored(original, storedTime(original));
    return { original, start, draft: start };
  });
  const draftDay = typeof state === 'object' ? state.draft.day : null;
  const { look, timeZone } = useEntryOptions(draftDay ?? dayOf(now));
  const { names } = useLedgerLookups();
  const { entry } = useLedgerEntry(id, names);
  const { run, busy, error, clearError } = useWalletWriter();
  const [open, setOpen] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const back = () => (window.history.length > 1 ? router.back() : router.push('/transactions'));
  const close = () => {
    setOpen(false);
    back();
  };

  useEffect(() => {
    if (preview || !uid) return;
    let live = true;
    readEntry(uid, id, record).then(
      (original) => {
        if (!live) return;
        if (!original) return setState('gone');
        const start = draftOfStored(original, storedTime(original, timeZone));
        setState({ original, start, draft: start });
      },
      () => live && setState('gone'),
    );
    return () => {
      live = false;
    };
    // Read once: what is typed is not replaced by later changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview, uid, id, record]);

  const elsewhere = typeof state === 'object' ? editElsewhere(state.original) : null;
  const message = state === 'gone' ? { why: 'This entry is not there any more. It may have been deleted.', href: '/transactions', label: 'See transactions' } : elsewhere;

  const save = async () => {
    if (typeof state !== 'object') return;
    // The sample is never written.
    if (preview) return close();
    const { ok } = await run((u, ctx) => saveEdit(u, state.original, state.draft, look, ctx, timeZone));
    if (ok) close();
  };

  return (
    <SidePanel open={open} onClose={close} title="Edit transaction" header={Boolean(message) || state === 'loading'} wide ivory>
      {message ? (
        <div className={styles.elsewhere}>
          <p>{message.why}</p>
          <ButtonLink href={message.href}>{message.label}</ButtonLink>
        </div>
      ) : typeof state === 'object' ? (
        <EditEntryForm
          title="Edit transaction"
          subtitle={`${entry?.row.title ?? (state.draft.note.trim() || 'This entry')}, ${longDayOf(state.start.day)}`}
          original={state.start}
          draft={state.draft}
          look={look}
          now={now}
          busy={busy}
          error={error}
          types={editableTypes(state.original.record)}
          onChange={(next) => {
            clearError();
            setState({ ...state, draft: next });
          }}
          onSave={save}
          onCancel={close}
          onDelete={() => setDeleting(true)}
        />
      ) : (
        <p className={styles.elsewhere} role="status">
          Loading this transaction...
        </p>
      )}
      {entry && (
        <DeleteDialog
          rows={[entry.row]}
          open={deleting}
          onClose={() => setDeleting(false)}
          onDeleted={() => {
            setDeleting(false);
            setOpen(false);
            router.push('/transactions');
          }}
        />
      )}
    </SidePanel>
  );
}

function NewEntry({ preview }: { preview: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const [now] = useState(() => (preview ? new Date(2026, 11, 15, 9, 12) : new Date()));
  const [draft, setDraft] = useState<EntryDraft>(() => entryFromLink(params, now));
  // Its choices are those of the month it counts for (January's salary, paid in December).
  const { look, debtFor, timeZone } = useEntryOptions(draft.forMonth ? `${draft.forMonth}-01` : draft.day);
  // A basket item's Pay link names the item; fill in its category and
  // wallet once the choices arrive (during render, once).
  const [linkFilled, setLinkFilled] = useState(false);
  if (!linkFilled && look.items.length) {
    const filled = fillLinkedItem(draft, look.items);
    setLinkFilled(true);
    if (filled) setDraft(filled);
  }
  // The same for an investment's "record a return" link.
  const [investmentFilled, setInvestmentFilled] = useState(false);
  if (!investmentFilled && look.investments?.length) {
    const filled = fillLinkedInvestment(draft, look);
    setInvestmentFilled(true);
    if (filled) setDraft(filled);
  }
  const { run, busy, error, clearError } = useWalletWriter();
  const [saved, setSaved] = useState<{ title: string; lead: string } | null>(null);

  const back = () => (window.history.length > 1 ? router.back() : router.push('/home'));

  const lead = useMemo(() => {
    const amount = fcfa(amountOfEntry(draft.amount));
    const item = itemOf(draft, look.items);
    const after = balanceAfter(draft, look);
    const wallet = look.wallets.find((w) => w.id === after?.walletId);
    const investment = look.investments?.find((i) => i.id === draft.investmentId);
    const what = item ? ` for ${item.name}` : investment && draft.type === 'income' ? ` from ${investment.name}` : draft.note.trim() ? ` for ${draft.note.trim()}` : '';
    return `${amount}${what}.${wallet && after ? ` ${wallet.name} now has ${fcfa(after.balance)}.` : ''}`;
  }, [draft, look]);

  // The same day, amount and wallet as one saved a moment ago: it may be the same payment.
  const [twice, setTwice] = useState<{ description: string; at: Date } | null>(null);
  const save = async (sure = false) => {
    const same = sure || preview ? null : justSaved(draft);
    if (same) return setTwice(same);
    setTwice(null);
    const { ok } = await run((uid, ctx) => saveEntry(uid, draft, look, draft.debtId ? debtFor(draft.debtId) : null, ctx, timeZone));
    if (ok) setSaved({ title: SAVED_TITLE[draft.type], lead });
  };

  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <header className={styles.header}>
          <IconButton icon={ArrowLeft} label="Back" tone="plain" className={styles.backButton} onClick={back} />
          <h1 className={styles.h1}>New entry</h1>
          <span className={styles.headerSpace} aria-hidden />
        </header>
        <EntryForm
          draft={draft}
          look={look}
          now={now}
          busy={busy}
          error={error}
          onChange={(next) => {
            clearError();
            // A new basket or date: income that comes early counts for next month, unless chosen otherwise.
            const moved = next.bucketId !== draft.bucketId || next.day !== draft.day || next.type !== draft.type;
            setDraft(moved && next.forMonth === draft.forMonth ? { ...next, forMonth: defaultForMonth(next, look) } : next);
          }}
          onSave={() => save()}
        />
      </div>
      <Dialog open={twice !== null} onClose={() => setTwice(null)} title="Is this another one?">
        <div className={styles.twice}>
          <p>
            You saved {fcfa(amountOfEntry(draft.amount))} for the same day and wallet at {twice?.at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
            {twice?.description ? `: ${twice.description}` : ''}.
          </p>
          <Actions onCancel={() => setTwice(null)} onSave={() => save(true)} busy={busy} error={null} cancel="Do not save it">
            Save it too
          </Actions>
        </div>
      </Dialog>
      <SavedDialog
        open={saved !== null}
        title={saved?.title ?? ''}
        lead={saved?.lead ?? ''}
        onAnother={() => {
          setSaved(null);
          // Same type, wallet and day; a fresh amount and note.
          setDraft((d) => ({ ...emptyEntry(now, d.type), fromId: d.fromId, toId: d.toId, day: d.day }));
        }}
        onDone={() => {
          setSaved(null);
          back();
        }}
      />
    </div>
  );
}
