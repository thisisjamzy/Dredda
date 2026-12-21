"use client";

import { Delete, Pencil } from "lucide-react";
import {
  amount as group,
  pressKey,
  typedAmount,
  type PadKey,
} from "@/src/entities/Money";
import { useBelowLaptop } from "@/src/shared/lib/useBelowLaptop";
import { PressButton } from "@/src/shared/ui";
import styles from "../NewEntry.module.css";

const KEYS: PadKey[] = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "000",
  "0",
  "back",
];

/** "12 000" as it is typed, keeping a decimal part being typed. */
function shown(text: string): string {
  if (!text) return "0";
  const [whole, part] = text.split(".");
  return part === undefined
    ? group(Number(whole))
    : `${group(Number(whole))}.${part}`;
}

type Props = {
  amount: string;
  note: string;
  onAmount: (next: string) => void;
  onNote: (next: string) => void;
  /** Tablets and computers: "Amount" above it and a pencil by the note. */
  labelled?: boolean;
  /** The note is asked for elsewhere ("What was it?"). */
  noNote?: boolean;
  /** Editing: the saved amount, once it has been changed ("Was 6 500"). */
  was?: string;
};

/** The amount and its note. Computers type it; phones and tablets use the number pad. */
export function AmountCard({
  amount,
  note,
  onAmount,
  onNote,
  labelled = false,
  noNote = false,
}: Props) {
  const pad = useBelowLaptop();
  return (
    <>
      <div
        className={`${styles.amountCard} ${labelled ? styles.amountCardWide : ""}`}
      >
        {labelled && (
          <p className={styles.amountLabel} aria-hidden>
            Amount
          </p>
        )}
        <label className={styles.amountRow}>
          <span className={styles.visuallyHidden}>Amount in FCFA</span>
          {pad ? (
            <output
              className={`${styles.amount} ${amount ? "" : styles.amountEmpty}`}
              aria-live="polite"
            >
              {shown(amount)}
            </output>
          ) : (
            <input
              className={`${styles.amount} ${styles.amountInput}`}
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              value={amount ? shown(amount) : ""}
              autoFocus
              onChange={(e) => onAmount(typedAmount(e.target.value))}
            />
          )}
          <span className={styles.currency}>FCFA</span>
        </label>
        {!labelled && (
          <p className={styles.amountHint}>
            {pad ? "Enter the amount" : "Type the amount"}
          </p>
        )}
        {!noNote && (
          <span className={labelled ? styles.noteRow : styles.noteBare}>
            {labelled && (
              <Pencil size={16} aria-hidden className={styles.notePencil} />
            )}
            <input
              className={styles.note}
              value={note}
              placeholder="Add a note..."
              aria-label="Note"
              maxLength={200}
              onChange={(e) => onNote(e.target.value)}
            />
          </span>
        )}
      </div>
      {pad && (
        <div className={styles.pad} role="group" aria-label="Number pad">
          {KEYS.map((k) => (
            <PressButton
              key={k}
              className={styles.key}
              aria-label={
                k === "back"
                  ? "Delete the last digit"
                  : k === "000"
                    ? "Three zeros"
                    : k
              }
              onClick={() => onAmount(pressKey(amount, k))}
            >
              {k === "back" ? <Delete size={22} aria-hidden /> : k}
            </PressButton>
          ))}
        </div>
      )}
    </>
  );
}
