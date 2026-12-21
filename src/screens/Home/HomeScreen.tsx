'use client';

import { greetingFor } from '@/src/core/viewmodels/home';
import { Avatar, firstName, useProfile } from '@/src/entities/Session';
import { longDate, monthName, useHome } from '@/src/entities/Money';
import { PhoneMenu } from '@/src/widgets/AppShell';
import { Balance, MoneyToMove, NextBill, NextReturn, PaymentsCalendar, QuickLinks, RecentTransactions, UnaccountedFor, UpcomingPayments, Wallets, WhereItWent } from '@/src/widgets/HomeSections';
import { CheckInDue } from './CheckInDue';
import styles from './Home.module.css';

/** Home (design page 61436): the money at a glance. */
export function HomeScreen() {
  const home = useHome();
  const name = firstName(home.name);
  const { avatar } = useProfile();
  const month = monthName(home.now);
  const walletName = (id: string | null) => (id ? (home.wallets.find((w) => w.id === id)?.name ?? '') : '');
  const date = longDate(home.now);

  return (
    <div className={`container ${styles.grid}`} aria-busy={home.loading}>
      <CheckInDue />
      <header className={styles.header}>
        <Avatar id={avatar} className={styles.avatar} />
        <div className={styles.greeting}>
          <h1 className={styles.title}>{greetingFor(home.now, name)}</h1>
          <p className={styles.date}>
            <span className={styles.dateShort}>{date.replace(/ \d{4}$/, '')}</span>
            <span className={styles.dateLong}>{date}</span>
          </p>
        </div>
        <div className={styles.phoneOnly}>
          <PhoneMenu />
        </div>
      </header>

      {home.loading ? (
        <div className={styles.loading} role="status">
          <span className={styles.skeletonWide} />
          <span className={styles.skeletonTall} />
          <span className="visually-hidden">Loading your money</span>
        </div>
      ) : (
        <>
          <div className={styles.balance}>
            <Balance balance={home.balance} bills={home.bills} unaccounted={home.unaccounted} monthName={month} />
          </div>
          <div className={styles.quick}>
            <QuickLinks />
          </div>
          <div className={styles.next}>
            <NextBill payment={home.payments[0]} wallet={walletName(home.payments[0]?.accountId ?? null)} />
            <NextReturn item={home.returns[0]} wallet={walletName(home.returns[0]?.walletId ?? null)} />
            <UnaccountedFor value={home.unaccounted} />
          </div>
          <div className={styles.move}>
            <MoneyToMove move={home.move} walletName={walletName} />
          </div>
          <div className={styles.wallets}>
            <Wallets wallets={home.wallets} />
          </div>
          <div className={styles.spend}>
            <WhereItWent total={home.spending.total} slices={home.spending.slices} monthName={month} />
          </div>
          <div className={styles.calendar}>
            <PaymentsCalendar items={home.items} today={home.now} />
          </div>
          <div className={styles.recent}>
            <RecentTransactions rows={home.recent} />
          </div>
          <div className={styles.upcoming}>
            <UpcomingPayments payments={home.payments} total={home.bills.total} monthName={month} walletName={walletName} returns={home.returns} />
          </div>
        </>
      )}
    </div>
  );
}
