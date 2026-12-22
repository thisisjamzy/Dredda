'use client';

import { useMemo, useState } from 'react';
import { Plus, ShoppingBasket, Vault, X } from 'lucide-react';
import type { ItemMonth } from '@/src/core/shared/budget/monthBudget';
import { amount, choiceNote, firstShare, formStyles, monthWord, planChoices, planLine, typedAmount, type IncomeData } from '@/src/entities/Money';
import { CreateBasketDialog } from '@/src/features/CreateBasket';
import { Button, Dialog, PressButton } from '@/src/shared/ui';
import type { PlanUses } from './usePlanUses';
import styles from './IncomePlan.module.css';

export type Open = 'savings' | 'item' | 'basket' | 'savingsBasket' | null;

type Props = {
  title: string;
  data: IncomeData;
  lineId: string;
  /** What there is to plan. */
  total: number;
  plan: PlanUses;
  open: Open;
  onOpen: (open: Open) => void;
};

/** What an income pays for: savings and basket items with an amount each, and a new basket without leaving the page. */
export function UsesEditor({ title, data, lineId, total, plan, open, onOpen }: Props) {
  const [made, setMade] = useState<string | null>(null);
  const left = total - plan.used;
  const chosen = useMemo(() => new Set(plan.rows.map((r) => r.item.itemId)), [plan.rows]);
  const lineName = (id: string) => data.budget.items.find((i) => i.itemId === id)?.name ?? data.debts.find((d) => `debt:${d.id}` === id)?.name ?? 'Another income';
  const pick = (item: ItemMonth) => {
    plan.set(item.itemId, String(firstShare(item, lineId, left)));
    onOpen(null);
  };
  const kind = open === 'savings' ? 'savings' : 'item';
  const choices = open === 'savings' || open === 'item' ? planChoices(data.budget.items, kind, chosen) : [];
  return (
    <section className={styles.uses} aria-labelledby="plan-uses">
      <h3 id="plan-uses" className={styles.h3}>
        {title}
      </h3>
      {plan.rows.length > 0 && (
        <ul>
          {plan.rows.map(({ item, text, value }) => {
            const Icon = item.type === 'Savings' ? Vault : ShoppingBasket;
            const line = planLine(item, lineId, value, lineName);
            const n = Number(text);
            return (
              <li key={item.itemId} className={styles.use}>
                <span className={styles.useIcon} aria-hidden>
                  <Icon size={18} />
                </span>
                <span className={styles.useText}>
                  <span className={styles.strong}>{item.name}</span>
                  <span className={styles.muted}>{item.type === 'Savings' ? 'Savings' : item.bucketName}</span>
                  {line && <span className={styles.useLine}>{line}</span>}
                </span>
                <input
                  className={styles.useAmount}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="0"
                  aria-label={`Amount for ${item.name}`}
                  value={text && Number.isInteger(n) ? amount(n) : text}
                  onChange={(e) => plan.set(item.itemId, typedAmount(e.target.value))}
                />
                <PressButton className={styles.remove} aria-label={`Take ${item.name} out`} onClick={() => plan.set(item.itemId, null)}>
                  <X size={16} aria-hidden />
                </PressButton>
              </li>
            );
          })}
        </ul>
      )}
      <div className={styles.chips}>
        <PressButton className={styles.chip} onClick={() => onOpen('savings')}>
          Savings
        </PressButton>
        <PressButton className={styles.chip} onClick={() => onOpen('item')}>
          Basket item
        </PressButton>
        <PressButton className={styles.chip} onClick={() => onOpen('basket')}>
          <Plus size={16} aria-hidden />
          New basket
        </PressButton>
      </div>
      {made && (
        <p className={styles.muted} role="status">
          {made}
        </p>
      )}
      {(open === 'savings' || open === 'item') && (
        <Dialog open onClose={() => onOpen(null)} title={open === 'savings' ? 'Put it into savings' : 'Pay for a basket item'} phone="page">
          <div className={formStyles.body}>
            {choices.length === 0 ? (
              <>
                <p className={formStyles.lead}>{open === 'savings' ? `No savings basket has a place in ${monthWord(data.month)} yet.` : `Everything in your baskets for ${monthWord(data.month)} is already here.`}</p>
                <Button onClick={() => onOpen(open === 'savings' ? 'savingsBasket' : 'basket')}>{open === 'savings' ? 'New savings basket' : 'New basket'}</Button>
              </>
            ) : (
              <ul>
                {choices.map((i) => (
                  <li key={i.itemId}>
                    <PressButton className={styles.choice} onClick={() => pick(i)}>
                      <span className={styles.useIcon} aria-hidden>
                        {i.type === 'Savings' ? <Vault size={18} /> : <ShoppingBasket size={18} />}
                      </span>
                      <span className={styles.useText}>
                        <span className={styles.strong}>{i.name}</span>
                        <span className={styles.muted}>{choiceNote(i)}</span>
                      </span>
                      <Plus size={18} aria-hidden />
                    </PressButton>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Dialog>
      )}
      {(open === 'basket' || open === 'savingsBasket') && (
        <CreateBasketDialog
          open
          startKind={open === 'basket' ? 'expense' : 'savings'}
          onClose={() => onOpen(null)}
          now={data.now}
          wallets={data.wallets.map((w) => ({ id: w.id, name: w.name, savings: w.type === 'Savings Account' }))}
          categories={data.categories}
          savingsCategoryId={data.categories.find((c) => c.type === 'Savings')?.id ?? null}
          names={data.buckets.filter((b) => !b.archived).map((b) => b.name)}
          onCreated={(id, name) => {
            if (id) plan.addBasket(id);
            setMade(id ? `${name} is made. What it needs in ${monthWord(data.month)} is in the list.` : `${name} would be added here. The preview keeps nothing.`);
          }}
        />
      )}
    </section>
  );
}

/** What is left of the amount, or how far the plan goes over it. */
export function LeftBox({ label, note, left }: { label: string; note: string; left: number }) {
  return (
    <div className={styles.left} role="status">
      <span>
        <span className={styles.strong}>{left < -0.5 ? 'Planned too much' : label}</span>
        <span className={styles.muted}>{note}</span>
      </span>
      <span className={styles.leftFigure}>{amount(Math.abs(left))}</span>
    </div>
  );
}

