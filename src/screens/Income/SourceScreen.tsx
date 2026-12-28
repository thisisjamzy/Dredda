'use client';

import { itemSchedule, type CadenceBasket, type CadenceItem } from '@/src/core/shared/budget/cadence';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Archive, ArrowDownLeft, Combine, CircleArrowOutUpRight, Download, HandCoins, Link2, MoreHorizontal, Pencil, Plus, ShoppingBasket, Trash2 } from 'lucide-react';
import { isDebtKey } from '@/src/core/shared/budget/funding';
import { addMonths, monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import {
  amount,
  debtIdOfKey,
  debtView,
  draftOfItem,
  incomeBars,
  incomeFacts,
  incomeHref,
  incomePage,
  investmentIdOfKey,
  investmentView,
  monthChoices,
  monthWord,
  nextIncome,
  onDays,
  paybackLines,
  plannedSpends,
  plannedUses,
  shortDay,
  stopIncome,
  suggestLinks,
  useDone,
  useIncome,
  useIncomeReceipts,
  useWalletWriter,
  Words,
  type BudgetCard as Card,
  type IncomeData,
  deleteItem,
  archiveItem,
  showItem,
} from '@/src/entities/Money';
import { firstName } from '@/src/entities/Session';
import { BasketItemDialog } from '@/src/features/BasketItem';
import { InvestDialog, JoinInvestmentDialog, PlanIncomeDialog, type Forecast } from '@/src/features/IncomePlan';
import { LinkLine, LinkPaymentsDialog, useLinkPayments } from '@/src/features/LinkPayments';
import { ShareDialog } from '@/src/features/ShareEntries';
import { BudgetCard, MonthPicker } from '@/src/widgets/BudgetMonth';
import { IncomeBars, IncomeRing, MoneyIn, Spending } from '@/src/widgets/IncomeOverview';
import { MenuRow, PageHead } from '@/src/widgets/PageHeader';
import { EditIncomeLineDialog } from '@/src/features/EditIncomeLine';
import { usePreview } from '@/src/shared/lib/usePreview';
import { AnchoredMenu, Button, ConfirmDialog, IconButton, PressButton, PressLink } from '@/src/shared/ui';
import { ForecastPage } from './ForecastPage';
import { plainChoices } from './months';
import styles from './Income.module.css';
import page from './Source.module.css';

/** One income (design page Income), or money that might come in while it is still a forecast. */
export function SourceScreen({ lineId }: { lineId: string }) {
  const params = useSearchParams();
  const data = useIncome(params.get('month'), investmentIdOfKey(lineId) ? lineId : null);
  const debt = isDebtKey(lineId) ? data.debts.find((d) => d.id === debtIdOfKey(lineId)) : undefined;
  const other = data.forecasts.find((f) => f.id === lineId && f.state === 'planned');
  const forecast: Forecast | null =
    debt?.status === 'planned' && debt.expected
      ? { id: lineId, debtId: debt.id, name: debt.name, amount: debt.expected.amount, date: debt.expected.date, walletId: debt.expected.walletId, repayments: debt.expected.repayments ?? [] }
      : other
        ? { id: other.id, debtId: null, name: other.name, amount: other.amount, date: other.date, walletId: other.walletId, repayments: [] }
        : null;

  if (data.loading) return <div className={`container ${styles.page}`} aria-label="Loading the income" />;
  if (forecast) return <ForecastPage forecast={forecast} confidence={debt?.expected?.confidence ?? other?.confidence ?? 'likely'} />;
  return <Source key={lineId} lineId={lineId} data={data} />;
}

type Form = 'plan' | 'edit' | 'editLine' | 'invest' | 'join' | 'share' | 'stop' | 'delete' | 'archive' | null;

function Source({ lineId, data }: { lineId: string; data: IncomeData }) {
  const router = useRouter();
  const params = useSearchParams();
  const { now, month, budget, entries, wallets, walletName } = data;
  const current = monthKeyOf(now);
  const word = monthWord(month);
  const query = month === current ? '' : `?month=${month}`;
  const view = useMemo(() => incomePage(lineId, { month, now, budget, entries, wallets, fmt: amount }), [lineId, month, now, budget, entries, wallets]);
  const { receipts } = useIncomeReceipts(lineId, data.investments);
  const [form, setForm] = useState<Form>(params.get('plan') === '1' ? 'plan' : null);
  const [menu, setMenu] = useState(false);
  const [finding, setFinding] = useState(false);
  const { done, toast } = useDone();
  const { link, busy: linking } = useLinkPayments(done);
  // Payments already recorded that look like the ones this income is waiting to pay.
  const matches = useMemo(() => suggestLinks(budget, entries.transactions, { lineId }), [budget, entries, lineId]);
  const { run, busy } = useWalletWriter();
  const preview = usePreview();
  const { user } = useFirebaseUser();

  const loan = isDebtKey(lineId) ? (data.debts.find((d) => d.id === debtIdOfKey(lineId)) ?? null) : null;
  const investment = data.investments.find((i) => i.id === investmentIdOfKey(lineId)) ?? null;
  const bucketId = Object.keys(data.items).find((b) => data.items[b].some((i) => i.id === lineId)) ?? null;
  const saved = bucketId ? data.items[bucketId].find((i) => i.id === lineId)! : null;
  const bucket = data.buckets.find((b) => b.id === bucketId) ?? null;
  const own = budget.items.find((i) => i.itemId === lineId && i.type === 'Income') ?? null;
  const name = view?.name ?? loan?.name ?? investment?.name ?? saved?.name ?? 'Income';
  const ownLine = data.lineIds.includes(lineId);
  const known = Boolean(view || loan || investment || saved || ownLine);
  if (!known)
    return (
      <div className={`container ${styles.page}`}>
        <PageHead title="Income not found" sub="It may have been deleted." back="/income" backLabel="Back to Income" />
      </div>
    );

  const days = own?.dueDates.length ? own.dueDates : (data.dates.get(lineId) ?? (own?.due ? [own.due] : []));
  // How often it comes in, from the item's own schedule (the same one the edit form shows), not only
  // from this month's line: a one-time income has no line in other months (James, 28 December 2026).
  const schedule = saved ? itemSchedule(saved as unknown as CadenceItem, (bucket as unknown as CadenceBasket) ?? null) : null;
  const frequency = investment?.plan ? RETURN_EVERY[investment.plan.every] : (own?.frequency ?? (saved ? (schedule?.rule ? 'Monthly' : (schedule?.frequency ?? 'Once')) : 'Monthly'));
  const regular = !loan && frequency !== 'Once';
  const on = frequency === 'Daily' || frequency === 'Weekdays' ? null : investment?.plan ? onDays(investment.plan) : days[0] && (frequency === 'Weekly' || frequency === 'Monthly') ? onDays({ every: frequency === 'Weekly' ? 'week' : 'month', first: days[0] }) : null;
  const when = on ? on.charAt(0).toLowerCase() + on.slice(1) : null;
  const expected = view?.expected ?? 0;
  const received = view?.received ?? 0;
  const next = nextIncome(days, expected, received, now);
  const left = Math.max(0, expected - received);
  const planned = view?.planned ?? 0;
  const debtNow = loan ? debtView(loan, now) : null;
  const owedNext = debtNow?.open ? debtNow.due[0] : undefined;

  const card: Card = !view
    ? { tone: 'graphite', label: `Not in ${word}`, figure: 0, rows: [], line: loan ? `It came in on ${shortDay(loan.startDate)}` : 'Nothing is expected from it this month.', share: null }
    : loan
      ? {
          tone: 'brand',
          label: 'Came in',
          figure: received,
          rows: [{ label: 'Still to pay back', value: loan.balance }, ...(owedNext ? [{ label: `Next, ${shortDay(owedNext.date)}`, value: owedNext.amount }] : [])],
          line: null,
          share: null,
        }
      : {
          tone: 'brand',
          label: `In so far, ${word}`,
          figure: received,
          rows: [{ label: 'Expected', value: expected }, ...(month < current && left > 0.5 ? [{ label: 'Did not come in', value: left }] : []), ...(next ? [{ label: `Next, ${shortDay(next.date)}`, value: next.amount }] : [])],
          line: null,
          share: null,
        };

  const facts = loan
    ? [
        { label: 'Came in on', value: `${shortDay(loan.startDate)} ${loan.startDate.getFullYear()}` },
        { label: 'Went into', value: walletName(loan.walletId) || 'No wallet' },
        ...(loan.lender ? [{ label: 'From', value: loan.lender }] : []),
      ]
    : incomeFacts({ receipts, frequency, when });
  const uses = view ? plannedSpends({ uses: view.uses, payments: view.payments, budget, ended: month < current }) : [];
  const others = (view?.payments ?? []).filter((p) => !p.asPlanned);
  const bars = incomeBars(receipts, month, expected);
  const invested = investment ? investmentView(investment, now) : null;
  const canPlan = month >= current && Boolean(view);
  const planWord = uses.length ? 'Change plan' : 'Plan this income';
  const canRecord = Boolean(!loan && (investment || saved || data.lineIds.includes(lineId)));
  const recordHref = investment
    ? `/new?type=income&investment=${encodeURIComponent(investment.id)}${next ? `&amount=${Math.round(next.amount)}` : ''}`
    : `/new?type=income&basket=${encodeURIComponent(own?.bucketId ?? bucketId ?? '')}&item=${encodeURIComponent(lineId)}${next ? `&amount=${Math.round(next.amount)}` : ''}${own?.toAccountId ?? own?.accountId ? `&wallet=${encodeURIComponent((own?.toAccountId ?? own?.accountId)!)}` : ''}`;
  const sub = investment ? `From an investment${investment.plan ? `, ${lower(EVERY_WORDS[frequency])}` : ''}` : loan ? 'Borrowed money, came in once' : regular ? `Regular income, ${lower(EVERY_WORDS[frequency])}` : 'One-time income';
  const openForm = (f: Form) => {
    setMenu(false);
    setForm(f);
  };
  const close = () => {
    setForm(null);
    // "Plan it" on the list opens the form by its address.
    if (params.get('plan')) router.replace(incomeHref(lineId, month === current ? null : month), { scroll: false });
  };
  const amountWord = investment || regular ? `${amount(expected)} in ${word}${when ? `, ${when}` : ''}` : `${amount(Math.max(expected, received))}`;
  const nextStart = days[0] ? nextDay(days[0], frequency, now) : new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const stopKey = { id: lineId, bucketId, amount: own?.unitAmount ?? expected };
  const lastIn = receipts[0]?.date ?? null;
  const archiveAfter = lastIn && monthKeyOf(lastIn) < current ? monthKeyOf(lastIn) : current;

  return (
    <div className={`container ${styles.page}`}>
      <PageHead
        title={name}
        sub={sub}
        back={`/income${query}`}
        backLabel="Back to Income"
        tools={
          <div className={styles.tools}>
            {canPlan && (
              <span className={styles.wide}>
                <Button block={false} onClick={() => openForm('plan')}>
                  <ArrowDownLeft size={18} aria-hidden />
                  {planWord}
                </Button>
              </span>
            )}
            <div className={styles.anchor}>
              <IconButton icon={MoreHorizontal} label="Income menu" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)} />
              <AnchoredMenu open={menu} onClose={() => setMenu(false)} label="Income menu" align="end" className={styles.menu}>
                {canPlan && <MenuRow icon={ArrowDownLeft} title={planWord} note="What it pays for" onClick={() => openForm('plan')} />}
                {matches.length > 1 && (
                  <MenuRow
                    icon={Link2}
                    title="Check payments to link"
                    note={`${matches.length} look like ones planned here`}
                    onClick={() => {
                      setMenu(false);
                      setFinding(true);
                    }}
                  />
                )}
                {canRecord && <MenuRow icon={Plus} title="Record money in" note="It is in a wallet now" href={recordHref} />}
                {saved && bucket && <MenuRow icon={Pencil} title="Edit income" note="Amount, how often, day and wallet" onClick={() => openForm('edit')} />}
                {!saved && !loan && !investment && ownLine && <MenuRow icon={Pencil} title="Edit income" note="Amount, how often, day and wallet" onClick={() => openForm('editLine')} />}
                {saved && bucket && <MenuRow icon={ShoppingBasket} title="Open its basket" note={bucket.name} href={`/baskets/${encodeURIComponent(bucket.id)}?basket=1`} />}
                {!loan && !investment && regular && <MenuRow icon={CircleArrowOutUpRight} title="Turn into an investment" note="Add what you put in" onClick={() => openForm('invest')} />}
                {!loan && !investment && ((saved && bucket) || ownLine) && data.investments.some((i) => !i.closed) && (
                  <MenuRow icon={Combine} title="Join into an investment" note="When it is the returns of one you have" onClick={() => openForm('join')} />
                )}
                {loan && <MenuRow icon={HandCoins} title="Open the debt" note="What is left to pay back" href={`/debts/${encodeURIComponent(loan.id)}`} />}
                {view && <MenuRow icon={Download} title="Export as PDF" note={`${word}, to send or print`} onClick={() => openForm('share')} />}
                {!loan && !investment && ((saved && bucket) || ownLine) && (
                  <>
                    <hr className={styles.rule} />
                    {regular && <MenuRow icon={Trash2} title="Stop this income" note="What came in stays" onClick={() => openForm('stop')} />}
                    {/* Archive keeps it among archived income; Delete always works (James, 28 December 2026). */}
                    {receipts.length > 0 && <MenuRow icon={Archive} title="Archive this income" note="What came in stays, under Stopped" onClick={() => openForm('archive')} />}
                    <MenuRow icon={Trash2} title="Delete this income" note={receipts.length > 0 ? 'Gone from every list; the money stays' : 'Removed for good'} onClick={() => openForm('delete')} />
                  </>
                )}
              </AnchoredMenu>
            </div>
            {canRecord && (
              <PressLink href={recordHref} className={styles.add} aria-label="Record money in">
                <Plus size={20} aria-hidden />
              </PressLink>
            )}
          </div>
        }
      />
      <div className={page.layout}>
        <div className={page.left}>
          <BudgetCard
            card={card}
            // A loan came in once, so its months are not offered unless this one has nothing in it.
            picker={(!loan || !view) && <MonthPicker month={month} choices={plainChoices(monthChoices(now, data.txs), now)} onChoose={(m) => router.replace(incomeHref(lineId, m === current ? null : m), { scroll: false })} />}
          />
          <div className={page.details}>
            <h2 className={`${styles.h2} ${page.phoneOnly}`}>Details</h2>
            <dl className={page.facts}>
              {facts.map((f) => (
                <div key={f.label}>
                  <dt>{f.label}</dt>
                  <dd>{f.value}</dd>
                </div>
              ))}
            </dl>
            {loan && (
              <p className={page.debt}>
                <HandCoins size={20} aria-hidden />
                <span>Borrowed, so it is also a debt</span>
                <Link href={`/debts/${encodeURIComponent(loan.id)}`} className={styles.link} aria-label="Open the debt">
                  Open it
                </Link>
              </p>
            )}
            {investment && invested && (
              <section aria-labelledby="the-investment">
                <div className={styles.listHead}>
                  <h2 id="the-investment" className={styles.h2}>
                    The investment
                  </h2>
                  <Link href={`/investments/${encodeURIComponent(investment.id)}`} className={styles.link}>
                    Open
                  </Link>
                </div>
                <div className={styles.ringRow}>
                  <IncomeRing percent={invested.percent} said="recovered" />
                  <div>
                    <p className={styles.strong}>{invested.percent}% recovered</p>
                    <p className={styles.muted}>
                      {amount(invested.returned)} of {amount(invested.putIn)}
                    </p>
                  </div>
                </div>
                <p className={styles.muted}>
                  <Words text={paybackLines(invested).title} />
                </p>
              </section>
            )}
          </div>
          {!loan && receipts.length > 0 && (
            <section aria-labelledby="by-month" className={page.months}>
              <h2 id="by-month" className={styles.h2}>
                Month by month
              </h2>
              <IncomeBars bars={bars} />
            </section>
          )}
        </div>
        <div className={page.right}>
          <div className={page.plan}>
            {view ? (
              <Spending
                uses={uses}
                others={others}
                notPlanned={view.notPlanned}
                spentOffPlan={view.spentOffPlan}
                query={query}
                onPlan={canPlan ? () => openForm('plan') : null}
                hint={(u) => {
                  const match = matches.find((m) => m.itemId === u.itemId);
                  return match && <LinkLine match={match} busy={linking} onLink={(m) => void link([m])} />;
                }}
                emptyPlan={
                  <>
                    <p className={styles.strong}>Nothing is planned from it yet</p>
                    <p className={styles.muted}>Say what it pays for, and what you spend shows beside it.</p>
                    {canPlan && (
                      <PressButton className={styles.link} onClick={() => openForm('plan')}>
                        Plan this income
                      </PressButton>
                    )}
                  </>
                }
              />
            ) : (
              <p className={styles.muted}>Choose another month on the card to see what it paid for.</p>
            )}
          </div>
          <div className={page.history}>
            <MoneyIn receipts={receipts} now={now} once={Boolean(loan)} walletName={walletName} />
          </div>
        </div>
      </div>

      {form === 'plan' && view && <PlanIncomeDialog onClose={close} month={month} line={{ id: lineId, name, sub: `${name}, ${amountWord}`, repeats: regular }} onDone={done} />}
      {finding && (
        <LinkPaymentsDialog
          onClose={() => setFinding(false)}
          title="Payments to check"
          lead="Tick the ones that are right. Nothing is linked until you do."
          matches={matches}
          showItem
          walletName={walletName}
          onDone={done}
        />
      )}
      {form === 'edit' && saved && bucket && (
        <BasketItemDialog
          open
          onClose={close}
          basket={{ id: bucket.id, name: bucket.name, flow: 'income', fixed: bucket.kind !== 'Variable', cadence: bucket as CadenceBasket }}
          item={draftOfItem(saved)}
          saved={saved}
          categories={data.categories.filter((c) => c.type === 'Income')}
          wallets={wallets}
          onDone={(m) => done(m)}
        />
      )}
      {form === 'editLine' && <EditIncomeLineDialog id={lineId} wallets={wallets} onClose={close} onDone={done} />}
      {form === 'join' && (
        <JoinInvestmentDialog
          onClose={close}
          now={now}
          income={{ id: lineId, bucketId, name }}
          receipts={receipts}
          investments={data.investments}
          plan={plannedUses(budget, lineId).map((u) => u.item)}
          onDone={done}
          onJoined={(id) => router.replace(`/investments/${encodeURIComponent(id)}`)}
        />
      )}
      {form === 'invest' && (
        <InvestDialog
          onClose={close}
          now={now}
          income={{ id: lineId, bucketId, name, amount: own?.dueDates.length || days.length ? expected / Math.max(1, days.length) : expected, every: frequency === 'Weekly' ? 'week' : frequency === 'Daily' ? 'day' : frequency === 'Yearly' ? 'year' : 'month', walletId: own?.toAccountId ?? own?.accountId ?? null, next: nextStart, sub: `${name}, ${amountWord}` }}
          receipts={receipts}
          plan={plannedUses(budget, lineId).map((u) => u.item)}
          wallets={wallets}
          onDone={done}
          onSaved={(id) => router.replace(incomeHref(`investment:${id}`))}
        />
      )}
      {form === 'share' && view && (
        <ShareDialog
          open
          onClose={close}
          owner={preview ? 'Ama' : firstName(user?.displayName ?? '')}
          now={now}
          what={{ kind: 'income', income: { name, sub, month, expected, received, planned, spent: view.spent, uses, others, receipts: view.receipts }, walletName }}
        />
      )}
      <ConfirmDialog
        open={form === 'stop'}
        onClose={close}
        title={`Stop ${name}?`}
        icon={Trash2}
        lead={`It is expected until the end of ${monthWord(current)}, then no more. Everything that came in stays, and what it was paying for waits for another income.`}
        cancelLabel="Keep it"
        confirmLabel="Stop this income"
        busy={busy}
        onConfirm={async () => {
          const { ok, value } = await run((uid) => stopIncome(uid, stopKey, current));
          done(ok ? `${name} stops after ${monthWord(current)}` : 'That did not work. Try again.', value ?? undefined);
          close();
        }}
      />
      <ConfirmDialog
        open={form === 'archive'}
        onClose={close}
        title={`Archive ${name}?`}
        icon={Archive}
        lead={`Money came in from it${lastIn ? `, last on ${shortDay(lastIn)}` : ''}, so it is archived, not deleted: everything that came in stays, it leaves the months after ${monthWord(archiveAfter)}, and it shows under Stopped.`}
        cancelLabel="Keep it"
        confirmLabel="Archive it"
        busy={busy}
        onConfirm={async () => {
          const { ok, value } = await run((uid) => archiveItem(uid, bucketId, lineId, archiveAfter));
          close();
          if (!ok) return done('That did not work. Try again.');
          done(`${name} archived`, value ?? undefined);
          router.push('/income');
        }}
      />
      <ConfirmDialog
        open={form === 'delete'}
        onClose={close}
        title={`Delete ${name}?`}
        icon={Trash2}
        lead={
          receipts.length > 0
            ? `Money came in from it, so it is kept only behind the scenes: it no longer shows anywhere, not even under Stopped, and no month counts it. What came in stays in your wallets, as income not planned. To keep it in view, archive it instead.`
            : 'Nothing was recorded against it, so it is removed for good, from every month.'
        }
        cancelLabel="Keep it"
        confirmLabel="Delete it"
        busy={busy}
        onConfirm={async () => {
          const { ok, value } = await run((uid) => deleteItem(uid, bucketId, lineId));
          close();
          if (!ok) return done('It could not be deleted. Try again.');
          done(`${name} deleted`, value === 'hidden' ? (u) => showItem(u, bucketId, lineId) : undefined);
          router.push('/income');
        }}
      />
      {toast}
    </div>
  );
}

const RETURN_EVERY = { day: 'Daily', weekday: 'Weekdays', week: 'Weekly', month: 'Monthly', year: 'Yearly' } as const;
const EVERY_WORDS: Record<string, string> = { Once: 'One time', Daily: 'Every day', Weekdays: 'Every weekday, Monday to Friday', Weekly: 'Every week', Monthly: 'Every month', Quarterly: 'Every 3 months', Yearly: 'Every year' };
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** The first day after today it is due again. */
function nextDay(from: Date, frequency: string, now: Date): Date {
  let d = from;
  for (let n = 1; d <= now && n < 400; n++)
    d =
      frequency === 'Daily'
        ? new Date(from.getFullYear(), from.getMonth(), from.getDate() + n)
        : frequency === 'Weekly'
          ? new Date(from.getFullYear(), from.getMonth(), from.getDate() + 7 * n)
          : (() => {
              const m = addMonths(monthKeyOf(from), n * (frequency === 'Yearly' ? 12 : frequency === 'Quarterly' ? 3 : 1))
                .split('-')
                .map(Number);
              return new Date(m[0], m[1] - 1, Math.min(from.getDate(), new Date(m[0], m[1], 0).getDate()));
            })();
  return d;
}
