'use client';

import { useState } from 'react';
import { Archive, ArrowUpDown, CalendarDays, History, Trash2 } from 'lucide-react';
import {
  basketProblems,
  deleteBasket,
  deleteEmptyBasket,
  AMOUNTS_KIND_CHOICES,
  draftOfBucket,
  editBasket,
  editedBucketInput,
  fcfa,
  monthWord,
  OFTEN_CHOICES,
  Optional,
  savedBucketInput,
  setAmountsKind,
  setSavingsPlan,
  syncSavingsItem,
  setIncomeWindow,
  incomeWindowOf,
  savingsPlanOf,
  useWalletWriter,
  type BasketDraft,
  type BasketPlan,
  type BasketSource,
  type BasketItemSource,
} from '@/src/entities/Money';
import type { FirestoreBucket } from '@/src/core/shared/firestore/types';
import { Button, Checkbox, ChoiceChips, Dialog, PressButton, Select, TextField } from '@/src/shared/ui';
import { IncomeWindowFields, SavingsFields } from '@/src/features/CreateBasket';
import styles from './EditBasket.module.css';

type Props = {
  open: boolean;
  onClose: () => void;
  now: Date;
  plan: BasketPlan;
  source: BasketSource;
  /** The saved document (null in the preview). */
  bucket: FirestoreBucket | null;
  /** Its saved items: a savings basket's monthly saving follows its plan. */
  items?: BasketItemSource[];
  savingsCategoryId?: string | null;
  names: string[];
  wallets: { id: string; name: string; savings: boolean; balance?: number }[];
  onSaved: (message: string) => void;
  /** `archived`: kept with its records (Undo brings it back); false: deleted for good. */
  onDeleted: (name: string, archived: boolean) => void;
};

/** Edit basket, and Delete basket from it (design: Forms, section 9). */
export function EditBasketDialog({ open, onClose, now, plan, source, bucket, items = [], savingsCategoryId = null, names, wallets, onSaved, onDeleted }: Props) {
  const [initial] = useState<BasketDraft>(() => draftOfBucket(source, now));
  const [draft, setDraft] = useState<BasketDraft>(initial);
  const [tried, setTried] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [past, setPast] = useState(true);
  // Just marked, with expenses already in it: they can become investments too.
  const [unfinished, setUnfinished] = useState(false);
  const hasPast = draft.invests && (!initial.invests || unfinished) && Object.values(plan.paid).some((n) => n > 0.5);
  const { run, busy, error, clearError } = useWalletWriter();
  const problems = basketProblems({ ...draft, each: '1', walletId: draft.walletId ?? 'x', fromId: draft.fromId ?? 'x', toId: 'y' }, names, plan.name);
  const set = (patch: Partial<BasketDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const months = Array.from({ length: 25 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 12 + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return { value: key, label: monthWord(key, true) };
  });

  const close = () => {
    clearError();
    setDeleting(false);
    onClose();
  };

  const save = async () => {
    if (problems.name) {
      setTried(true);
      return;
    }
    const { ok } = await run(async (uid, ctx) => {
      await editBasket(uid, plan.id, editedBucketInput(savedBucketInput(bucket!), { ...draft, fromId: draft.walletId }, draft.often !== initial.often), hasPast && past ? { currency: ctx.base } : null);
      if (draft.amountsKind !== initial.amountsKind) await setAmountsKind(uid, plan.id, draft.amountsKind);
      if (draft.kind === 'savings') {
        await setSavingsPlan(uid, plan.id, savingsPlanOf(draft));
        // Its monthly saving follows the plan (James, 27 December 2026).
        const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const saved = Object.values(plan.paid).reduce((t, n) => t + n, 0);
        await syncSavingsItem(uid, { id: plan.id, cadence: { ...source, deadline: null } }, items, draft, saved, month, savingsCategoryId);
      }
      if (draft.kind === 'income' && (draft.windowOn !== initial.windowOn || draft.windowFrom !== initial.windowFrom || draft.windowTo !== initial.windowTo)) await setIncomeWindow(uid, plan.id, incomeWindowOf(draft));
    });
    setUnfinished(!ok && hasPast && past);
    if (ok) {
      onSaved(`${draft.name.trim()} saved`);
      close();
    }
  };

  // Archive once money is recorded against it, delete while nothing is (James, 27 December 2026).
  const recorded = Object.values(plan.paid).some((n) => n > 0.5);
  const remove = async () => {
    const { ok } = await run((uid) => (recorded ? deleteBasket(uid, plan.id) : deleteEmptyBasket(uid, plan.id)));
    if (ok) {
      onDeleted(plan.name, recorded);
      close();
    }
  };

  if (deleting) {
    const current = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const paidNow = plan.paid[current] ?? 0;
    const open_ = (plan.rows[current] ?? []).filter((r) => !r.done);
    const leftNow = open_.reduce((s, r) => s + r.amount - r.paid, 0);
    return (
      <Dialog open={open} onClose={close} title={`${recorded ? 'Archive' : 'Delete'} ${plan.name}?`} header={false}>
        <div className={styles.confirm}>
          <span className={styles.bin} aria-hidden>
            {recorded ? <Archive size={20} /> : <Trash2 size={20} />}
          </span>
          <h2 className={styles.h2}>
            {recorded ? 'Archive' : 'Delete'} {plan.name}?
          </h2>
          <p className={styles.muted}>Here is what happens if you go ahead.</p>
          <ul className={styles.effects}>
            <li>
              <ArrowUpDown size={18} aria-hidden className={styles.red} />
              <span>
                <strong>What you paid stays</strong>
                <span className={styles.muted}>{paidNow > 0 ? `${fcfa(paidNow)} stays in your history and in the ${monthWord(current)} budget.` : 'Everything already recorded stays in your history.'}</span>
              </span>
            </li>
            <li>
              <CalendarDays size={18} aria-hidden className={styles.red} />
              <span>
                <strong>
                  {open_.length} {open_.length === 1 ? 'payment leaves' : 'payments leave'} your budget
                </strong>
                <span className={styles.muted}>{open_.length ? `${fcfa(leftNow)} will no longer be planned. You still have to pay them yourself.` : 'Nothing else is planned from it.'}</span>
              </span>
            </li>
            <li>
              <History size={18} aria-hidden className={styles.red} />
              <span>
                <strong>Past budgets do not change</strong>
                <span className={styles.muted}>Earlier months stay as they were.</span>
              </span>
            </li>
          </ul>
          <p className={styles.muted}>{recorded ? 'Money is recorded against it, so it is archived, not deleted. You can undo this, and bring it back later from Settings, archived baskets.' : 'Nothing is recorded against it, so it is deleted for good, with its items. This cannot be undone.'}</p>
          {error && (
            <p className={styles.problem} role="alert">
              {error}
            </p>
          )}
          <div className={styles.actions}>
            <Button variant="secondary" onClick={() => setDeleting(false)}>
              Keep basket
            </Button>
            <Button onClick={remove} loading={busy}>
              {recorded ? 'Archive basket' : 'Delete basket'}
            </Button>
          </div>
        </div>
      </Dialog>
    );
  }

  const spendWallets = wallets.filter((w) => !w.savings);
  return (
    <Dialog open={open} onClose={close} title="Edit basket" phone="page">
      <div className={styles.body}>
        <TextField label="Basket name" value={draft.name} onChange={(e) => set({ name: e.target.value })} error={tried ? problems.name : null} autoComplete="off" />
        {draft.kind === 'expense' && <ChoiceChips label="How often?" value={draft.often} options={OFTEN_CHOICES} onChange={(often) => set({ often })} />}
        {draft.kind === 'expense' && draft.often !== 'once' && <ChoiceChips label="Fixed or variable?" value={draft.amountsKind} options={AMOUNTS_KIND_CHOICES} onChange={(amountsKind) => set({ amountsKind })} />}
        {draft.kind === 'income' && <ChoiceChips label="How often?" value={draft.often} options={OFTEN_CHOICES} onChange={(often) => set({ often })} />}
        {draft.kind === 'savings' && <TextField label="How much do you need?" inputMode="decimal" value={draft.target} onChange={(e) => set({ target: e.target.value })} suffix="FCFA" placeholder="0" />}
        {draft.kind === 'income' && (draft.often === 'month' || draft.often === 'quarter' || draft.often === 'year') && <IncomeWindowFields draft={draft} set={set} />}
        {draft.kind === 'savings' && <SavingsFields draft={draft} set={set} wallets={wallets} now={now} schedule={false} />}
        <Select
          label={draft.kind === 'income' ? 'Goes into' : draft.kind === 'savings' ? 'Take from' : 'Pay from'}
          showLabel
          value={draft.walletId ?? ''}
          options={[{ value: '', label: 'Set on each item' }, ...(draft.kind === 'income' ? wallets : spendWallets).map((w) => ({ value: w.id, label: w.name }))]}
          onChange={(v) => set({ walletId: v || null })}
        />
        {draft.often === 'once' && draft.kind !== 'savings' ? (
          // No date to set: a one-time basket ends with its last item (James, 28 December 2026).
          <p className={styles.note}>{plan.deadline ? `It ends with its last item, on ${plan.deadline.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. Change the items' dates to change it.` : 'It ends with its last item. Give its items dates to see when.'}</p>
        ) : (
          <div className={styles.pair}>
            <Select label="Starts" showLabel value={draft.startMonth} options={[...(draft.startMonth ? [] : [{ value: '', label: 'When its items start' }]), ...months]} onChange={(startMonth) => set({ startMonth })} />
            {/* Saving by a date ends on that date ("By when?"), so it has no Ends of its own. */}
            {!(draft.kind === 'savings' && draft.growth === 'by_date') && (
              <Select
                label="Ends"
                showLabel
                value={draft.endMonth ?? ''}
                options={[{ value: '', label: 'No end date' }, ...(draft.endMonth && !months.slice(12).some((m) => m.value === draft.endMonth) ? [{ value: draft.endMonth, label: new Date(`${draft.endMonth}-01T00:00`).toLocaleString('en-GB', { month: 'long', year: 'numeric' }) }] : []), ...months.slice(12)]}
                onChange={(v) => set({ endMonth: v || null })}
              />
            )}
          </div>
        )}
        {draft.kind === 'expense' && (
          <Optional title="Investment basket" note="Every expense you record in it is also money put into an investment, which you can fill in later" on={draft.invests} onChange={(invests) => set({ invests })}>
            {hasPast ? <Checkbox checked={past} onChange={setPast} label="Also for the expenses already in it" hideLabel={false} /> : undefined}
          </Optional>
        )}
        <p className={styles.muted}>Changing how often or the wallet changes the basket for the months ahead. Each item keeps its own date and wallet.</p>
        {error && (
          <p className={styles.problem} role="alert">
            {error}
          </p>
        )}
        <div className={styles.footer}>
          <PressButton className={styles.deleteLink} onClick={() => setDeleting(true)}>
            {recorded ? <Archive size={16} aria-hidden /> : <Trash2 size={16} aria-hidden />}
            {recorded ? 'Archive this basket' : 'Delete this basket'}
          </PressButton>
          <Button onClick={save} loading={busy}>
            Save changes
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
