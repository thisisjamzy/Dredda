'use client';

import { Repeat } from 'lucide-react';
import { amount, type PlanIdea } from '@/src/entities/Money';
import { Button, PressButton } from '@/src/shared/ui';
import styles from './Unplanned.module.css';

/** "Add airtime to Monthly bills?": something bought often that a basket could plan. */
export function PlanIdeaCard({ idea, onAdd, onNotNow }: { idea: PlanIdea; onAdd: () => void; onNotNow: () => void }) {
  return (
    <section className={styles.idea} aria-labelledby="plan-idea">
      <Repeat size={20} aria-hidden className={styles.red} />
      <div className={styles.ideaText}>
        <h2 id="plan-idea" className={styles.ideaTitle}>
          Add {idea.name} to {idea.basketName}?
        </h2>
        <p className={styles.muted}>
          You bought it {idea.count} times this month. Plan it and it stops being a surprise.
        </p>
        <div className={styles.ideaActions}>
          <Button variant="accent" block={false} onClick={onAdd}>
            Add {amount(idea.total)} a month
          </Button>
          <PressButton className={styles.link} onClick={onNotNow}>
            Not now
          </PressButton>
        </div>
      </div>
    </section>
  );
}
