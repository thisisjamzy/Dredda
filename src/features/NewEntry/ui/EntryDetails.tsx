'use client';

import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Check, HandCoins, Plus, Vault, type LucideIcon } from 'lucide-react';
import {
  amount as group,
  basketsFor,
  CategoryDialog,
  useCategoryRows,
  type CategoryRow,
  type CategoryType,
  borrowedWords,
  debtOf,
  HOW_OFTEN,
  ENTRY_TYPES,
  fcfa,
  investmentOf,
  itemOf,
  shortDay,
  itemsIn,
  minutesOf,
  typedAmount,
  whenLabel,
  withBasket,
  withInvestment,
  withItem,
  withType,
  type EntryDraft,
  type EntryLookups,
  type EntryType,
  type EntryWallet,
} from '@/src/entities/Money';
import { spring } from '@/src/shared/motion/tokens';
import { Button, DateField, PressButton, RangeCalendar, Select, Switch, TextField } from '@/src/shared/ui';
import styles from '../NewEntry.module.css';

export const TYPE_ICON: Record<EntryType, LucideIcon> = { expense: ArrowUpRight, income: ArrowDownLeft, savings: Vault, transfer: ArrowLeftRight, debt: HandCoins };

type RowId = 'return' | 'basket' | 'item' | 'category' | 'from' | 'to' | 'charge' | 'goal' | 'debt' | 'loan' | 'when';

type Props = {
  draft: EntryDraft;
  look: EntryLookups;
  now: Date;
  onChange: (next: EntryDraft) => void;
  onDone: () => void;
  /** What still stops it being saved, once Save has been pressed. */
  problem: string | null;
  /** Editing a saved entry: only these kinds, and nothing that makes a debt or investment. */
  types?: EntryType[];
};

const pad2 = (n: number) => String(n).padStart(2, '0');
const clockOf = (m: number) => `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
const dayToDate = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const dayOfDate = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/** A choice in a row's list, with an optional second line and a tick when chosen. */
function Choice({ label, note, chosen, onPick }: { label: string; note?: string; chosen: boolean; onPick: () => void }) {
  return (
    <li>
      <PressButton className={`${styles.choice} ${chosen ? styles.choiceOn : ''}`} role="menuitemradio" aria-checked={chosen} onClick={onPick}>
        <span className={styles.choiceText}>
          <span>{label}</span>
          {note && <span className={styles.choiceNote}>{note}</span>}
        </span>
        {chosen && <Check size={18} aria-hidden className={styles.tick} />}
      </PressButton>
    </li>
  );
}

/** A field of the entry: its label and value; tapping opens its choices right under it. */
function Row({ id, label, value, open, onToggle, fixed, children }: { id: RowId; label: string; value: string; open: boolean; onToggle: (id: RowId) => void; fixed?: boolean; children?: ReactNode }) {
  if (fixed)
    return (
      <div className={`${styles.row} ${styles.rowFixed}`}>
        <span className={styles.rowLabel}>{label}</span>
        <span className={styles.rowValue}>{value}</span>
      </div>
    );
  return (
    <div className={styles.rowWrap}>
      <PressButton className={`${styles.row} ${open ? styles.rowOpen : ''}`} aria-expanded={open} onClick={() => onToggle(id)}>
        <span className={styles.rowLabel}>{label}</span>
        <span className={styles.rowValue}>{value}</span>
        <motion.span className={styles.rowArrow} animate={{ rotate: open ? 90 : 0 }} transition={spring} aria-hidden>
          <ArrowUpRight size={18} />
        </motion.span>
      </PressButton>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div className={styles.rowBody} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring}>
            <div className={styles.rowInner}>{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** "What kind of entry" and every field it needs (design: Forms, "Expense details"). */
export function EntryDetails({ draft, look, now, onChange, onDone, problem, types }: Props) {
  const [open, setOpen] = useState<RowId | null>(null);
  const { rows: categoryRows } = useCategoryRows();
  const [made, setMade] = useState<CategoryRow[]>([]);
  const [categoryDialog, setCategoryDialog] = useState<null | 'new' | 'explain'>(null);
  const toggle = (id: RowId) => setOpen((o) => (o === id ? null : id));
  const pick = (next: EntryDraft, then: RowId | null = null) => {
    onChange(next);
    setOpen(then);
  };
  const d = draft;
  const usable = look.wallets.filter((w) => !w.frozen);
  const walletName = (id: string | null) => look.wallets.find((w) => w.id === id)?.name ?? 'Choose a wallet';
  const walletList = (key: 'fromId' | 'toId', list: EntryWallet[], then: RowId | null) => (
    <ul role="menu" className={styles.choices}>
      {list.map((w) => (
        <Choice key={w.id} label={w.name} note={`${fcfa(w.balance)}${w.savings ? ', savings' : ''}`} chosen={d[key] === w.id} onPick={() => pick({ ...d, [key]: w.id }, then)} />
      ))}
    </ul>
  );

  const baskets = basketsFor(d.type, look.items);
  const items = itemsIn(d.type, d.bucketId, look.items);
  const item = itemOf(d, look.items);
  const categoryType: CategoryType = d.type === 'income' ? 'Income' : 'Expense';
  const categories = [...look.categories.filter((c) => c.type === categoryType), ...made.filter((m) => m.type === categoryType && !look.categories.some((c) => c.id === m.id))];
  const categoryName = categories.find((c) => c.id === d.categoryId)?.name;
  const notesOf = (id: string) => (made.find((m) => m.id === id) ?? categoryRows.find((r) => r.id === id))?.notes ?? '';
  const chosenCategory = d.categoryId && categoryName ? { id: d.categoryId, name: categoryName, type: categoryType, notes: notesOf(d.categoryId), archived: false } : null;
  const categorySaved = (row: CategoryRow) => {
    setMade((m) => [...m.filter((x) => x.id !== row.id), row]);
    pick({ ...d, categoryId: row.id });
  };
  const savingsWallets = usable.filter((w) => w.savings && w.id !== d.fromId);
  const debt = debtOf(d, look);
  const owed = debt?.side === 'owed';
  const borrowed = d.type === 'income' && d.borrowed;
  const investments = d.type === 'income' && !types ? (look.investments ?? []) : [];
  const investment = investmentOf(d, look);

  return (
    <div className={styles.details}>
      <p className={styles.detailsLabel} id="kind-label">
        What kind of entry
      </p>
      <div className={styles.types} role="radiogroup" aria-labelledby="kind-label">
        {ENTRY_TYPES.filter((t) => !types || types.includes(t.value)).map((t) => {
          const Icon = TYPE_ICON[t.value];
          const on = d.type === t.value;
          return (
            <PressButton key={t.value} role="radio" aria-checked={on} className={`${styles.type} ${on ? styles.typeOn : ''}`} onClick={() => pick(withType(d, t.value))}>
              {on && <motion.span layoutId="entry-type" className={styles.typeHighlight} transition={spring} aria-hidden />}
              <span className={styles.typeContent}>
                <Icon size={18} aria-hidden />
                {t.label}
              </span>
            </PressButton>
          );
        })}
      </div>

      <div className={styles.rows}>
        {(d.type === 'expense' || d.type === 'income') && (
          <>
            <Row
              id="basket"
              label={investments.length ? 'Basket or investment' : 'Basket'}
              value={investment ? investment.name : d.notPlanned || (borrowed && !d.bucketId) ? 'Not planned' : (baskets.find((b) => b.id === d.bucketId)?.name ?? (investments.length ? 'Choose one' : 'Choose a basket'))}
              open={open === 'basket'}
              onToggle={toggle}
            >
              <ul role="menu" className={styles.choices}>
                {baskets.map((b) => (
                  <Choice key={b.id} label={b.name} note={b.left > 0 ? `${fcfa(b.left)} left` : 'Nothing left this month'} chosen={!d.notPlanned && d.bucketId === b.id} onPick={() => pick(withBasket(d, b.id), 'item')} />
                ))}
                {investments.map((i) => (
                  <Choice key={i.id} label={i.name} note={i.due ? `A return, ${fcfa(i.due.amount)} expected ${shortDay(i.due.date)}` : 'A return from this investment'} chosen={d.investmentId === i.id} onPick={() => pick(withInvestment(d, i))} />
                ))}
                <Choice label="Not planned" note={d.type === 'expense' ? 'Counts as unplanned spending' : 'Money you did not plan for'} chosen={d.notPlanned} onPick={() => pick(withBasket(d, null), 'category')} />
              </ul>
              {baskets.length === 0 && <p className={styles.choiceNote}>No baskets this month. Make one on the Baskets page, or choose Not planned.</p>}
            </Row>
            {investment && (
              <Row id="return" label="Return" value={d.investmentDue && investment.due ? `Due ${shortDay(investment.due.date)}` : 'An extra one'} open={open === 'return'} onToggle={toggle}>
                <ul role="menu" className={styles.choices}>
                  {investment.due && <Choice label={`Due ${shortDay(investment.due.date)}`} note={`${fcfa(investment.due.amount)} expected`} chosen={d.investmentDue === investment.due.key} onPick={() => pick({ ...d, investmentDue: investment.due!.key })} />}
                  <Choice label="An extra one" note="Not one of the returns expected" chosen={!d.investmentDue} onPick={() => pick({ ...d, investmentDue: null })} />
                </ul>
              </Row>
            )}
            {!d.notPlanned && d.bucketId && (
              <Row id="item" label="Item" value={item?.name ?? 'Choose an item'} open={open === 'item'} onToggle={toggle}>
                <ul role="menu" className={styles.choices}>
                  {items.map((i) => (
                    <Choice key={i.key} label={i.name} note={i.left > 0 ? `${fcfa(i.left)} ${d.type === 'income' ? 'to come' : 'left'}` : d.type === 'income' ? 'All in' : 'Paid'} chosen={d.itemId === i.itemId} onPick={() => pick(withItem(d, i))} />
                  ))}
                </ul>
              </Row>
            )}
            <Row id={d.type === 'income' ? 'to' : 'from'} label={d.type === 'income' ? 'Into wallet' : 'From wallet'} value={walletName(d.type === 'income' ? d.toId : d.fromId)} open={open === (d.type === 'income' ? 'to' : 'from')} onToggle={toggle}>
              {walletList(d.type === 'income' ? 'toId' : 'fromId', usable, null)}
            </Row>
            {investment ? (
              <Row id="category" label="Category" value="Investment returns, set for you" open={false} onToggle={toggle} fixed />
            ) : d.notPlanned ? (
              <Row id="category" label="Category" value={categoryName ?? (borrowed ? 'None' : 'Choose a category')} open={open === 'category'} onToggle={toggle}>
                <ul role="menu" className={styles.choices}>
                  {categories.map((c) => (
                    <Choice key={c.id} label={c.name} note={notesOf(c.id) || undefined} chosen={d.categoryId === c.id} onPick={() => pick({ ...d, categoryId: c.id })} />
                  ))}
                  <li>
                    <PressButton className={styles.choice} role="menuitem" onClick={() => setCategoryDialog('new')}>
                      <span className={`${styles.choiceText} ${styles.choiceNew}`}>
                        <Plus size={18} aria-hidden />
                        <span>New category</span>
                      </span>
                    </PressButton>
                  </li>
                </ul>
                {categoryDialog && (
                  <CategoryDialog onClose={() => setCategoryDialog(null)} onSaved={categorySaved} type={categoryType} explain={categoryDialog === 'explain'} editing={categoryDialog === 'explain' ? chosenCategory : null} />
                )}
                {chosenCategory && (
                  <button type="button" className={styles.explain} onClick={() => setCategoryDialog('explain')}>
                    {chosenCategory.notes ? `Change what ${chosenCategory.name} covers` : `Say what ${chosenCategory.name} covers`}
                  </button>
                )}
              </Row>
            ) : (
              <Row id="category" label="Category" value={item ? `${item.categoryName || 'None'}, set by the item` : 'Set by the item'} open={false} onToggle={toggle} fixed />
            )}
            {d.type === 'income' && !investment && !types && (
              <div className={styles.loan}>
                <Switch label="Borrowed money" checked={d.borrowed} onChange={(on) => onChange({ ...d, borrowed: on, notPlanned: d.notPlanned || (on && !d.itemId) })} className={styles.loanSwitch} />
                <AnimatePresence initial={false}>
                  {d.borrowed && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring}>
                      <div className={styles.loanFields}>
                        <TextField label="Lent by" value={d.lender} autoComplete="off" placeholder="Their name" onChange={(e) => onChange({ ...d, lender: e.target.value })} />
                        <DateField label="Repay by" value={d.repayBy} onChange={(day) => onChange({ ...d, repayBy: day })} placeholder="Optional" clearable />
                        <TextField label="Payment plan" inputMode="numeric" autoComplete="off" placeholder="Optional" suffix="FCFA" value={d.planEach} onChange={(e) => onChange({ ...d, planEach: typedAmount(e.target.value) })} />
                        <Select showLabel label="How often" value={d.planOften} options={HOW_OFTEN} onChange={(planOften) => onChange({ ...d, planOften })} />
                      </div>
                      <p className={styles.choiceNote} role="status">
                        {borrowedWords(d)}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </>
        )}

        {d.type === 'savings' && (
          <>
            <Row id="goal" label="Savings basket" value={look.goals.find((g) => g.id === d.goalId)?.name ?? 'None'} open={open === 'goal'} onToggle={toggle}>
              <ul role="menu" className={styles.choices}>
                {look.goals.map((g) => (
                  <Choice key={g.id} label={g.name} chosen={d.goalId === g.id} onPick={() => pick({ ...d, goalId: g.id }, 'from')} />
                ))}
                <Choice label="None" note="Just savings, for no goal in particular" chosen={!d.goalId} onPick={() => pick({ ...d, goalId: null }, 'from')} />
              </ul>
            </Row>
            <Row id="from" label="From wallet" value={walletName(d.fromId)} open={open === 'from'} onToggle={toggle}>
              {walletList('fromId', usable.filter((w) => !w.savings), 'to')}
            </Row>
            <Row id="to" label="Into wallet" value={walletName(d.toId)} open={open === 'to'} onToggle={toggle}>
              {savingsWallets.length > 0 ? walletList('toId', savingsWallets, null) : <p className={styles.choiceNote}>No savings wallet yet. Block a wallet as savings, or add a Savings Account, on the Wallets page.</p>}
            </Row>
          </>
        )}

        {d.type === 'transfer' && (
          <>
            <Row id="from" label="From" value={walletName(d.fromId)} open={open === 'from'} onToggle={toggle}>
              {walletList('fromId', usable, 'to')}
            </Row>
            <Row id="to" label="To" value={walletName(d.toId)} open={open === 'to'} onToggle={toggle}>
              {walletList(
                'toId',
                usable.filter((w) => w.id !== d.fromId),
                null,
              )}
            </Row>
            <Row id="charge" label="Charge" value={Number(d.charge) > 0 ? `${group(Number(d.charge))} FCFA, recorded as a cost` : 'None'} open={open === 'charge'} onToggle={toggle}>
              <TextField label="What the move cost" inputMode="decimal" value={d.charge} placeholder="0" suffix="FCFA" hint="Taken from the first wallet, on top of the amount." onChange={(e) => onChange({ ...d, charge: typedAmount(e.target.value) })} />
            </Row>
          </>
        )}

        {d.type === 'debt' && (
          <>
            <Row id="debt" label="Debt" value={debt ? `${debt.name}${debt.lender ? `, ${debt.lender}` : ''}` : 'Choose the debt'} open={open === 'debt'} onToggle={toggle}>
              <ul role="menu" className={styles.choices}>
                {look.debts.map((x) => (
                  <Choice key={x.id} label={x.name} note={`${x.lender ? `${x.lender}, ` : ''}${fcfa(x.balance)} ${x.side === 'owed' ? 'still owed to you' : 'left'}`} chosen={d.debtId === x.id} onPick={() => pick({ ...d, debtId: x.id }, 'from')} />
                ))}
              </ul>
              {look.debts.length === 0 && <p className={styles.choiceNote}>You have no open debts.</p>}
            </Row>
            <Row id="debt" label="What happened" value={owed ? 'They paid some back' : 'You paid some back'} open={false} onToggle={toggle} fixed />
            <Row id="from" label={owed ? 'Into wallet' : 'From wallet'} value={walletName(d.fromId)} open={open === 'from'} onToggle={toggle}>
              {walletList('fromId', usable, null)}
            </Row>
          </>
        )}

        <Row id="when" label="Date and time" value={whenLabel(d.day, d.time, now)} open={open === 'when'} onToggle={toggle}>
          <div className={styles.when}>
            <RangeCalendar from={dayToDate(d.day)} to={dayToDate(d.day)} max={now} onPick={(day) => onChange({ ...d, day: dayOfDate(day) })} />
            <div className={styles.timeRow}>
              <TextField
                label="Time"
                inputMode="numeric"
                placeholder={clockOf(now.getHours() * 60 + now.getMinutes())}
                defaultValue={d.time === null ? '' : clockOf(d.time)}
                hint="Leave it empty for the time you save."
                onChange={(e) => {
                  const m = minutesOf(e.target.value);
                  if (m !== null || e.target.value === '') onChange({ ...d, time: m });
                }}
              />
            </div>
          </div>
        </Row>
      </div>

      {problem && (
        <p className={styles.problem} role="status">
          {problem}
        </p>
      )}
      <Button variant="accent" onClick={onDone}>
        Done
      </Button>
    </div>
  );
}
