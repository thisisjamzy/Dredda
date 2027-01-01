'use client';

import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Check, HandCoins, Plus, Vault, type LucideIcon } from 'lucide-react';
import {
  countsFor,
  countsForChoices,
  monthWord,
  amount as group,
  basketsFor,
  CategoryDialog,
  useCategoryRows,
  type CategoryRow,
  type CategoryType,
  borrowedWords,
  isLending,
  debtOf,
  HOW_OFTEN,
  ENTRY_TYPES,
  fcfa,
  investmentOf,
  itemOf,
  shortDay,
  itemsIn,
  minutesOf,
  paidFromIncome,
  typedAmount,
  whenLabel,
  withBasket,
  withDay,
  withInvestment,
  withItem,
  withPlanned,
  withType,
  entryWalletName,
  canCharge,
  UNPLANNED_WHY,
  type EntryDraft,
  type EntryLookups,
  type EntryType,
  type EntryWallet,
  shortMonth as shortMonthOf,
} from '@/src/entities/Money';
import { spring } from '@/src/shared/motion/tokens';
import { DateField, PressButton, RangeCalendar, Segmented, Select, Switch, TextField } from '@/src/shared/ui';
import styles from '../NewEntry.module.css';

export const TYPE_ICON: Record<EntryType, LucideIcon> = { expense: ArrowUpRight, income: ArrowDownLeft, savings: Vault, transfer: ArrowLeftRight, debt: HandCoins };

const pad2 = (n: number) => String(n).padStart(2, '0');
const clockOf = (m: number) => `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
const dayToDate = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const dayOfDate = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** "Tue 15 Dec 2026" */
const longDay = (day: string) => {
  const date = dayToDate(day);
  return `${DAYS[date.getDay()]} ${date.getDate()} ${shortMonthOf(date)} ${date.getFullYear()}`;
};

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


export type FieldId = 'income' | 'return' | 'basket' | 'item' | 'category' | 'from' | 'to' | 'charge' | 'goal' | 'debt' | 'loan' | 'when' | 'date' | 'time' | 'kind' | 'planned' | 'what' | 'emergency' | 'counts';

/** One field of the entry: what it shows, and the choices it opens. */
export interface EntryField {
  id: FieldId;
  /** Unique, where two fields share an id (Debt and What happened). */
  key: string;
  label: string;
  value: string;
  /** Filled in by the app: shown, never tapped. */
  fixed?: boolean;
  body?: ReactNode;
  /** Typed or switched in place, not opened: What was it?, Was it planned?, the emergency switch. */
  inline?: ReactNode;
}

type FieldProps = {
  draft: EntryDraft;
  look: EntryLookups;
  now: Date;
  onChange: (next: EntryDraft) => void;
  /** Editing a saved entry: only these kinds, and nothing that makes a debt or investment. */
  types?: EntryType[];
  /** Web and tablet: the date and the time as two fields. */
  split?: boolean;
};

/** Every field New entry asks for, for the phone's panel and the wide form
 *  alike: their values, and the choices each opens. */
export function useEntryFields({ draft, look, now, onChange, types, split = false }: FieldProps) {
  const [open, setOpen] = useState<FieldId | null>(null);
  const { rows: categoryRows } = useCategoryRows();
  const [made, setMade] = useState<CategoryRow[]>([]);
  const [categoryDialog, setCategoryDialog] = useState<null | 'new' | 'explain'>(null);
  const toggle = (id: FieldId) => setOpen((o) => (o === id ? null : id));
  const pick = (next: EntryDraft, then: FieldId | null = null) => {
    onChange(next);
    setOpen(then);
  };
  const d = draft;
  const usable = look.wallets.filter((w) => !w.frozen);
  const investment = investmentOf(d, look);
  const walletName = (id: string | null) => entryWalletName(look, id) ?? 'Choose a wallet';
  const walletList = (key: 'fromId' | 'toId', list: EntryWallet[], then: FieldId | null) => (
    <ul role="menu" className={styles.choices}>
      {list.map((w) => (
        <Choice key={w.id} label={w.name} note={`${fcfa(w.balance)}${w.savings ? ', savings' : ''}`} chosen={d[key] === w.id} onPick={() => pick({ ...d, [key]: w.id }, then)} />
      ))}
      {/* What a balance check found and nothing explains yet: money missing for spending, extra for income. */}
      {(look.unexplained ?? [])
        .filter((g) => (key === 'fromId' ? d.type === 'expense' && g.amount < 0 : d.type === 'income' && !d.borrowed && !investment && g.amount > 0))
        .map((g) => (
          <Choice key={g.id} label={g.name} note={`${fcfa(Math.abs(g.amount))} ${g.amount < 0 ? 'missing' : 'extra'}. Its balance stays as you counted it`} chosen={d[key] === g.id} onPick={() => pick({ ...d, [key]: g.id }, then)} />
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
  // The return due on the entry's day, and the one it is for (a link can name an older one).
  const dueThatDay = investment?.dueOn(d.day) ?? null;
  const answered = investment && d.investmentDue ? investment.dueOn(d.investmentDue) : null;


  const fields: EntryField[] = [];
  const add = (f: Omit<EntryField, 'key'> & { key?: string }) => fields.push({ key: f.id, ...f });

  const wallet = look.wallets.find((w) => w.id === d.fromId);
  /** Charges: on any money going out. A Mobile Money wallet shows the box at once; elsewhere it is one tap away. */
  const addCharge = () => {
    if (!canCharge(d, look)) return;
    const box = <TextField label={d.type === 'transfer' ? 'What the move cost' : 'Charges'} inputMode="decimal" value={d.charge} placeholder="0" suffix="FCFA" hint="Taken from the wallet, on top of the amount." onChange={(e) => onChange({ ...d, charge: typedAmount(e.target.value) })} />;
    add({
      id: 'charge',
      label: 'Charges',
      value: Number(d.charge) > 0 ? `${group(Number(d.charge))} FCFA, recorded as a cost` : 'None',
      ...(wallet?.charges ? { inline: <div className={styles.chargeBox}>{box}</div> } : { body: box }),
    });
  };

  const lending = isLending(d);
  // Money lent asks nothing about the plan: it is not spending.
  const ei = (d.type === 'expense' || d.type === 'income') && !lending;
  const plannedWord = d.type === 'income' ? { ask: 'Did you expect it?', yes: 'Expected', no: 'Unexpected' } : { ask: 'Was it planned?', yes: 'Planned', no: 'Not planned' };
  const plannedControl = ei ? (
    <div className={styles.plannedRow}>
      <span className={styles.plannedAsk}>{plannedWord.ask}</span>
      <Segmented quiet label={plannedWord.ask} value={d.notPlanned ? 'no' : 'yes'} options={[{ value: 'yes', label: plannedWord.yes }, { value: 'no', label: plannedWord.no }]} onChange={(v) => pick(withPlanned(d, v === 'yes'), v === 'yes' ? 'basket' : null)} />
    </div>
  ) : null;
  /** "What kind was it?" Tapping the chosen one again takes it back: it can be left out. */
  const emergencyControl =
    ei && d.type === 'expense' && d.notPlanned ? (
      <fieldset className={styles.why}>
        <legend className={styles.plannedAsk}>What kind was it?</legend>
        <div className={styles.whyRow}>
          {UNPLANNED_WHY.map((w) => {
            const on = (d.why ?? (d.emergency ? 'emergency' : null)) === w.value;
            return (
              <PressButton key={w.value} type="button" className={`${styles.whyChoice} ${on ? styles.whyOn : ''}`} aria-pressed={on} title={w.note} onClick={() => onChange({ ...d, why: on ? null : w.value, emergency: !on && w.value === 'emergency' })}>
                {w.label}
              </PressButton>
            );
          })}
          {/* Not a kind of spending at all: it opens who it was lent to. */}
          <PressButton type="button" className={styles.whyChoice} title="You lent it, so it is not spending" onClick={() => onChange({ ...d, borrowed: true, why: null, emergency: false })}>
            It comes back
          </PressButton>
        </div>
      </fieldset>
    ) : null;
  const whatField = (
    <label className={styles.what}>
      <span className={styles.whatLabel}>What was it?</span>
      <input className={styles.whatInput} value={d.note} placeholder={d.type === 'income' ? 'A gift, a refund...' : 'Medicine, a repair...'} maxLength={200} autoComplete="off" onChange={(e) => onChange({ ...d, note: e.target.value })} />
    </label>
  );

  if (lending) {
    add({ id: 'from', key: 'wallet', label: 'From wallet', value: walletName(d.fromId), body: walletList('fromId', usable, null) });
    addCharge();
  }
  if (ei && d.notPlanned) add({ id: 'what', label: 'What was it?', value: d.note, inline: whatField });
  if (ei && !d.notPlanned) {
    add({
      id: 'basket',
      label: investments.length ? 'Basket or investment' : 'Basket',
      value: investment ? investment.name : d.notPlanned || (borrowed && !d.bucketId) ? 'Not planned' : (baskets.find((b) => b.id === d.bucketId)?.name ?? (investments.length ? 'Choose one' : 'Choose a basket')),
      body: (
        <>
          <ul role="menu" className={styles.choices}>
            {baskets.map((b) => (
              <Choice key={b.id} label={b.name} note={b.left > 0 ? `${fcfa(b.left)} left` : 'Nothing left this month'} chosen={!d.notPlanned && d.bucketId === b.id} onPick={() => pick(withBasket(d, b.id), 'item')} />
            ))}
            {investments.map((i) => {
              const due = i.dueOn(d.day);
              return <Choice key={i.id} label={i.name} note={due ? `A return, ${fcfa(due.amount)} expected ${shortDay(due.date)}` : 'A return from this investment'} chosen={d.investmentId === i.id} onPick={() => pick(withInvestment(d, i))} />;
            })}
          </ul>
          {baskets.length === 0 && <p className={styles.choiceNote}>{d.type === 'expense' ? 'No baskets this month. Make one on the Baskets page, or choose Not planned.' : 'No income baskets this month. Make one on the Baskets page, or choose Unexpected.'}</p>}
        </>
      ),
    });
    if (investment)
      add({
        id: 'return',
        label: 'Return',
        value: answered ? `Due ${shortDay(answered.date)}` : 'An extra one',
        body: (
          <ul role="menu" className={styles.choices}>
            {[...(answered && answered.key !== dueThatDay?.key ? [answered] : []), ...(dueThatDay ? [dueThatDay] : [])].map((due) => (
              <Choice key={due.key} label={`Due ${shortDay(due.date)}`} note={`${fcfa(due.amount)} expected`} chosen={d.investmentDue === due.key} onPick={() => pick({ ...d, investmentDue: due.key })} />
            ))}
            <Choice label="An extra one" note="Not one of the returns expected" chosen={!d.investmentDue} onPick={() => pick({ ...d, investmentDue: null })} />
          </ul>
        ),
      });
    if (!d.notPlanned && d.bucketId)
      add({
        id: 'item',
        label: 'Item',
        value: item?.name ?? 'Choose an item',
        body: (
          <ul role="menu" className={styles.choices}>
            {items.map((i) => (
              <Choice key={i.key} label={i.name} note={i.left > 0 ? `${fcfa(i.left)} ${d.type === 'income' ? 'to come' : 'left'}` : d.type === 'income' ? 'All in' : 'Paid'} chosen={d.itemId === i.itemId} onPick={() => pick(withItem(d, i))} />
            ))}
          </ul>
        ),
      });
  }
  if (ei) {
    const walletKey = d.type === 'income' ? 'toId' : 'fromId';
    const walletField: EntryField = { id: d.type === 'income' ? 'to' : 'from', key: 'wallet', label: d.type === 'income' ? 'Into wallet' : 'From wallet', value: walletName(d[walletKey]), body: walletList(walletKey, usable, null) };
    // Not planned: what it was and its category come first, as the design lists them.
    if (!d.notPlanned) {
      add(walletField);
      if (d.type === 'expense') addCharge();
    }
    if (investment) add({ id: 'category', label: 'Category', value: 'Investment returns, set for you', fixed: true });
    else if (d.notPlanned)
      add({
        id: 'category',
        label: 'Category',
        value: categoryName ?? (borrowed ? 'None' : 'Choose a category'),
        body: (
          <>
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
            {chosenCategory && (
              <button type="button" className={styles.explain} onClick={() => setCategoryDialog('explain')}>
                {chosenCategory.notes ? `Change what ${chosenCategory.name} covers` : `Say what ${chosenCategory.name} covers`}
              </button>
            )}
          </>
        ),
      });
    else if (!split) add({ id: 'category', label: 'Category', value: item ? `${item.categoryName || 'None'}, set by the item` : 'Set by the item', fixed: true });
    if (d.notPlanned) {
      add(walletField);
      if (d.type === 'expense') addCharge();
    }
    // Which income it came out of, so Income can show it beside the plan.
    if (d.type === 'expense' && d.notPlanned && (look.incomes?.length || d.incomeId)) {
      const from = paidFromIncome(d, look);
      const incomes = look.incomes ?? [];
      add({
        id: 'income',
        label: 'Paid from income',
        value: from.id ? `${incomes.find((i) => i.lineId === from.id)?.name ?? 'An earlier income'}${from.suggested ? ', suggested' : ''}` : 'Not said',
        body: (
          <ul role="menu" className={styles.choices}>
            {incomes.map((i) => (
              <Choice key={i.lineId} label={i.name} note={`${fcfa(i.receipts.reduce((s, r) => s + r.amount, 0))} came in this month`} chosen={from.id === i.lineId} onPick={() => pick({ ...d, incomeId: i.lineId })} />
            ))}
            <Choice label="Not said" note="It shows on no income" chosen={!from.id} onPick={() => pick({ ...d, incomeId: null })} />
          </ul>
        ),
      });
    }
    // Web and tablet: Was it planned? takes the place of the category set by the item.
    if (split && !d.notPlanned) add({ id: 'planned', label: plannedWord.ask, value: plannedWord.yes, inline: plannedControl });
  }

  if (d.type === 'savings') {
    add({
      id: 'goal',
      label: 'Savings basket',
      value: look.goals.find((g) => g.id === d.goalId)?.name ?? 'None',
      body: (
        <ul role="menu" className={styles.choices}>
          {look.goals.map((g) => (
            <Choice key={g.id} label={g.name} chosen={d.goalId === g.id} onPick={() => pick({ ...d, goalId: g.id }, 'from')} />
          ))}
          <Choice label="None" note="Just savings, for no goal in particular" chosen={!d.goalId} onPick={() => pick({ ...d, goalId: null }, 'from')} />
        </ul>
      ),
    });
    add({ id: 'from', label: 'From wallet', value: walletName(d.fromId), body: walletList('fromId', usable.filter((w) => !w.savings), 'to') });
    add({
      id: 'to',
      label: 'Into wallet',
      value: walletName(d.toId),
      body: savingsWallets.length > 0 ? walletList('toId', savingsWallets, null) : <p className={styles.choiceNote}>No savings wallet yet. Block a wallet as savings, or add a Savings Account, on the Wallets page.</p>,
    });
  }

  if (d.type === 'transfer') {
    add({ id: 'from', label: 'From', value: walletName(d.fromId), body: walletList('fromId', usable, 'to') });
    add({ id: 'to', label: 'To', value: walletName(d.toId), body: walletList('toId', usable.filter((w) => w.id !== d.fromId), null) });
    addCharge();
  }

  if (d.type === 'debt') {
    add({
      id: 'debt',
      label: 'Debt',
      value: debt ? `${debt.name}${debt.lender ? `, ${debt.lender}` : ''}` : 'Choose the debt',
      body: (
        <>
          <ul role="menu" className={styles.choices}>
            {look.debts.map((x) => (
              <Choice key={x.id} label={x.name} note={`${x.lender ? `${x.lender}, ` : ''}${fcfa(x.balance)} ${x.side === 'owed' ? 'still owed to you' : 'left'}`} chosen={d.debtId === x.id} onPick={() => pick({ ...d, debtId: x.id, repaymentFor: undefined }, 'from')} />
            ))}
          </ul>
          {look.debts.length === 0 && <p className={styles.choiceNote}>You have no open debts.</p>}
        </>
      ),
    });
    add({ id: 'kind', key: 'what-happened', label: 'What happened', value: owed ? 'They paid some back' : 'You paid some back', fixed: true });
    // Which planned repayment it pays (issue 10), so it counts on its Debt repayments line.
    const planned = debt?.planned ?? [];
    if (planned.length) {
      const chosen = d.repaymentFor === '' ? null : (planned.find((p) => p.id === d.repaymentFor) ?? planned[0]);
      const word = (p: { date: Date; amount: number | null }) => `${p.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${p.amount === null ? 'everything left' : `${fcfa(p.amount)}`}`;
      add({
        id: 'planned',
        label: 'Was it planned?',
        value: chosen ? `The repayment of ${word(chosen)}` : 'Not one that was planned',
        body: (
          <ul role="menu" className={styles.choices}>
            {planned.map((p) => (
              <Choice key={p.id} label={`The repayment of ${word(p)}`} note="It counts on its Debt repayments line" chosen={chosen?.id === p.id} onPick={() => pick({ ...d, repaymentFor: p.id, ...(d.amount ? {} : p.amount !== null ? { amount: String(Math.round(p.amount)) } : {}) })} />
            ))}
            <Choice label="Not one that was planned" note="An extra repayment" chosen={!chosen} onPick={() => pick({ ...d, repaymentFor: '' })} />
          </ul>
        ),
      });
    }
    add({ id: 'from', label: owed ? 'Into wallet' : 'From wallet', value: walletName(d.fromId), body: walletList('fromId', usable, null) });
    addCharge();
  }

  const calendar = <RangeCalendar single from={dayToDate(d.day)} to={dayToDate(d.day)} max={now} onPick={(day) => pick(withDay(d, dayOfDate(day), investment))} />;
  const timeField = (
    // The phone's own time picker (a wheel on iPhone, a clock on Android) and
    // hours and minutes to type on a computer. A typed field with a number
    // keyboard could not take the colon, so no time could be entered.
    <TextField
      label="Time"
      type="time"
      step={60}
      defaultValue={d.time === null ? '' : clockOf(d.time)}
      hint="Leave it empty for the time you save."
      onChange={(e) => {
        const m = minutesOf(e.target.value);
        if (m !== null || e.target.value === '') onChange({ ...d, time: m });
      }}
    />
  );
  if (split && !(ei && d.notPlanned)) {
    add({ id: 'date', label: 'Date', value: longDay(d.day), body: calendar });
    add({ id: 'time', label: 'Time', value: clockOf(d.time ?? now.getHours() * 60 + now.getMinutes()), body: <div className={styles.timeRow}>{timeField}</div> });
  } else
    add({
      id: 'when',
      label: 'Date and time',
      value: whenLabel(d.day, d.time, now),
      body: (
        <div className={styles.when}>
          {calendar}
          <div className={styles.timeRow}>{timeField}</div>
        </div>
      ),
    });

  // Near a month's end or start, it can count for the month beside it (James, 24 December 2026).
  const months = (d.type === 'income' || d.type === 'expense') && !d.borrowed && !d.debtId ? countsForChoices(d.day) : null;
  if (months) {
    const chosen = countsFor(d);
    add({
      id: 'counts',
      label: d.type === 'income' ? 'Income for' : 'Counts in',
      value: monthWord(chosen),
      inline: (
        <div className={styles.plannedRow}>
          <span className={styles.plannedAsk}>{d.type === 'income' ? 'Income for' : 'Counts in'}</span>
          <Segmented
            quiet
            label={d.type === 'income' ? 'Which month is this income for?' : 'Which month does this count in?'}
            value={months.includes(chosen) ? chosen : months[0]}
            options={months.map((m) => ({ value: m, label: monthWord(m).slice(0, 3) }))}
            onChange={(m) => pick({ ...d, forMonth: m === d.day.slice(0, 7) ? null : m })}
          />
        </div>
      ),
    });
  }

  /** Borrowed money: who lent it, by when, and the plan (income); money lent: to whom, and when it comes back (expense). */
  const loan =
    (d.type === 'income' && !investment && !types) || (d.type === 'expense' && (!types || types.includes('expense'))) ? (
      <div className={styles.loan}>
        <Switch label={d.type === 'expense' ? 'I am lending this, it comes back' : 'Borrowed money'} checked={d.borrowed} onChange={(on) => onChange({ ...d, borrowed: on, ...(d.type === 'income' ? { notPlanned: d.notPlanned || (on && !d.itemId) } : {}) })} className={styles.loanSwitch} />
        <AnimatePresence initial={false}>
          {d.borrowed && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring}>
              <div className={styles.loanFields}>
                <TextField label={lending ? 'Lent to' : 'Lent by'} value={d.lender} autoComplete="off" placeholder="Their name" onChange={(e) => onChange({ ...d, lender: e.target.value })} />
                <DateField label={lending ? 'Back by' : 'Repay by'} value={d.repayBy} onChange={(day) => onChange({ ...d, repayBy: day })} placeholder="Optional" clearable />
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
    ) : null;

  /** New category and Say what it covers: kept outside the fields so a closing menu does not take it away. */
  const dialogs = categoryDialog ? <CategoryDialog onClose={() => setCategoryDialog(null)} onSaved={categorySaved} type={categoryType} explain={categoryDialog === 'explain'} editing={categoryDialog === 'explain' ? chosenCategory : null} /> : null;

  /** What kind of entry: the five tiles. */
  const kinds = ENTRY_TYPES.filter((t) => !types || types.includes(t.value));
  const setType = (t: EntryType) => pick(withType(d, t));

  if (split && ei && d.notPlanned) {
    add({ id: 'planned', label: plannedWord.ask, value: plannedWord.no, inline: plannedControl });
    if (emergencyControl) add({ id: 'emergency', label: 'What kind was it?', value: UNPLANNED_WHY.find((w) => w.value === d.why)?.label ?? 'Not said', inline: <div className={styles.emergencyCell}>{emergencyControl}</div> });
  }

  return { fields, open, setOpen, toggle, loan, dialogs, kinds, setType, planned: split ? null : plannedControl, emergency: split ? null : emergencyControl };
}
