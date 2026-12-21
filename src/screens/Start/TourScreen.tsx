'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { motion } from 'motion/react';
import { markOnboarding, TOUR } from '@/src/entities/Session';
import { reveal, revealFrom } from '@/src/shared/motion/tokens';
import { Button, PressButton } from '@/src/shared/ui';
import { SkipLink, StartShell } from '@/src/widgets/StartShell';
import { useStartUser } from './useStartUser';
import styles from './Start.module.css';

/** First start, walkthrough screens 1 to 4 (build brief D1). */
export function TourScreen({ index }: { index: number }) {
  const router = useRouter();
  const { user, preview } = useStartUser();
  const step = TOUR[index];
  const last = index === TOUR.length - 1;
  const keep = preview ? '?preview' : '';

  const leave = async (how: 'tourDoneAt' | 'tourSkippedAt') => {
    if (user && !preview) await markOnboarding(user.uid, how).catch(() => undefined);
    router.push(`/start/categories${keep}`);
  };

  return (
    <StartShell wide skip={<SkipLink onClick={() => leave('tourSkippedAt')} />}>
      <motion.div key={index} className={styles.tour} initial={revealFrom} animate={{ opacity: 1, y: 0, transition: reveal }}>
          <div className={styles.picture}>
            <Image src={step.picture} alt={step.alt} width={270} height={466} priority unoptimized className={styles.phone} />
          </div>
          <div className={styles.words}>
            <h1 className={styles.title}>{step.title}</h1>
            <p className={styles.lead}>{step.text}</p>
            <div className={styles.dots} aria-label={`Step ${index + 1} of ${TOUR.length}`} role="img">
              {TOUR.map((t, i) => (
                <span key={t.title} className={`${styles.dot} ${i === index ? styles.dotOn : ''}`} />
              ))}
            </div>
            <div className={styles.actions}>
              {index > 0 && (
                <PressButton className={styles.back} aria-label="Back" onClick={() => router.push(`/start/tour/${index}${keep}`)}>
                  <ArrowLeft size={18} aria-hidden />
                </PressButton>
              )}
              <Button onClick={() => (last ? leave('tourDoneAt') : router.push(`/start/tour/${index + 2}${keep}`))}>{last ? 'Set up categories' : 'Next'}</Button>
            </div>
          </div>
      </motion.div>
    </StartShell>
  );
}
