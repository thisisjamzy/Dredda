'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowDownLeft, CircleArrowOutUpRight, Download, HandCoins, Info, MoreHorizontal, Pencil, Plus, ShoppingBasket, Trash2 } from 'lucide-react';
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
  possiblePayments,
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
  type PlannedSpend,
} from '@/src/entities/Money';
import { firstName } from '@/src/entities/Session';
import { BasketItemDialog } from '@/src/features/BasketItem';
import { InvestDialog, PlanIncomeDialog, type Forecast } from '@/src/features/IncomePlan';
import { LinkHint, LinkPaymentsDialog, useLinkPayments } from '@/src/features/LinkPayments';
import { ShareDialog } from '@/src/features/ShareEntries';
import { BudgetCard, MonthPicker } from '@/src/widgets/BudgetMonth';
import { IncomeBars, IncomeRing, MoneyIn, Spending } from '@/src/widgets/IncomeOverview';
import { MenuRow, PageHead } from '@/src/widgets/PageHeader';
import { usePreview } from '@/src/shared/lib/usePreview';
import { AnchoredMenu, Button, ConfirmDialog, IconButton, PressButton, PressLink } from '@/src/shared/ui';
import { ForecastPage } from './ForecastPage';
import { plainChoices } from './months';
import styles from './Income.module.css';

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

type Form = 'plan' | 'edit' | 'invest' | 'share' | 'stop' | null;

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
  const [finding, setFinding] = useState<PlannedSpend | 'all' | null>(null);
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
  const known = Boolean(view || loan || investment || saved || data.lineIds.includes(lineId));
  if (!known)
    return (
      <div className={`container ${styles.page}`}>
        <PageHead title="Income not found" sub="It may have been deleted." back="/income" backLabel="Back to Income" />
      </div>
    );

  const days = own?.dueDates.length ? own.dueDates : (data.dates.get(lineId) ?? (own?.due ? [own.due] : []));
  const frequency = investment?.plan ? RETURN_EVERY[investment.plan.every] : (own?.frequency ?? 'Monthly');
  const regular = !loan && frequency !== 'Once';
  const on = frequency === 'Daily' || frequency === 'Weekdays' ? null : investment?.plan ? onDays(investment.plan) : days[0] && (frequency === 'Weekly' || frequency === 'Monthly') ? onDays({ every: frequency === 'Weekly' ? 'week' : 'month', first: days[0] }) : null;
  const when = on ? on.charAt(0).toLowerCase() + on.slice(1) : null;
  const expected = view?.expected ?? 0;
  const received = view?.received ?? 0;
  const next = nextIncome(days, expected, received, now);
  const left = Math.max(0, expected - received);
  const percent = expected > 0.5 ? (received >= expected - 0.5 ? 100 : Math.min(99, Math.round((received / expected) * 100))) : received > 0.5 ? 100 : 0;
  const planned = view?.planned ?? 0;
  const first = loan?.firstPlanned ?? null;

  const card: Card = !view
    ? { tone: 'graphite', label: `Not in ${word}`, figure: 0, rows: [], line: loan ? `It came in on ${shortDay(loan.startDate)}` : 'Nothing is expected from it this month.', share: null }
    : loan
      ? {
          tone: 'brand',
          label: view.left < -0.5 ? 'Spent more than came in' : 'Left to spend',
          figure: Math.abs(view.left),
          under: `Of ${amount(received)} that came in`,
          rows: [
            { label: 'First planned', value: first ?? planned },
            { label: 'Spent so far', value: view.spent },
          ],
          line: null,
          share: null,
        }
      : {
          tone: 'brand',
          label: `In so far, ${word}`,
          figure: received,
          under: `Of ${amount(expected)} expected`,
          rows: [{ label: month < current && left > 0.5 ? 'Did not come in' : 'Still to come', value: left }, ...(next ? [{ label: `Next, ${shortDay(next.date)}`, value: next.amount }] : [])],
          line: null,
          share: null,
        };

  const lastIn = view?.receipts.map((r) => r.date).sort((a, b) => b.getTime() - a.getTime())[0];
  const ringTitle = loan ? `${first ? Math.min(100, Math.round((received / first) * 100)) : 100}% of the plan` : percent === 100 ? 'Completed' : `${percent}% in`;
  const ringNote = loan
    ? first && Math.abs(first - received) > 0.5
      ? `${amount(Math.abs(first - received))} ${received < first ? 'less' : 'more'} than planned`
      : 'As planned'
    : percent === 100
      ? lastIn
        ? `It came in on ${shortDay(lastIn)}`
        : 'All of it is in'
      : next
        ? `${days.filter((d) => d >= next.date).length > 1 ? `${days.filter((d) => d >= next.date).length} more to come` : `Expected ${shortDay(next.date)}`}`
        : left > 0.5
          ? `${amount(left)} still to come in`
          : '';

  const facts = loan
    ? [
        { label: 'Came in', value: `${shortDay(loan.startDate)} ${loan.startDate.getFullYear()}` },
        { label: 'Went into', value: walletName(loan.walletId) || 'No wallet' },
        ...(loan.lender ? [{ label: 'From', value: loan.lender }] : []),
      ]
    : incomeFacts({ receipts, frequency, when });
  const uses = view ? plannedSpends({ uses: view.uses, payments: view.payments, budget }) : [];
  const others = (view?.payments ?? []).filter((p) => !p.asPlanned);
  const bars = incomeBars(receipts, month, expected);
  const debtNow = loan ? debtView(loan, now) : null;
  const invested = investment ? investmentView(investment, now) : null;
  const canPlan = month >= current && Boolean(view);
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
                  Plan this income
                </Button>
              </span>
            )}
            <div className={styles.anchor}>
              <IconButton icon={MoreHorizontal} label="Income menu" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)} />
              <AnchoredMenu open={menu} onClose={() => setMenu(false)} label="Income menu" align="end" className={styles.menu}>
                {canPlan && <MenuRow icon={ArrowDownLeft} title="Plan this income" note="What it pays for" onClick={() => openForm('plan')} />}
                {canRecord && <MenuRow icon={Plus} title="Record money in" note="It is in a wallet now" href={recordHref} />}
                {saved && bucket && <MenuRow icon={Pencil} title="Edit income" note="Amount, day and wallet" onClick={() => openForm('edit')} />}
                {saved && bucket && <MenuRow icon={ShoppingBasket} title="Open its basket" note={bucket.name} href={`/baskets/${encodeURIComponent(bucket.id)}?basket=1`} />}
                {!loan && !investment && regular && <MenuRow icon={CircleArrowOutUpRight} title="Turn into an investment" note="Add what you put in" onClick={() => openForm('invest')} />}
                {loan && <MenuRow icon={HandCoins} title="Open the debt" note="What is left to pay back" href={`/debts/${encodeURIComponent(loan.id)}`} />}
                {view && <MenuRow icon={Download} title="Export as PDF" note={`${word}, to send or print`} onClick={() => openForm('share')} />}
                {!loan && !investment && regular && (
                  <>
                    <hr className={styles.rule} />
                    <MenuRow icon={Trash2} title="Stop this income" note="What came in stays" onClick={() => openForm('stop')} />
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
      <div className={styles.columns}>
        <div className={styles.side}>
          <BudgetCard
            card={card}
            picker={<MonthPicker month={month} choices={plainChoices(monthChoices(now, data.txs), now)} onChoose={(m) => router.replace(incomeHref(lineId, m === current ? null : m), { scroll: false })} />}
          />
          <div className={styles.sideRest}>
            {view && (
              <div className={styles.ringRow}>
                <IncomeRing big percent={loan && first ? Math.min(100, Math.round((received / first) * 100)) : percent} />
                <div>
                  <p className={styles.strong}>{ringTitle}</p>
                  <p className={styles.muted}>{ringNote}</p>
                </div>
              </div>
            )}
            {loan && debtNow?.open && (
              <div className={styles.note}>
                <Info size={18} aria-hidden />
                <div>
                  <p>
                    This is borrowed money. {amount(loan.balance)} is to pay back{debtNow.due[0] ? `, next on ${shortDay(debtNow.due[0].date)}` : ''}.
                  </p>
                  <Link href={`/debts/${encodeURIComponent(loan.id)}`} className={styles.link}>
                    Open the debt
                  </Link>
                </div>
              </div>
            )}
            <dl className={styles.facts}>
              {facts.map((f) => (
                <div key={f.label}>
                  <dt>{f.label}</dt>
                  <dd>{f.value}</dd>
                </div>
              ))}
            </dl>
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
        </div>
        <div className={styles.main}>
              {!loan && receipts.length > 0 && (
                <section aria-labelledby="by-month">
                  <div className={styles.listHead}>
                    <h2 id="by-month" className={styles.h2}>
                      Month by month
                    </h2>
                  </div>
                  <IncomeBars bars={bars} />
                </section>
              )}
              <MoneyIn receipts={receipts} now={now} walletName={walletName} />
              {view && (
                <Spending
                  uses={uses}
                  others={others}
                  planned={planned}
                  spentOnPlan={view.spent - view.spentOffPlan}
                  spentOffPlan={view.spentOffPlan}
                  query={query}
                  onChangePlan={canPlan ? () => openForm('plan') : null}
                  notice={
                    matches.length > 1 && (
                      <div className={styles.note}>
                        <Info size={18} aria-hidden />
                        <div>
                          <p>{matches.length} payments you recorded look like ones planned here, and do not count for it yet.</p>
                          <PressButton className={styles.link} onClick={() => setFinding('all')}>
                            Check them
                          </PressButton>
                        </div>
                      </div>
                    )
                  }
                  hint={(u) => {
                    const match = matches.find((m) => m.itemId === u.itemId) ?? null;
                    if (!match && (u.spent > 0 || month > current)) return null;
                    return <LinkHint match={match} busy={linking} onLink={(m) => void link([m])} onFind={() => setFinding(u)} />;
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
              )}
              {!view && <p className={styles.muted}>Choose another month on the card to see what it paid for.</p>}
        </div>
      </div>

      {form === 'plan' && view && <PlanIncomeDialog onClose={close} month={month} line={{ id: lineId, name, sub: `${name}, ${amountWord}`, repeats: regular }} onDone={done} />}
      {finding && (
        <LinkPaymentsDialog
          onClose={() => setFinding(null)}
          title={finding === 'all' ? 'Payments to check' : 'Link a payment'}
          lead={finding === 'all' ? 'Tick the ones that are right. Nothing is linked until you do.' : `Which payment was for ${finding.name}? ${amount(finding.planned)} is planned.`}
          matches={finding === 'all' ? matches : possiblePayments(budget, entries.transactions, finding.itemId)}
          showItem={finding === 'all'}
          walletName={walletName}
          onDone={done}
        />
      )}
      {form === 'edit' && saved && bucket && (
        <BasketItemDialog
          open
          onClose={close}
          basket={{ id: bucket.id, name: bucket.name, flow: 'income', fixed: bucket.kind !== 'Variable' }}
          item={draftOfItem(saved)}
          saved={saved}
          categories={data.categories.filter((c) => c.type === 'Income')}
          wallets={wallets}
          onDone={(m) => done(m)}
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
