'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, ArrowDownLeft, ArrowUpRight, CalendarPlus, Check, ChevronDown, Download, HandCoins, MoreHorizontal, Pencil, Plus, Repeat, Trash2 } from 'lucide-react';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import {
  amount,
  debtFacts,
  debtView,
  firstLine,
  handOverDebtMessage,
  interestLines,
  isDebt,
  nextWords,
  planLines,
  removeRepayment,
  repaymentRows,
  shortDay,
  unplanRepayment,
  useDebts,
  useDebtWallets,
  useWalletWriter,
  type DebtDue,
  useDone,
} from '@/src/entities/Money';
import { firstName } from '@/src/entities/Session';
import { CloseDebtDialog, DebtDialog, DeleteDebtDialog, MoveDueDialog, PaymentPlanDialog, PlanRepaymentDialog } from '@/src/features/Debts';
import { ShareDialog } from '@/src/features/ShareEntries';
import { DebtCard } from '@/src/widgets/DebtsOverview';
import { LoanSpending } from './LoanSpending';
import { DateTile, recordStyles as styles } from '@/src/widgets/MoneyRecord';
import { MenuRow, PageHead } from '@/src/widgets/PageHeader';
import { spring } from '@/src/shared/motion/tokens';
import { useBelowLaptop } from '@/src/shared/lib/useBelowLaptop';
import { usePreview } from '@/src/shared/lib/usePreview';
import { AnchoredMenu, ConfirmDialog, IconButton, PressButton } from '@/src/shared/ui';

type Form = 'edit' | 'repay' | 'plan-one' | 'plan' | 'close' | 'delete' | 'export' | null;

/** One debt (design page Debts, section 2): what is left, what comes next and what was paid. */
export function DebtScreen({ id }: { id: string }) {
  const router = useRouter();
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const data = useDebts(useDebtWallets(id));
  const { now, wallets, walletName } = data;
  const source = data.debts.find((d) => d.id === id && isDebt(d));
  const v = useMemo(() => (source ? debtView(source, now) : null), [source, now]);
  const [menu, setMenu] = useState(false);
  const [form, setForm] = useState<Form>(null);
  const small = useBelowLaptop();
  const [chosen, setDetails] = useState<boolean | null>(null);
  // Open beside the list on a wide screen, closed under the card on a small one.
  const details = chosen ?? !small;
  const [all, setAll] = useState(false);
  const [due, setDue] = useState<DebtDue | null>(null);
  const [moving, setMoving] = useState<DebtDue | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const { done, toast } = useDone();
  const { run, busy, error } = useWalletWriter();

  if (data.loading)
    return (
      <div className={`container ${styles.page}`}>
        <PageHead title="Debt" back="/debts" backLabel="Back to Debts" />
        <div className={styles.loading} aria-label="Loading debt" />
      </div>
    );
  if (!v || !source)
    return (
      <div className={`container ${styles.page}`}>
        <PageHead title="Debt" back="/debts" backLabel="Back to Debts" />
        <p className={styles.muted}>{data.failed ? 'This debt could not be loaded. Check your connection, then open this page again.' : 'This debt is not here. It may have been deleted.'}</p>
        {toast}
      </div>
    );

  const owed = v.side === 'owed';
  // Record a repayment opens New entry (issue 10): the same fields, links and preview as any entry.
  const repayHref = `/new?type=debt&debt=${encodeURIComponent(v.id)}${v.next ? `&amount=${Math.round(v.next.amount)}` : ''}${v.next?.walletId ?? source.planWalletId ?? source.walletId ? `&from=${encodeURIComponent((v.next?.walletId ?? source.planWalletId ?? source.walletId)!)}` : ''}`;
  const open = (f: Form) => {
    setMenu(false);
    if (f === 'repay') return router.push(repayHref);
    setForm(f);
  };
  const close = () => setForm(null);
  const interest = interestLines(v);
  const plan = planLines(v);
  const paid = repaymentRows(v);
  const first = firstLine(v, walletName);
  const gone = paid.find((r) => r.id === removing);
  const coming = all ? v.due : v.due.slice(0, 3);
  const split = Boolean(source.terms);
  const FirstIcon = owed ? ArrowUpRight : ArrowDownLeft;
  const fromWord = owed ? 'into' : 'from';

  return (
    <div className={`container ${styles.page}`}>
      <PageHead
        title={v.name}
        sub={v.open ? v.who : `${v.who.replace('You owe', 'You owed').replace('owes you', 'owed you').replace('Owed to you', 'It was owed to you')}. ${nextWords(v).when}`}
        back="/debts"
        backLabel="Back to Debts"
        tools={
          <div className={styles.tools}>
            <div className={styles.anchor}>
              <IconButton icon={MoreHorizontal} label="Debt menu" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)} />
              <AnchoredMenu open={menu} onClose={() => setMenu(false)} label="Debt menu" align="end" className={styles.menu}>
                {v.open && (
                  <>
                    <MenuRow icon={Pencil} title="Edit debt" onClick={() => open('edit')} />
                    <MenuRow icon={HandCoins} title={owed ? 'Record money back' : 'Record a repayment'} onClick={() => open('repay')} />
                    <MenuRow icon={CalendarPlus} title={owed ? 'Plan money back' : 'Plan a repayment'} onClick={() => open('plan-one')} />
                    <MenuRow icon={Repeat} title="Payment plan" onClick={() => open('plan')} />
                  </>
                )}
                <MenuRow icon={Download} title="Export as PDF" onClick={() => open('export')} />
                {v.open && <MenuRow icon={Check} title="Close the debt" onClick={() => open('close')} />}
                <hr className={styles.rule} />
                <MenuRow icon={Trash2} title="Delete debt" onClick={() => open('delete')} />
              </AnchoredMenu>
            </div>
            {v.open && <IconButton icon={Plus} label={owed ? 'Record money back' : 'Record a repayment'} tone="accent" onClick={() => open('repay')} />}
          </div>
        }
      />
      <div className={styles.columns}>
        <div className={styles.side}>
          <DebtCard
            label={v.open ? (owed ? 'Left to come' : 'Left to pay') : 'Closed'}
            tone={v.open ? 'brand' : 'dark'}
            figure={v.left}
            line={`Of ${amount(v.principal)} ${owed ? 'lent' : 'borrowed'}`}
            rows={[
              { label: 'Paid back', value: v.paid },
              ...(v.next ? [{ label: 'Next payment', value: v.next.amount }] : source.settled ? [{ label: 'Written off', value: source.settled.amount }] : []),
            ]}
          />
          <div className={styles.progress}>
            <div className={styles.between}>
              <span className={styles.muted}>Paid back</span>
              <span>{v.percent}%</span>
            </div>
            <span className={styles.track} aria-hidden>
              <motion.span className={`${styles.fill} ${owed ? styles.fillOwed : ''}`} initial={{ scaleX: 0 }} animate={{ scaleX: v.percent / 100 }} transition={spring} />
            </span>
            <span className={styles.caption}>
              {amount(v.paidPrincipal)} of the {amount(v.principal)} {owed ? 'lent' : 'borrowed'}
            </span>
          </div>
          {v.overdue && (
            <div className={styles.overdue}>
              <AlertCircle size={20} aria-hidden />
              <span className={styles.rowText}>
                <span className={styles.strong}>
                  {amount(v.overdue.amount)} was {owed ? 'expected' : 'due'} on {shortDay(v.overdue.date)}
                </span>
                <span className={styles.caption}>
                  {owed ? 'Record it' : 'Pay it'}, or{' '}
                  <PressButton className={styles.inline} onClick={() => setMoving(v.overdue)}>
                    move it to a new date
                  </PressButton>
                </span>
              </span>
              <PressButton className={styles.link} onClick={() => open('repay')}>
                {owed ? 'Record' : 'Pay'}
              </PressButton>
            </div>
          )}
          {interest && (
            <section aria-labelledby="debt-interest">
              <h2 id="debt-interest" className={styles.h2}>
                Interest
              </h2>
              <p className={styles.strong}>{interest.title}</p>
              <p className={styles.muted}>{interest.line}</p>
            </section>
          )}
          {v.open && (
            <section aria-labelledby="debt-plan">
              <div className={styles.between}>
                <h2 id="debt-plan" className={styles.h2}>
                  Payment plan
                </h2>
                <PressButton className={styles.link} onClick={() => open('plan')}>
                  {v.due.length ? 'Change' : 'Add a plan'}
                </PressButton>
              </div>
              <p className={styles.strong}>{plan.title}</p>
              <p className={styles.muted}>{plan.line}</p>
            </section>
          )}
          <section className={styles.details}>
            <h2>
              <PressButton className={styles.detailsButton} aria-expanded={details} aria-controls="debt-details" onClick={() => setDetails(!details)}>
                <span className={styles.rowText}>
                  <span className={styles.strong}>Details</span>
                  {!details && <span className={styles.muted}>{owed ? 'Who, dates, wallet and notes' : 'Lender, dates, wallet and notes'}</span>}
                </span>
                <motion.span animate={{ rotate: details ? 180 : 0 }} transition={spring} aria-hidden>
                  <ChevronDown size={18} />
                </motion.span>
              </PressButton>
            </h2>
            <AnimatePresence initial={false}>
              {details && (
                <motion.div id="debt-details" className={styles.clip} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring}>
                  <dl className={styles.facts}>
                    {debtFacts(v, walletName).map((f) => (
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
          {v.open && (
            <section aria-labelledby="debt-coming">
              <div className={styles.between}>
                <h2 id="debt-coming" className={styles.h2}>
                  Coming up
                </h2>
                <PressButton className={styles.link} onClick={() => open('plan-one')}>
                  {owed ? 'Plan money back' : 'Plan a repayment'}
                </PressButton>
              </div>
              {coming.length === 0 && <p className={styles.muted}>Nothing planned yet.</p>}
              <ul>
                {coming.map((e, i) => {
                  const wallet = e.walletId ? walletName(e.walletId) : '';
                  const source = e.fromLoan ? 'Paid from another loan' : wallet && `${fromWord} ${wallet}`;
                  const bits = [shortDay(e.date).slice(4), source && e.interest <= 0.5 && source, e.interest > 0.5 && `${amount(e.interest)} interest`].filter(Boolean).join(', ');
                  const canChange = i === 0 || e.scheduledId;
                  return (
                    <li key={e.key} className={styles.anchorRow}>
                      <PressButton className={styles.row} disabled={!canChange} aria-haspopup={canChange ? 'menu' : undefined} aria-expanded={canChange ? due?.key === e.key : undefined} onClick={() => setDue((d) => (d?.key === e.key ? null : e))}>
                        <DateTile date={e.date} dark={e.overdue} />
                        <span className={styles.rowBody}>
                          <span className={styles.rowText}>
                            <span className={`${styles.strong} ${styles.withIcon}`}>
                              Repayment{e.overdue ? ', overdue' : ''}
                              {e.overdue && <AlertCircle size={16} aria-hidden />}
                            </span>
                            <span className={styles.muted}>{bits}</span>
                          </span>
                          <span className={styles.amount}>{amount(e.amount)}</span>
                        </span>
                      </PressButton>
                      {canChange && (
                        <AnchoredMenu open={due?.key === e.key} onClose={() => setDue(null)} label="Payment menu" align="end" className={styles.menu}>
                          {i === 0 && (
                            <MenuRow
                              icon={HandCoins}
                              title={owed ? 'Record it' : 'Pay it'}
                              onClick={() => {
                                setDue(null);
                                open('repay');
                              }}
                            />
                          )}
                          <MenuRow
                            icon={CalendarPlus}
                            title="Move it to a new date"
                            onClick={() => {
                              setDue(null);
                              setMoving(e);
                            }}
                          />
                          {e.scheduledId && (
                            <MenuRow
                              icon={Trash2}
                              title="Remove it from the plan"
                              onClick={async () => {
                                setDue(null);
                                const { ok } = await run((uid) => unplanRepayment(uid, id, e.scheduledId!));
                                done(ok ? 'Taken off the plan' : 'It could not be removed. Try again');
                              }}
                            />
                          )}
                        </AnchoredMenu>
                      )}
                    </li>
                  );
                })}
              </ul>
              {v.due.length > 3 && (
                <PressButton className={styles.link} onClick={() => setAll((a) => !a)}>
                  {all ? 'Show fewer' : `See all ${v.due.length}`}
                </PressButton>
              )}
            </section>
          )}
          {!owed && <LoanSpending debt={source} />}
          <section aria-labelledby="debt-repayments">
            <h2 id="debt-repayments" className={styles.h2}>
              Repayments
            </h2>
            {split && paid.length > 0 && (
              <div className={styles.splitHead} aria-hidden>
                <span>Repayment</span>
                <span>Interest</span>
                <span>Amount {owed ? 'lent' : 'borrowed'}</span>
                <span className={styles.end}>Paid</span>
              </div>
            )}
            {paid.length === 0 && <p className={styles.muted}>Nothing paid back yet.</p>}
            <ul>
              {paid.map((r) => (
                <li key={r.id}>
                  <PressButton className={styles.row} aria-haspopup="dialog" aria-label={`Repayment, ${amount(r.amount)}, ${shortDay(r.date)}. Take it back`} onClick={() => setRemoving(r.id)}>
                    <DateTile date={r.date} />
                    <span className={`${styles.rowBody} ${split ? styles.splitRow : ''}`}>
                      <span className={styles.rowText}>
                        <span className={styles.strong}>Repayment</span>
                        <span className={styles.muted}>
                          {shortDay(r.date).slice(4)}
                          <span className={split ? styles.wideWallet : undefined}>{r.walletId ? `, ${fromWord} ${walletName(r.walletId)}` : ', no wallet'}</span>
                          {split && <span className={styles.phoneSplit}>, {amount(r.toInterest)} interest</span>}
                        </span>
                        {r.note && <span className={styles.muted}>{r.note}</span>}
                      </span>
                      {split && (
                        <>
                          <span className={styles.wideSplit}>{amount(r.toInterest)}</span>
                          <span className={styles.wideSplit}>{amount(r.toPrincipal)}</span>
                        </>
                      )}
                      <span className={styles.amount}>{amount(r.amount)}</span>
                    </span>
                  </PressButton>
                </li>
              ))}
            </ul>
            <div className={`${styles.row} ${styles.firstRow}`}>
              <span className={styles.firstIcon} aria-hidden>
                <FirstIcon size={18} />
              </span>
              <span className={styles.rowBody}>
                <span className={styles.rowText}>
                  <span className={styles.strong}>{first.title}</span>
                  <span className={styles.muted}>{first.note}</span>
                </span>
                <span className={styles.amount}>{first.amount}</span>
              </span>
            </div>
          </section>
        </div>
      </div>

      {form === 'edit' && <DebtDialog onClose={close} now={now} wallets={wallets} debt={source} onDone={done} onDelete={() => setForm('delete')} />}
      {form === 'plan-one' && <PlanRepaymentDialog onClose={close} now={now} debt={v} wallets={wallets} onDone={done} />}
      {form === 'plan' && <PaymentPlanDialog onClose={close} now={now} debt={v} wallets={wallets} onDone={done} />}
      {moving && <MoveDueDialog onClose={() => setMoving(null)} now={now} debt={v} due={moving} onDone={done} />}
      {form === 'close' && (
        <CloseDebtDialog
          onClose={close}
          now={now}
          debt={v}
          wallets={wallets}
          onDone={(message, undo) => {
            handOverDebtMessage({ message, undo });
            router.push('/debts');
          }}
        />
      )}
      {form === 'delete' && (
        <DeleteDebtDialog
          onClose={close}
          debt={v}
          walletName={walletName}
          onDeleted={() => {
            handOverDebtMessage({ message: `${v.name} deleted` });
            router.push('/debts');
          }}
        />
      )}
      {form === 'export' && <ShareDialog open onClose={close} owner={preview ? 'Ama' : firstName(user?.displayName ?? '')} now={now} what={{ kind: 'debt', debt: v, walletName }} />}
      {gone && (
        <ConfirmDialog
          open
          onClose={() => setRemoving(null)}
          icon={Trash2}
          title="Take this repayment back?"
          lead={`${amount(gone.amount)} on ${shortDay(gone.date)}. ${gone.walletId ? `Its entry in ${walletName(gone.walletId)} is removed too, and` : 'What'} ${gone.walletId ? 'what' : ''} is left goes back up.`.replace('What  is', 'What is')}
          cancelLabel="Keep it"
          confirmLabel="Take it back"
          busy={busy}
          error={error}
          onConfirm={async () => {
            const { ok } = await run((uid, ctx) => removeRepayment(uid, id, gone.id, ctx));
            if (!ok) return;
            setRemoving(null);
            done('Repayment taken back');
          }}
        />
      )}
      {toast}
    </div>
  );
}
