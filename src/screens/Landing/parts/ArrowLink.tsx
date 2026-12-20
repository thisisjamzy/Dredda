'use client';

import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { arrowSlide, press, snap } from '@/src/shared/motion/tokens';
import styles from './parts.module.css';

/** A pill with a red arrow circle that slides a little on hover. */
export function ArrowLink({ href, label, about, tone, wide = false }: { href: string; label: string; /** What it is about, for screen readers. */ about: string; tone: 'black' | 'white'; wide?: boolean }) {
  return (
    <motion.a href={href} className={`${styles.arrowLink} ${tone === 'white' ? styles.onWhite : styles.onBlack} ${wide ? styles.wide : ''}`} initial="rest" whileHover="hover" whileTap={press} transition={snap}>
      <span>
        {label}
        <span className="visually-hidden">: {about}</span>
      </span>
      <motion.span className={styles.arrowCircle} variants={{ rest: { x: 0 }, hover: arrowSlide }} transition={snap} aria-hidden>
        <ArrowRight size={18} />
      </motion.span>
    </motion.a>
  );
}
