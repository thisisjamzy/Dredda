'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { amountOfEntry, balanceAfter, dayOf, draftOfStored, editableTypes, editElsewhere, emptyEntry, entryFromLink, fcfa, fillLinkedInvestment, fillLinkedItem, itemOf, readEntry, saveEdit, saveEntry, SAVED_TITLE, storedTime, useEntryOptions, useWalletWriter, type EntryDraft, type StoredEntry } from '@/src/entities/Money';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { EntryForm, SavedDialog } from '@/src/features/NewEntry';
import { usePreview } from '@/src/shared/lib/usePreview';
import { ButtonLink, IconButton } from '@/src/shared/ui';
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

/** Edit entry: the same form, filled from the saved entry, saved over it. */
function EditEntry({ id, record, preview }: { id: string; record: StoredEntry['record']; preview: boolean }) {
  const router = useRouter();
  const { user } = useFirebaseUser();
  const uid = user?.uid ?? null;
  const [now] = useState(() => new Date());
  const [state, setState] = useState<{ original: StoredEntry; draft: EntryDraft } | 'loading' | 'gone' | 'sample'>(preview ? 'sample' : 'loading');
  const draftDay = typeof state === 'object' ? state.draft.day : null;
  const { look, timeZone } = useEntryOptions(draftDay ?? dayOf(now));
  const { run, busy, error, clearError } = useWalletWriter();
  const back = () => (window.history.length > 1 ? router.back() : router.push('/transactions'));

  useEffect(() => {
    if (preview || !uid) return;
    let live = true;
    readEntry(uid, id, record).then(
      (original) => live && setState(original ? { original, draft: draftOfStored(original, storedTime(original, timeZone)) } : 'gone'),
      () => live && setState('gone'),
    );
    return () => {
      live = false;
    };
    // Read once: what is typed is not replaced by later changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview, uid, id, record]);

  const elsewhere = typeof state === 'object' ? editElsewhere(state.original) : null;
  const message =
    state === 'gone' ? { why: 'This entry is not there any more. It may have been deleted.', href: '/transactions', label: 'See transactions' } : state === 'sample' ? { why: 'Entries in the sample cannot be changed.', href: '/transactions?preview', label: 'See transactions' } : elsewhere;

  const save = async () => {
    if (typeof state !== 'object') return;
    const { ok } = await run((u, ctx) => saveEdit(u, state.original, state.draft, look, ctx, timeZone));
    if (ok) back();
  };

  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <header className={styles.header}>
          <IconButton icon={ArrowLeft} label="Back" tone="plain" className={styles.backButton} onClick={back} />
          <h1 className={styles.h1}>Edit entry</h1>
          <span className={styles.headerSpace} aria-hidden />
        </header>
        {message ? (
          <div className={styles.elsewhere}>
            <p>{message.why}</p>
            <ButtonLink href={message.href}>{message.label}</ButtonLink>
          </div>
        ) : typeof state === 'object' ? (
          <EntryForm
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
          />
        ) : null}
      </div>
    </div>
  );
}

function NewEntry({ preview }: { preview: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const [now] = useState(() => (preview ? new Date(2026, 11, 15, 9, 12) : new Date()));
  const [draft, setDraft] = useState<EntryDraft>(() => entryFromLink(params, now));
  const { look, debtFor, timeZone } = useEntryOptions(draft.day);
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

  const save = async () => {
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
            setDraft(next);
          }}
          onSave={save}
        />
      </div>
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
