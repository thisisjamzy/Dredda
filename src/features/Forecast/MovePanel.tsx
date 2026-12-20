'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { addMonths } from '@/src/core/shared/budget/monthBudget';
import { Amount, forecastView, monthWord, moveTo, withMove, type ForecastInput, type ForecastRow, type ForecastView, type Moves } from '@/src/entities/Money';
import { AnchoredMenu, Button, PressButton } from '@/src/shared/ui';
import { snap } from '@/src/shared/motion/tokens';
import styles from './Forecast.module.css';

export interface Moving {
  name: string;
  amount: number;
  rows: ForecastRow[];
  month: string;
  group: string;
  /** What was pressed: the panel opens under it. */
  el: HTMLElement;
}

type Props = { moving: Moving; input: ForecastInput; moves: Moves; view: ForecastView; onClose: () => void; onTry: (moves: Moves) => void };

/** Under the payment: the months it could move to, and what each would change. Place it inside a positioned wrapper. */
export function MovePanel({ moving, input, moves, view, onClose, onTry }: Props) {
  const months = view.months.slice(1).map((m) => m.month);
  const choices = [...months, addMonths(months[months.length - 1], 1)];
  const [to, setTo] = useState(() => [...choices].reverse().find((m) => m !== moving.month)!);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const next = withMove(input, moves, moveTo(moving.rows, to));
  const after = forecastView(input, next);

  useLayoutEffect(() => {
    const place = () => {
      const stage = ref.current?.parentElement?.getBoundingClientRect();
      const card = moving.el.getBoundingClientRect();
      const width = ref.current?.firstElementChild?.getBoundingClientRect().width ?? 0;
      if (stage) setAt({ x: Math.max(0, Math.min(card.left - stage.left, stage.width - Math.max(width, ref.current!.offsetWidth))), y: card.bottom - stage.top });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [moving.el]);

  const belowWord = (n: number) => (n ? String(n) : 'None');
  const lines = [
    { label: 'Lowest point', was: <Amount value={view.lowest.amount} />, now: <Amount value={after.lowest.amount} /> },
    { label: `Left in ${view.lastWord}`, was: <Amount value={view.totals.left} />, now: <Amount value={after.totals.left} /> },
    { label: input.cushion > 0 ? 'Months below your cushion' : 'Months below zero', was: belowWord(view.below.length), now: belowWord(after.below.length) },
  ];
  return (
    <motion.div ref={ref} className={styles.anchor} initial={false} animate={at ?? { x: 0, y: 0 }} transition={{ duration: 0 }}>
      <AnchoredMenu open={at !== null} onClose={onClose} label={`Move ${moving.name}`} role="dialog" className={styles.panel}>
        <div>
          <p>
            {moving.name}, <Amount value={moving.amount} />
          </p>
          <p className={styles.small}>
            Now in {monthWord(moving.month, true)}, in the {moving.group} basket
          </p>
        </div>
        <div role="radiogroup" aria-label="Move it to" className={styles.months}>
          {choices.map((m) => (
            <PressButton key={m} role="radio" aria-checked={m === to} aria-label={monthWord(m, true)} disabled={m === moving.month} className={`${styles.month} ${m === to ? styles.on : ''}`} onClick={() => setTo(m)}>
              {monthWord(m).slice(0, 3)}
            </PressButton>
          ))}
        </div>
        <dl className={styles.lines} aria-live="polite">
          {lines.map((l) => (
            <div key={l.label}>
              <dt className={styles.small}>{l.label}</dt>
              <dd>
                <span className={styles.small}>{l.was}</span>
                <ArrowRight size={14} aria-label="becomes" />
                <motion.span key={to} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={snap} className={styles.now}>
                  {l.now}
                </motion.span>
              </dd>
            </div>
          ))}
        </dl>
        <Button onClick={() => onTry(next)}>Try it</Button>
      </AnchoredMenu>
    </motion.div>
  );
}
