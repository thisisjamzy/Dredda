'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Check, Clock, Heart, Lock } from 'lucide-react';
import { motion } from 'motion/react';
import { answered, finishCheckIn, nextCheckIn, questions, readCheckIns, snoozeCheckIn, thanksLine, type CheckIn } from '@/src/entities/CheckIn';
import { fcfa } from '@/src/entities/Money';
import { accountCreatedAt, firstName, markOnboarding } from '@/src/entities/Session';
import { reveal, revealFrom } from '@/src/shared/motion/tokens';
import { Button, ButtonLink, PressButton } from '@/src/shared/ui';
import { SkipLink, StartShell } from '@/src/widgets/StartShell';
import { useStartUser } from '../Start/useStartUser';
import { SAMPLE_CREATED, SAMPLE_START } from './sampleCheckIns';
import styles from './CheckIn.module.css';

type Step = 'loading' | 'none' | 'intro' | number | 'done';

/** The one to answer: the address's, else the earliest whose day has come (a
 *  check-in put off still opens from Settings). */
function pick(all: CheckIn[], id: string | null, now: Date): CheckIn | null {
  if (id) return all.find((c) => c.id === id && c.status === 'due') ?? null;
  return all.filter((c) => c.status === 'due' && c.dueAt <= now).sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())[0] ?? null;
}

/** The money check-in (build brief D2): the start, eight questions, and thanks. */
export function CheckInScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, preview } = useStartUser();
  const uid = preview ? null : (user?.uid ?? null);
  const keep = preview ? '?preview' : '';
  const [now] = useState(() => new Date());
  const [checkIn, setCheckIn] = useState<CheckIn | null>(null);
  const [created, setCreated] = useState<Date | null>(null);
  const [hasStart, setHasStart] = useState(false);
  const [step, setStep] = useState<Step>('loading');
  const [answers, setAnswers] = useState<Record<string, number | string>>({});
  const [next, setNext] = useState<Omit<CheckIn, 'id'> | null>(null);
  const [busy, setBusy] = useState(false);
  const qs = useMemo(() => questions(fcfa(50000)), []);
  const id = params.get('id');

  useEffect(() => {
    let live = true;
    if (preview) {
      const frame = requestAnimationFrame(() => {
        setCheckIn(SAMPLE_START);
        setCreated(SAMPLE_CREATED);
        setStep('intro');
      });
      return () => cancelAnimationFrame(frame);
    }
    if (!uid) return;
    Promise.all([readCheckIns(uid), accountCreatedAt(uid)])
      .then(([all, made]) => {
        if (!live) return;
        const c = pick(all, id, now);
        setCreated(made ?? now);
        setHasStart(all.some((x) => x.kind === 'start' && x.status === 'done'));
        setCheckIn(c);
        if (c) setStep('intro');
        // Nothing due: the last results, from Settings.
        else router.replace('/check-in/since');
      })
      .catch(() => live && setStep('none'));
    return () => {
      live = false;
    };
  }, [preview, uid, id, now, router]);

  const home = `/home${keep}`;
  const seen = () => uid && markOnboarding(uid, 'checkInSeenAt').catch(() => undefined);

  const notNow = async () => {
    if (uid && checkIn) await snoozeCheckIn(uid, checkIn, now).catch(() => undefined);
    await seen();
    router.push(home);
  };

  const finish = async (outcome: 'done' | 'skipped') => {
    if (!checkIn) return;
    setBusy(true);
    const after = outcome === 'done' ? { status: 'done' as const, answers } : { status: 'skipped' as const };
    const made = uid ? await finishCheckIn(uid, checkIn, created ?? now, after).catch(() => null) : nextCheckIn(created ?? now, checkIn);
    await seen();
    setBusy(false);
    if (outcome === 'skipped') return router.push(home);
    setNext(made);
    setStep('done');
  };

  if (step === 'loading' || step === 'none') {
    return (
      <StartShell>
        <p className={styles.muted}>{step === 'none' ? 'The check-in could not be loaded. Try again in a moment.' : 'Loading your check-in.'}</p>
        {step === 'none' && <ButtonLink href={home}>Go to Home</ButtonLink>}
      </StartShell>
    );
  }

  if (step === 'intro') {
    return (
      <StartShell skip={<SkipLink onClick={notNow}>Skip for now</SkipLink>}>
        <motion.div className={styles.stack} initial={revealFrom} animate={{ opacity: 1, y: 0, transition: reveal }}>
          <div className={styles.picture} aria-hidden>
            <span className={styles.heart}>
              <Heart size={24} />
            </span>
          </div>
          <h1 className={styles.title}>How do you feel about money right now?</h1>
          <p className={styles.lead}>
            8 quick questions, about 2 minutes. There are no right answers. {checkIn?.kind === 'start' ? 'In 3 months we will ask again, so you can see what has changed.' : 'Then you can see what has changed since you started.'}
          </p>
          <ul className={styles.promises}>
            <li>
              <Lock size={16} aria-hidden />
              Only our team sees your answers, never your amounts.
            </li>
            <li>
              <Clock size={16} aria-hidden />
              You can skip it now and find it later in Settings.
            </li>
          </ul>
          <div className={styles.pair}>
            <Button variant="outline" onClick={notNow}>
              Not now
            </Button>
            <Button onClick={() => setStep(0)}>Start</Button>
          </div>
        </motion.div>
      </StartShell>
    );
  }

  if (step === 'done') {
    const name = preview ? 'Ama' : firstName(user?.displayName);
    return (
      <StartShell>
        <motion.div className={`${styles.stack} ${styles.centre}`} initial={revealFrom} animate={{ opacity: 1, y: 0, transition: reveal }}>
          <span className={styles.tick} aria-hidden>
            <Check size={24} />
          </span>
          <h1 className={styles.title}>{name ? `Thank you, ${name}` : 'Thank you'}</h1>
          <p className={styles.lead}>{thanksLine(next, now)}</p>
          {checkIn?.kind !== 'start' && (hasStart || preview) ? (
            <ButtonLink href={`/check-in/since${keep}`}>See what has changed</ButtonLink>
          ) : (
            <ButtonLink href={home}>Go to Home</ButtonLink>
          )}
        </motion.div>
      </StartShell>
    );
  }

  const q = qs[step];
  const last = step === qs.length - 1;
  const value = answers[q.id];
  const canGo = q.kind === 'written' || typeof value === 'number';
  const options = q.kind === 'scale' ? ['Strongly disagree', 'Disagree', 'Not sure', 'Agree', 'Strongly agree'] : q.kind === 'choice' ? q.options : [];
  return (
    <StartShell>
      <div className={styles.progressRow}>
        <span className={styles.muted}>
          {step + 1} of {qs.length}
        </span>
        <span className={styles.track} aria-hidden>
          <motion.span className={styles.fill} initial={false} animate={{ scaleX: (step + 1) / qs.length }} transition={reveal} />
        </span>
        <SkipLink onClick={() => finish('skipped')} />
      </div>
      <motion.div key={q.id} className={styles.stack} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0, transition: reveal }}>
        <h1 className={styles.question} id={`${q.id}-text`}>
          {q.text}
        </h1>
        {q.kind === 'written' ? (
          <label className={styles.written}>
            <textarea
              className={styles.textarea}
              aria-labelledby={`${q.id}-text`}
              maxLength={q.max}
              rows={5}
              value={typeof value === 'string' ? value : ''}
              onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
            />
            <span className={styles.count}>
              {(typeof value === 'string' ? value.length : 0)} of {q.max}
            </span>
            <span className={styles.muted}>Optional</span>
          </label>
        ) : (
          <ul className={styles.options} role="radiogroup" aria-labelledby={`${q.id}-text`}>
            {options.map((label, i) => (
              <li key={label}>
                <button type="button" role="radio" aria-checked={value === i} className={`${styles.option} ${value === i ? styles.optionOn : ''}`} onClick={() => setAnswers((a) => ({ ...a, [q.id]: i }))}>
                  {label}
                  <span className={`${styles.radio} ${value === i ? styles.radioOn : ''}`} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className={styles.actions}>
          <PressButton className={styles.back} aria-label="Back" onClick={() => setStep(step === 0 ? 'intro' : step - 1)}>
            <ArrowLeft size={18} aria-hidden />
          </PressButton>
          <Button disabled={!canGo || (last && !answered(qs, answers))} loading={busy} onClick={() => (last ? finish('done') : setStep(step + 1))}>
            {last ? 'Finish' : 'Next'}
          </Button>
        </div>
      </motion.div>
    </StartShell>
  );
}
