import { InstallProvider } from '@/src/features/InstallApp';
import { Features } from './sections/Features';
import { Hero, Places } from './sections/Hero';
import { Footer, Install, Questions, StartToday } from './sections/Closing';
import { LandingNav } from './sections/LandingNav';
import { Month } from './sections/Month';
import { Needs } from './sections/Needs';
import { Control, Figures, Quotes, Steps, WhoFor } from './sections/People';
import styles from './Landing.module.css';

/** The public page that explains Dredda and installs it. */
export function LandingScreen() {
  return (
    <InstallProvider>
      <div className={styles.landing}>
        <LandingNav />
        <main className={styles.main}>
          <Hero />
          <Places />
          <Needs />
          <Features />
          <Month />
          <WhoFor />
          <Steps />
          <Control />
          <Quotes />
          <Figures />
          <Install />
          <Questions />
          <StartToday />
        </main>
        <Footer />
      </div>
    </InstallProvider>
  );
}
