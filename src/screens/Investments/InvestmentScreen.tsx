'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, ArrowDownLeft, ArrowUpRight, CalendarClock, CalendarX, Check, ChevronDown, Download, MoreHorizontal, Pencil, Plus, Repeat, Trash2 } from 'lucide-react';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import {
  answers,
  Amount,
  amount,
  dayKeyOf,
  dayRecord,
  handOverDebtMessage,
  historyRows,
  incomeHref,
  investmentFacts,
  investmentView,
  isSettled,
  markMissed,
  paybackLines,
  removePeriod,
  removeInvestmentEntry,
  sidesOf,
  returnLines,
  returnWords,
  shortDay,
  startLine,
  unmarkMissed,
  unsettleReturn,
  useDone,
  useInvestments,
  useMoneyFrom,
  useWalletWriter,
  Words,
  type ExpectedReturn,
  type HistoryRow,
  type InvestmentEntry,
  type PaymentPeriod,
  type Side,
} from '@/src/entities/Money';
import { firstName } from '@/src/entities/Session';
import { AddMoneyDialog, CatchUpDialog, EditEntryDialog, CloseInvestmentDialog, DeleteInvestmentDialog, InvestmentDialog, MarkGapDialog, RegularPaymentsDialog, ReinvestDialog, ReportMenu, ReturnDialog } from '@/src/features/Investments';
import { PaymentLinkDialog } from '@/src/features/LinkPayments';
import { ShareDialog } from '@/src/features/ShareEntries';
import { DebtCard } from '@/src/widgets/DebtsOverview';
import { DateTile, recordStyles as styles } from '@/src/widgets/MoneyRecord';
import { MenuRow, PageHead } from '@/src/widgets/PageHeader';
import { useBelowLaptop } from '@/src/shared/lib/useBelowLaptop';
import { usePreview } from '@/src/shared/lib/usePreview';
import { spring } from '@/src/shared/motion/tokens';
import { AnchoredMenu, ConfirmDialog, IconButton, PressButton, PressLink } from '@/src/shared/ui';
import own from './Investments.module.css';
import { PaymentsOverTime } from './PaymentsOverTime';
import { DayPanel } from './DayPanel';

type Form = 'edit' | 'return' | 'reinvest' | 'more' | 'close' | 'delete' | 'export' | 'late' | 'schedule' | 'gap' | null;
/** History shows this many before "See all". */
const FEW = 4;

/** One investment (design page Investments, section 2): what is still to recover, what comes next and its history. */
export function InvestmentScreen({ id }: { id: string }) {
  const router = useRouter();
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const data = useInvestments();
  const { now, wallets, walletName } = data;
  const source = data.investments.find((i) => i.id === id);
  const v = useMemo(() => (source ? investmentView(source, now) : null), [source, now]);
  const { money, loading: moneyLoading } = useMoneyFrom(source, data.investments);
  const [picking, setPicking] = useState(false);
  const [linking, setLinking] = useState<InvestmentEntry | null>(null);
  const [menu, setMenu] = useState(false);
  const [form, setForm] = useState<Form>(null);
  /** The expected return being recorded; null for the one due on the date chosen. */
  const [answering, setAnswering] = useState<ExpectedReturn | null>(null);
  const [due, setDue] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [all, setAll] = useState(false);
  const [chosen, setDetails] = useState<boolean | null>(null);
  const small = useBelowLaptop();
  // Open beside the list on a wide screen, closed under the card on a small one.
  const details = chosen ?? !small;
  const [taking, setTaking] = useState<HistoryRow | null>(null);
  // A day's records, from the calendar or History (James, 27 December 2026).
  const params = useSearchParams();
  const [dayOpen, setDay] = useState<{ key: string; side: Side } | null>(() => {
    // From an entry's page: "Open the investment" lands on that entry's day.
    const key = params.get('day');
    return key && /^\d{4}-\d{2}-\d{2}$/.test(key) ? { key, side: params.get('side') === 'put' ? 'put' : 'return' } : null;
  });
  const [editing, setEditing] = useState<InvestmentEntry | null>(null);
  const [gapSide, setGapSide] = useState<Side>('put');
  const [unmarking, setUnmarking] = useState<PaymentPeriod | null>(null);
  const { done, toast } = useDone();
  const { run, busy, error } = useWalletWriter();

  if (!v || !source)
    return (
      <div className={`container ${styles.page}`}>
        <PageHead title="Investment" back="/investments" backLabel="Back to Investments" />
        {data.loading ? (
          <div className={styles.loading} aria-label="Loading investment" />
        ) : (
          <p className={styles.muted}>{data.failed ? 'This investment could not be loaded. Check your connection, then open this page again.' : 'This investment is not here. It may have been deleted.'}</p>
        )}
        {toast}
      </div>
    );

  const open = (f: Form, e: ExpectedReturn | null = null) => {
    setMenu(false);
    setDue(null);
    setAnswering(e);
    setForm(f);
  };
  const close = () => setForm(null);
  const miss = async (e: ExpectedReturn) => {
    setDue(null);
    const { ok, value } = await run((uid) => markMissed(uid, id, e.key));
    done(ok ? `The return due ${shortDay(e.date)} is marked as missed` : 'It could not be saved. Try again', value ?? undefined);
  };
  const returns = returnLines(v, walletName);
  const payback = paybackLines(v);
  const late = v.overdue.find((e) => !e.capital);
  const lateOnes = v.overdue.filter((e) => !e.capital);
  const moreLate = lateOnes.length - 1;
  const lateTotal = lateOnes.reduce((s, e) => s + e.amount, 0);
  // Many late days would push the next return off the page: the newest few show, and the box above sorts out the rest.
  const ahead = v.due.filter((e) => !e.overdue);
  const coming = [...v.overdue.slice(-3), ...ahead.slice(0, more ? 12 : 2)];
  const history = historyRows(v, walletName);
  const rows = all ? history : history.slice(0, FEW);
  const start = startLine(v, walletName);
  const putIns = source.entries.filter((e) => e.part === 'put_in').sort((a, b) => b.date.getTime() - a.date.getTime());
  const said = source.closed ? { out: 'You took your money out', sold: 'You sold your share', failed: 'It failed' }[source.closed.way] : '';
  // Reinvesting starts from the wallet its returns go to, or last went to.
  const landsIn = source.plan?.walletId ?? source.entries.filter((e) => e.part === 'return').at(-1)?.walletId ?? null;
  const scheduled = sidesOf(source);
  const nothingIn = v.putIn < 0.5;
  const day = (d: Date) => `${shortDay(d).slice(4)}${d.getFullYear() === now.getFullYear() || d.getTime() - now.getTime() < 300 * 86400000 ? '' : ` ${d.getFullYear()}`}`;

  return (
    <div className={`container ${styles.page}`}>
      <PageHead
        title={v.name}
        sub={v.open ? (v.runBy ? `Run by ${v.runBy}` : undefined) : `${said}. ${returnWords(v).when}`}
        back="/investments"
        backLabel="Back to Investments"
        tools={
          <div className={styles.tools}>
            <div className={styles.anchor}>
              <IconButton icon={MoreHorizontal} label="Investment menu" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)} />
              <AnchoredMenu open={menu} onClose={() => setMenu(false)} label="Investment menu" align="end" className={styles.menu}>
                {v.open && (
                  <>
                    <MenuRow icon={Pencil} title="Edit investment" onClick={() => open('edit')} />
                    <MenuRow icon={ArrowDownLeft} title="Record a return" onClick={() => open('return')} />
                    {landsIn && <MenuRow icon={Repeat} title="Reinvest returns" onClick={() => open('reinvest')} />}
                    <MenuRow icon={Plus} title="Add more money" onClick={() => open('more')} />
                    <MenuRow icon={CalendarClock} title="Regular payments" onClick={() => open('schedule')} />
                  </>
                )}
                <MenuRow icon={Download} title="Export as PDF" onClick={() => open('export')} />
                {v.open && <MenuRow icon={Check} title="Close the investment" onClick={() => open('close')} />}
                <hr className={styles.rule} />
                <MenuRow icon={Trash2} title="Delete investment" onClick={() => open('delete')} />
              </AnchoredMenu>
            </div>
            {scheduled.length > 0 && <ReportMenu source={source} side={scheduled[0]} now={now} member={preview ? 'Ama' : firstName(user?.displayName ?? '')} anchorClass={styles.anchor} />}
            {v.open && <IconButton icon={Plus} label="Record a return" tone="accent" onClick={() => open('return')} />}
          </div>
        }
      />
      <div className={styles.columns}>
        <div className={styles.side}>
          <div className={own.top}>
            {nothingIn ? (
              // Nothing recorded as put in (James, 25 December 2026): no "Still to recover 0".
              <DebtCard
                label="Returns so far"
                tone="brand"
                figure={v.returned}
                line="Nothing recorded as put in yet"
                rows={v.open && v.next ? [{ label: v.next.capital ? 'Your money back' : 'Next return', value: v.next.amount }] : []}
              />
            ) : (
              <DebtCard
                label={v.open ? 'Still to recover' : v.profit < -0.5 ? 'Lost in all' : 'Profit in all'}
                tone={v.open ? 'brand' : 'dark'}
                figure={v.open ? v.left : Math.abs(v.profit)}
                line={
                  <>
                    Of <Amount value={v.putIn} /> put in
                  </>
                }
                rows={[{ label: v.open ? 'Returns so far' : 'Came back in all', value: v.returned }, ...(v.open && v.next ? [{ label: v.next.capital ? 'Your money back' : 'Next return', value: v.next.amount }] : [])]}
              />
            )}
            <div className={own.beside}>
              {nothingIn && v.open && (
                <div className={styles.overdue}>
                  <AlertCircle size={20} aria-hidden />
                  <span className={styles.rowText}>
                    <span className={styles.strong}>How much did you put in?</span>
                    <span className={styles.caption}>Add it to see what is still to recover and when it pays back. From a wallet, or money that went in before Dredda.</span>
                  </span>
                  <PressButton className={styles.link} onClick={() => open('edit')}>
                    Add it
                  </PressButton>
                </div>
              )}
              {!nothingIn && (
                <div className={styles.progress}>
                  <div className={styles.between}>
                    <span className={styles.muted}>Recovered</span>
                    <span>{v.percent}%</span>
                  </div>
                  <span className={styles.track} aria-hidden>
                    <motion.span className={styles.fill} initial={{ scaleX: 0 }} animate={{ scaleX: v.percent / 100 }} transition={spring} />
                  </span>
                  <span className={styles.caption}>
                    <Amount value={v.returned} /> of the <Amount value={v.putIn} /> put in
                  </span>
                </div>
              )}
              {late && (
                <div className={styles.overdue}>
                  <AlertCircle size={20} aria-hidden />
                  <span className={styles.rowText}>
                    <span className={styles.strong}>
                      {moreLate > 0 ? (
                        <>
                          <Amount value={lateTotal} /> is owed to you
                        </>
                      ) : (
                        <>
                          <Amount value={late.amount} /> was due {shortDay(late.date)}
                        </>
                      )}
                    </span>
                    <span className={styles.caption}>
                      {moreLate > 0 ? (
                        `${lateOnes.length} returns are late, the first since ${shortDay(late.date)}`
                      ) : (
                        <>
                          Record it, or{' '}
                          <PressButton className={styles.inline} disabled={busy} onClick={() => miss(late)}>
                            mark it as missed
                          </PressButton>
                        </>
                      )}
                    </span>
                  </span>
                  <PressButton className={styles.link} onClick={() => (moreLate > 0 ? open('late') : open('return', late))}>
                    {moreLate > 0 ? 'Sort them out' : 'Record'}
                  </PressButton>
                </div>
              )}
              {v.open && (
                <section aria-labelledby="investment-returns">
                  <div className={styles.between}>
                    <h2 id="investment-returns" className={styles.h2}>
                      Returns
                    </h2>
                    <PressButton className={styles.link} onClick={() => open('edit')}>
                      {source.plan ? 'Change' : 'Add a plan'}
                    </PressButton>
                  </div>
                  <p className={styles.strong}>
                    <Words text={returns.title} />
                  </p>
                  <p className={styles.muted}>
                    <Words text={returns.line} />
                  </p>
                </section>
              )}
            </div>
          </div>
          {v.open && !nothingIn && (
            <section aria-labelledby="investment-payback">
              <h2 id="investment-payback" className={styles.h2}>
                Payback
              </h2>
              <p className={styles.strong}>{payback.title}</p>
              <p className={styles.muted}>
                <Words text={payback.line} />
              </p>
            </section>
          )}
          {money.length > 0 && !moneyLoading && (
            <section aria-labelledby="investment-from">
              <div className={styles.between}>
                <h2 id="investment-from" className={styles.h2}>
                  Paid from income
                </h2>
                <div className={styles.anchor}>
                  <PressButton className={styles.link} aria-haspopup={putIns.length > 1 ? 'menu' : 'dialog'} aria-expanded={putIns.length > 1 ? picking : undefined} onClick={() => (putIns.length > 1 ? setPicking((p) => !p) : setLinking(putIns[0]))}>
                    Change
                  </PressButton>
                  <AnchoredMenu open={picking} onClose={() => setPicking(false)} label="Which payment?" align="end" className={styles.menu}>
                    {putIns.map((e) => (
                      <MenuRow
                        key={e.id}
                        icon={ArrowUpRight}
                        title={amount(e.amount)}
                        note={`${day(e.date)}, from ${walletName(e.walletId)}`}
                        onClick={() => {
                          setPicking(false);
                          setLinking(e);
                        }}
                      />
                    ))}
                  </AnchoredMenu>
                </div>
              </div>
              <dl className={styles.facts}>
                {money.map((m) => (
                  <div key={m.incomes.map((i) => i.id).join('|') || 'none'}>
                    <dt>
                      {m.incomes.length === 0
                        ? 'Not from an income'
                        : m.incomes.map((i, n) => (
                            <span key={i.id}>
                              {n > 0 && ' and '}
                              <Link href={incomeHref(i.id)} className={own.income}>
                                {i.name}
                              </Link>
                            </span>
                          ))}
                    </dt>
                    <dd>
                      <Amount value={m.amount} />
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          <section className={styles.details}>
            <h2>
              <PressButton className={styles.detailsButton} aria-expanded={details} aria-controls="investment-details" onClick={() => setDetails(!details)}>
                <span className={styles.rowText}>
                  <span className={styles.strong}>Details</span>
                  {!details && <span className={styles.muted}>Who runs it, dates, wallets and notes</span>}
                </span>
                <motion.span animate={{ rotate: details ? 180 : 0 }} transition={spring} aria-hidden>
                  <ChevronDown size={18} />
                </motion.span>
              </PressButton>
            </h2>
            <AnimatePresence initial={false}>
              {details && (
                <motion.div id="investment-details" className={styles.clip} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring}>
                  <dl className={styles.facts}>
                    {investmentFacts(v, walletName).map((f) => (
                      <div key={f.label}>
                        <dt>{f.label}</dt>
                        <dd>{f.value}</dd>
                      </div>
                    ))}
                  </dl>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        </div>

        <div className={styles.main}>
          {scheduled.length > 0 && (
            <PaymentsOverTime
              source={source}
              now={now}
              walletName={walletName}
              onSchedule={() => open('schedule')}
              onEditReturns={() => open('edit')}
              onMarkGap={(side) => {
                setGapSide(side);
                open('gap');
              }}
              onRemove={setUnmarking}
              onDay={(key, side) => setDay({ key, side })}
            />
          )}
          {v.open && (
            <section aria-labelledby="investment-coming">
              <div className={styles.between}>
                <h2 id="investment-coming" className={styles.h2}>
                  Coming up
                </h2>
                <PressButton className={styles.link} onClick={() => open('return')}>
                  Record a return
                </PressButton>
              </div>
              {coming.length === 0 && <p className={styles.muted}>No return expected.</p>}
              <ul>
                {coming.map((e) => (
                  <li key={e.key} className={styles.anchorRow}>
                    <PressButton className={styles.row} aria-haspopup="menu" aria-expanded={due === e.key} onClick={() => setDue((d) => (d === e.key ? null : e.key))}>
                      <DateTile date={e.date} dark={e.overdue} />
                      <span className={styles.rowBody}>
                        <span className={styles.rowText}>
                          <span className={`${styles.strong} ${styles.withIcon}`}>
                            {e.capital ? 'Your money back' : e.overdue ? 'Return' : 'Expected return'}
                            {e.overdue && ', overdue'}
                            {e.overdue && <AlertCircle size={16} aria-hidden />}
                          </span>
                          <span className={styles.muted}>
                            {day(e.date)}
                            {e.walletId && `, into ${walletName(e.walletId)}`}
                          </span>
                        </span>
                        <Amount value={e.amount} className={styles.amount} />
                      </span>
                    </PressButton>
                    <AnchoredMenu open={due === e.key} onClose={() => setDue(null)} label="Return menu" align="end" className={styles.menu}>
                      {e.capital ? (
                        <MenuRow icon={Check} title="It came back: close the investment" onClick={() => open('close')} />
                      ) : (
                        <>
                          <MenuRow icon={ArrowDownLeft} title="Record it" onClick={() => open('return', e)} />
                          <MenuRow icon={CalendarX} title={e.overdue ? 'Mark it as missed' : 'It will not come'} onClick={() => void miss(e)} />
                        </>
                      )}
                    </AnchoredMenu>
                  </li>
                ))}
              </ul>
              {ahead.length > 2 && (
                <PressButton className={styles.link} onClick={() => setMore((m) => !m)}>
                  {more ? 'Show fewer' : 'See more'}
                </PressButton>
              )}
            </section>
          )}
          <section aria-labelledby="investment-history">
            <div className={styles.between}>
              <h2 id="investment-history" className={styles.h2}>
                History
              </h2>
              <PressLink className={styles.link} href={`/transactions?investment=${encodeURIComponent(source.id)}`}>
                See all in Transactions
              </PressLink>
            </div>
            {rows.length > 0 && (
              <div className={own.historyHead} aria-hidden>
                <span>Entry</span>
                <span>Wallet</span>
                <span>Returns so far</span>
                <span>Amount</span>
              </div>
            )}
            <ul>
              {rows.map((r) => (
                <li key={r.entry?.id ?? r.missed}>
                  <PressButton className={styles.row} aria-haspopup="dialog" aria-label={r.entry ? `${r.title}, ${amount(r.entry.amount)}, ${shortDay(r.date)}. See the day` : `Return missed, ${shortDay(r.date)}. See the day`} onClick={() => setDay({ key: dayKeyOf(r.date), side: r.entry && (r.entry.part === 'put_in' || r.entry.part === 'reinvested') ? 'put' : 'return' })}>
                    <DateTile date={r.date} />
                    <span className={`${styles.rowBody} ${own.historyRow}`}>
                      <span className={styles.rowText}>
                        <span className={styles.strong}>{r.title}</span>
                        <span className={styles.muted}>{r.note}</span>
                      </span>
                      <span className={own.wideCell}>{r.wallet}</span>
                      <span className={own.wideCell}>
                        <Amount value={r.soFar} />
                      </span>
                      <span className={styles.amount}>
                        <Words text={r.amount} />
                      </span>
                    </span>
                  </PressButton>
                </li>
              ))}
            </ul>
            {history.length > FEW && (
              <PressButton className={styles.link} onClick={() => setAll((a) => !a)}>
                {all ? 'Show fewer' : `See all ${history.length}`}
              </PressButton>
            )}
            <div className={`${styles.row} ${styles.firstRow}`}>
              <span className={styles.firstIcon} aria-hidden>
                <ArrowUpRight size={18} />
              </span>
              <span className={styles.rowBody}>
                <span className={styles.rowText}>
                  <span className={styles.strong}>Put in</span>
                  <span className={styles.muted}>{start.note}</span>
                </span>
                <span className={styles.amount}>
                  <Words text={start.amount} />
                </span>
              </span>
            </div>
          </section>
        </div>
      </div>

      {linking && <PaymentLinkDialog onClose={() => setLinking(null)} payment={{ id: linking.id, name: linking.note || v.name, date: linking.date, amount: linking.amount, item: linking.paid?.item ?? null, incomeId: linking.paid ? linking.paid.incomeId : null, said: linking.paid?.said ?? false }} onDone={done} />}
      {form === 'edit' && <InvestmentDialog onClose={close} now={now} wallets={wallets} investment={source} onDone={done} onDelete={() => setForm('delete')} />}
      {form === 'return' && <ReturnDialog onClose={close} now={now} investment={v} due={answering ?? undefined} wallets={wallets} onDone={done} />}
      {form === 'schedule' && <RegularPaymentsDialog onClose={close} now={now} investment={source} wallets={wallets} onDone={done} />}
      {form === 'gap' && <MarkGapDialog onClose={close} now={now} investment={source} side={gapSide} onDone={done} />}
      {unmarking && (
        <ConfirmDialog
          open
          onClose={() => setUnmarking(null)}
          icon={Trash2}
          title={unmarking.kind === 'missed' ? 'Remove this gap?' : 'Remove the payments before Dredda?'}
          lead={`${shortDay(new Date(`${unmarking.from}T00:00`))}${unmarking.to !== unmarking.from ? ` to ${shortDay(new Date(`${unmarking.to}T00:00`))}` : ''}. Those days show as not accounted for again, unless a payment is recorded for them. Your wallets do not change.`}
          cancelLabel="Keep it"
          confirmLabel="Remove"
          busy={busy}
          error={error}
          onConfirm={async () => {
            const { ok } = await run((uid) => removePeriod(uid, id, unmarking.id));
            if (!ok) return;
            setUnmarking(null);
            done('Removed');
          }}
        />
      )}
      {form === 'late' && <CatchUpDialog onClose={close} investment={v} wallets={wallets} onDone={done} />}
      {form === 'reinvest' && landsIn && <ReinvestDialog onClose={close} now={now} investments={[v]} walletId={landsIn} wallets={wallets} onDone={done} />}
      {form === 'more' && <AddMoneyDialog onClose={close} now={now} investment={v} wallets={wallets} onDone={done} />}
      {form === 'close' && (
        <CloseInvestmentDialog
          onClose={close}
          now={now}
          investment={v}
          wallets={wallets}
          onDone={(message, undo) => {
            handOverDebtMessage({ message, undo });
            router.push('/investments');
          }}
        />
      )}
      {form === 'delete' && (
        <DeleteInvestmentDialog
          onClose={close}
          investment={v}
          onDeleted={() => {
            handOverDebtMessage({ message: `${v.name} deleted` });
            router.push('/investments');
          }}
        />
      )}
      {form === 'export' && <ShareDialog open onClose={close} owner={preview ? 'Ama' : firstName(user?.displayName ?? '')} now={now} what={{ kind: 'investment', investment: v, walletName }} />}
      {dayOpen && (
        <DayPanel
          record={dayRecord(source, dayOpen.side, dayOpen.key, now)}
          walletName={walletName}
          onClose={() => setDay(null)}
          onEdit={(e) => {
            setDay(null);
            setEditing(e);
          }}
          onTakeBack={(e) => {
            setDay(null);
            setTaking(history.find((r) => r.entry?.id === e.id) ?? null);
          }}
          onExpectAgain={(key) => {
            setDay(null);
            setTaking(history.find((r) => r.missed === key) ?? null);
          }}
          onRecord={
            v.open
              ? () => {
                  setDay(null);
                  if (dayOpen.side === 'put') open('more');
                  // The day's own return, never an older unpaid one.
                  else open('return', answers(v, dayOpen.key));
                }
              : null
          }
        />
      )}
      {editing && <EditEntryDialog onClose={() => setEditing(null)} entry={editing} investmentName={source.name} wallets={wallets} now={now} onDone={done} />}
      {taking && (
        <ConfirmDialog
          open
          onClose={() => setTaking(null)}
          icon={Trash2}
          title={taking.entry ? (taking.entry.part === 'return' ? 'Take this return back?' : 'Take this entry back?') : 'Expect this return again?'}
          lead={taking.entry ? `${amount(taking.entry.amount)} on ${shortDay(taking.date)}. ${isSettled(taking.entry) ? 'It shows as owed to you again. Your wallets do not change.' : `Its entry in ${taking.wallet} is removed too, so the wallet goes back to what it was.`}` : `The return due ${shortDay(taking.date)} shows as overdue again until you record it.`}
          cancelLabel="Keep it"
          confirmLabel={taking.entry ? 'Take it back' : 'Expect it'}
          busy={busy}
          error={error}
          onConfirm={async () => {
            const { ok } = await run((uid, ctx) => (taking.entry && isSettled(taking.entry) ? unsettleReturn(uid, id, taking.entry.due!) : taking.entry ? removeInvestmentEntry(uid, taking.entry.id, ctx) : unmarkMissed(uid, id, taking.missed!)));
            if (!ok) return;
            setTaking(null);
            done(taking.entry ? `${taking.title} taken back` : 'It is expected again');
          }}
        />
      )}
      {toast}
    </div>
  );
}
