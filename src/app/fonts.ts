import { Inter, Sora } from 'next/font/google';

/** Sora SemiBold for headings and amounts. */
export const sora = Sora({ subsets: ['latin'], weight: ['600'], variable: '--font-sora', display: 'swap' });

/** Inter for everything else. */
export const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
