'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { motion } from 'motion/react';
import { checkInTitle, longDate, readCheckIns, sinceYouStarted, type CheckIn } from '@/src/entities/CheckIn';
import { reveal, revealFrom, revealStep } from '@/src/shared/motion/tokens';
import { ButtonLink } from '@/src/shared/ui';
import { StartShell } from '@/src/widgets/StartShell';
import { useStartUser } from '../Start/useStartUser';
import { SAMPLE_DONE_START, SAMPLE_MONTH3 } from './sampleCheckIns';
import styles from './CheckIn.module.css';

type Pair = { start: CheckIn; latest: CheckIn } | { start: CheckIn | null; latest: null } | null;

/** Since you started (build brief D2): the latest check-in against the first. */
export function SinceScreen() {
  const { user, preview } = useStartUser();
  const uid = preview ? null : (user?.uid ?? null);
  const [pair, setPair] = useState<Pair | 'failed'>(null);
  const keep = preview ? '?preview' : '';

  useEffect(() => {
    let live = true;
    if (preview) {
      const frame = requestAnimationFrame(() => setPair({ start: SAMPLE_DONE_START, latest: SAMPLE_MONTH3 }));
      return () => cancelAnimationFrame(frame);
    }
    if (!uid) return;
    readCheckIns(uid)
      .then((all) => {
        if (!live) return;
        const done = all.filter((c) => c.status === 'done').sort((a, b) => (a.doneAt?.getTime() ?? 0) - (b.doneAt?.getTime() ?? 0));
        const start = done.find((c) => c.kind === 'start') ?? null;
        const latest = done.filter((c) => c !== start).at(-1) ?? null;
        setPair(start && latest ? { start, latest } : { start, latest: null });
      })
      .catch(() => live && setPair('failed'));
    return () => {
      live = false;
    };
  }, [preview, uid]);

  const home = <ButtonLink href={`/home${keep}`}>Back to Home</ButtonLink>;
  if (pair === null) return <StartShell>{<p className={styles.muted}>Loading your answers.</p>}</StartShell>;
  if (pair === 'failed' || !pair.latest) {
    return (
      <StartShell>
        <h1 className={styles.title}>Since you started</h1>
        <p className={styles.lead}>
          {pair === 'failed'
            ? 'Your answers could not be loaded. Try again in a moment.'
            : pair.start
              ? 'Your answers from the start are saved. After your 3-month check-in you will see here what has changed.'
              : 'There is nothing to compare yet. Your first check-in comes with your first start, and you can take it from Settings.'}
        </p>
        {home}
      </StartShell>
    );
  }

  const rows = sinceYouStarted(pair.start, pair.latest);
  return (
    <StartShell>
      <header className={styles.stack}>
        <h1 className={styles.title}>Since you started</h1>
        <p className={styles.muted}>
          {checkInTitle(pair.latest)}, compared with {longDate(pair.start.doneAt ?? pair.start.dueAt)}.
        </p>
      </header>
      <ul className={styles.since}>
        {rows.map((r, i) => (
          <motion.li key={r.id} className={styles.sinceRow} initial={revealFrom} animate={{ opacity: 1, y: 0, transition: { ...reveal, delay: i * revealStep } }}>
            <span className={styles.sinceHead}>
              <span>{r.text}</span>
              {r.better && (
                <span className={styles.better} aria-label="Better than at the start">
                  <ArrowUpRight size={12} aria-hidden />
                </span>
              )}
            </span>
            <span className={styles.barRow}>
              <span className={styles.barLabel}>Then</span>
              <span className={styles.barTrack}>
                <motion.span className={`${styles.bar} ${styles.barThen}`} initial={{ scaleX: 0 }} animate={{ scaleX: Math.max(0.04, r.then) }} transition={reveal} />
              </span>
            </span>
            <span className={styles.barRow}>
              <span className={styles.barLabel}>Now</span>
              <span className={styles.barTrack}>
                <motion.span className={`${styles.bar} ${styles.barNow}`} initial={{ scaleX: 0 }} animate={{ scaleX: Math.max(0.04, r.now) }} transition={{ ...reveal, delay: 0.1 }} />
              </span>
            </span>
            <span className={styles.muted}>{r.words}</span>
          </motion.li>
        ))}
      </ul>
      {home}
    </StartShell>
  );
}
