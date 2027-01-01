// A backup zip, checked and decoded into old records. For the scripts that
// try the move (docs/build-kit/ledger/LEDGER-BUILD-KIT.md, section 8).
import { readFileSync } from 'node:fs';
import { Timestamp } from 'firebase/firestore';
import { convert, oldRecords, prove, type Converted, type MoveAnswers, type OldRecords, type Proof } from '@/src/core/ledger/move';
import { decodeRows, readTransferPackage, type TransferManifest } from '@/src/entities/Money/model/dredaTransfer';

export interface Tried {
  manifest: TransferManifest;
  old: OldRecords;
  now: Date;
  moved: Converted;
  proof: Proof;
}

export async function tryMove(zip: string, answers: MoveAnswers = {}): Promise<Tried> {
  const read = await readTransferPackage(new Uint8Array(readFileSync(zip)));
  if (!read.ok) throw new Error(read.problem);
  const { manifest, rows } = read.pkg;
  // Today's code works in the device's own time, so the proof runs in the account's.
  process.env.TZ = manifest.timeZone;
  const old = oldRecords(decodeRows(rows, { timestamp: (s, ns) => new Timestamp(s, ns), reference: (path) => path }));
  const now = Timestamp.fromDate(new Date(manifest.exportedAt));
  const moved = convert(old, answers, { ledgerId: 'try', uid: 'try', name: 'Me', now, batchId: `try-${manifest.exportId}` });
  return { manifest, old, now: now.toDate(), moved, proof: prove(old, moved, now.toDate()) };
}
