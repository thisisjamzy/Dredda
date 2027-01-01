'use client';

// "We are moving your records" (ledger kit L8): shown once, in place of
// Home, to someone whose records are still in the old shape. A backup
// first, then everything is worked out and checked, and only then moved.
// The old records are never changed.

import { useEffect, useState } from 'react';
import { prepareAccount, saveFile, type FileMade, type MoveAnswers, type Prepared } from '@/src/entities/Money';
import { Button } from '@/src/shared/ui';
import { FileRow, PreparedCard, Progress, useFill } from './FillSteps';
import styles from './MoveRecords.module.css';

const APP_VERSION = '1.0.0';

type Read = { at: 'reading' } | { at: 'failed'; why: string } | { at: 'read'; backup: FileMade; empty: boolean; work: (a: MoveAnswers) => Prepared; prepared: Prepared; answers: MoveAnswers };

export function MoveRecords({ uid, name }: { uid: string; name: string }) {
  const [read, setRead] = useState<Read>({ at: 'reading' });
  const [tries, setTries] = useState(0);
  const [saved, setSaved] = useState(false);
  const { state, fill, reset } = useFill(null);

  useEffect(() => {
    let on = true;
    prepareAccount(uid, name, APP_VERSION).then(
      (r) => on && setRead({ at: 'read', ...r, prepared: r.work({}), answers: {} }),
      (e: Error) => on && setRead({ at: 'failed', why: navigator.onLine ? e.message : 'You are offline. Your records are read from the server, so this waits for a connection.' }),
    );
    return () => {
      on = false;
    };
  }, [uid, name, tries]);

  // Nothing to look after: it is simply set up.
  const empty = read.at === 'read' && read.empty && read.prepared.ready ? read.prepared : null;
  useEffect(() => {
    if (empty) void fill(uid, empty);
    // Once: `fill` runs one at a time by itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empty, uid]);

  const again = () => {
    reset();
    setRead({ at: 'reading' });
    setTries((n) => n + 1);
  };

  if (read.at === 'read' && empty && state.at !== 'stopped')
    return (
      <Page title="Setting up your records">
        <p className={styles.quiet} role="status">
          This takes a moment.
        </p>
      </Page>
    );

  return (
    <Page title="We are moving your records">
      <p>Dredda keeps its records in a new and simpler way, so every wallet, basket and debt adds up by itself. Yours are moved once. What you have now is not changed or deleted.</p>
      {read.at === 'reading' && (
        <p className={styles.quiet} role="status">
          Reading everything you have...
        </p>
      )}
      {read.at === 'failed' && (
        <>
          <p className={styles.problem} role="alert">
            {read.why}
          </p>
          <Button onClick={again}>Try again</Button>
        </>
      )}
      {read.at === 'read' && state.at === 'running' && <Progress state={state} />}
      {read.at === 'read' && state.at === 'done' && (
        <p className={styles.strong} role="status">
          Your records have moved. Opening Dredda...
        </p>
      )}
      {read.at === 'read' && state.at === 'stopped' && (
        <>
          <p className={styles.problem} role="alert">
            {state.why}
          </p>
          <Button onClick={again}>Try again</Button>
        </>
      )}
      {read.at === 'read' && state.at === 'ready' && (
        <>
          <section className={styles.stack} aria-labelledby="move-backup">
            <h2 id="move-backup" className={styles.h2}>
              1. Keep a backup
            </h2>
            <FileRow
              name={read.backup.name}
              line={`${read.backup.records} records, everything you have today`}
              onSave={() => {
                saveFile(read.backup.name, read.backup.bytes, 'application/zip');
                setSaved(true);
              }}
            />
          </section>
          <section className={styles.stack} aria-labelledby="move-check">
            <h2 id="move-check" className={styles.h2}>
              2. What will move
            </h2>
            <PreparedCard p={read.prepared} answers={read.answers} onAnswers={(a) => setRead({ ...read, answers: a, prepared: read.work(a) })} />
          </section>
          <section className={styles.stack} aria-labelledby="move-go">
            <h2 id="move-go" className={styles.h2}>
              3. Move them
            </h2>
            <p className={styles.quiet}>It takes about a minute. Every record is read back and every figure checked again before Dredda opens.</p>
            <Button onClick={() => void fill(uid, read.prepared)} disabled={!read.prepared.ready || !saved}>
              Move my records
            </Button>
            {!saved && <p className={styles.quiet}>Download the backup first.</p>}
          </section>
        </>
      )}
    </Page>
  );
}

function Page({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/dredda-mark-colour.svg" alt="" className={styles.mark} />
        <h1 className={styles.h1}>{title}</h1>
        {children}
      </div>
    </main>
  );
}
