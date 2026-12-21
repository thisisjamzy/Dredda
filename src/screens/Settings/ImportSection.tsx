'use client';

import { useRef, useState, type DragEvent } from 'react';
import { Check, Download, FileText, Upload, X } from 'lucide-react';
import {
  amount,
  checkRows,
  csvFile,
  existingEntries,
  fileLine,
  guessFields,
  IMPORT_FIELDS,
  IMPORT_TEMPLATE,
  importRows,
  notifyImportFinished,
  forgetImportMessage,
  matchProblem,
  readRows,
  rowsToAdd,
  skippedWords,
  spanWords,
  undoImport,
  useEntryOptions,
  useWalletWriter,
  withNewCategories,
  newCategoryKey,
  type NewCategory,
  type CheckedRows,
  type CsvFile,
  type ImportField,
  type ImportRow,
  type RowProblem,
} from '@/src/entities/Money';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { Button, ButtonLink, IconButton, PressButton, Select } from '@/src/shared/ui';
import { StepBar } from './StepBar';
import styles from './Settings.module.css';

type Step = 'file' | 'match' | 'check' | 'done';
const STEPS: { id: Step; label: string }[] = [
  { id: 'file', label: 'File' },
  { id: 'match', label: 'Match' },
  { id: 'check', label: 'Check' },
  { id: 'done', label: 'Done' },
];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NONE = '';

const todayParts = () => {
  const d = new Date();
  return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() };
};
const clock = (m: number | null) => (m === null ? '' : `, ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Import data (design page Settings, section 3): file, match, check, done. */
export function ImportSection() {
  const { loading, look, timeZone } = useEntryOptions(new Date().toISOString().slice(0, 10));
  const { user } = useFirebaseUser();
  const { run, busy, error, preview } = useWalletWriter();
  const [step, setStep] = useState<Step>('file');
  const [file, setFile] = useState<CsvFile | null>(null);
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const [fields, setFields] = useState<ImportField[]>([]);
  const [walletId, setWalletId] = useState<string>(NONE);
  const [checked, setChecked] = useState<{ rows: CheckedRows; problems: RowProblem[]; newCategories: NewCategory[] } | null>(null);
  const [creating, setCreating] = useState<Set<string>>(new Set());
  const [added, setAdded] = useState<Set<number>>(new Set());
  const [reading, setReading] = useState(false);
  const [result, setResult] = useState<{ rows: ImportRow[]; batchId: string | null; undone: boolean } | null>(null);
  const [progress, setProgress] = useState(0);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  if (loading) return <div className={styles.loading} aria-label="Loading your wallets" />;
  // Frozen wallets can be matched by name (their rows are listed, not
  // added); only an open wallet can take the rows with no wallet.
  const allWallets = look.wallets;
  const wallets = allWallets.filter((w) => !w.frozen);
  const walletName = (id: string) => allWallets.find((w) => w.id === id)?.name ?? 'a wallet';

  const open = async (f: File | undefined) => {
    if (!f) return;
    setFileProblem(null);
    if (!/\.(csv|txt)$/i.test(f.name) && f.type !== 'text/csv') return setFileProblem('Choose a CSV file. In a spreadsheet, use Save as, then CSV.');
    const read = csvFile(f.name, await f.text());
    if (!read) return setFileProblem('This file has no rows under its first line. Check it and try again.');
    setFile(read);
    setFields(guessFields(read.headers));
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void open(e.dataTransfer.files[0]);
  };

  const hasWalletColumn = fields.includes('wallet');
  const problem = file ? matchProblem(fields, walletId !== NONE) : null;

  const check = async () => {
    if (!file) return;
    setReading(true);
    const read = readRows(file, fields, { wallets: allWallets, categories: look.categories, fallbackWalletId: walletId || null, today: todayParts() });
    try {
      const existing = await existingEntries(preview ? null : (user?.uid ?? null), read.rows.map((r) => r.day), timeZone);
      setChecked({ rows: checkRows(read.rows, existing), problems: read.problems, newCategories: read.newCategories });
      setCreating(new Set(read.newCategories.map(newCategoryKey)));
      setAdded(new Set());
      setStep('check');
    } catch {
      setFileProblem('What is already in Dredda could not be read. Check your connection and try again.');
    } finally {
      setReading(false);
    }
  };

  const toAdd = checked ? rowsToAdd(checked.rows, added) : [];
  const save = async () => {
    setProgress(0);
    const { ok, value } = await run(async (uid, ctx) => {
      const used = new Set(toAdd.flatMap((r) => (r.newCategory ? [newCategoryKey(r.newCategory)] : [])));
      const rows = await withNewCategories(uid, toAdd, (checked?.newCategories ?? []).filter((c) => creating.has(newCategoryKey(c)) && used.has(newCategoryKey(c))));
      const batchId = await importRows(uid, rows, ctx, timeZone, setProgress);
      // The rows are in: a failed message must not undo that.
      await notifyImportFinished(uid, batchId, toAdd.length).catch((e) => console.error('[notifications] import message failed', e));
      return batchId;
    });
    if (!ok) return;
    setResult({ rows: toAdd, batchId: value, undone: false });
    setStep('done');
  };
  const undo = async () => {
    if (!result) return;
    const { ok } = await run(async (uid, ctx) => {
      if (!result.batchId) return;
      await undoImport(uid, result.batchId, ctx);
      await forgetImportMessage(uid, result.batchId).catch((e) => console.error('[notifications] removing the import message failed', e));
    });
    if (ok) setResult({ ...result, undone: true });
  };
  const again = () => {
    setStep('file');
    setFile(null);
    setChecked(null);
    setResult(null);
  };

  return (
    <div className={styles.form}>
      <StepBar steps={STEPS} step={step} />

      {step === 'file' && (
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
            <span className={styles.strong}>Drop a CSV file here</span>
            <PressButton className={styles.redLink} onClick={() => input.current?.click()}>
              or choose one from your device
            </PressButton>
            <input ref={input} type="file" accept=".csv,text/csv" className={styles.hidden} aria-label="Choose a CSV file" onChange={(e) => void open(e.target.files?.[0])} />
          </div>
          {file && (
            <div className={styles.fileCard}>
              <FileText size={20} className={styles.redIcon} aria-hidden />
              <span className={styles.listLabel}>
                <span>{file.name}</span>
                <span className={styles.caption}>{fileLine(file)}</span>
              </span>
              <IconButton icon={X} label={`Remove ${file.name}`} onClick={() => setFile(null)} />
            </div>
          )}
          {fileProblem && (
            <p className={styles.error} role="alert">
              {fileProblem}
            </p>
          )}
          <p className={styles.caption}>Each row needs a date, an amount and a wallet. An ID column stops the same row being added twice. Category and note are optional.</p>
          <PressButton className={styles.redLink} onClick={() => download('dredda-import-template.csv', IMPORT_TEMPLATE)}>
            <Download size={16} aria-hidden /> Download the template
          </PressButton>
          <Button variant="accent" block={false} className={styles.save} disabled={!file} onClick={() => setStep('match')}>
            Match the columns
          </Button>
        </>
      )}

      {step === 'match' && file && (
        <>
          <p>We matched your columns to Dredda. Change any that look wrong.</p>
          <div className={styles.matchTable} role="table" aria-label="Columns">
            <div role="row" className={`${styles.matchRow} ${styles.matchHead}`}>
              <span role="columnheader">In your file</span>
              <span role="columnheader" className={styles.wideOnlyCell}>
                Example
              </span>
              <span role="columnheader">In Dredda</span>
            </div>
            {file.headers.map((h, i) => {
              const example = file.rows.find((r) => r[i])?.[i] ?? '';
              return (
                <div role="row" key={i} className={styles.matchRow}>
                  <span role="cell" className={styles.listLabel}>
                    <span className={styles.strong}>{h || `Column ${i + 1}`}</span>
                    <span className={`${styles.caption} ${styles.phoneOnlyCell}`}>{example || 'Empty'}</span>
                  </span>
                  <span role="cell" className={`${styles.caption} ${styles.wideOnlyCell}`}>
                    {example || 'Empty'}
                  </span>
                  <span role="cell">
                    <Select label={`${h || `Column ${i + 1}`} in Dredda`} value={fields[i]} options={IMPORT_FIELDS.map((f) => ({ value: f.id, label: f.label }))} onChange={(v) => setFields((x) => x.map((y, j) => (j === i ? v : y)))} />
                  </span>
                </div>
              );
            })}
          </div>
          <Select
            label={hasWalletColumn ? 'Rows with no wallet go into' : 'Every row goes into'}
            showLabel
            className={styles.walletPick}
            value={walletId}
            options={[{ value: NONE, label: hasWalletColumn ? 'None, show them as problems' : 'Choose a wallet' }, ...wallets.map((w) => ({ value: w.id, label: w.name }))]}
            onChange={setWalletId}
          />
          {(problem || fileProblem) && (
            <p className={styles.error} role="alert">
              {problem ?? fileProblem}
            </p>
          )}
          <div className={styles.buttons}>
            <Button variant="secondary" block={false} onClick={() => setStep('file')}>
              Back
            </Button>
            <Button variant="accent" block={false} disabled={Boolean(problem)} loading={reading} onClick={check}>
              Check the rows
            </Button>
          </div>
        </>
      )}

      {step === 'check' && checked && (
        <>
          <dl className={styles.importFigures}>
            <div>
              <dt>New</dt>
              <dd className={styles.figure}>{checked.rows.fresh.length}</dd>
              <dd className={styles.caption}>Will be added</dd>
            </div>
            <div>
              <dt>Already in Dredda</dt>
              <dd className={styles.figure}>{checked.rows.already.length}</dd>
              <dd className={styles.caption}>Same ID, skipped</dd>
            </div>
            <div>
              <dt>Look like repeats</dt>
              <dd className={`${styles.figure} ${checked.rows.repeats.length ? styles.red : ''}`}>{checked.rows.repeats.length}</dd>
              <dd className={styles.caption}>Same date, amount and wallet</dd>
            </div>
            <div>
              <dt>Problems</dt>
              <dd className={styles.figure}>{checked.problems.length}</dd>
              <dd className={styles.caption}>{checked.problems.length ? 'Left out, see below' : 'Every row can be read'}</dd>
            </div>
          </dl>

          {checked.rows.repeats.length > 0 && (
            <section aria-labelledby="repeats" className={styles.form}>
              <div className={styles.listLabel}>
                <h3 id="repeats" className={styles.h3}>
                  Check {checked.rows.repeats.length === 1 ? 'this row' : `these ${checked.rows.repeats.length} rows`}
                </h3>
                <p className={styles.muted}>They match transactions you already have. Skip them, or add them if they really happened twice.</p>
              </div>
              <ul className={styles.countList}>
                {checked.rows.repeats.map((r) => {
                  const on = added.has(r.line);
                  const [, m, d] = r.day.split('-').map(Number);
                  return (
                    <li key={r.line} className={styles.repeatRow}>
                      <span className={styles.listLabel}>
                        <span className={styles.strong}>{r.name}</span>
                        <span className={styles.caption}>
                          {amount(r.amount)}, {d} {MONTHS[m - 1]}
                          {clock(r.minutes)}, {walletName(r.walletId)}
                        </span>
                        <span className={`${styles.caption} ${styles.red}`}>{r.importId ? 'Already in Dredda with no ID' : 'Already in Dredda'}</span>
                      </span>
                      <span role="radiogroup" aria-label={`${r.name}, ${d} ${MONTHS[m - 1]}`} className={styles.choicePair}>
                        {[false, true].map((add) => (
                          <PressButton
                            key={String(add)}
                            role="radio"
                            aria-checked={on === add}
                            className={`${styles.chip} ${on === add ? styles.chipOn : ''}`}
                            onClick={() =>
                              setAdded((s) => {
                                const n = new Set(s);
                                if (add) n.add(r.line);
                                else n.delete(r.line);
                                return n;
                              })
                            }
                          >
                            {add ? 'Add it' : 'Skip'}
                          </PressButton>
                        ))}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {checked.newCategories.length > 0 && (
            <section aria-labelledby="new-categories" className={styles.form}>
              <div className={styles.listLabel}>
                <h3 id="new-categories" className={styles.h3}>
                  {checked.newCategories.length === 1 ? 'A category Dredda does not have' : `${checked.newCategories.length} categories Dredda does not have`}
                </h3>
                <p className={styles.muted}>Create {checked.newCategories.length === 1 ? 'it' : 'each one'}, or leave the category blank on {checked.newCategories.length === 1 ? 'its rows' : 'their rows'}.</p>
              </div>
              <ul className={styles.countList}>
                {checked.newCategories.map((c) => {
                  const k = newCategoryKey(c);
                  const on = creating.has(k);
                  return (
                    <li key={k} className={styles.repeatRow}>
                      <span className={styles.listLabel}>
                        <span className={styles.strong}>{c.name}</span>
                        <span className={styles.caption}>{c.type}</span>
                      </span>
                      <span role="radiogroup" aria-label={c.name} className={styles.choicePair}>
                        {[true, false].map((make) => (
                          <PressButton
                            key={String(make)}
                            role="radio"
                            aria-checked={on === make}
                            className={`${styles.chip} ${on === make ? styles.chipOn : ''}`}
                            onClick={() =>
                              setCreating((s) => {
                                const n = new Set(s);
                                if (make) n.add(k);
                                else n.delete(k);
                                return n;
                              })
                            }
                          >
                            {make ? 'Create it' : 'Leave blank'}
                          </PressButton>
                        ))}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {checked.rows.frozen.length > 0 && (
            <section aria-labelledby="frozen" className={styles.form}>
              <h3 id="frozen" className={styles.h3}>
                {plural(checked.rows.frozen.length, 'row')} for a frozen wallet
              </h3>
              <ul className={styles.problemList}>
                {checked.rows.frozen.slice(0, 20).map((r) => (
                  <li key={r.line}>
                    Line {r.line}: {r.name}, {amount(r.amount)}, {walletName(r.walletId)}
                    {r.transfer ? ` to ${walletName(r.transfer.toWalletId)}` : ''}
                  </li>
                ))}
                {checked.rows.frozen.length > 20 && <li>And {checked.rows.frozen.length - 20} more.</li>}
              </ul>
              <p className={styles.caption}>A frozen wallet takes no entries, so these are left out. Unfreeze the wallet and import the file again: the rows already added are skipped by their ID.</p>
            </section>
          )}

          {checked.problems.length > 0 && (
            <section aria-labelledby="problems" className={styles.form}>
              <h3 id="problems" className={styles.h3}>
                {plural(checked.problems.length, 'row')} cannot be read
              </h3>
              <ul className={styles.problemList}>
                {checked.problems.slice(0, 20).map((p) => (
                  <li key={p.line}>
                    Line {p.line}: {p.message}
                  </li>
                ))}
                {checked.problems.length > 20 && <li>And {checked.problems.length - 20} more.</li>}
              </ul>
              <p className={styles.caption}>They are left out. Fix them in the file and import it again: the rows already added are skipped by their ID.</p>
            </section>
          )}

          {(error || busy) && (
            <p className={styles.error} role={error ? 'alert' : 'status'}>
              {error ?? `Adding ${progress} of ${toAdd.length}...`}
            </p>
          )}
          <div className={styles.buttons}>
            <Button variant="secondary" block={false} disabled={busy} onClick={() => setStep('match')}>
              Back
            </Button>
            <Button variant="accent" block={false} disabled={busy || toAdd.length === 0} onClick={() => save()}>
              {toAdd.length === 0 ? 'Nothing to import' : `Import ${plural(toAdd.length, 'transaction')}`}
            </Button>
          </div>
        </>
      )}

      {step === 'done' && result && checked && (
        <DoneStep result={result} checked={checked} walletName={walletName} busy={busy} error={error} onUndo={() => void undo()} onAgain={again} />
      )}
    </div>
  );
}

function DoneStep({
  result,
  checked,
  walletName,
  busy,
  error,
  onUndo,
  onAgain,
}: {
  result: { rows: ImportRow[]; undone: boolean };
  checked: { rows: CheckedRows; problems: RowProblem[]; newCategories: NewCategory[] };
  walletName: (id: string) => string;
  busy: boolean;
  error: string | null;
  onUndo: () => void;
  onAgain: () => void;
}) {
  const rows = result.rows;
  const walletIds = [...new Set(rows.map((r) => r.walletId))];
  const inWords = walletIds.length === 1 ? walletName(walletIds[0]) : `${walletIds.length} wallets`;
  const repeatsSkipped = checked.rows.repeats.length - (rows.length - checked.rows.fresh.length);
  const unplanned = rows.filter((r) => r.direction === 'Outflow').length;
  if (result.undone)
    return (
      <>
        <p className={styles.h3}>The import is undone</p>
        <p className={styles.muted}>The {plural(rows.length, 'transaction')} it added are deleted and {inWords} is back to where it was.</p>
        <Button variant="accent" block={false} className={styles.save} onClick={onAgain}>
          Import another file
        </Button>
      </>
    );
  return (
    <>
      <span className={styles.doneIcon} aria-hidden>
        <Check size={22} />
      </span>
      <p className={styles.doneTitle}>{plural(rows.length, 'transaction')} added</p>
      <p className={styles.muted}>
        {rows.length === 1 ? 'It is' : 'They are'} in {inWords}, {spanWords(rows.map((r) => r.day))}. {skippedWords(checked.rows.already.length, repeatsSkipped, checked.problems.length, checked.rows.frozen.length)}
      </p>
      {unplanned > 0 && (
        <p className={styles.caption}>
          {unplanned === rows.length ? (rows.length === 1 ? 'It has' : 'They have') : `${unplanned} of them have`} no basket yet, so {unplanned === 1 ? 'it counts' : 'they count'} as unplanned spending until you give {unplanned === 1 ? 'it' : 'them'} one.
        </p>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <PressButton className={styles.redLink} loading={busy} onClick={onUndo}>
        Undo this import
      </PressButton>
      <div className={styles.buttons}>
        <ButtonLink href="/transactions" variant="accent" block={false}>
          See your transactions
        </ButtonLink>
        <Button variant="secondary" block={false} onClick={onAgain}>
          Done
        </Button>
      </div>
    </>
  );
}
