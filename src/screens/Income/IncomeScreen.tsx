'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowDownLeft, CircleDot, Clock, Info, PieChart, Pencil, Plus, Repeat, Wallet, type LucideIcon } from 'lucide-react';
import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { filterCount } from '@/src/core/shared/listQuery/engine';
import { useListQuery, useQueried } from '@/src/core/shared/listQuery/useListQuery';
import { amount, EMPTY_TAB, hubNotes, incomeFields, incomeHref, INCOME_DEFAULTS, INCOME_LIST_ID, incomePlan, inTab, monthChoices, monthWord, SOURCE_TABS, stoppedIncome, useDone, useIncome, Words, type BudgetFigure, type SourceTab } from '@/src/entities/Money';
import { CreateBasketDialog } from '@/src/features/CreateBasket';
import { ForecastDialog } from '@/src/features/IncomePlan';
import { AddFilter, FilterChips, type FieldLook } from '@/src/features/SortAndFilter';
import { BudgetCard, Figures, MonthPicker } from '@/src/widgets/BudgetMonth';
import { SourceList } from '@/src/widgets/IncomeOverview';
import { MenuRow, PageHead } from '@/src/widgets/PageHeader';
import { AnchoredMenu, IconButton, ListTabs, PressButton } from '@/src/shared/ui';
import { plainChoices } from './months';
import styles from './Income.module.css';

const ICONS: Record<string, LucideIcon> = { state: CircleDot, plan: PieChart, wallet: Wallet, name: Pencil };

/** Income (design page Income): every source of the month's money, what each is planned for, and what is left to plan. */
export function IncomeScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const data = useIncome(params.get('month'));
  const { now, month, hub, walletName } = data;
  const current = monthKeyOf(now);
  const inUrl = month === current ? null : month;
  const plan = useMemo(() => incomePlan(data.budget, data.totals, data.dates, walletName), [data.budget, data.totals, data.dates, walletName]);
  const notes = hubNotes(hub, month, plan.expected);
  const [tab, setTab] = useState<SourceTab>('active');
  // Stopped and archived income, kept out of every tab but Stopped.
  const all = useMemo(() => [...hub.rows, ...stoppedIncome(data.buckets, data.items, month, new Set(hub.rows.map((r) => r.id)))], [hub.rows, data.buckets, data.items, month]);
  const fields = useMemo(() => incomeFields(all, walletName), [all, walletName]);
  const list = useListQuery({ listId: INCOME_LIST_ID, fields, defaults: INCOME_DEFAULTS });
  const base = useMemo(() => all.filter((r) => inTab(r, tab)), [all, tab]);
  const shown = useQueried(base, fields, list.query);
  const filtered = filterCount(list.query) > 0;
  const look: FieldLook = { icons: ICONS, now, money: amount };
  const [menu, setMenu] = useState(false);
  const [form, setForm] = useState<'forecast' | 'regular' | null>(null);
  const { done, toast } = useDone();
  const open = (f: 'forecast' | 'regular') => {
    setMenu(false);
    setForm(f);
  };
  const over = plan.notPlanned < -0.5;
  const canPlan = month >= current;
  const figures: BudgetFigure[] = [
    { key: 'given', icon: 'every', label: 'Given a plan', value: plan.given, sub: 'Savings and baskets', href: '/baskets' },
    over
      ? { key: 'over', icon: 'over', label: 'Over by', value: -plan.notPlanned, sub: 'More than you expect', href: null }
      : { key: 'free', icon: 'notPlanned', label: 'Not planned yet', value: plan.notPlanned, sub: plan.notPlanned > 0.5 && canPlan ? 'Plan it' : 'Nothing left to plan', href: plan.notPlanned > 0.5 && canPlan ? `/budget?month=${month}&plan=1` : null },
  ];

  return (
    <div className={`container ${styles.page}`}>
      <PageHead
        main
        title="Income"
        sub={data.loading ? undefined : hub.sub}
        back="/home"
        backLabel="Back to Home"
        tools={
          <div className={styles.tools}>
            <AddFilter list={list} look={look} as="icon" />
            <div className={styles.anchor}>
              <IconButton icon={Plus} label="Add income" tone="accent" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)} />
              <AnchoredMenu open={menu} onClose={() => setMenu(false)} label="Add income" align="end" className={styles.menu}>
                <MenuRow icon={ArrowDownLeft} title="Money that came in" note="It is in a wallet now" href="/new?type=income" />
                <MenuRow icon={Repeat} title="Regular income" note="Salary, sales, rent" onClick={() => open('regular')} />
                <MenuRow icon={Clock} title="Money that might come in" note="A loan, a gift, a job" onClick={() => open('forecast')} />
              </AnchoredMenu>
            </div>
          </div>
        }
      />
      {data.failed ? (
        <p>Your income could not be loaded. Check your connection, then open this page again.</p>
      ) : data.loading ? (
        <div className={styles.loading} aria-label="Loading your income" />
      ) : (
        <div className={styles.columns}>
          <div className={styles.side}>
            <BudgetCard
              card={{
                tone: 'brand',
                label: month < current ? 'Money you expected' : 'Money you expect',
                figure: plan.expected,
                rows: [
                  { label: 'Already in', value: plan.received },
                  { label: month < current ? 'Did not come in' : 'Still to come', value: plan.toCome },
                ],
                line: null,
                share: null,
              }}
              picker={<MonthPicker month={month} choices={plainChoices(monthChoices(now, data.txs), now)} onChoose={(m) => router.replace(m === current ? '/income' : `/income?month=${m}`, { scroll: false })} />}
            />
            <div className={styles.sideRest}>
              <Figures figures={figures} />
              {notes.map((n) => {
                const Icon = n.key === 'forecast' ? Clock : Info;
                return (
                  <div key={n.key} className={styles.note}>
                    <Icon size={18} aria-hidden />
                    <div>
                      <p>
                        <Words text={n.text} />
                      </p>
                      {n.href && (
                        <Link href={incomeHref(n.href, inUrl)} className={styles.link}>
                          {n.action}
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <section className={styles.main} aria-labelledby="sources">
            <div>
              <div className={styles.listHead}>
                <h2 id="sources" className={styles.h2}>
                  Sources
                </h2>
                <ListTabs label="Where it stands" value={tab} options={SOURCE_TABS} onChange={setTab} />
              </div>
              {filtered && (
                <div className={styles.chips}>
                  <FilterChips list={list} look={look} />
                  <PressButton className={styles.link} onClick={list.clearFilters}>
                    Clear
                  </PressButton>
                </div>
              )}
              <SourceList rows={shown} month={inUrl} canPlan={canPlan} empty={<p className={styles.empty}>{filtered ? 'No income matches these filters.' : EMPTY_TAB[tab]}</p>} />
            </div>
          </section>
        </div>
      )}
      {form === 'forecast' && <ForecastDialog onClose={() => setForm(null)} now={now} onDone={done} onSaved={(id) => router.push(incomeHref(id))} />}
      {form === 'regular' && (
        <CreateBasketDialog
          open
          startKind="income"
          onClose={() => setForm(null)}
          now={now}
          wallets={data.wallets.map((w) => ({ id: w.id, name: w.name, savings: w.type === 'Savings Account' }))}
          categories={data.categories}
          savingsCategoryId={null}
          names={data.buckets.filter((b) => !b.archived).map((b) => b.name)}
          onCreated={(_, name) => done(`${name} added. It shows from ${monthWord(month >= current ? month : current)} on`)}
        />
      )}
      {toast}
    </div>
  );
}
