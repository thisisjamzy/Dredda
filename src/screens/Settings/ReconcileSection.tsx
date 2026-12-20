'use client';

import { useState } from 'react';
import { motion } from 'motion/react';
import { Check } from 'lucide-react';
import { amount, Amount, checkPlan, countRows, gapWords, reconcileWallets, typedAmount, useDone, useWallets, useWalletWriter, Words, marked, type GapChoice } from '@/src/entities/Money';
import { spring } from '@/src/shared/motion/tokens';
import { Button, ButtonLink, PressLink, RadioCards, TextField } from '@/src/shared/ui';
import styles from './Settings.module.css';

type Step = 'count' | 'check' | 'done';
const STEPS: { id: Step; label: string }[] = [
  { id: 'count', label: 'Count' },
  { id: 'check', label: 'Check' },
  { id: 'done', label: 'Done' },
];

/** The three steps along the top: done ones ticked, the one open named. */
function Steps({ step }: { step: Step }) {
  const at = STEPS.findIndex((s) => s.id === step);
  return (
    <ol className={styles.steps} aria-label="Steps">
      {STEPS.map((s, i) => (
        <li key={s.id} className={i <= at ? styles.stepOn : undefined} aria-current={i === at ? 'step' : undefined}>
          <span className={styles.stepDot}>{i < at ? <Check size={14} aria-label="Done" /> : i + 1}</span>
          {i === at && <span>{s.label}</span>}
          <motion.span className={styles.stepBar} initial={false} animate={{ scaleX: i <= at ? 1 : 0 }} transition={spring} aria-hidden />
        </li>
      ))}
    </ol>
  );
}

/** Reconcile wallets (design page Settings, section 2): count, check, done. */
export function ReconcileSection() {
  const { wallets, loading } = useWallets();
  const [step, setStep] = useState<Step>('count');
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [choices, setChoices] = useState<Record<string, GapChoice>>({});
  const { run, busy, error } = useWalletWriter();
  const { done, toast } = useDone();

  if (loading) return <div className={styles.loading} aria-label="Loading your wallets" />;
  const rows = countRows(
    wallets.filter((w) => !w.frozen).map((w) => ({ id: w.id, name: w.name, expected: w.balance })),
    typed,
  );
  const counted = rows.filter((r) => r.gap !== null);
  // Money missing first, the biggest gap first (as drawn).
  const differing = counted.filter((r) => Math.abs(r.gap!) >= 0.5).sort((a, b) => a.gap! - b.gap!);
  const plan = checkPlan(rows, choices);
  const recorded = Object.keys(plan.reported).length;

  const save = async () => {
    if (recorded === 0) return setStep('done');
    const { ok } = await run((uid) => reconcileWallets(uid, plan.reported));
    if (ok) setStep('done');
    else done('It could not be saved. Try again');
  };

  return (
    <div className={styles.form}>
      <Steps step={step} />
      {step === 'count' && (
        <>
          <ul className={styles.countList}>
            {rows.map((r) => (
              <li key={r.id} className={styles.countRow}>
                <span className={styles.listLabel}>
                  <span className={styles.strong}>{r.name}</span>
                  <span className={styles.caption}>
                    Dredda expects <Amount value={r.expected} />
                  </span>
                  {r.gap !== null && Math.abs(r.gap) >= 0.5 && (
                    <span className={`${styles.gap} ${r.gap < 0 ? styles.red : ''}`}>
                      {r.gap > 0 ? '+' : '-'}
                      <Amount value={Math.abs(r.gap)} /> {r.gap > 0 ? 'more' : 'less'}
                    </span>
                  )}
                </span>
                <TextField
                  label={`What ${r.name} holds`}
                  className={`${styles.hideLabel} ${styles.countBox}`}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder={amount(r.expected)}
                  value={r.counted ? amount(Number(r.counted)) : ''}
                  onChange={(e) => setTyped((t) => ({ ...t, [r.id]: typedAmount(e.target.value.replace(/[\s.,\u202f]/g, '')).split('.')[0] }))}
                />
              </li>
            ))}
          </ul>
          <Button variant="accent" block={false} className={styles.save} disabled={counted.length === 0} onClick={() => setStep('check')}>
            Check the differences
          </Button>
        </>
      )}

      {step === 'check' && (
        <>
          {differing.length === 0 ? (
            <p>
              {counted.length === 1 ? `${counted[0].name} holds` : `All ${counted.length} wallets hold`} what Dredda expects. Nothing is unaccounted for.
            </p>
          ) : (
            differing.map((r) => (
              <RadioCards
                key={r.id}
                label={
                  <span className={styles.listLabel}>
                    <span className={styles.h3}>{r.name}</span>
                    <span className={styles.caption}>
                      <Words text={gapWords(r.gap!, marked)} />
                    </span>
                  </span>
                }
                value={choices[r.id] ?? 'record'}
                onChange={(c) => setChoices((x) => ({ ...x, [r.id]: c }))}
                options={[
                  { value: 'add', title: 'Add the missing transactions', note: 'You remember what it was' },
                  { value: 'record', title: r.gap! < 0 ? 'Record as unaccounted spending' : 'Record as unaccounted money in', note: 'It shows in your unaccounted money report' },
                ]}
              />
            ))
          )}
          {recorded > 0 && (
            <dl className={styles.totals}>
              <div>
                <dt>Unaccounted spending</dt>
                <dd>
                  <Amount value={plan.spending} />
                </dd>
              </div>
              <div>
                <dt>Unaccounted money in</dt>
                <dd>
                  <Amount value={plan.moneyIn} />
                </dd>
              </div>
            </dl>
          )}
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <div className={styles.buttons}>
            <Button variant="secondary" block={false} onClick={() => setStep('count')}>
              Back
            </Button>
            <Button variant="accent" block={false} disabled={busy} onClick={() => void save()}>
              {busy ? 'Saving...' : recorded > 0 ? `Reconcile ${recorded} ${recorded === 1 ? 'wallet' : 'wallets'}` : 'Done'}
            </Button>
          </div>
        </>
      )}

      {step === 'done' && (
        <>
          <p className={styles.h3}>{recorded > 0 ? `${recorded} ${recorded === 1 ? 'wallet' : 'wallets'} reconciled` : 'Nothing to record'}</p>
          <p className={styles.muted}>
            {recorded > 0
              ? 'Each wallet now shows what you counted. What did not match is in your unaccounted money report, and you can revert this check in Balance checks.'
              : 'Your wallets hold what Dredda expects, or you chose to add what is missing.'}
          </p>
          {plan.toAdd.length > 0 && (
            <ul className={styles.countList}>
              {plan.toAdd.map((r) => (
                <li key={r.id} className={styles.countRow}>
                  <span className={styles.listLabel}>
                    <span className={styles.strong}>{r.name}</span>
                    <span className={styles.caption}>
                      <Words text={gapWords(r.gap!, marked)} />
                    </span>
                  </span>
                  <ButtonLink href={`/new?type=${r.gap! < 0 ? 'expense' : 'income'}&wallet=${r.id}&amount=${Math.round(Math.abs(r.gap!))}`} variant="secondary" block={false}>
                    Add it
                  </ButtonLink>
                </li>
              ))}
            </ul>
          )}
          <div className={styles.buttons}>
            <ButtonLink href="/settings/balance-check" variant="secondary" block={false}>
              See balance checks
            </ButtonLink>
            <PressLink href="/settings/unaccounted" className={styles.redLink}>
              Open the unaccounted money report
            </PressLink>
          </div>
        </>
      )}
      {toast}
    </div>
  );
}
