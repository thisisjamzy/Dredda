'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDownLeft, ArrowUpRight, CalendarOff, Check, ChevronRight, Pencil, Plus, TrendingUp, Vault, type LucideIcon } from 'lucide-react';
import {
  amount as group,
  basketProblems,
  bucketInputOf,
  createBasket,
  setAmountsKind,
  setSavingsPlan,
  setIncomeWindow,
  incomeWindowOf,
  savingsPlanOf,
  monthlyToReach,
  AMOUNTS_KIND_CHOICES,
  emptyBasket,
  emptyItem,
  fcfa,
  hasProblem,
  itemInputsOf,
  itemProblems,
  ItemFields,
  itemsTotal,
  KIND_CHOICES,
  monthWord,
  OFTEN_CHOICES,
  Optional,
  savingsForecast,
  amountOf,
  useWalletWriter,
  type BasketDraft,
  type BasketKindChoice,
  type ItemDraft,
  CategoryField,
} from '@/src/entities/Money';
import { spring } from '@/src/shared/motion/tokens';
import { Button, ChoiceChips, DateField, Dialog, PressButton, Select, TextField } from '@/src/shared/ui';
import styles from './CreateBasket.module.css';
import { SavingsFields, startNow } from './SavingsFields';
import { IncomeWindowFields } from './IncomeWindowFields';

export type BasketChoices = {
  wallets: { id: string; name: string; savings: boolean; balance?: number }[];
  categories: { id: string; name: string; type: string }[];
  /** A Savings category for savings items, when there is one. */
  savingsCategoryId: string | null;
  /** Names already used, so a new basket gets its own. */
  names: string[];
};

type Props = BasketChoices & {
  open: boolean;
  onClose: () => void;
  now: Date;
  /** Already known, so the first question is skipped. */
  startKind?: BasketKindChoice;
  /** After Save basket: the new basket's id (null in the preview). */
  onCreated: (id: string | null, name: string) => void;
};

const KIND_ICON: Record<BasketKindChoice, LucideIcon> = { expense: ArrowUpRight, income: ArrowDownLeft, savings: Vault };
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dayWord = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

/** New basket (design: Forms, section 7): what it is for, then the basket,
 *  then its items for things to pay for. A page of its own on phones. */
const EACH_WORD: Record<string, string> = { day: 'day', week: 'week', month: 'month', quarter: '3 months', year: 'year' };

export function CreateBasketDialog({ open, onClose, now, wallets, categories, savingsCategoryId, names, startKind, onCreated }: Props) {
  const [step, setStep] = useState(startKind ? 1 : 0);
  const [draft, setDraft] = useState<BasketDraft>(() => emptyBasket(startKind ?? 'expense', now));
  const [editing, setEditing] = useState<ItemDraft | null>(null);
  const [tried, setTried] = useState(false);
  const [itemTried, setItemTried] = useState(false);
  const { run, busy, error, clearError, baseCurrency } = useWalletWriter();
  const problems = basketProblems(draft, names);
  const steps = draft.kind === 'expense' ? ['Type', 'Basket', 'Items'] : ['Type', 'Basket'];
  const set = (patch: Partial<BasketDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return { value: key, label: monthWord(key, true) };
  });
  const spendWallets = wallets.filter((w) => !w.savings);
  const kindCategories = (type: string) => categories.filter((c) => c.type === type).map((c) => ({ id: c.id, name: c.name }));

  const reset = () => {
    setStep(startKind ? 1 : 0);
    setDraft(emptyBasket(startKind ?? 'expense', now));
    setEditing(null);
    setTried(false);
    setItemTried(false);
    clearError();
  };
  const close = () => {
    onClose();
    reset();
  };

  const pickKind = (kind: BasketKindChoice) => {
    setDraft({ ...emptyBasket(kind, now), name: draft.name });
    setTried(false);
    setStep(1);
  };

  const save = async () => {
    if (hasProblem(problems)) {
      setTried(true);
      setStep(1);
      return;
    }
    // By a date: the monthly amount that gets there, worked out from what is already set aside.
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const needed = draft.kind === 'savings' && draft.growth === 'by_date' ? monthlyToReach(amountOf(draft.target), startNow(draft, wallets) ?? 0, new Date(`${draft.byDate}T00:00`), month) : null;
    const saving = needed !== null ? { ...draft, saveOften: 'month' as const, each: String(Math.ceil(needed)) } : draft;
    const { ok, value } = await run(async (uid) => {
      const id = await createBasket(uid, bucketInputOf(saving, baseCurrency || 'XAF'), itemInputsOf(saving, savingsCategoryId));
      if (draft.kind === 'expense' && draft.often !== 'once' && draft.amountsKind !== 'auto') await setAmountsKind(uid, id, draft.amountsKind);
      if (draft.kind === 'savings') await setSavingsPlan(uid, id, savingsPlanOf(draft));
      if (draft.kind === 'income' && draft.windowOn) await setIncomeWindow(uid, id, incomeWindowOf(draft));
      return id;
    });
    if (ok) {
      onCreated(value, draft.name.trim());
      close();
    }
  };

  const toItems = () => {
    if (hasProblem(problems)) {
      setTried(true);
      return;
    }
    setStep(2);
  };

  const keepItem = () => {
    if (!editing) return;
    const p = itemProblems(editing);
    if (p.name || p.amount) {
      setItemTried(true);
      return;
    }
    set({ items: draft.items.some((i) => i.key === editing.key) ? draft.items.map((i) => (i.key === editing.key ? editing : i)) : [...draft.items, editing] });
    setEditing(null);
    setItemTried(false);
  };

  const newItem = () => {
    setItemTried(false);
    setEditing({ ...emptyItem(draft.walletId), due: draft.often === 'once' ? draft.neededBy : '' });
  };

  const forecast = draft.kind === 'savings' ? savingsForecast(draft, 0, now) : null;
  const title = step === 2 && draft.name.trim() ? draft.name.trim() : 'New basket';

  return (
    <Dialog open={open} onClose={close} title={title} wide={step === 2} phone="page">
      <ol className={styles.steps}>
        {steps.map((label, i) => (
          <li key={label} className={`${styles.step} ${i <= step ? styles.stepOn : ''}`} aria-current={i === step ? 'step' : undefined}>
            <span className={styles.stepDot}>{i < step ? <Check size={14} aria-hidden /> : i + 1}</span>
            {label}
            <span className={styles.stepBar} aria-hidden>
              <motion.span className={styles.stepFill} initial={false} animate={{ scaleX: i <= step ? 1 : 0 }} transition={spring} />
            </span>
          </li>
        ))}
      </ol>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={`${step}-${editing ? 'item' : 'list'}`} className={styles.body} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.16 }}>
          {step === 0 && (
            <>
              <h3 className={styles.h3}>What is this basket for?</h3>
              <div className={styles.kinds}>
                {KIND_CHOICES.map((k) => {
                  const Icon = KIND_ICON[k.value];
                  return (
                    <PressButton key={k.value} className={styles.kind} onClick={() => pickKind(k.value)}>
                      <span className={styles.kindIcon} aria-hidden>
                        <Icon size={18} />
                      </span>
                      <span className={styles.kindText}>
                        <span className={styles.kindTitle}>{k.title}</span>
                        <span className={styles.muted}>{k.note}</span>
                      </span>
                      <ChevronRight size={18} aria-hidden className={styles.muted} />
                    </PressButton>
                  );
                })}
              </div>
            </>
          )}

          {step === 1 && draft.kind === 'expense' && (
            <>
              <TextField label="Basket name" value={draft.name} onChange={(e) => set({ name: e.target.value })} error={tried ? problems.name : null} placeholder="Holiday trip" autoComplete="off" />
              <ChoiceChips label="How often?" value={draft.often} options={OFTEN_CHOICES} onChange={(often) => set({ often })} />
              {draft.often !== 'once' && <ChoiceChips label="Fixed or variable?" value={draft.amountsKind} options={AMOUNTS_KIND_CHOICES} onChange={(amountsKind) => set({ amountsKind })} />}
              <div className={styles.pair}>
                {draft.often === 'once' ? (
                  <DateField label="Needed by" value={draft.neededBy} onChange={(neededBy) => set({ neededBy })} clearable placeholder="No date" />
                ) : (
                  <Select label="Starts" showLabel value={draft.startMonth} options={months} onChange={(startMonth) => set({ startMonth })} />
                )}
                {/* How long it repeats (James, 27 December 2026). */}
                {draft.often !== 'once' && <Select label="Ends" showLabel value={draft.endMonth ?? ''} options={[{ value: '', label: 'No end date' }, ...months.filter((m) => m.value >= draft.startMonth)]} onChange={(v) => set({ endMonth: v || null })} />}
                <Select label="Pay from" showLabel value={draft.walletId ?? ''} options={[{ value: '', label: 'Choose later' }, ...spendWallets.map((w) => ({ value: w.id, label: w.name }))]} onChange={(v) => set({ walletId: v || null })} />
              </div>
              <Optional title="Investment basket" note="Every expense you record in it is also money put into an investment, which you can fill in later" on={draft.invests} onChange={(invests) => set({ invests })} />
              <p className={styles.muted}>Each item starts with this date and wallet. You can change any of them. The total comes from the items.</p>
            </>
          )}

          {step === 1 && draft.kind === 'income' && (
            <>
              <TextField label="Basket name" value={draft.name} onChange={(e) => set({ name: e.target.value })} error={tried ? problems.name : null} placeholder="Shop sales" autoComplete="off" />
              <ChoiceChips label="How often?" value={draft.often} options={OFTEN_CHOICES} onChange={(often) => set({ often, expectedOn: often === 'week' ? 1 : 28 })} />
              <ChoiceChips
                label="How does it come in?"
                value={draft.incomeMode}
                options={[
                  { value: 'lump_sum', label: 'All at once' },
                  { value: 'trickle', label: 'Bit by bit' },
                ]}
                onChange={(incomeMode) => set({ incomeMode })}
              />
              <TextField label={draft.often === 'once' ? 'About how much?' : `About how much each ${EACH_WORD[draft.often]}?`} inputMode="decimal" value={draft.each} onChange={(e) => set({ each: e.target.value })} suffix="FCFA" placeholder="0" error={tried ? problems.each : null} />
              <Select label="Goes into" showLabel value={draft.walletId ?? ''} options={[{ value: '', label: 'Choose a wallet' }, ...wallets.map((w) => ({ value: w.id, label: w.name }))]} onChange={(v) => set({ walletId: v || null })} />
              {tried && problems.wallet && <p className={styles.problem}>{problems.wallet}</p>}
              <div className={styles.pair}>
                {draft.often === 'once' ? (
                  <DateField label="Expected on" value={draft.neededBy} onChange={(neededBy) => set({ neededBy })} />
                ) : draft.often === 'day' ? (
                  <Select label="Starts" showLabel value={draft.startMonth} options={months} onChange={(startMonth) => set({ startMonth })} />
                ) : draft.often === 'week' ? (
                  <Select label="Expected on" showLabel value={String(draft.expectedOn)} options={WEEKDAYS.map((w, i) => ({ value: String(i), label: w }))} onChange={(v) => set({ expectedOn: Number(v) })} />
                ) : (
                  <Select label="Expected on" showLabel value={String(draft.expectedOn)} options={Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: `The ${dayWord(i + 1)}` }))} onChange={(v) => set({ expectedOn: Number(v) })} />
                )}
                <CategoryField value={draft.categoryId} onChange={(categoryId) => set({ categoryId })} categories={kindCategories('Income')} type="Income" />
              </div>
              {draft.often !== 'once' && <Select label="Ends" showLabel value={draft.endMonth ?? ''} options={[{ value: '', label: 'No end date' }, ...months.filter((m) => m.value >= draft.startMonth)]} onChange={(v) => set({ endMonth: v || null })} />}
              {(draft.often === 'month' || draft.often === 'quarter' || draft.often === 'year') && <IncomeWindowFields draft={draft} set={set} />}
            </>
          )}

          {step === 1 && draft.kind === 'savings' && (
            <>
              <TextField label="What are you saving for?" value={draft.name} onChange={(e) => set({ name: e.target.value })} error={tried ? problems.name : null} placeholder="Roof repair" autoComplete="off" />
              <TextField label="How much do you need?" inputMode="decimal" value={draft.target} onChange={(e) => set({ target: e.target.value })} suffix="FCFA" placeholder="0" hint="Leave it empty if there is no set amount." />
              <SavingsFields draft={draft} set={set} wallets={wallets} now={now} schedule problem={tried ? problems.each : null} />
              <div className={styles.pair}>
                <Select label={draft.growth === 'whenever' ? 'Usually from (optional)' : 'Take from'} showLabel value={draft.fromId ?? ''} options={[{ value: '', label: 'Choose a wallet' }, ...spendWallets.map((w) => ({ value: w.id, label: w.name }))]} onChange={(v) => set({ fromId: v || null })} />
                <Select label="Keep it in" showLabel value={draft.toId ?? ''} options={[{ value: '', label: 'Choose a wallet' }, ...wallets.filter((w) => w.savings).map((w) => ({ value: w.id, label: w.name }))]} onChange={(v) => set({ toId: v || null })} />
              </div>
              {tried && (problems.wallet || problems.to) && <p className={styles.problem}>{problems.wallet ?? problems.to}</p>}
              {wallets.every((w) => !w.savings) && <p className={styles.muted}>You have no savings wallet yet. Block a wallet as savings, or add a Savings Account, on the Wallets page.</p>}
              {forecast && (
                <p className={styles.forecast}>
                  <TrendingUp size={18} aria-hidden className={styles.red} />
                  {forecast}
                </p>
              )}
            </>
          )}

          {step === 2 && !editing && (
            <>
              <div className={styles.itemsHead}>
                <div>
                  <p className={styles.muted}>
                    {draft.items.length} {draft.items.length === 1 ? 'item' : 'items'}
                  </p>
                  <p className={styles.total}>{fcfa(itemsTotal(draft.items))}</p>
                </div>
                <Button variant="secondary" block={false} onClick={newItem} className={styles.addItem}>
                  <Plus size={18} aria-hidden />
                  Add an item
                </Button>
              </div>
              {draft.items.length === 0 ? (
                <p className={styles.muted}>Add the things this basket pays for: the rent, the visa fee, the school shoes. You can also add them later.</p>
              ) : (
                <ul className={styles.items}>
                  {draft.items.map((i) => {
                    const due = i.due ? new Date(`${i.due}T00:00`) : null;
                    return (
                      <li key={i.key} className={styles.itemRow}>
                        <span className={styles.tile}>
                          {due ? (
                            <>
                              <span className={styles.tileDay}>{due.getDate()}</span>
                              <span className={styles.tileWord}>{due.toLocaleString('en-GB', { month: 'short' })}</span>
                            </>
                          ) : (
                            <CalendarOff size={18} aria-label="No date yet" className={styles.tileWord} />
                          )}
                        </span>
                        <span className={styles.itemText}>
                          <span className={styles.kindTitle}>{i.name}</span>
                          <span className={styles.muted}>{[categories.find((c) => c.id === i.categoryId)?.name, wallets.find((w) => w.id === i.walletId)?.name].filter(Boolean).join(', ')}</span>
                        </span>
                        <span className={styles.itemAmount}>{group(amountOf(i.amount))}</span>
                        <PressButton className={styles.edit} aria-label={`Change ${i.name}`} onClick={() => setEditing(i)}>
                          <Pencil size={16} aria-hidden />
                        </PressButton>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}

          {step === 2 && editing && (
            <>
              <ItemFields item={editing} onChange={setEditing} categories={kindCategories('Expense')} wallets={spendWallets} basketName={draft.name.trim() || 'this basket'} tried={itemTried} />
              <div className={styles.actions}>
                {draft.items.some((i) => i.key === editing.key) ? (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      set({ items: draft.items.filter((i) => i.key !== editing.key) });
                      setEditing(null);
                    }}
                  >
                    Remove it
                  </Button>
                ) : (
                  <Button variant="secondary" onClick={() => setEditing(null)}>
                    Cancel
                  </Button>
                )}
                <Button onClick={keepItem}>{draft.items.some((i) => i.key === editing.key) ? 'Keep changes' : 'Add item'}</Button>
              </div>
            </>
          )}
        </motion.div>
      </AnimatePresence>

      {error && (
        <p className={styles.problem} role="alert">
          {error}
        </p>
      )}

      {step > 0 && !editing && (
        <div className={styles.actions}>
          <Button variant="secondary" onClick={() => setStep((s) => s - 1)}>
            Back
          </Button>
          {step === 1 && draft.kind === 'expense' ? (
            <Button onClick={toItems}>Add the items</Button>
          ) : (
            <Button onClick={save} loading={busy}>
              Save basket
            </Button>
          )}
        </div>
      )}
    </Dialog>
  );
}
