'use client';

// Download a report (design: Investments, section 6): the Download button on
// the title row opens this, anchored to it. A statement for any dates or a
// weekly report, as a PDF to download or share.

import { useState } from 'react';
import { Download } from 'lucide-react';
import { dayKeyOf, formStyles as styles, unit, type InvestmentSource, type Side } from '@/src/entities/Money';
import { AnchoredMenu, Button, DateField, IconButton, Segmented } from '@/src/shared/ui';
import { buildReport, type ReportKind } from './report';
import { reportPdf } from './reportPdf';
import own from './Schedule.module.css';

function save(bytes: Uint8Array, name: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ReportMenu({ source, side, now, member, anchorClass }: { source: InvestmentSource; side: Side; now: Date; member: string; anchorClass: string }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ReportKind>('statement');
  const first = dayKeyOf(side === 'put' ? (source.putPlan?.first ?? source.startDate) : (source.plan?.first ?? source.startDate));
  const today = dayKeyOf(now);
  const [from, setFrom] = useState(first);
  const [to, setTo] = useState(today);
  const [week, setWeek] = useState(today);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const make = async (share: boolean) => {
    setNote(null);
    if (kind === 'statement' && from > to) {
      setNote('The first day comes after the last one.');
      return;
    }
    const r = buildReport(source, side, now, { kind, from: kind === 'week' ? week : from, to, member, unit: unit() || 'FCFA' });
    if (!r) return;
    setBusy(true);
    try {
      const bytes = await reportPdf(r);
      const file = new File([bytes as BlobPart], r.fileName, { type: 'application/pdf' });
      if (share && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: r.title });
      else {
        save(bytes, r.fileName);
        if (share) setNote('Sharing is not available here, so the PDF was saved instead.');
      }
      if (!share) setOpen(false);
    } catch (caught) {
      // Closing the share sheet is not a problem.
      if (!(caught instanceof DOMException && caught.name === 'AbortError')) setNote('The PDF could not be made. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={anchorClass}>
      <IconButton icon={Download} label="Download a report" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)} />
      <AnchoredMenu open={open} onClose={() => setOpen(false)} label="Download a report" role="dialog" align="end" className={own.report}>
        <div className={styles.body}>
          <p className={styles.strong}>Download</p>
          <Segmented
            label="Which report"
            quiet
            value={kind}
            options={[
              { value: 'statement', label: 'Statement' },
              { value: 'week', label: 'Weekly report' },
            ]}
            onChange={setKind}
          />
          {kind === 'statement' ? (
            <div className={styles.pair}>
              <DateField label="From" value={from} onChange={setFrom} />
              <DateField label="To" value={to} onChange={setTo} align="end" />
            </div>
          ) : (
            <DateField label="Any day of the week" value={week} onChange={setWeek} />
          )}
          <p className={styles.note}>
            A PDF under the name {source.name}, ready to share with {source.runBy || 'your group'}. Dredda shows only as the tracker, at the foot of the page.
          </p>
          {note && <p className={styles.note}>{note}</p>}
          <div className={own.reportButtons}>
            <Button variant="secondary" disabled={busy} onClick={() => void make(true)}>
              Share
            </Button>
            <Button disabled={busy} onClick={() => void make(false)}>
              Download PDF
            </Button>
          </div>
        </div>
      </AnchoredMenu>
    </div>
  );
}
