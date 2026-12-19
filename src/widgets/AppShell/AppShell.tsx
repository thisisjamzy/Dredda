import type { ReactNode } from 'react';
import { BottomBar } from './BottomBar';
import { DesktopNav } from './DesktopNav';
import { TabletBar } from './TabletBar';
import styles from './AppShell.module.css';

/** The signed-in frame around every page. All three navigations render;
 *  CSS shows the one that fits the screen, so the first paint never jumps. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className={styles.shell}>
      <a href="#content" className={styles.skipLink}>
        Skip to content
      </a>
      <DesktopNav />
      <TabletBar />
      <main id="content" className={styles.main}>
        {children}
      </main>
      <BottomBar />
    </div>
  );
}
