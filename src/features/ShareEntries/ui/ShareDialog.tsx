'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Printer } from 'lucide-react';
import type { MonthBudget } from '@/src/core/shared/budget/monthBudget';
import type { MonthTotals } from '@/src/core/shared/budget/monthTotals';
import type { AnalyticsCard, BasketFlow, DebtView, InvestmentView, LedgerRow, LedgerWallet, PlanRow } from '@/src/entities/Money';
import { Button, Dialog, Select, Switch } from '@/src/shared/ui';
import { dayMonthYear, shortMonth } from '@/src/shared/lib/dates';
import { answersSheet, basketSheet, budgetSheet, chosenSheet, debtSheet, debtsSheet, fileName, incomeSheet, investmentSheet, investmentsSheet, periodSheet, receiptSheet, type BasketOptions, type BudgetOptions, type IncomePaper, type ListOptions, type ReceiptOptions, type Sheet } from '../model/sheet';
import { sheetPdf } from '../model/pdf';
import { SheetView } from './SheetView';
import styles from './ShareEntries.module.css';

export type ShareWhat =
  | { kind: 'chosen'; rows: LedgerRow[] }
  | { kind: 'period'; rows: LedgerRow[]; wallets: LedgerWallet[] }
  | { kind: 'single'; row: LedgerRow }
  /** A basket's receipt; `months` lets the person pick which month. */
  | { kind: 'basket'; name: string; flow: BasketFlow; month: string; months: { value: string; label: string; rows: PlanRow[] }[]; walletName: (id: string | null) => string }
  /** The debts on the list, or one of them with its repayments. */
  | { kind: 'debts'; debts: DebtView[] }
  | { kind: 'debt'; debt: DebtView; walletName: (id: string | null) => string }
  | { kind: 'investments'; investments: InvestmentView[] }
  | { kind: 'income'; income: IncomePaper; walletName: (id: string | null) => string }
  | { kind: 'investment'; investment: InvestmentView; walletName: (id: string | null) => string }
  /** The answers on Analytics, for the period shown. */
  | { kind: 'answers'; cards: AnalyticsCard[]; line: string }
  /** A whole month's budget; choosing another month asks for it. */
  | { kind: 'budget'; month: string; months: { value: string; label: string }[]; onMonth: (month: string) => void; budget: MonthBudget; totals: MonthTotals; loading: boolean; walletName: (id: string | null) => string };

type Props = {
  what: ShareWhat;
  owner: string;
  now: Date;
  open: boolean;
  onClose: () => void;
};

type PeriodId = 'this_month' | 'last_month' | 'this_week' | 'today' | 'this_year';
const PERIOD_NAMES: Record<PeriodId, string> = { this_month: 'This month', last_month: 'Last month', this_week: 'This week', today: 'Today', this_year: 'This year' };

/** "1 to 15 Dec 2026", "28 Nov to 3 Dec 2026", "15 Dec 2026". */
function rangeText(a: Date, b: Date): string {
  if (a.toDateString() === b.toDateString()) return dayMonthYear(a);
  if (a.getFullYear() !== b.getFullYear()) return `${dayMonthYear(a)} to ${dayMonthYear(b)}`;
  if (a.getMonth() === b.getMonth()) return `${a.getDate()} to ${dayMonthYear(b)}`;
  return `${a.getDate()} ${shortMonth(a)} to ${dayMonthYear(b)}`;
}

/** A period's first day and its last, never past today. */
function periodRange(id: PeriodId, now: Date): [Date, Date] {
  const y = now.getFullYear();
  const m = now.getMonth();
  const today = new Date(y, m, now.getDate());
  const monday = new Date(y, m, now.getDate() - ((now.getDay() + 6) % 7));
  const ranges: Record<PeriodId, [Date, Date]> = {
    today: [today, today],
    this_week: [monday, today],
    this_month: [new Date(y, m, 1), today],
    last_month: [new Date(y, m - 1, 1), new Date(y, m, 0)],
    this_year: [new Date(y, 0, 1), today],
  };
  const [a, b] = ranges[id];
  return [a, new Date(b.getFullYear(), b.getMonth(), b.getDate(), 23, 59, 59, 999)];
}

function download(bytes: Uint8Array, name: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Print or share: choose what goes on the page, see it, then save it as a
 *  PDF, print it, or share the PDF with the phone's share sheet. */
export function ShareDialog({ what, owner, now, open, onClose }: Props) {
  const [list, setList] = useState<ListOptions>({ basket: true, wallet: true, time: what.kind === 'period', notes: false });
  const [receipt, setReceipt] = useState<ReceiptOptions>({ wallet: true, notes: true, budget: true });
  const [basket, setBasket] = useState<BasketOptions>({ paid: true, open: true, dates: true, wallet: false });
  const [plan, setPlan] = useState<BudgetOptions>({ income: true, expenses: true, items: false, savings: true, unplanned: true, wallet: false });
  const [basketMonth, setBasketMonth] = useState(what.kind === 'basket' ? what.month : '');
  const [period, setPeriod] = useState<PeriodId>('this_month');
  const [wallet, setWallet] = useState('all');
  const [busy, setBusy] = useState<'pdf' | 'share' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);

  const sheet = useMemo((): Sheet => {
    if (what.kind === 'single') return receiptSheet(what.row, owner, receipt);
    if (what.kind === 'basket') {
      const m = what.months.find((x) => x.value === basketMonth) ?? what.months[0];
      return basketSheet({ name: what.name, label: m?.label ?? '', flow: what.flow, rows: m?.rows ?? [], walletName: what.walletName }, owner, now, basket);
    }
    if (what.kind === 'budget') return budgetSheet(what, owner, now, plan);
    if (what.kind === 'answers') return answersSheet(what.cards, what.line, owner, now);
    if (what.kind === 'debts') return debtsSheet(what.debts, owner, now);
    if (what.kind === 'debt') return debtSheet(what.debt, what.walletName, owner, now);
    if (what.kind === 'investments') return investmentsSheet(what.investments, owner, now);
    if (what.kind === 'income') return incomeSheet(what.income, what.walletName, owner, now);
    if (what.kind === 'investment') return investmentSheet(what.investment, what.walletName, owner, now);
    if (what.kind === 'chosen') return chosenSheet(what.rows, owner, now, list);
    const [a, b] = periodRange(period, now);
    const rows = what.rows.filter((r) => r.date >= a && r.date <= b && (wallet === 'all' || r.walletIds.includes(wallet)));
    const walletName = wallet === 'all' ? null : (what.wallets.find((w) => w.id === wallet)?.name ?? null);
    return periodSheet(rows, rangeText(a, b), walletName, owner, list);
  }, [what, owner, now, list, receipt, period, wallet, basket, basketMonth, plan]);

  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener('afterprint', done);
    const frame = requestAnimationFrame(() => window.print());
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('afterprint', done);
    };
  }, [printing]);

  async function save() {
    setBusy('pdf');
    setProblem(null);
    try {
      download(await sheetPdf(sheet), fileName(sheet));
    } catch {
      setProblem('The PDF could not be made. Try again.');
    } finally {
      setBusy(null);
    }
  }

  async function share() {
    setBusy('share');
    setProblem(null);
    try {
      const bytes = await sheetPdf(sheet);
      const file = new File([bytes as BlobPart], fileName(sheet), { type: 'application/pdf' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: sheet.title });
      } else {
        // No share sheet here (most computers): save the file instead.
        download(bytes, fileName(sheet));
        setProblem('Sharing is not available here, so the PDF was saved instead.');
      }
    } catch (caught) {
      if (!(caught instanceof DOMException && caught.name === 'AbortError')) setProblem('It could not be shared. Try again.');
    } finally {
      setBusy(null);
    }
  }

  const [a, b] = periodRange(period, now);
  const loading = what.kind === 'budget' && what.loading;
  // Debts and investments print as they are on the page, with nothing to choose.
  const asIs =
    what.kind === 'debts'
      ? { label: 'Debts', value: `${what.debts.length} on your list now` }
      : what.kind === 'debt'
        ? { label: 'Debt', value: what.debt.name }
        : what.kind === 'investments'
          ? { label: 'Investments', value: `${what.investments.length} on your list now` }
          : what.kind === 'investment'
            ? { label: 'Investment', value: what.investment.name }
            : what.kind === 'income'
              ? { label: 'Income', value: what.income.name }
              : null;
  const toggles = asIs || what.kind === 'answers'
    ? null
    : what.kind === 'budget'
      ? (
          [
            ['income', 'Money in'],
            ['expenses', 'Expenses'],
            ['items', 'Each item in a basket'],
            ['savings', 'Savings'],
            ['unplanned', 'Unplanned spending'],
            ['wallet', 'Wallet names'],
          ] as const
        ).map(([key, label]) => <Switch key={key} label={label} checked={plan[key]} onChange={(on) => setPlan((o) => ({ ...o, [key]: on }))} />)
      : what.kind === 'basket'
      ? (
          [
            ['paid', what.flow === 'income' ? 'Money already in' : 'Items already paid'],
            ['open', what.flow === 'income' ? 'Money still to come' : 'Items still to pay'],
            ['dates', 'Dates'],
            ['wallet', 'Wallet names'],
          ] as const
        ).map(([key, label]) => <Switch key={key} label={label} checked={basket[key]} onChange={(on) => setBasket((o) => ({ ...o, [key]: on }))} />)
      : what.kind === 'single'
      ? (
          [
            ['wallet', 'Wallet'],
            ['notes', 'Notes'],
            ['budget', 'Budget line'],
          ] as const
        ).map(([key, label]) => <Switch key={key} label={label} checked={receipt[key]} onChange={(on) => setReceipt((o) => ({ ...o, [key]: on }))} />)
      : (
          [
            ['basket', 'Basket and category'],
            ['wallet', 'Wallet'],
            ...(what.kind === 'period' ? ([['time', 'Time']] as const) : []),
            ['notes', 'Notes'],
          ] as const
        ).map(([key, label]) => <Switch key={key} label={label} checked={list[key]} onChange={(on) => setList((o) => ({ ...o, [key]: on }))} />);

  return (
    <>
      <Dialog open={open} onClose={onClose} title={what.kind === 'budget' ? 'Share or print' : what.kind === 'debt' || what.kind === 'investment' || what.kind === 'income' ? 'Export as PDF' : 'Print or share'} wide phone="page">
        <div className={styles.layout}>
          <div className={styles.form}>
            {what.kind === 'single' && (
              <div className={styles.static}>
                <span className={styles.label}>Transaction</span>
                <span className={styles.staticBox}>
                  {what.row.title}, {sheet.kind === 'receipt' ? sheet.amount.replace(' FCFA', '') : ''}
                </span>
              </div>
            )}
            {what.kind === 'basket' && (
              <Select showLabel label="Basket" value={basketMonth} display={`${what.name}, ${what.months.find((m) => m.value === basketMonth)?.label ?? ''}`} options={what.months.map((m) => ({ value: m.value, label: m.label }))} onChange={setBasketMonth} />
            )}
            {what.kind === 'budget' && <Select showLabel label="Month" value={what.month} options={what.months} onChange={what.onMonth} />}
            {what.kind === 'chosen' && (
              <div className={styles.static}>
                <span className={styles.label}>Transactions</span>
                <span className={styles.staticBox}>{what.rows.length} chosen</span>
              </div>
            )}
            {what.kind === 'period' && (
              <>
                <Select
                  showLabel
                  label="Dates"
                  value={period}
                  display={`${PERIOD_NAMES[period]}, ${rangeText(a, b).replace(` ${now.getFullYear()}`, '')}`}
                  options={(Object.keys(PERIOD_NAMES) as PeriodId[]).map((id) => ({ value: id, label: PERIOD_NAMES[id] }))}
                  onChange={setPeriod}
                />
                <Select
                  showLabel
                  label="Wallets"
                  value={wallet}
                  options={[{ value: 'all', label: 'All wallets' }, ...what.wallets.map((w) => ({ value: w.id, label: w.name }))]}
                  onChange={setWallet}
                />
              </>
            )}
            {what.kind === 'answers' && (
              <div className={styles.static}>
                <span className={styles.label}>Period</span>
                <span className={styles.staticBox}>{what.line}</span>
              </div>
            )}
            {asIs && (
              <div className={styles.static}>
                <span className={styles.label}>{asIs.label}</span>
                <span className={styles.staticBox}>{asIs.value}</span>
              </div>
            )}
            {toggles && (
              <div>
                <p className={styles.label}>What to show</p>
                {toggles}
              </div>
            )}
            <div className={styles.buttons}>
              <Button variant="secondary" onClick={save} loading={busy === 'pdf'} disabled={loading}>
                <Download size={18} aria-hidden />
                Save as PDF
              </Button>
              <Button variant="secondary" onClick={() => setPrinting(true)} disabled={loading}>
                <Printer size={18} aria-hidden />
                Print
              </Button>
              <Button onClick={share} loading={busy === 'share'} disabled={loading} className={styles.share}>
                Share
              </Button>
            </div>
            {problem && (
              <p className={styles.problem} role="status">
                {problem}
              </p>
            )}
          </div>
          <div className={styles.preview} aria-label="Preview">
            {!loading && <SheetView sheet={sheet} />}
          </div>
        </div>
      </Dialog>
      {printing &&
        createPortal(
          <div className={styles.printRoot}>
            <SheetView sheet={sheet} />
          </div>,
          document.body,
        )}
    </>
  );
}
