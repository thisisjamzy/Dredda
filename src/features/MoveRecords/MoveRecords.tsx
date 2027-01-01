'use client';

// Shown once, in place of Home, to someone whose records are still in the
// old shape (ledger kit L8). It starts by itself and asks nothing: one bar,
// then Dredda opens (James, 1 January 2027). The old records are never
// changed, so stopping at any moment loses nothing.

import { useEffect, useRef, useState } from 'react';
import { fillLedger, prepareAccount, saveFile, type MoveAnswers, type MoveStage, type Prepared } from '@/src/entities/Money';
import { Refused } from '@/src/core/ledger/store';
import { Button, PressButton } from '@/src/shared/ui';
import styles from './MoveRecords.module.css';

const APP_VERSION = '1.0.0';
const TRIES = 3;

/** How much of the bar each part has: where it starts, and where it ends. */
const PART: Record<'gathering' | MoveStage, [number, number]> = { gathering: [0, 20], clearing: [20, 25], writing: [25, 80], reading: [80, 90], proving: [90, 96], opening: [96, 99] };

/** Only on the computer of whoever has an answers file for their own move: it is asked for first. Never set on the live app. */
const ASKS_FOR_ANSWERS = process.env.NEXT_PUBLIC_MOVE_ANSWERS === 'true';

type State = { at: 'running' } | { at: 'offline' } | { at: 'stopped'; why: string; report: string | null };
class NotReady extends Error {
  constructor(readonly prepared: Prepared) {
    super('Some of your records do not add up the same way after the update, so nothing was changed.');
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** One at a time in this browser, however many tabs are open. */
const alone = (uid: string, run: () => Promise<void>) => (navigator.locks ? navigator.locks.request(`dredda-move-${uid}`, run) : run());

export function MoveRecords({ uid, name }: { uid: string; name: string }) {
  const [answers, setAnswers] = useState<MoveAnswers | null>(ASKS_FOR_ANSWERS ? null : {});
  const [state, setState] = useState<State>({ at: 'running' });
  const [share, setShare] = useState(0);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!answers) return;
    let on = true;
    const to = (part: keyof typeof PART, done: number) => {
      const [from, end] = PART[part];
      // It never goes back, not even when a part is tried again.
      if (on) setShare((was) => Math.max(was, Math.floor(from + (end - from) * Math.min(1, done))));
    };
    const once = async () => {
      const { work } = await prepareAccount(uid, name, APP_VERSION, (n) => to('gathering', n));
      if (!on) return;
      const p = work(answers);
      if (!p.ready) throw new NotReady(p);
      await fillLedger(uid, p, null, (stage, done, total) => to(stage, total ? done / total : 0));
    };
    const run = async () => {
      for (let n = 1; on; n++) {
        try {
          await once();
          // The ledger is open: LedgerGate shows the app as soon as it hears so.
          if (on) setShare(100);
          return;
        } catch (e) {
          if (!on) return;
          if (!navigator.onLine) return setState({ at: 'offline' });
          if (e instanceof NotReady || n >= TRIES) {
            const rules = (e as { code?: string } | null)?.code === 'permission-denied';
            return setState({ at: 'stopped', why: rules ? 'Dredda is still being updated on our side. Try again in a few minutes.' : e instanceof NotReady || e instanceof Refused ? e.message : 'One of your old records could not be read.', report: e instanceof NotReady ? (e.prepared.report?.text ?? null) : rules ? null : String((e as Error)?.stack ?? e) });
          }
          // Another phone may be doing it: give it time, and not the same time it gives us.
          await wait(4000 * n + Math.random() * 4000);
        }
      }
    };
    void alone(uid, run);
    return () => {
      on = false;
    };
  }, [uid, name, answers, round]);

  const again = () => {
    setState({ at: 'running' });
    setRound((n) => n + 1);
  };
  useEffect(() => {
    if (state.at !== 'offline') return;
    const back = () => again();
    window.addEventListener('online', back);
    return () => window.removeEventListener('online', back);
  }, [state.at]);

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/dredda-mark-colour.svg" alt="" className={styles.mark} />
        <h1 className={styles.h1}>{state.at === 'stopped' ? 'The update did not finish' : 'Updating Dredda'}</h1>
        {!answers ? (
          <ChooseAnswers onChosen={setAnswers} />
        ) : state.at === 'stopped' ? (
          <>
            <p className={styles.problem} role="alert">
              {state.why}
            </p>
            <p className={styles.quiet}>Your records are safe, exactly as they were.</p>
            <Button onClick={again}>Try again</Button>
            {state.report && (
              <PressButton className={styles.link} onClick={() => saveFile('dredda-update-report.md', new TextEncoder().encode(state.report!), 'text/markdown')}>
                Save what was found
              </PressButton>
            )}
          </>
        ) : (
          <div className={styles.progress}>
            <progress className={styles.bar} value={share} max={100} aria-label="Updating Dredda" />
            <p className={styles.quiet} role="status">
              {state.at === 'offline' ? 'Waiting for a connection. It goes on by itself.' : 'This happens once and takes about a minute. Keep Dredda open.'}
            </p>
          </div>
        )}
      </div>
    </main>
  );
}

function ChooseAnswers({ onChosen }: { onChosen: (a: MoveAnswers) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState(false);
  const read = async (file: File | undefined) => {
    if (!file) return;
    try {
      const a = JSON.parse(await file.text()) as unknown;
      if (!a || typeof a !== 'object' || Array.isArray(a)) throw new Error();
      onChosen(a as MoveAnswers);
    } catch {
      setProblem(true);
    }
  };
  return (
    <>
      <p>Choose the answers file for this account. The update starts as soon as it is read.</p>
      <Button onClick={() => input.current?.click()}>Choose the answers file</Button>
      <input ref={input} type="file" accept=".json,application/json" className={styles.hidden} aria-label="Choose the answers file" onChange={(e) => void read(e.target.files?.[0])} />
      {problem && (
        <p className={styles.problem} role="alert">
          That file could not be read.
        </p>
      )}
    </>
  );
}
