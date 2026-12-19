import { InstallProvider } from '@/src/features/InstallApp';
import { Footer, Questions, StartToday } from './sections/Closing';
import { Hero } from './sections/Hero';
import { LandingNav } from './sections/LandingNav';
import { Install, PaceBand, WhoFor } from './sections/People';
import { Features, Steps, WhatChanges } from './sections/Story';
import styles from './Landing.module.css';

/** The public page that explains Dredda and installs it. */
export function LandingScreen() {
  return (
    <InstallProvider>
      <LandingNav />
      <main className={styles.main}>
        <Hero />
        <WhatChanges />
        <div className={styles.gap} />
        <Steps />
        <div className={styles.gap} />
        <Features />
        <PaceBand />
        <WhoFor />
        <div className={styles.gap} />
        <Install />
        <div className={styles.gap} />
        <Questions />
        <StartToday />
      </main>
      <Footer />
    </InstallProvider>
  );
}
