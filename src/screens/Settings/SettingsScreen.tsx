'use client';

import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronRight, LogOut } from 'lucide-react';
import { Avatar, signOut, useProfile } from '@/src/entities/Session';
import { PageHead } from '@/src/widgets/PageHeader';
import { usePreview } from '@/src/shared/lib/usePreview';
import { ConfirmDialog, PressButton, PressLink } from '@/src/shared/ui';
import { PreferencesSection } from './PreferencesSection';
import { ProfileSection } from './ProfileSection';
import { ArchivedSection } from './ArchivedSection';
import { NotificationsSection } from './NotificationsSection';
import { CategoriesSection } from './CategoriesSection';
import { ExportSection } from './ExportSection';
import { ImportSection } from './ImportSection';
import { ChecksSection, UnaccountedSection } from './ChecksSection';
import { ReconcileSection } from './ReconcileSection';
import { SecuritySection } from './SecuritySection';
import { RequestSection, RequestsSection } from './RequestSection';
import { CurrencySection } from './CurrencySection';
import { ExchangeSection } from './ExchangeSection';
import { PARENT, PHONE_GROUPS, SECTIONS, sectionOf, type SettingsSection } from './sections';
import styles from './Settings.module.css';

/** Settings (design page Settings, section 1). On a tablet and a computer:
 *  the sections down the side and the one open beside them. On a phone:
 *  a list, each section its own page. `section` null is /settings itself,
 *  which is the list on a phone and Profile on a wider screen. */
export function SettingsScreen({ section }: { section: SettingsSection | null }) {
  const [leaving, setLeaving] = useState(false);
  const open = section ?? 'profile';
  const info = sectionOf(open);
  const onPhone = section ? info.label : 'Settings';
  // A page inside a section keeps that section marked, and goes back to it.
  const marked = PARENT[open] ?? open;
  const back = PARENT[open] ? sectionOf(PARENT[open]).href : '/settings';

  return (
    <div className={`container ${styles.page}`}>
      <div className={styles.phoneOnly}>
        <PageHead title={onPhone} back={section ? back : '/home'} backLabel={section ? `Back to ${PARENT[open] ? sectionOf(PARENT[open]).label : 'Settings'}` : 'Back to Home'} />
      </div>
      <div className={styles.wideOnly}>
        <PageHead main title="Settings" back="/home" backLabel="Back to Home" />
      </div>

      <div className={styles.layout}>
        <nav className={styles.side} aria-label="Settings sections">
          <ul>
            {SECTIONS.map((x) => (
              <li key={x.id}>
                <PressLink href={x.href} className={`${styles.sideLink} ${x.id === marked ? styles.current : ''}`} aria-current={x.id === open ? 'page' : undefined}>
                  <x.icon size={18} aria-hidden className={styles.icon} />
                  {x.label}
                </PressLink>
              </li>
            ))}
            <li>
              <PressButton className={styles.sideLink} onClick={() => setLeaving(true)}>
                <LogOut size={18} aria-hidden className={styles.icon} />
                Sign out
              </PressButton>
            </li>
          </ul>
        </nav>

        {section === null && <PhoneList onSignOut={() => setLeaving(true)} />}
        <div className={`${styles.content} ${section === null ? styles.wideOnly : ''}`}>
          <header className={`${styles.sectionHead} ${styles.wideOnlyBlock}`}>
            <h2 className={styles.h2}>{info.label}</h2>
            <p className={styles.muted}>{info.lead}</p>
          </header>
          <p className={`${styles.muted} ${styles.phoneLead}`}>{info.lead}</p>
          <Section id={open} />
        </div>
      </div>

      <SignOutDialog open={leaving} onClose={() => setLeaving(false)} />
    </div>
  );
}

function Section({ id }: { id: SettingsSection }) {
  if (id === 'profile') return <ProfileSection />;
  if (id === 'preferences') return <PreferencesSection />;
  if (id === 'reconcile') return <ReconcileSection />;
  if (id === 'checks') return <ChecksSection />;
  if (id === 'unaccounted') return <UnaccountedSection />;
  if (id === 'archived') return <ArchivedSection />;
  if (id === 'notifications') return <NotificationsSection />;
  if (id === 'categories') return <CategoriesSection />;
  if (id === 'import') return <ImportSection />;
  if (id === 'export') return <ExportSection />;
  if (id === 'security') return <SecuritySection />;
  if (id === 'request') return <RequestSection />;
  if (id === 'currency') return <CurrencySection />;
  if (id === 'exchange') return <ExchangeSection />;
  if (id === 'requests') return <RequestsSection />;
  return <p className={styles.soon}>This section is being built.</p>;
}

/** The phone's own list: the person, then the sections in their groups. */
function PhoneList({ onSignOut }: { onSignOut: () => void }) {
  const p = useProfile();
  const row = (key: string, icon: ReactNode, label: ReactNode, href: string | null) =>
    href ? (
      <li key={key}>
        <PressLink href={href} className={styles.listRow}>
          {icon}
          <span className={styles.listLabel}>{label}</span>
          <ChevronRight size={18} aria-hidden className={styles.chevron} />
        </PressLink>
      </li>
    ) : (
      <li key={key}>
        <PressButton className={styles.listRow} onClick={onSignOut}>
          {icon}
          <span className={styles.listLabel}>{label}</span>
          <ChevronRight size={18} aria-hidden className={styles.chevron} />
        </PressButton>
      </li>
    );
  return (
    <div className={styles.phoneList}>
      <PressLink href="/settings/profile" className={styles.person}>
        <Avatar id={p.avatar} />
        <span className={styles.listLabel}>
          <span className={styles.strong}>{p.name || 'Your profile'}</span>
          {p.username && <span className={styles.muted}>@{p.username}</span>}
        </span>
        <ChevronRight size={18} aria-hidden className={styles.chevron} />
      </PressLink>
      {PHONE_GROUPS.map((g) => (
        <section key={g.label} aria-label={g.label}>
          <h2 className={styles.groupLabel}>{g.label}</h2>
          <ul className={styles.list}>
            {g.ids.map((id) => {
              const x = sectionOf(id);
              return row(id, <x.icon size={18} aria-hidden className={styles.icon} />, x.label, x.href);
            })}
            {g.label === 'Account' && row('out', <LogOut size={18} aria-hidden className={styles.icon} />, 'Sign out', null)}
          </ul>
        </section>
      ))}
    </div>
  );
}

function SignOutDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const preview = usePreview();
  const [busy, setBusy] = useState(false);
  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      icon={LogOut}
      title="Sign out of Dredda?"
      lead="You will need your email and password to come back. Your records stay safe."
      cancelLabel="Stay"
      confirmLabel="Sign out"
      busy={busy}
      onConfirm={async () => {
        if (preview) {
          onClose();
          return;
        }
        setBusy(true);
        await signOut();
        router.replace('/sign-in');
      }}
    />
  );
}
