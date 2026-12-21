'use client';

import { useEffect, useState } from 'react';
import { Check, Download, FileArchive, FileText } from 'lucide-react';
import {
  buildTransfer,
  fullBackup,
  EXPORT_RANGES,
  EXPORT_SETS,
  exportCounts,
  exportName,
  loadExport,
  sizeWords,
  toCsv,
  useLedgerLookups,
  useWalletWriter,
  xlsx,
  zip,
  type ExportCounts,
  type ExportFormat,
  type ExportRange,
  type ExportSet,
} from '@/src/entities/Money';
import { useProfile } from '@/src/entities/Session';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { useSettings } from '@/src/core/shared/firestore/queries';
import { exportPdf } from '@/src/features/ShareEntries';
import { Button, Checkbox, PressButton, Select } from '@/src/shared/ui';
import styles from './Settings.module.css';

const FORMATS: { id: ExportFormat; label: string }[] = [
  { id: 'csv', label: 'CSV' },
  { id: 'excel', label: 'Excel' },
  { id: 'pdf', label: 'PDF' },
];
/** Written into a Full backup's manifest (package.json's version). */
const APP_VERSION = '0.1.0';
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function countLine(s: ExportSet, c: ExportCounts | null): string {
  if (!c) return 'Counting...';
  if (s === 'transactions') return plural(c.transactions, 'record');
  if (s === 'baskets') return `${plural(c.baskets, 'basket')}, ${plural(c.items, 'item')}`;
  if (s === 'wallets') return plural(c.wallets, 'wallet');
  if (s === 'budgets') return plural(c.months, 'month');
  return plural(c.checks, 'count');
}

interface Ready {
  name: string;
  line: string;
  blob: Blob;
}

/** Export data (design page Settings, section 4): choose, then download. */
export function ExportSection() {
  const { names, loading } = useLedgerLookups();
  const { user } = useFirebaseUser();
  const profile = useProfile();
  const { data: settings } = useSettings();
  const { run, busy, error, preview } = useWalletWriter();
  const [sets, setSets] = useState<ExportSet[]>(['transactions', 'baskets', 'wallets']);
  const [range, setRange] = useState<ExportRange>('all');
  const [format, setFormat] = useState<ExportFormat>('csv');
  // Counted for one range: shown only while that range is chosen.
  const [counted, setCounted] = useState<{ range: ExportRange; counts: ExportCounts } | null>(null);
  const counts = counted?.range === range ? counted.counts : null;
  const [ready, setReady] = useState<Ready | null>(null);
  const uid = preview ? null : (user?.uid ?? null);

  useEffect(() => {
    if (preview === null || (!preview && !uid)) return;
    let live = true;
    exportCounts(uid, range, new Date())
      .then((c) => live && setCounted({ range, counts: c }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [preview, uid, range]);

  if (loading) return <div className={styles.loading} aria-label="Loading your records" />;

  const toggle = (s: ExportSet, on: boolean) => setSets((x) => (on ? EXPORT_SETS.map((e) => e.id).filter((id) => id === s || x.includes(id)) : x.filter((y) => y !== s)));
  const period = EXPORT_RANGES.find((r) => r.value === range)!.label.toLowerCase();

  const make = async () => {
    const now = new Date();
    const build = async (u: string | null, ctx: Parameters<typeof loadExport>[4]) => {
      const data = await loadExport(u, sets, range, now, ctx, names, settings?.timezone || undefined);
      const base = exportName(now);
      if (format === 'pdf') {
        const bytes = await exportPdf(sets, data, period, profile.name, now, (id) => (id ? names.wallet(id) : ''));
        return { name: `${base}.pdf`, line: `${plural(sets.length, 'part')}, `, bytes, type: 'application/pdf' };
      }
      if (format === 'excel') return { name: `${base}.xlsx`, line: `${plural(data.tables.length, 'sheet')}, `, bytes: xlsx(data.tables), type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
      const enc = new TextEncoder();
      if (data.tables.length === 1) return { name: `${base}-${data.tables[0].name}.csv`, line: `${plural(data.tables[0].rows.length, 'row')}, `, bytes: enc.encode(toCsv(data.tables[0])), type: 'text/csv' };
      return { name: `${base}.zip`, line: `${data.tables.length} CSV files, `, bytes: zip(data.tables.map((t) => ({ name: `${t.name}.csv`, bytes: enc.encode(toCsv(t)) })), now), type: 'application/zip' };
    };
    // The sample has no account to read: it builds from the sample records.
    const made = preview ? { ok: true, value: await build(null, null) } : await run((u, ctx) => build(u, ctx));
    if (!made.ok || !made.value) return;
    const f = made.value;
    setReady({ name: f.name, line: f.line + sizeWords(f.bytes.length), blob: new Blob([f.bytes as BlobPart], { type: f.type }) });
  };

  const backup = async () => {
    // The sample has no records to read: its backup is the format with nothing in it.
    const made = preview
      ? { ok: true, value: await buildTransfer({ docs: [], exportId: crypto.randomUUID(), exportedAt: new Date(), appVersion: APP_VERSION, dredda: true }) }
      : await run((u) => fullBackup(u, APP_VERSION));
    if (!made.ok || !made.value) return;
    const b = made.value;
    const records = b.manifest.files.reduce((n, f) => n + f.count, 0);
    setReady({ name: b.fileName, line: `${plural(records, 'record')} in ${plural(b.manifest.files.length, 'file')}, ` + sizeWords(b.zip.length), blob: new Blob([b.zip as BlobPart], { type: 'application/zip' }) });
  };

  const download = () => {
    if (!ready) return;
    const url = URL.createObjectURL(ready.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = ready.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (ready)
    return (
      <div className={styles.form}>
        <span className={styles.doneIcon} aria-hidden>
          <Check size={22} />
        </span>
        <p className={styles.doneTitle}>Your export is ready</p>
        <div className={styles.fileCard}>
          <FileText size={20} className={styles.redIcon} aria-hidden />
          <span className={styles.listLabel}>
            <span>{ready.name}</span>
            <span className={styles.caption}>{ready.line}</span>
          </span>
        </div>
        <div className={styles.buttons}>
          <Button variant="accent" block={false} onClick={download}>
            <Download size={18} aria-hidden /> Download
          </Button>
          <Button variant="secondary" block={false} onClick={() => setReady(null)}>
            Export something else
          </Button>
        </div>
      </div>
    );

  return (
    <div className={styles.form}>
      <fieldset className={styles.fieldset}>
        <legend className={styles.label}>What to export</legend>
        <ul className={styles.countList}>
          {EXPORT_SETS.map((s) => (
            <li key={s.id} className={styles.exportRow}>
              <Checkbox checked={sets.includes(s.id)} onChange={(on) => toggle(s.id, on)} label={s.label} />
              <span className={styles.listLabel} aria-hidden>
                <span>{s.label}</span>
                <span className={styles.caption}>{countLine(s.id, counts)}</span>
              </span>
            </li>
          ))}
        </ul>
      </fieldset>
      <Select label="Dates" showLabel className={styles.walletPick} value={range} options={EXPORT_RANGES} onChange={setRange} />
      <fieldset className={styles.fieldset}>
        <legend className={styles.label}>File type</legend>
        <div role="radiogroup" aria-label="File type" className={styles.choicePair}>
          {FORMATS.map((f) => (
            <PressButton key={f.id} role="radio" aria-checked={format === f.id} className={`${styles.chip} ${format === f.id ? styles.chipOn : ''}`} onClick={() => setFormat(f.id)}>
              {f.label}
            </PressButton>
          ))}
        </div>
      </fieldset>
      <p className={styles.caption}>
        {format === 'pdf' ? 'A PDF is for reading and printing. To import your records again, export a CSV or Excel file.' : 'Every transaction keeps its ID, so you can import this file again without making repeats.'}
      </p>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <Button variant="accent" block={false} className={styles.save} disabled={sets.length === 0} loading={busy} onClick={make}>
        Export
      </Button>

      <section aria-labelledby="full-backup" className={styles.form}>
        <h3 id="full-backup" className={styles.h3}>
          Full backup
        </h3>
        <p className={styles.muted}>Every money record you have, all time, in one zip: wallets, entries, baskets, debts, investments, exchanges and the rest, each with its ID. Bring it back with Import data, Your Dreda data.</p>
        <Button variant="secondary" block={false} loading={busy} onClick={() => void backup()}>
          <FileArchive size={18} aria-hidden /> Make a full backup
        </Button>
      </section>
    </div>
  );
}
