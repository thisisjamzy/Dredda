'use client';

import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowDownLeft, CalendarDays, Clock, MoreHorizontal, ShoppingBasket, Trash2, Vault } from 'lucide-react';
import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { amount, archiveForecast, CONFIDENCE_WORD, plannedUses, shareOf, shortDay, useDone, useIncome, useWalletWriter, monthWord, type Confidence } from '@/src/entities/Money';
import { ArrivedDialog, NotComingDialog, PlanIncomeDialog, type Forecast } from '@/src/features/IncomePlan';
import { BudgetCard } from '@/src/widgets/BudgetMonth';
import { MenuRow, PageHead } from '@/src/widgets/PageHeader';
import { AnchoredMenu, Button, ConfirmDialog, IconButton, PressButton } from '@/src/shared/ui';
import styles from './Income.module.css';

/** Money that might come in, before it does (design page Income): its plan, and whether it arrived. */
export function ForecastPage({ forecast: f, confidence }: { forecast: Forecast; confidence: Confidence }) {
  const router = useRouter();
  const params = useSearchParams();
  const month = monthKeyOf(f.date);
  const data = useIncome(month);
  const uses = useMemo(() => plannedUses(data.budget, f.id), [data.budget, f.id]);
  const items = useMemo(() => uses.map((u) => u.item), [uses]);
  const planned = uses.reduce((s, u) => s + u.amount, 0);
  const [menu, setMenu] = useState(false);
  const [form, setForm] = useState<'plan' | 'arrived' | 'not' | 'remove' | null>(params.get('plan') === '1' ? 'plan' : null);
  const { done, toast } = useDone();
  const { run, busy } = useWalletWriter();
  const open = (next: typeof form) => {
    setMenu(false);
    setForm(next);
  };
  const close = () => setForm(null);
  const last = f.repayments[f.repayments.length - 1];
  const facts = [
    { label: 'Goes into', value: data.walletName(f.walletId) || 'Not chosen yet' },
    { label: 'How sure', value: CONFIDENCE_WORD[confidence] },
    ...(f.repayments[0] ? [{ label: 'Pay back', value: `${amount(f.repayments[0].amount)} a month, from ${monthWord(monthKeyOf(f.repayments[0].date)).slice(0, 3)}` }] : f.debtId ? [{ label: 'Pay back', value: 'Not planned yet' }] : []),
    ...(last ? [{ label: 'All paid back by', value: `${shortDay(last.date)} ${last.date.getFullYear()}` }] : []),
  ];
  // "Holiday trip, 150 000 of its 185 000"
  const covers = [...new Set(items.map((i) => i.bucketId))].map((id) => {
    const inBasket = data.budget.items.filter((i) => i.bucketId === id && !i.archived);
    return `${inBasket[0].bucketName}, ${amount(uses.filter((u) => u.item.bucketId === id).reduce((s, u) => s + u.amount, 0))} of its ${amount(inBasket.reduce((s, i) => s + i.planned, 0))}`;
  });

  return (
    <div className={`container ${styles.page}`}>
      <PageHead
        title={f.name}
        sub="Forecast, not here yet"
        back={`/income?month=${month}`}
        backLabel="Back to Income"
        tools={
          <div className={styles.anchor}>
            <IconButton icon={MoreHorizontal} label="Forecast menu" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)} />
            <AnchoredMenu open={menu} onClose={() => setMenu(false)} label="Forecast menu" align="end" className={styles.menu}>
              <MenuRow icon={ArrowDownLeft} title="Change its plan" note="What it would pay for" onClick={() => open('plan')} />
              <MenuRow icon={CalendarDays} title="Change the day" note="It comes later" onClick={() => open('not')} />
              <hr className={styles.rule} />
              <MenuRow icon={Trash2} title="Remove this forecast" note="As if it was never added" onClick={() => open('remove')} />
            </AnchoredMenu>
          </div>
        }
      />
      <div className={styles.columns}>
        <div className={styles.side}>
          <BudgetCard
            card={{
              tone: 'dark',
              label: 'If it arrives',
              figure: f.amount,
              under: `Expected ${shortDay(f.date)}`,
              rows: [
                { label: 'Given a plan', value: planned },
                { label: 'Counted so far', value: 0 },
              ],
              line: null,
              share: null,
            }}
            picker={null}
          />
          <div className={styles.sideRest}>
            <section className={styles.ask} aria-labelledby="has-it-arrived">
              <h2 id="has-it-arrived" className={styles.h2}>
                Has it arrived?
              </h2>
              <Button onClick={() => open('arrived')}>It arrived</Button>
              <Button variant="outline" onClick={() => open('not')}>
                It is not coming
              </Button>
            </section>
            <dl className={styles.facts}>
              {facts.map((x) => (
                <div key={x.label}>
                  <dt>{x.label}</dt>
                  <dd>{x.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <section className={styles.main} aria-labelledby="would-pay">
          <div>
            <div className={styles.listHead}>
              <h2 id="would-pay" className={styles.h2}>
                What it would pay for
              </h2>
              <PressButton className={styles.link} onClick={() => open('plan')}>
                {uses.length ? 'Change plan' : 'Plan it'}
              </PressButton>
            </div>
            {data.loading ? (
              <div className={styles.loading} aria-label="Loading its plan" />
            ) : uses.length === 0 ? (
              <p className={styles.muted}>Nothing yet. Say what it would pay for, and it waits here until the money comes.</p>
            ) : (
              <>
                <p className={styles.muted}>{covers.join('. ')}</p>
                <ul>
                  {uses.map(({ item }) => (
                    <li key={item.itemId} className={styles.waiting}>
                      <span className={styles.icon} aria-hidden>
                        {item.type === 'Savings' ? <Vault size={18} /> : <ShoppingBasket size={18} />}
                      </span>
                      <span className={styles.waitingText}>
                        <span className={styles.strong}>{item.name}</span>
                        <span className={styles.muted}>{f.debtId ? 'Waits for this loan' : 'Waits for this money'}</span>
                      </span>
                      <span className={styles.strong}>{amount(shareOf(item, f.id))}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          <div className={styles.note}>
            <Clock size={18} aria-hidden />
            <p>Nothing here is counted yet. These items stay marked as waiting, so you do not spend money you do not have.</p>
          </div>
        </section>
      </div>
      {form === 'plan' && <PlanIncomeDialog onClose={close} month={month} line={{ id: f.id, name: f.name, sub: `${f.name}, ${amount(f.amount)} if it comes on ${shortDay(f.date)}`, repeats: false, total: f.amount }} onDone={done} />}
      {form === 'arrived' && <ArrivedDialog onClose={close} now={data.now} forecast={f} uses={items} wallets={data.wallets} onDone={done} />}
      {form === 'not' && <NotComingDialog onClose={close} now={data.now} forecast={f} uses={items} onDone={done} />}
      <ConfirmDialog
        open={form === 'remove'}
        onClose={close}
        title={`Remove ${f.name}?`}
        icon={Trash2}
        lead="What it would have paid for stays in your baskets, waiting for another income. No money moves."
        cancelLabel="Keep it"
        confirmLabel="Remove"
        busy={busy}
        onConfirm={async () => {
          const { ok } = await run((uid, ctx) => archiveForecast(uid, f, items, ctx));
          if (!ok) return done('That did not work. Try again.');
          router.push(`/income?month=${month}`);
        }}
      />
      {toast}
    </div>
  );
}
