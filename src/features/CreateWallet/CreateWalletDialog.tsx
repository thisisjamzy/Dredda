'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check } from 'lucide-react';
import { BlockChoice, createWallet, fcfa, ToneChoice, TypeChoice, UseChoice, useWalletWriter, WalletCard, type WalletView } from '@/src/entities/Money';
import { Button, Dialog, PressButton, TextField } from '@/src/shared/ui';
import { spring } from '@/src/shared/motion/tokens';
import { amountOf, canContinue, detailProblems, emptyDraft, withName, withType, type Draft } from './model';
import styles from './CreateWallet.module.css';

type Props = {
  open: boolean;
  onClose: () => void;
  wallets: WalletView[];
  /** After "See all wallets": the new wallet's id (null in the preview). */
  onSeeAll: (id: string | null) => void;
};

const STEPS = ['Details', 'Money', 'Check'] as const;

/** New wallet in three steps (details, money, check), with the card drawn
 *  as it fills in, then "ready". A page of its own on phones. */
export function CreateWalletDialog({ open, onClose, wallets, onSeeAll }: Props) {
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  // The new wallet's id from the start: the card shows its real wallet number, never all zeros (James, 29 December 2026).
  const [newId, setNewId] = useState(() => crypto.randomUUID());
  const [tried, setTried] = useState(false);
  const [created, setCreated] = useState<{ id: string | null; name: string; amount: number } | null>(null);
  const { run, busy, error, clearError, baseCurrency } = useWalletWriter();
  const problems = detailProblems(draft, wallets);
  const amount = amountOf(draft.amount);

  const reset = () => {
    setStep(0);
    setDraft(emptyDraft());
    setNewId(crypto.randomUUID());
    setTried(false);
    setCreated(null);
    clearError();
  };
  const close = () => {
    onClose();
    reset();
  };
  const next = () => {
    if (step === 0 && !canContinue(problems)) {
      setTried(true);
      return;
    }
    setStep((s) => Math.min(2, s + 1));
  };
  const save = async () => {
    const { ok, value } = await run((uid) =>
      createWallet(uid, {
        id: newId,
        name: draft.name,
        shortName: draft.shortName,
        type: draft.type,
        startingBalance: amount,
        use: draft.use,
        tone: draft.tone,
        colour: draft.colour,
        blocked: draft.blocked,
        currency: baseCurrency || 'XAF',
      }),
    );
    if (ok) setCreated({ id: value, name: draft.name.trim(), amount });
  };

  const card = (
    <WalletCard
      id={newId}
      name={draft.name.trim()}
      type={draft.type}
      balance={amount}
      tone={draft.tone}
      colour={draft.colour}
      pattern={draft.blocked || draft.type === 'Savings Account' ? 'growth' : 'coin'}
      size="lg"
    />
  );

  if (created)
    return (
      <Dialog open={open} onClose={close} title={`${created.name} is ready`} header={false}>
        <div className={styles.done}>
          <div className={styles.doneCard}>{card}</div>
          <h2 className={styles.doneTitle}>{created.name} is ready</h2>
          <p className={styles.muted}>It holds {fcfa(created.amount)}. You can start adding entries now.</p>
          <div className={styles.doneActions}>
            <Button variant="secondary" onClick={reset}>
              Create another
            </Button>
            <Button
              onClick={() => {
                onSeeAll(created.id);
                close();
              }}
            >
              See all wallets
            </Button>
          </div>
        </div>
      </Dialog>
    );

  return (
    <Dialog open={open} onClose={close} title="New wallet" wide phone="page">
      <ol className={styles.steps}>
        {STEPS.map((label, i) => (
          <li key={label} className={`${styles.step} ${i <= step ? styles.stepOn : ''}`} aria-current={i === step ? 'step' : undefined}>
            <span className={styles.stepDot}>{i < step ? <Check size={14} aria-hidden /> : i + 1}</span>
            {label}
            <span className={styles.stepBar} aria-hidden>
              <motion.span className={styles.stepFill} initial={false} animate={{ scaleX: i <= step ? 1 : 0 }} transition={spring} />
            </span>
          </li>
        ))}
      </ol>

      <div className={`${styles.layout} ${step === 2 ? styles.checking : ''}`}>
        <div className={styles.form}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={step} className={styles.stepBody} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.16 }}>
              {step === 0 && (
                <>
                  <div className={styles.names}>
                    <TextField label="Wallet name" value={draft.name} onChange={(e) => setDraft(withName(draft, e.target.value))} error={tried ? problems.name : null} autoComplete="off" />
                    <TextField
                      label="Abbreviation"
                      value={draft.shortName}
                      maxLength={5}
                      onChange={(e) => setDraft({ ...draft, shortName: e.target.value.toUpperCase(), shortEdited: true })}
                      hint="Change it if you like."
                      error={tried ? problems.shortName : null}
                      autoComplete="off"
                    />
                  </div>
                  <TypeChoice value={draft.type} onChange={(t) => setDraft(withType(draft, t))} />
                </>
              )}
              {step === 1 && (
                <>
                  <TextField
                    label="How much is in it now?"
                    inputMode="decimal"
                    value={draft.amount}
                    placeholder="0"
                    onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
                    hint="Counted once, as the starting amount. After that, only income, expenses and transfers change it."
                    suffix="FCFA"
                  />
                  <UseChoice value={draft.use} onChange={(use) => setDraft({ ...draft, use })} />
                  {draft.type !== 'Savings Account' && <BlockChoice blocked={draft.blocked} onChange={(blocked) => setDraft({ ...draft, blocked })} />}
                </>
              )}
              {step === 2 && (
                <div className={styles.check}>
                  <section>
                    <div className={styles.checkHead}>
                      <h3>Details</h3>
                      <PressButton className={styles.edit} onClick={() => setStep(0)}>
                        Edit
                      </PressButton>
                    </div>
                    <dl className={styles.facts}>
                      <div>
                        <dt>Name</dt>
                        <dd>{draft.name.trim()}</dd>
                      </div>
                      <div>
                        <dt>Abbreviation</dt>
                        <dd>{draft.shortName.trim()}</dd>
                      </div>
                      <div>
                        <dt>Type</dt>
                        <dd>{draft.type}</dd>
                      </div>
                    </dl>
                  </section>
                  <section>
                    <div className={styles.checkHead}>
                      <h3>Money</h3>
                      <PressButton className={styles.edit} onClick={() => setStep(1)}>
                        Edit
                      </PressButton>
                    </div>
                    <dl className={styles.facts}>
                      <div>
                        <dt>In it now</dt>
                        <dd>{fcfa(amount)}</dd>
                      </div>
                      <div>
                        <dt>Used for</dt>
                        <dd>{draft.use ?? 'Not said'}</dd>
                      </div>
                      <div>
                        <dt>Can you spend it?</dt>
                        <dd>{draft.blocked || draft.type === 'Savings Account' ? 'No, it counts as savings' : 'Yes'}</dd>
                      </div>
                    </dl>
                  </section>
                  {error && (
                    <p className={styles.error} role="alert">
                      {error}
                    </p>
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
        <aside className={styles.preview} aria-label="How the card will look">
          {card}
          <ToneChoice value={draft.tone} colour={draft.colour} onChange={(tone, colour) => setDraft({ ...draft, tone, colour, toneEdited: true })} />
        </aside>
      </div>

      <div className={styles.actions}>
        {step > 0 ? (
          <Button variant="secondary" block={false} onClick={() => setStep((s) => s - 1)} disabled={busy}>
            Back
          </Button>
        ) : (
          <span />
        )}
        {step < 2 ? (
          <Button block={false} onClick={next}>
            Continue
          </Button>
        ) : (
          <Button block={false} onClick={save} loading={busy}>
            Create wallet
          </Button>
        )}
      </div>
    </Dialog>
  );
}
