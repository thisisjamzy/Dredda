'use client';

import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Check, Download, FileArchive, Info, Upload, X } from 'lucide-react';
import {
  bringIn,
  checkImport,
  COLLECTION_LABEL,
  decodeForFirestore,
  encodeTransferValue,
  finishImport,
  keepImport,
  planWrites,
  proofCsv,
  proveImport,
  readDreddaHolds,
  readImportRecord,
  readTransferPackage,
  rebuildStats,
  undoDredaImport,
  useWalletWriter,
  WRITE_ORDER,
  type DreddaHolds,
  type HeldDoc,
  type ImportCheck,
  type ImportRecord,
  type Proof,
  type TransferPackage,
} from '@/src/entities/Money';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { DEFAULT_TIME_ZONE } from '@/src/core/viewmodels/transactionTime';
import { Button, Checkbox, IconButton, PressButton } from '@/src/shared/ui';
import { StepBar } from './StepBar';
import styles from './Settings.module.css';

type Step = 'file' | 'check' | 'bring' | 'done';
const STEPS: { id: Step; label: string }[] = [
  { id: 'file', label: 'File' },
  { id: 'check', label: 'Check' },
  { id: 'bring', label: 'Bring in' },
  { id: 'done', label: 'Done' },
];
const EMPTY: DreddaHolds & { record: ImportRecord | null } = { timeZone: null, currency: null, docs: [], record: null };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** What the plan would leave in Dredda, for the sample (?preview), where nothing is written. */
const heldAfter = (writes: { path: string; collection: string; data: Record<string, unknown> }[]): HeldDoc[] =>
  writes.map((w) => {
    const parts = w.path.split('/');
    return { path: w.path, collection: w.collection, id: parts[parts.length - 1], parentId: parts.length > 2 ? parts[parts.length - 3] : null, encoded: encodeTransferValue(w.data) as HeldDoc['encoded'] };
  });

interface Ran {
  batchId: string;
  proof: Proof;
  record: ImportRecord | null;
  kept: boolean;
  undone: boolean;
}

/** Bring your Dreda data: file, check, bring in, done (with the proof and Undo). */
export function DredaImport() {
  const { run, busy, error, preview } = useWalletWriter();
  const { user } = useFirebaseUser();
  const uid = preview ? null : (user?.uid ?? null);
  // An earlier import not yet kept or undone: one that stopped half way, or a page closed before choosing.
  const [earlier, setEarlier] = useState<ImportRecord | null>(null);
  const [step, setStep] = useState<Step>('file');
  const [name, setName] = useState<string | null>(null);
  const [pkg, setPkg] = useState<TransferPackage | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [held, setHeld] = useState<typeof EMPTY>(EMPTY);
  const [check, setCheck] = useState<ImportCheck | null>(null);
  const [alongside, setAlongside] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; stage: string }>({ done: 0, total: 0, stage: '' });
  const [ran, setRan] = useState<Ran | null>(null);
  const [read, setRead] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!uid) return;
    let on = true;
    readImportRecord(uid).then(
      (r) => on && setEarlier(r?.undoable ? r : null),
      () => {}, // Offline: the Check step reads it again.
    );
    return () => {
      on = false;
    };
  }, [uid]);

  const open = async (f: File | undefined) => {
    if (!f) return;
    setProblem(null);
    setPkg(null);
    if (!/\.zip$/i.test(f.name)) return setProblem('Choose the zip Dreda made. In Dreda, open Settings, Data, and choose Download under Move to Dredda.');
    setReading(true);
    const result = await readTransferPackage(new Uint8Array(await f.arrayBuffer()));
    setReading(false);
    setName(f.name);
    if (!result.ok) return setProblem(result.problem);
    setPkg(result.pkg);
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void open(e.dataTransfer.files[0]);
  };

  const toCheck = async () => {
    if (!pkg) return;
    setReading(true);
    setProblem(null);
    const { ok, value } = await run((uid) => readDreddaHolds(uid));
    setReading(false);
    if (!ok) return;
    const h = value ?? EMPTY;
    setHeld(h);
    setCheck(checkImport(pkg, h, { timeZone: DEFAULT_TIME_ZONE }));
    setAlongside(false);
    setStep('check');
  };

  const blocked = Boolean(check && (check.blockers.length > 0 || held.record?.undoable || (check.alongside && !alongside)));

  const bring = async () => {
    if (!pkg || !check) return;
    const batchId = crypto.randomUUID();
    setStep('bring');
    const docs = decodeForFirestore(pkg);
    if (preview) {
      const plan = planWrites(docs, check, 'sample', batchId);
      const proof = proveImport({ manifest: pkg.manifest, rows: pkg.rows, after: heldAfter(plan.writes), now: new Date() });
      setRan({ batchId, proof, record: null, kept: false, undone: false });
      return setStep('done');
    }
    const { ok, value } = await run(async (uid) => {
      const plan = planWrites(docs, check, uid, batchId);
      setProgress({ done: 0, total: plan.writes.length, stage: 'Bringing in' });
      await bringIn(uid, pkg, plan, batchId, held, (done, total) => setProgress({ done, total, stage: 'Bringing in' }));
      setProgress((p) => ({ ...p, stage: 'Working out the figures again' }));
      await rebuildStats(uid, check.fresh ? pkg.manifest.timeZone : (held.timeZone ?? undefined));
      setProgress((p) => ({ ...p, stage: 'Checking everything arrived' }));
      const after = await readDreddaHolds(uid);
      const proof = proveImport({ manifest: pkg.manifest, rows: pkg.rows, after: after.docs, now: new Date() });
      await finishImport(uid, proof, false);
      return { proof, record: (await readDreddaHolds(uid)).record };
    });
    if (!ok || !value) {
      // What was written stays marked with the batch: the File step offers to undo it.
      const left = uid ? await readImportRecord(uid).catch(() => null) : null;
      setEarlier(left?.undoable ? left : null);
      return setStep(left?.undoable ? 'file' : 'check');
    }
    setRan({ batchId, proof: value.proof, record: value.record, kept: false, undone: false });
    setStep('done');
  };

  const keep = async () => {
    if (!ran) return;
    const { ok } = await run(async (uid) => {
      if (!ran.proof.ok) await finishImport(uid, ran.proof, true);
      await keepImport(uid);
    });
    if (ok) setRan({ ...ran, kept: true });
  };
  const undo = async () => {
    if (!ran) return;
    const { ok } = await run(async (uid) => {
      if (ran.record) await undoDredaImport(uid, ran.record, (done) => setProgress({ done, total: 0, stage: 'Taking it out' }));
    });
    if (ok) setRan({ ...ran, undone: true });
  };
  const undoEarlier = async () => {
    if (!earlier) return;
    const { ok } = await run((id) => undoDredaImport(id, earlier));
    if (ok) setEarlier(null);
  };
  const keepEarlier = async () => {
    const { ok } = await run((id) => keepImport(id));
    if (ok) setEarlier(null);
  };
  const again = () => {
    setStep('file');
    setPkg(null);
    setName(null);
    setCheck(null);
    setRan(null);
    setRead(false);
  };

  const total = pkg ? pkg.rows.length : 0;
  const kept = check ? Object.values(check.notWritten).reduce((n, x) => n + x, 0) : 0;
  const toWrite = total - kept - (check?.skip.length ?? 0);
  // One line per older-shape record, its problems together.
  const older = check ? [...new Set(check.older.map((o) => o.path))].map((path) => ({ path, what: check.older.filter((o) => o.path === path).map((o) => o.message.split('): ')[1]?.replace(/\.$/, '') ?? o.message) })) : [];
  return (
    <div className={styles.form}>
      <StepBar steps={STEPS} step={step} />

      {step === 'file' && earlier && <EarlierImport record={earlier} busy={busy} error={error} onKeep={() => void keepEarlier()} onUndo={() => void undoEarlier()} />}

      {step === 'file' && !earlier && (
        <>
          <div
            className={`${styles.drop} ${dragging ? styles.dropOn : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={drop}
          >
            <Upload size={24} className={styles.redIcon} aria-hidden />
            <span className={styles.strong}>Drop the zip from Dreda here</span>
            <PressButton className={styles.redLink} onClick={() => input.current?.click()}>
              or choose it from your device
            </PressButton>
            <input ref={input} type="file" accept=".zip,application/zip" className={styles.hidden} aria-label="Choose the zip from Dreda" onChange={(e) => void open(e.target.files?.[0])} />
          </div>
          {pkg && name && (
            <div className={styles.fileCard}>
              <FileArchive size={20} className={styles.redIcon} aria-hidden />
              <span className={styles.listLabel}>
                <span>{name}</span>
                <span className={styles.caption}>
                  {plural(total, 'record')} in {plural(pkg.manifest.files.length, 'file')}, every one unchanged since Dreda made it
                </span>
              </span>
              <IconButton icon={X} label={`Remove ${name}`} onClick={() => setPkg(null)} />
            </div>
          )}
          {(problem || error) && (
            <p className={styles.error} role="alert">
              {problem ?? error}
            </p>
          )}
          <p className={styles.caption}>In Dreda, open Settings, Data, and choose Download under Move to Dredda. It makes one zip with every money record you have. Use it as it is: Dredda checks nothing in it was changed.</p>
          <Button variant="accent" block={false} className={styles.save} disabled={!pkg} loading={reading} onClick={() => void toCheck()}>
            Check the file
          </Button>
        </>
      )}

      {step === 'check' && check && pkg && (
        <>
          <dl className={styles.importFigures}>
            {WRITE_ORDER.filter((c) => check.counts[c]).map((c) => (
              <div key={c}>
                <dt>{COLLECTION_LABEL[c] ?? c}</dt>
                <dd className={styles.figure}>{check.counts[c]}</dd>
                {check.notWritten[c] ? <dd className={styles.caption}>Kept in the import record</dd> : null}
              </div>
            ))}
          </dl>
          <p className={styles.muted}>
            Exported from Dreda on {new Date(pkg.manifest.exportedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}, time zone {pkg.manifest.timeZone}, currency {pkg.manifest.currency.default ?? 'not set'}.
            {check.fresh ? ' Dredda takes the same time zone and currency.' : ''}
          </p>

          {check.warnings.length > 0 && (
            <section aria-labelledby="dreda-warnings" className={styles.form}>
              <h3 id="dreda-warnings" className={styles.h3}>
                What Dreda noticed
              </h3>
              <ul className={styles.problemList}>
                {check.warnings.map((w, i) => (
                  <li key={i}>{w.words}</li>
                ))}
              </ul>
              <p className={styles.caption}>Nothing is changed or left out because of these.</p>
            </section>
          )}

          {check.older.length > 0 && (
            <section aria-labelledby="dreda-older" className={styles.form}>
              <h3 id="dreda-older" className={styles.h3}>
                {plural(older.length, 'record')} in an older shape
              </h3>
              <ul className={styles.problemList}>
                {older.slice(0, 20).map((o) => (
                  <li key={o.path}>
                    {o.path}: {o.what.join('; ')}.
                  </li>
                ))}
                {older.length > 20 && <li>And {older.length - 20} more.</li>}
              </ul>
              <p className={styles.caption}>They were made before Dreda asked for every field it asks for now. They come across as they are.</p>
            </section>
          )}

          {check.archive.length > 0 && (
            <p className={styles.note}>
              <Info size={18} aria-hidden />
              <span>
                {check.archive.map((a) => a.name).join(', ')} {check.archive.length === 1 ? 'has' : 'have'} no entries in Dredda and the same name as one from Dreda, so {check.archive.length === 1 ? 'it is' : 'they are'} archived rather than kept twice. Undo puts {check.archive.length === 1 ? 'it' : 'them'} back.
              </span>
            </p>
          )}

          {check.replaced.length > 0 && (
            <p className={styles.note}>
              <Info size={18} aria-hidden />
              <span>Dreda&apos;s exchange rates take the place of Dredda&apos;s for {check.replaced.map((p) => p.split('/')[1]).join(', ')}. The next daily update brings today&apos;s rates again, and Undo puts back the ones from before.</span>
            </p>
          )}

          {check.managed.map((m) => (
            <p key={m.path} className={styles.note}>
              <Info size={18} aria-hidden />
              <span>
                Dreda and Dredda each made their own {m.name} {m.path.startsWith('goals/') ? 'basket' : 'category'}, so they become one, with Dreda&apos;s details.
                {m.items + m.entries > 0 ? ` What you already have in it stays: ${[m.items && plural(m.items, 'item'), m.entries && (m.entries === 1 ? '1 entry' : `${m.entries} entries`)].filter(Boolean).join(' and ')}.` : ''} Undo puts Dredda&apos;s back.
              </span>
            </p>
          ))}

          {check.alongside && (
            <section aria-labelledby="dreda-alongside" className={styles.form}>
              <h3 id="dreda-alongside" className={styles.h3}>
                Dredda already has records
              </h3>
              <p className={styles.muted}>None of them is in the file, so Dreda&apos;s can come in beside them.</p>
              {check.doubles.length > 0 && (
                <ul className={styles.problemList}>
                  {check.doubles.map((d) => (
                    <li key={d.path}>
                      {d.path} looks like {d.held}: same day ({d.day}), amount ({d.amount}) and wallet.
                    </li>
                  ))}
                </ul>
              )}
              <Checkbox checked={alongside} onChange={setAlongside} hideLabel={false} label="Bring them in alongside" />
            </section>
          )}

          {(check.blockers.length > 0 || held.record?.undoable) && (
            <section aria-labelledby="dreda-stops" className={styles.form}>
              <h3 id="dreda-stops" className={styles.h3}>
                What stops the import
              </h3>
              <ul className={styles.problemList}>
                {held.record?.undoable && <li>Your last Dreda import can still be undone. Keep it or undo it first.</li>}
                {check.blockers.slice(0, 50).map((b, i) => (
                  <li key={i}>{b.message}</li>
                ))}
                {check.blockers.length > 50 && <li>And {check.blockers.length - 50} more.</li>}
              </ul>
              <p className={styles.caption}>Nothing has been written. Fix these, in Dreda or in Dredda, and check the file again.</p>
            </section>
          )}

          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <div className={styles.buttons}>
            <Button variant="secondary" block={false} onClick={() => setStep('file')}>
              Back
            </Button>
            <Button variant="accent" block={false} disabled={blocked} onClick={() => void bring()}>
              {toWrite === 0 ? 'Everything is already here' : `Bring in ${plural(toWrite, 'record')}`}
            </Button>
          </div>
        </>
      )}

      {step === 'bring' && (
        <div className={styles.form} role="status">
          <p className={styles.h3}>{progress.stage || 'Bringing in'}</p>
          {progress.total > 0 && (
            <p className={styles.muted}>
              {progress.done} of {progress.total} written
            </p>
          )}
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
        </div>
      )}

      {step === 'done' && ran && pkg && <DoneStep ran={ran} pkg={pkg} busy={busy} error={error} read={read} onRead={setRead} onKeep={() => void keep()} onUndo={() => void undo()} onAgain={again} />}
    </div>
  );
}

/** An earlier import still open: finish with it before bringing in another file. */
function EarlierImport({ record, busy, error, onKeep, onUndo }: { record: ImportRecord; busy: boolean; error: string | null; onKeep: () => void; onUndo: () => void }) {
  const [read, setRead] = useState(false);
  const half = record.status !== 'done';
  const differences = record.differences ?? [];
  return (
    <section aria-labelledby="dreda-earlier" className={styles.form}>
      <h3 id="dreda-earlier" className={styles.h3}>
        {half ? 'Your last import did not finish' : 'Keep your last import?'}
      </h3>
      <p className={styles.muted}>
        {half
          ? 'Some of your Dreda records may be here and some not. Undo takes out what came in and puts everything back as it was, then you can bring the file in again.'
          : 'Your Dreda data is in Dredda. Keep it, or undo it to take every record out again. You need to choose before bringing in another file.'}
      </p>
      {!half && differences.length > 0 && (
        <>
          <ul className={styles.proofList}>
            {differences.map((d, i) => (
              <li key={i}>
                <span>{d.label}</span>
                <span className={styles.caption}>
                  Dreda {d.expected}, Dredda {d.got}
                </span>
              </li>
            ))}
          </ul>
          <Checkbox checked={read} onChange={setRead} hideLabel={false} label="I have read the differences and want to keep them" />
        </>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={styles.buttons}>
        <Button variant={half ? 'accent' : 'secondary'} block={false} loading={busy} onClick={onUndo}>
          Undo
        </Button>
        {!half && (
          <Button variant="accent" block={false} disabled={differences.length > 0 && !read} loading={busy} onClick={onKeep}>
            Keep this import
          </Button>
        )}
      </div>
    </section>
  );
}

function DoneStep({ ran, pkg, busy, error, read, onRead, onKeep, onUndo, onAgain }: { ran: Ran; pkg: TransferPackage; busy: boolean; error: string | null; read: boolean; onRead: (v: boolean) => void; onKeep: () => void; onUndo: () => void; onAgain: () => void }) {
  const p = ran.proof;
  if (ran.undone)
    return (
      <>
        <p className={styles.h3}>The import is undone</p>
        <p className={styles.muted}>Every record it brought in is deleted, and anything it archived or replaced is back.</p>
        <Button variant="accent" block={false} className={styles.save} onClick={onAgain}>
          Start again
        </Button>
      </>
    );
  return (
    <>
      {p.ok && (
        <span className={styles.doneIcon} aria-hidden>
          <Check size={22} />
        </span>
      )}
      <p className={styles.doneTitle}>{p.ok ? 'Everything matches' : `${plural(p.differences.length, 'difference')} to read`}</p>
      <p className={styles.muted}>
        {plural(p.lines.length, 'check')} of what Dredda now holds against what Dreda exported: counts, every wallet and debt, every month&apos;s totals, the stored figures and each kind of record read back.
      </p>
      {!p.ok && (
        <ul className={styles.proofList}>
          {p.differences.map((d, i) => (
            <li key={i}>
              <span>{d.label}</span>
              <span className={styles.caption}>
                Dreda {d.expected}, Dredda {d.got}
              </span>
            </li>
          ))}
        </ul>
      )}
      <PressButton className={styles.redLink} onClick={() => download(`dredda-import-${pkg.manifest.exportId.slice(0, 8)}.csv`, proofCsv(p, { exportId: pkg.manifest.exportId, batchId: ran.batchId, at: new Date() }))}>
        <Download size={16} aria-hidden /> Download the report
      </PressButton>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {ran.kept ? (
        <p className={styles.note}>
          <Check size={18} aria-hidden />
          <span>Kept. Your Dreda data is part of Dredda now.</span>
        </p>
      ) : (
        <>
          {!p.ok && <Checkbox checked={read} onChange={onRead} hideLabel={false} label="I have read the differences and want to keep them" />}
          <div className={styles.buttons}>
            <Button variant="secondary" block={false} loading={busy} onClick={onUndo}>
              Undo
            </Button>
            <Button variant="accent" block={false} disabled={!p.ok && !read} loading={busy} onClick={onKeep}>
              Keep this import
            </Button>
          </div>
        </>
      )}
    </>
  );
}
