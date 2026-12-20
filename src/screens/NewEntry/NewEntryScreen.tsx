'use client';

import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { amountOfEntry, balanceAfter, emptyEntry, entryFromLink, fcfa, fillLinkedInvestment, fillLinkedItem, itemOf, saveEntry, SAVED_TITLE, useEntryOptions, useWalletWriter, type EntryDraft } from '@/src/entities/Money';
import { EntryForm, SavedDialog } from '@/src/features/NewEntry';
import { usePreview } from '@/src/shared/lib/usePreview';
import { IconButton } from '@/src/shared/ui';
import styles from './NewEntry.module.css';

/** New entry (design page Forms, section 0): every add button opens this
 *  one page. A link can fill it: ?type=transfer&from=&to=&amount=, or ?wallet=. */
export function NewEntryScreen() {
  const preview = usePreview();
  // The page waits for preview to be known, so the form starts on the right day.
  if (preview === null) return <div className={styles.page} />;
  return <NewEntry preview={preview} />;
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
