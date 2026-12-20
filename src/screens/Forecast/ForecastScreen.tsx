'use client';

import { useCallback, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRightLeft, CalendarDays, Check, CircleAlert, Ellipsis, ShieldCheck, ShoppingBasket, TrendingUp } from 'lucide-react';
import {
  Amount,
  amount,
  cushionLine,
  forecastView,
  keepMoves,
  movedWords,
  moveTo,
  NO_MOVES,
  paceChoices,
  shakyIncome,
  useDone,
  useForecast,
  useWalletWriter,
  whatIfView,
  withMove,
  Words,
  useHiddenAmounts,
  type ForecastRow,
  type MoneyIn,
  type Moves,
} from '@/src/entities/Money';
import { CushionDialog, MovePanel, type Moving } from '@/src/features/Forecast';
import { BudgetCard } from '@/src/widgets/BudgetMonth';
import { EndChart, MonthBoard, MonthGrid } from '@/src/widgets/ForecastMonths';
import { MenuRow, PageHead } from '@/src/widgets/PageHeader';
import { useIsPhone } from '@/src/shared/lib/useIsPhone';
import { snap } from '@/src/shared/motion/tokens';
import { AnchoredMenu, Button, ButtonLink, ChoiceChips, IconButton, Segmented } from '@/src/shared/ui';
import styles from './Forecast.module.css';

type Look = 'calendar' | 'board';

/** The paces in words, for when amounts are hidden. */
const PACE_WORDS = ['Your pace', 'A third more', 'Half more', 'Twice as much'];

/** Forecast (design page Forecast): the next six months from the baskets, the debts and the usual spending. */
export function ForecastScreen() {
  const { input, loading, failed, walletName } = useForecast();
  const phone = useIsPhone();
  const [hidden] = useHiddenAmounts();
  const [moves, setMoves] = useState<Moves>(NO_MOVES);
  const [moving, setMoving] = useState<Moving | null>(null);
  const [look, setLook] = useState<Look>('calendar');
  const [month, setMonth] = useState<string | null>(null);
  const [pace, setPace] = useState<number | null>(null);
  const [moneyIn, setMoneyIn] = useState<MoneyIn>('planned');
  const [menu, setMenu] = useState(false);
  const [cushion, setCushion] = useState(false);
  const { run, busy, error } = useWalletWriter();
  const { done, toast } = useDone();
  const closePanel = useCallback(() => setMoving(null), []);
  const closeMenu = useCallback(() => setMenu(false), []);

  const ready = !loading && !failed;
  const before = useMemo(() => (ready ? forecastView(input) : null), [ready, input]);
  const view = useMemo(() => (ready ? (moves.size ? forecastView(input, moves) : before) : null), [ready, input, moves, before]);
  const chosen = pace ?? input.pace;
  const whatIf = useMemo(() => (ready ? whatIfView(input, moves, { pace: chosen, moneyIn }) : null), [ready, input, moves, chosen, moneyIn]);

  const head = (
    <PageHead
      main
      title="Forecast"
      sub="The next 6 months, from your baskets and how you spend"
      back="/home"
      backLabel="Back to Home"
      tools={
        ready ? (
          <div className={styles.menuAnchor}>
            <IconButton icon={Ellipsis} label="More" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((o) => !o)} />
            <AnchoredMenu open={menu} onClose={closeMenu} label="More" align="end" className={styles.menu}>
              <MenuRow
                icon={ShieldCheck}
                title="Change your cushion"
                note="The least you want left"
                onClick={() => {
                  setMenu(false);
                  setCushion(true);
                }}
              />
              <MenuRow icon={ShoppingBasket} title="Open your baskets" note="What the forecast is made from" href="/baskets" />
              <MenuRow icon={CalendarDays} title="Open the payments calendar" note="What is due this month" href="/payments" />
            </AnchoredMenu>
          </div>
        ) : undefined
      }
    />
  );

  if (failed)
    return (
      <div className={`container ${styles.page}`}>
        {head}
        <p>Your forecast could not be worked out. Check your connection, then open this page again.</p>
      </div>
    );
  if (!view || !before || !whatIf)
    return (
      <div className={`container ${styles.page}`}>
        {head}
        <div className={styles.loading} aria-label="Working out your forecast" />
      </div>
    );
  if (!input.months.some((m) => m.rows.length))
    return (
      <div className={`container ${styles.page}`}>
        {head}
        <section className={styles.empty} aria-labelledby="no-plan">
          <span className={styles.emptyIcon} aria-hidden>
            <TrendingUp size={28} />
          </span>
          <h2 id="no-plan" className={styles.h2}>
            Nothing to look ahead with yet
          </h2>
          <p className={styles.muted}>Forecast adds up the money you expect and the payments you plan. Put them in baskets, and the next 6 months show up here.</p>
          <ButtonLink href="/baskets" block={false}>
            Open your baskets
          </ButtonLink>
        </section>
      </div>
    );

  const moved = movedWords(input, moves);
  const { totals } = view;
  const each = (n: number) => `${hidden ? '••••••' : amount(n)} a month`;
  const months = view.months.slice(1);
  const sameMonthly = months.every((m) => m.monthly === months[0].monthly);
  const more = totals.left - before.totals.left;
  const figures = [
    { label: 'Money in', value: totals.income, sub: view.span },
    { label: 'Every month', value: totals.monthly, sub: sameMonthly ? each(months[0].monthly) : `About ${each(totals.monthly / months.length)}` },
    { label: 'Savings', value: totals.savings, sub: totals.savingsFor },
    { label: 'Unplanned', value: totals.unplanned, sub: each(input.pace) },
    { label: 'One-off payments', value: totals.oneOffs, sub: `${totals.oneOffCount} ${totals.oneOffCount === 1 ? 'payment' : 'payments'}${moved.length ? `, ${moved.length} moved` : ''}`, red: true },
    { label: `Left in ${view.lastWord}`, value: totals.left, sub: Math.abs(more) > 0.5 && !hidden ? `${amount(Math.abs(more))} ${more > 0 ? 'more' : 'less'} than now` : 'End of the 6 months' },
  ];

  const tryIt = (next: Moves) => {
    setMoves(next);
    setMoving(null);
  };
  const drop = (rows: ForecastRow[], place: string) => {
    if (place === 'later') return tryIt(withMove(input, moves, moveTo(rows, input.months[input.months.length - 1].month)));
    if (place.length === 7) return rows[0].month === place ? undefined : tryIt(withMove(input, moves, moveTo(rows, place)));
    const [y, m, d] = place.split('-').map(Number);
    tryIt(withMove(input, moves, rows.map((r) => [r.key, new Date(y, m - 1, d)])));
  };
  const keep = async () => {
    const payments = new Map(input.months.flatMap((m) => m.rows).map((r) => [r.key, r.payment]));
    const list = [...moves].flatMap(([key, to]) => {
      const payment = payments.get(key);
      return payment ? [{ payment, to }] : [];
    });
    const { ok, value } = await run((uid) => keepMoves(uid, list));
    if (!ok) return;
    done(moved.length === 1 ? `${moved[0].name} moved to ${moved[0].to}` : `${moved.length} payments moved`, value ?? undefined);
    setMoves(NO_MOVES);
  };

  const shaky = shakyIncome(input);
  const options: { value: MoneyIn; label: string }[] = [{ value: 'planned', label: 'As planned' }, { value: 'less', label: '10% less' }, ...(shaky ? [{ value: 'without' as const, label: `No ${shaky.name.toLowerCase()}` }] : [])];
  const { verdict } = whatIf;
  const board = phone || look === 'board';

  return (
    <div className={`container ${styles.page}`}>
      {head}
      {moved.length > 0 && (
        <motion.section className={styles.trial} aria-label="A change you are trying" aria-live="polite" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={snap}>
          <ArrowRightLeft size={20} aria-hidden className={styles.red} />
          <div className={styles.trialText}>
            <p className={styles.strong}>You moved {moved.length === 1 ? moved[0].full : `${moved.length} payments`}</p>
            <p className={styles.small}>Nothing changes until you keep it. Keeping it changes the item in its basket.</p>
            {error && (
              <p role="alert" className={styles.small}>
                {error}
              </p>
            )}
          </div>
          <div className={styles.trialButtons}>
            <Button variant="secondary" block={false} disabled={busy} onClick={() => setMoves(NO_MOVES)}>
              Undo
            </Button>
            <Button block={false} loading={busy} onClick={keep}>
              Keep it
            </Button>
          </div>
        </motion.section>
      )}
      <div className={styles.top}>
        <BudgetCard
          card={{
            tone: 'brand',
            label: 'Lowest point',
            figure: view.lowest.amount,
            rows: [],
            share: null,
            line: moved.length && Math.abs(view.lowest.amount - before.lowest.amount) > 0.5 && !hidden ? `Was ${amount(before.lowest.amount)}. ${cushionLine(view, input.cushion)}` : cushionLine(view, input.cushion),
          }}
          picker={<p className={styles.cardSub}>{moved.length === 1 ? `If ${moved[0].name} moves to ${moved[0].to}` : moved.length ? `If ${moved.length} payments move` : 'In the next 6 months'}</p>}
        />
        <dl className={styles.figures}>
          {figures.map((f) => (
            <div key={f.label}>
              <dt className={styles.muted}>{f.label}</dt>
              <dd className={`${styles.figure} ${f.red ? styles.red : ''}`}>
                <Amount value={f.value} />
              </dd>
              <dd className={styles.small}>{f.sub}</dd>
            </div>
          ))}
        </dl>
      </div>
      <EndChart months={view.months} cushion={input.cushion} tried={whatIf.same ? null : whatIf.ends} />
      <section className={styles.ifSection} aria-labelledby="if-things">
        <h2 id="if-things" className={styles.h2}>
          If things go on like this
        </h2>
        <div className={styles.choices}>
          <ChoiceChips
            label="Unplanned spending each month"
            value={String(chosen)}
            options={paceChoices(input.pace).map((n, i) => ({ value: String(n), label: hidden ? PACE_WORDS[i] : n === input.pace ? `${amount(n)}, your pace` : amount(n) }))}
            onChange={(v) => setPace(Number(v))}
          />
          <ChoiceChips label="Money in" value={moneyIn} options={options} onChange={setMoneyIn} />
        </div>
        <div className={styles.verdict} aria-live="polite">
          {verdict.good ? <Check size={20} aria-hidden /> : <CircleAlert size={20} aria-hidden />}
          <div>
            <p className={styles.strong}>{verdict.title}</p>
            <p className={styles.muted}>
              <Words text={verdict.text} />
            </p>
            {verdict.dip && (
              <p className={styles.dip}>
                <Words text={verdict.dip} />
              </p>
            )}
          </div>
        </div>
      </section>
      <section className={styles.payments} aria-labelledby="month-by-month">
        <div className={styles.paymentsHead}>
          <div>
            <h2 id="month-by-month" className={styles.h2}>
              Payments, month by month
            </h2>
            <p className={styles.muted}>{phone ? 'Tap a payment to move it to another month.' : 'Drag a one-off payment to another month to see what happens.'}</p>
          </div>
          <div className={styles.look}>
            <Segmented
              quiet
              label="Show as"
              value={look}
              options={[
                { value: 'calendar', label: 'Calendar' },
                { value: 'board', label: 'Board' },
              ]}
              onChange={(v) => {
                setMoving(null);
                setLook(v);
              }}
            />
          </div>
        </div>
        <div className={styles.stage}>
          {board ? (
            <MonthBoard view={view} walletName={walletName} onOpen={(o, el) => setMoving({ name: o.name, amount: o.amount, rows: o.rows, month: o.month, group: o.rows[0].group, el })} onDrop={(o, place) => drop(o.rows, place)} />
          ) : (
            <MonthGrid view={view} month={month ?? months[0].month} onMonth={setMonth} onOpen={(r, el) => setMoving({ name: r.name, amount: r.amount, rows: [r], month: r.month, group: r.group, el })} onDrop={(r, place) => drop([r], place)} />
          )}
          {moving && <MovePanel key={moving.rows[0].key} moving={moving} input={input} moves={moves} view={view} onClose={closePanel} onTry={tryIt} />}
        </div>
      </section>
      {cushion && <CushionDialog cushion={input.cushion} onClose={() => setCushion(false)} onDone={done} />}
      {toast}
    </div>
  );
}
