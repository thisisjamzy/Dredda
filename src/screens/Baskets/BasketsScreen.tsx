"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDownLeft,
  CalendarDays,
  ChevronRight,
  Clock,
  Pencil,
  Plus,
  Repeat,
  ShoppingBasket,
  Wallet,
  BarChart3,
  type LucideIcon,
} from "lucide-react";
import { filterCount } from "@/src/core/shared/listQuery/engine";
import {
  useListQuery,
  useQueried,
} from "@/src/core/shared/listQuery/useListQuery";
import {
  amount,
  takeBasketDelete,
  undoDeleteBasket,
  useWalletWriter,
  BASKET_DEFAULTS,
  basketFields,
  BASKETS_LIST_ID,
  basketsOverview,
  monthLine,
  monthWord,
  onlyMonth,
  useBaskets,
} from "@/src/entities/Money";
import {
  AddFilter,
  FilterChips,
  SearchControl,
  type FieldLook,
} from "@/src/features/SortAndFilter";
import { CreateBasketDialog } from "@/src/features/CreateBasket";
import {
  AheadNote,
  BasketTable,
  SixMonths,
  SummaryCard,
} from "@/src/widgets/BasketsOverview";
import { DebtPlanCard } from "@/src/widgets/DebtMonth";
import {
  Button,
  IconButton,
  PressButton,
  PressLink,
  Toast,
} from "@/src/shared/ui";
import { usePreview } from "@/src/shared/lib/usePreview";
import styles from "./Baskets.module.css";

const ICONS: Record<string, LucideIcon> = {
  kind: ShoppingBasket,
  often: Repeat,
  month: CalendarDays,
  wallet: Wallet,
  next: Clock,
  left: BarChart3,
  name: Pencil,
};

/** Baskets (design page Baskets, section 1): every basket, never limited
 *  to one month, with what it needs this month and next. */
export function BasketsScreen() {
  const router = useRouter();
  const { plans, wallets, categories, now, loading } = useBaskets();
  const overview = useMemo(() => basketsOverview(plans, now, wallets), [plans, now, wallets]);
  const fields = useMemo(
    () => basketFields(overview.rows, wallets, now),
    [overview.rows, wallets, now],
  );
  const list = useListQuery({
    listId: BASKETS_LIST_ID,
    fields,
    defaults: BASKET_DEFAULTS,
  });
  const shown = useQueried(overview.rows, fields, list.query);
  const filtered =
    filterCount(list.query) > 0 || list.query.search.trim() !== "";
  const look: FieldLook = { icons: ICONS, now, money: amount };
  const month = onlyMonth(list.query);
  const byId = useMemo(() => new Map(plans.map((p) => [p.id, p])), [plans]);
  const monthLines = useMemo(
    () =>
      new Map(
        month
          ? shown.map((r) => [r.id, monthLine(byId.get(r.id)!, month)])
          : [],
      ),
    [month, shown, byId],
  );
  const monthAmounts = useMemo(
    () =>
      new Map(
        month
          ? shown.map((r) => [r.id, byId.get(r.id)!.planned[month] ?? 0])
          : [],
      ),
    [month, shown, byId],
  );
  const without = month
    ? overview.rows
        .filter((r) => !shown.some((s) => s.id === r.id))
        .map((r) => r.name)
    : [];
  const [creating, setCreating] = useState(false);
  // A basket deleted on its own page arrives here with its Undo.
  const [deleted, setDeleted] = useState(() => takeBasketDelete());
  const [toast, setToast] = useState<string | null>(() =>
    deleted ? `${deleted.name} ${deleted.archived === false ? 'deleted' : 'archived'}` : null,
  );
  const writer = useWalletWriter();
  const onNew = () => setCreating(true);

  // The old address of New basket item from an entry now opens it over
  // Transactions (build brief C2); "New basket" from its dead end opens the form here.
  const params = useSearchParams();
  const preview = usePreview();
  const fromEntry = params.get("newItem") === "1" ? params.get("from") : null;
  useEffect(() => {
    if (fromEntry) router.replace(`/transactions?newItem=1&from=${encodeURIComponent(fromEntry)}${preview ? "&preview" : ""}`);
  }, [fromEntry, preview, router]);
  const [creatingFromLink] = useState(() => params.get("new") === "1");
  useEffect(() => {
    if (!creatingFromLink) return;
    const frame = requestAnimationFrame(() => setCreating(true));
    return () => cancelAnimationFrame(frame);
  }, [creatingFromLink]);

  const dialog = (
    <>
      <CreateBasketDialog
        open={creating}
        onClose={() => setCreating(false)}
        now={now}
        wallets={wallets.map((w) => ({
          id: w.id,
          name: w.name,
          savings: Boolean(w.savings),
        }))}
        categories={categories}
        savingsCategoryId={
          categories.find((c) => c.type === "Savings")?.id ?? null
        }
        names={plans.map((p) => p.name)}
        onCreated={(id, name) => {
          if (id) router.push(`/baskets/${encodeURIComponent(id)}`);
          else setToast(`${name} saved. The preview keeps nothing.`);
        }}
      />
    </>
  );

  const header = (
    <header className={styles.header}>
      <h1 className={styles.h1}>Baskets</h1>
      <PressLink href="/income" className={styles.income}>
        <ArrowDownLeft size={18} aria-hidden />
        <span className={styles.incomePlan}>Plan income</span>
        <span className={styles.incomeWord}>Income</span>
      </PressLink>
      <span className={styles.notWide}>
        <SearchControl list={list} label="Search baskets" />
        <IconButton
          icon={Plus}
          label="New basket"
          tone="accent"
          onClick={onNew}
        />
      </span>
    </header>
  );

  if (!loading && plans.length === 0)
    return (
      <div className={`container ${styles.page}`}>
        <header className={styles.header}>
          <h1 className={styles.h1}>Baskets</h1>
        </header>
        <section className={styles.emptyAll} aria-labelledby="first-basket">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/login/pattern-white.svg"
            alt=""
            className={styles.emptyArt}
          />
          <h2 id="first-basket" className={styles.emptyTitle}>
            Make your first basket
          </h2>
          <p className={styles.muted}>
            A basket holds the money you expect, the things you will pay for, or
            something you are saving for.
          </p>
          <Button block={false} onClick={onNew}>
            New basket
          </Button>
        </section>
        {dialog}
      </div>
    );

  const listWord = (names: string[]) =>
    names.length <= 1
      ? names.join("")
      : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

  return (
    <div className={`container ${styles.page}`}>
      {header}
      <div className={styles.layout}>
        <div className={styles.side}>
          {loading ? (
            <div className={styles.cardSkeleton} aria-label="Loading baskets" />
          ) : (
            <SummaryCard overview={overview} />
          )}
          <div className={styles.sixWrap}>
            <SixMonths chart={overview.chart} />
          </div>
          <AheadNote ahead={overview.ahead} />
          {/* The Debt repayments basket, kept by Dredda from your debts (James, 28 December 2026). */}
          <DebtPlanCard />
        </div>
        <BasketTable
          rows={loading ? [] : shown}
          month={month}
          monthLines={monthLines}
          monthAmounts={monthAmounts}
          tools={
            <>
              <span className={styles.wide}>
                <SearchControl list={list} label="Search baskets" />
              </span>
              <AddFilter list={list} look={look} as="icon" />
              <span className={styles.wide}>
                <Button
                  variant="accent"
                  block={false}
                  className={styles.newButton}
                  onClick={onNew}
                >
                  <Plus size={18} aria-hidden />
                  New basket
                </Button>
              </span>
            </>
          }
          chips={
            filtered ? (
              <div className={styles.chips}>
                <FilterChips list={list} look={look} />
                <PressButton
                  className={styles.clear}
                  onClick={list.clearFilters}
                >
                  Clear
                </PressButton>
              </div>
            ) : null
          }
          empty={
            loading ? (
              <div className={styles.skeleton} aria-label="Loading baskets" />
            ) : (
              <p className={styles.noneMatch}>
                No baskets match these filters.{" "}
                <PressButton
                  className={styles.link}
                  onClick={list.clearFilters}
                >
                  Clear them
                </PressButton>
              </p>
            )
          }
          footer={
            <>
              {month && without.length > 0 && (
                <p className={styles.muted}>
                  {listWord(without)} {without.length === 1 ? "has" : "have"}{" "}
                  nothing in {monthWord(month)}.
                </p>
              )}
              {month && (
                <PressLink
                  href={`/budget?month=${month}`}
                  className={styles.openBudget}
                >
                  <CalendarDays size={18} aria-hidden className={styles.red} />
                  <span>Open the {monthWord(month)} budget</span>
                  <ChevronRight size={18} aria-hidden />
                </PressLink>
              )}
              <PressButton className={styles.newRow} onClick={onNew}>
                <span className={styles.newIcon} aria-hidden>
                  <Plus size={18} />
                </span>
                New basket
              </PressButton>
            </>
          }
        />
      </div>
      {dialog}
      <Toast
        message={toast}
        onClose={() => {
          setToast(null);
          setDeleted(null);
        }}
        action={
          deleted?.id
            ? {
                label: "Undo",
                run: () =>
                  void (deleted.id
                    ? writer.run((uid) => undoDeleteBasket(uid, deleted.id!))
                    : null),
              }
            : undefined
        }
      />
    </div>
  );
}
