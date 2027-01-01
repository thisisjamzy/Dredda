// Converts a backup to the ledger and proves it, without writing to any
// database: npm run ledger:try -- <backup.zip> [answers.json]
//
// The report is written beside the zip, and nowhere else. It holds real
// figures, so keep both in Audit/private/, which git ignores.
import { readFileSync, writeFileSync } from 'node:fs';
import { reportOf, type MoveAnswers } from '@/src/core/ledger/move';
import { tryMove } from './read';

const [zip, answersFile] = process.argv.slice(2);
if (!zip) {
  console.error('Give the backup: npm run ledger:try -- Audit/private/backup.zip Audit/private/answers.json');
  process.exit(1);
}

async function main() {
  const answers = answersFile ? (JSON.parse(readFileSync(answersFile, 'utf8')) as MoveAnswers) : {};
  const { manifest, moved, proof } = await tryMove(zip, answers);
  const r = reportOf(moved, proof, manifest.exportedAt);
  const file = `${zip.replace(/\.zip$/, '')}-ledger-report.md`;
  writeFileSync(file, r.text);
  for (const x of r.groups) console.log(`${x.group}: ${x.same} of ${x.all}`);
  console.log(`${r.failures} differences with no reason, ${r.questions} questions (${r.needed} need an answer). Report: ${file}`);
  process.exit(r.ready ? 0 : 1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
