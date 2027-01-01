'use client';

// Import data, "A Dredda or Dreda backup": a full backup brought into a
// ledger with nothing in it yet. The same steps and checks as the move.

import { useRef, useState } from 'react';
import { FileArchive, Upload } from 'lucide-react';
import { useLedgerData } from '@/src/core/ledger/client';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { prepareFile, type MoveAnswers, type Prepared } from '@/src/entities/Money';
import { usePreview } from '@/src/shared/lib/usePreview';
import { Button, PressButton } from '@/src/shared/ui';
import { PreparedCard, Progress, useFill } from './FillSteps';
import styles from './MoveRecords.module.css';

export function BringBackup() {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const l = useLedgerData();
  const ledger = l.status === 'ready' ? l : null;
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array; prepared: Prepared; answers: MoveAnswers } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const { state, fill, reset } = useFill(ledger?.ledger.id ?? null);
  const who = { uid: user?.uid ?? 'preview', name: user?.displayName ?? '' };
  const used = Boolean(ledger?.book.active.length || ledger?.book.wallets.some((w) => w.visibility === 'visible'));

  const open = async (f: File | undefined) => {
    if (!f) return;
    setProblem(null);
    setFile(null);
    setReading(true);
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const p = await prepareFile(bytes, {}, who);
      if ('problem' in p) setProblem(p.problem);
      else setFile({ name: f.name, bytes, prepared: p, answers: {} });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'That file could not be read.');
    } finally {
      setReading(false);
    }
  };
  const answer = async (answers: MoveAnswers) => {
    if (!file) return;
    const p = await prepareFile(file.bytes, answers, who);
    if (!('problem' in p)) setFile({ ...file, prepared: p, answers });
  };

  if (used && state.at === 'ready')
    return (
      <div className={styles.stack}>
        <p className={styles.strong}>A backup goes into an empty Dredda</p>
        <p className={styles.quiet}>You already have wallets or entries here, and mixing them with a backup would count money twice. To look at a backup, sign in with an account that has nothing in it yet.</p>
      </div>
    );
  return (
    <div className={styles.stack}>
      {state.at === 'running' && <Progress state={state} />}
      {state.at === 'done' && (
        <p className={styles.strong} role="status">
          Everything in the backup is here, and every record was checked.
        </p>
      )}
      {state.at === 'stopped' && (
        <>
          <p className={styles.problem} role="alert">
            {state.why}
          </p>
          <Button block={false} onClick={reset}>
            Try again
          </Button>
        </>
      )}
      {state.at === 'ready' && (
        <>
          <div className={styles.drop} onDragOver={(e) => e.preventDefault()} onDrop={(e) => (e.preventDefault(), void open(e.dataTransfer.files[0]))}>
            <Upload size={24} aria-hidden />
            <span className={styles.strong}>{reading ? 'Reading the backup...' : 'Drop the backup here'}</span>
            <PressButton className={styles.link} onClick={() => input.current?.click()}>
              or choose it from your device
            </PressButton>
            <input ref={input} type="file" accept=".zip,application/zip" className={styles.hidden} aria-label="Choose the backup" onChange={(e) => void open(e.target.files?.[0])} />
          </div>
          {problem && (
            <p className={styles.problem} role="alert">
              {problem}
            </p>
          )}
          {file && (
            <>
              <div className={styles.file}>
                <FileArchive size={20} aria-hidden />
                <span className={styles.fileText}>
                  <span>{file.name}</span>
                  <span className={styles.quiet}>Made {new Date(file.prepared.exportedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}, unchanged since</span>
                </span>
              </div>
              <PreparedCard p={file.prepared} answers={file.answers} onAnswers={(a) => void answer(a)} />
              <Button block={false} disabled={!file.prepared.ready || preview !== false || !user} onClick={() => user && void fill(user.uid, file.prepared)}>
                Bring it in
              </Button>
            </>
          )}
          <p className={styles.quiet}>A full backup from Settings, Export data, or the zip that Dreda&apos;s Move to Dredda makes. Use it exactly as it was made.</p>
        </>
      )}
    </div>
  );
}
