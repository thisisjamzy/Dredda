'use client';

// What the move and a backup being brought in share: what was worked out,
// anything that needs an answer, the writing as it goes, and the report.

import { useRef, useState } from 'react';
import { AlertTriangle, Check, Download, FileText, Upload } from 'lucide-react';
import { fillLedger, saveFile, type MoveAnswers, type MoveStage, type Prepared } from '@/src/entities/Money';
import { Button, PressButton, Select } from '@/src/shared/ui';
import styles from './MoveRecords.module.css';

const STAGE: Record<MoveStage, string> = {
  clearing: 'Clearing what an earlier try left',
  writing: 'Saving your records',
  reading: 'Reading every record back',
  proving: 'Checking every figure again',
  opening: 'Opening Dredda',
};

export type Filling = { at: 'ready' } | { at: 'running'; stage: MoveStage; done: number; total: number } | { at: 'stopped'; why: string } | { at: 'done' };

/** Runs it once, and says where it is. */
export function useFill(from: string | null) {
  const [state, setState] = useState<Filling>({ at: 'ready' });
  const running = useRef(false);
  const fill = async (uid: string, p: Prepared) => {
    if (running.current) return;
    running.current = true;
    setState({ at: 'running', stage: 'clearing', done: 0, total: 0 });
    try {
      await fillLedger(uid, p, from, (stage, done, total) => setState({ at: 'running', stage, done, total }));
      setState({ at: 'done' });
    } catch (e) {
      const rules = (e as { code?: string } | null)?.code === 'permission-denied';
      const offline = typeof navigator !== 'undefined' && !navigator.onLine;
      setState({ at: 'stopped', why: offline ? 'The connection was lost. Nothing was opened, and your records are as they were. Try again when you are online.' : rules ? 'The database is not ready for this version of Dredda yet, so nothing was written. Your records are as they were. Try again in a few minutes.' : e instanceof Error ? e.message : 'Something went wrong. Nothing was opened, and your records are as they were.' });
    } finally {
      running.current = false;
    }
  };
  return { state, fill, reset: () => setState({ at: 'ready' }) };
}

export function Progress({ state }: { state: Extract<Filling, { at: 'running' }> }) {
  const share = state.total ? state.done / state.total : null;
  return (
    <div className={styles.progress} role="status">
      <p className={styles.strong}>{STAGE[state.stage]}</p>
      <progress className={styles.bar} {...(share === null ? {} : { value: share, max: 1 })} aria-label={STAGE[state.stage]} />
      <p className={styles.quiet}>{state.total ? `${state.done} of ${state.total} records. ` : ''}Keep Dredda open until this is finished.</p>
    </div>
  );
}

/** What was found, and what stops it when something does. */
export function PreparedCard({ p, answers, onAnswers }: { p: Prepared; answers: MoveAnswers; onAnswers: (a: MoveAnswers) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const needed = p.questions.filter((q) => q.needed);
  const f = p.filling;
  const read = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    try {
      const a = JSON.parse(await file.text()) as unknown;
      if (!a || typeof a !== 'object' || Array.isArray(a)) throw new Error();
      // What was answered here stays, unless the file answers it too.
      onAnswers({ ...answers, ...(a as MoveAnswers), walletOf: { ...answers.walletOf, ...(a as MoveAnswers).walletOf } });
    } catch {
      setProblem('That file could not be read. Choose the answers file made for this move.');
    }
  };
  const counts: [string, number][] = [
    ['Wallets', f.wallets.length],
    ['Entries', f.entries.filter((e) => e.status === 'active').length],
    ['Baskets', f.baskets.filter((b) => b.visibility !== 'deleted').length],
    ['Items', f.items.filter((i) => i.visibility !== 'deleted').length],
    ['Balance checks', f.checks.length],
  ];
  return (
    <div className={styles.stack}>
      <dl className={styles.figures}>
        {counts.map(([label, n]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{n}</dd>
          </div>
        ))}
      </dl>
      {p.report && p.ready && (
        <p className={styles.good}>
          <Check size={18} aria-hidden />
          <span>Every wallet, debt, plan and payment matches what you have now{p.report.text.includes('## Differences\n\nNone.') ? '.' : ', or differs for a reason the report gives.'}</span>
        </p>
      )}
      {!p.ready && (
        <section className={styles.stop} aria-labelledby="move-stop">
          <h3 id="move-stop" className={styles.strong}>
            <AlertTriangle size={18} aria-hidden /> {needed.length ? `${needed.length} ${needed.length === 1 ? 'question needs' : 'questions need'} an answer first` : 'Some figures do not match'}
          </h3>
          <ul className={styles.list}>
            {needed.map((q) => (
              <li key={q.ids.join()}>
                {q.words}
                {q.kind === 'wallet_unknown' && (
                  <Select
                    label="Which wallet was it?"
                    className={styles.answer}
                    value={answers.walletOf?.[q.ids[0]] ?? ''}
                    options={[{ value: '', label: 'Choose a wallet' }, ...f.wallets.map((w) => ({ value: w.id, label: w.name }))]}
                    onChange={(w) => onAnswers({ ...answers, walletOf: { ...answers.walletOf, [q.ids[0]]: w } })}
                  />
                )}
              </li>
            ))}
            {p.failures.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <p className={styles.quiet}>Nothing has been changed. Dredda will not move anything while this is open.</p>
        </section>
      )}
      {p.questions.length > needed.length && (
        <details className={styles.more}>
          <summary>
            {p.questions.length - needed.length} {p.questions.length - needed.length === 1 ? 'thing' : 'things'} Dredda will assume
          </summary>
          <ul className={styles.list}>
            {p.questions
              .filter((q) => !q.needed)
              .map((q) => (
                <li key={q.ids.join() + q.kind}>
                  {q.words} {q.unless}
                </li>
              ))}
          </ul>
        </details>
      )}
      {p.what !== 'ledger-backup' && p.questions.length > 0 && (
        <>
          <PressButton className={styles.link} onClick={() => input.current?.click()}>
            <Upload size={18} aria-hidden /> Load an answers file
          </PressButton>
          <input ref={input} type="file" accept=".json,application/json" className={styles.hidden} aria-label="Choose the answers file" onChange={(e) => void read(e.target.files?.[0])} />
        </>
      )}
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      {p.report && (
        <PressButton className={styles.link} onClick={() => saveFile(`dredda-move-report-${p.exportedAt.slice(0, 10)}.md`, new TextEncoder().encode(p.report!.text), 'text/markdown')}>
          <FileText size={18} aria-hidden /> Save the full report
        </PressButton>
      )}
    </div>
  );
}

export function FileRow({ name, line, onSave }: { name: string; line: string; onSave: () => void }) {
  return (
    <div className={styles.file}>
      <FileText size={20} aria-hidden />
      <span className={styles.fileText}>
        <span>{name}</span>
        <span className={styles.quiet}>{line}</span>
      </span>
      <Button variant="secondary" block={false} onClick={onSave}>
        <Download size={18} aria-hidden /> Download
      </Button>
    </div>
  );
}
