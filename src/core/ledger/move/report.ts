// What the move did, in words a person can check: every difference with its
// reason, what was asked, what Dredda will call late. It holds real
// figures: it is only ever a file for its owner.

import type { Converted } from './convert';
import type { Proof } from './prove';

export interface MoveReportText {
  ready: boolean;
  failures: number;
  questions: number;
  /** Questions a wrong guess would matter for, without an answer. */
  needed: number;
  groups: { group: string; all: number; same: number }[];
  text: string;
}

export function reportOf({ ledger, questions, report }: Converted, proof: Proof, exportedAt: string): MoveReportText {
  const n = (x: number | string) => (typeof x === 'number' ? String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : x);
  const groups = [...new Set(proof.compared.map((c) => c.group))].map((g) => {
    const all = proof.compared.filter((c) => c.group === g);
    return { g, all: all.length, same: all.filter((c) => c.same).length, other: all.filter((c) => !c.same) };
  });
  const ask = questions.filter((q) => q.needed);

  const out = [
    `# The move of ${exportedAt.slice(0, 10)}`,
    '',
    proof.failures.length || ask.length ? `**Not ready: ${proof.failures.length} differences with no reason, ${ask.length} questions that need an answer.**` : '**Ready: every figure matches, or differs for a reason given below.**',
    '',
    `${ledger.entries.length} entries, ${ledger.baskets.length} baskets, ${ledger.items.length} lines, ${ledger.changes.length} changes, ${ledger.wallets.length} wallets, ${ledger.checks.length} balance checks.`,
    '',
    '## What was compared',
    '',
    '| Figure | Compared | The same |',
    '|---|---|---|',
    ...groups.map((x) => `| ${x.g} | ${x.all} | ${x.same} |`),
    '',
    '## Differences',
    '',
    ...(groups.some((x) => x.other.length) ? groups.flatMap((x) => x.other.map((c) => `- ${c.reason ? '' : '**No reason.** '}${x.g}: ${c.label}. Today ${n(c.today)}, ledger ${n(c.ledger)}.${c.reason ? ` ${c.reason}` : ''}`)) : ['None.']),
    '',
    '## Questions',
    '',
    ...(questions.length ? questions.map((q) => `- ${q.needed ? '**Needs an answer.** ' : ''}${q.words} Without an answer: ${q.unless}`) : ['None.']),
    '',
    '## Payments that match no due day',
    '',
    ...(proof.unmatched.length ? proof.unmatched.map((u) => `- ${u.name}: ${n(u.amount)}${u.period ? ` for ${u.period}` : ''}`) : ['None.']),
    '',
    '## What Dredda will call late',
    '',
    ...(proof.late.length ? proof.late.map((l) => `- ${l.name}, due ${l.due}: ${n(l.left)} left`) : ['Nothing.']),
    '',
    '## Kind of each line',
    '',
    '| Basket | Line | Today | In the ledger | Why |',
    '|---|---|---|---|---|',
    ...report.kinds.map((k) => `| ${k.basket} | ${k.name} | ${k.was ?? 'None saved'} | ${k.now}${k.differs && k.was ? ' (new)' : ''} | ${k.why} |`),
    '',
    '## Income and spending, by the new rules',
    '',
    '| Month | Income today | Income, ledger | Spending today | Spending, ledger | Unplanned, ledger |',
    '|---|---|---|---|---|---|',
    ...proof.months.map((m) => `| ${m.month} | ${n(m.today.income)} | ${n(m.ledger.income)} | ${n(m.today.spending)} | ${n(m.ledger.spending)} | ${n(m.ledger.unplanned)} |`),
    '',
    '## Notes',
    '',
    ...(report.notes.length ? report.notes.map((x) => `- ${x}`) : ['None.']),
    ...Object.entries(report.left).map(([k, v]) => `- ${v} ${k} stay in the backup only.`),
    '',
  ].join('\n');

  return { ready: !proof.failures.length && !ask.length, failures: proof.failures.length, questions: questions.length, needed: ask.length, groups: groups.map((x) => ({ group: x.g, all: x.all, same: x.same })), text: out };
}
