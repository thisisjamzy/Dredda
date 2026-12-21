"use client";

import { useEffect, useState } from "react";
import { ShoppingBasket } from "lucide-react";
import { useFirebaseUser } from "@/src/core/shared/hooks/useFirebaseUser";
import {
  dayOf,
  emptyItem,
  linkEntryToItem,
  readEntry,
  type BasketPlan,
  type BasketWallet,
  type StoredEntry,
} from "@/src/entities/Money";
import { BasketItemDialog } from "@/src/features/BasketItem";
import { Dialog, PressButton } from "@/src/shared/ui";
import styles from "./Baskets.module.css";

type Props = {
  entryId: string;
  preview: boolean;
  plans: BasketPlan[];
  wallets: BasketWallet[];
  categories: { id: string; name: string; type: string }[];
  onDone: (message: string) => void;
  onClose: () => void;
};

/** "New basket item" from an unplanned entry (Add to a basket): choose the
 *  basket, the item is filled from the entry, and the entry goes into it. */
export function ItemFromEntry({
  entryId,
  preview,
  plans,
  wallets,
  categories,
  onDone,
  onClose,
}: Props) {
  const { user } = useFirebaseUser();
  const uid = user?.uid ?? null;
  const [entry, setEntry] = useState<StoredEntry | "gone" | null>(null);
  const [basket, setBasket] = useState<BasketPlan | null>(null);

  useEffect(() => {
    if (preview || !uid) return;
    let live = true;
    readEntry(uid, entryId, "transaction").then(
      (e) => live && setEntry(e && !e.bucketItem ? e : "gone"),
      () => live && setEntry("gone"),
    );
    return () => {
      live = false;
    };
  }, [preview, uid, entryId]);

  const found = typeof entry === "object" && entry ? entry : null;
  const income = found?.direction === "Inflow";
  const flow = income ? "income" : "expense";
  const choices = plans.filter((p) => p.flow === flow);
  const categoryName = categories.find((c) => c.id === found?.categoryId)?.name;

  if (basket) {
    const draft = {
      ...emptyItem(found?.accountId ?? null, found?.categoryId ?? null),
      name: found?.description?.trim() || categoryName || "",
      amount: found ? String(found.amount) : "",
      due: found ? dayOf(found.date) : "",
    };
    return (
      <BasketItemDialog
        open
        onClose={onClose}
        basket={{
          id: basket.id,
          name: basket.name,
          flow: basket.flow,
          fixed: basket.shape !== "once",
        }}
        item={draft}
        saved={null}
        categories={categories.filter(
          (c) => c.type === (income ? "Income" : "Expense"),
        )}
        wallets={wallets.filter((w) => (income ? true : !w.savings))}
        addLabel="Add item and the entry"
        afterSave={
          found
            ? (u, itemId, ctx) =>
                linkEntryToItem(
                  u,
                  found.id,
                  { bucketId: basket.id, itemId },
                  ctx,
                )
            : undefined
        }
        onDone={(m) =>
          onDone(
            preview
              ? `${m}. The preview keeps nothing.`
              : `${m}. The entry now counts as planned there.`,
          )
        }
      />
    );
  }

  return (
    <Dialog open onClose={onClose} title="Which basket?" phone="page">
      <div className={styles.pickBody}>
        {entry === "gone" ? (
          <p className={styles.muted}>
            That entry is not there any more, or it is already in a basket.
          </p>
        ) : choices.length === 0 ? (
          <p className={styles.muted}>
            There is no {income ? "income" : "spending"} basket yet. Make one
            first with the plus on Baskets.
          </p>
        ) : (
          <>
            <p className={styles.muted}>
              The new item goes in this basket, and{" "}
              {found?.description?.trim() || "the entry"} goes in the item.
            </p>
            <ul className={styles.pickList}>
              {choices.map((p) => (
                <li key={p.id}>
                  <PressButton
                    className={styles.pick}
                    onClick={() => setBasket(p)}
                    disabled={!preview && !found}
                  >
                    <ShoppingBasket size={20} aria-hidden />
                    {p.name}
                  </PressButton>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Dialog>
  );
}
