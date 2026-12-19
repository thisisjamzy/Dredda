'use client';

import type { ComponentPropsWithoutRef } from 'react';
import { PressButton } from './PressButton';
import { PressLink } from './PressLink';
import styles from './Button.module.css';

type Variant = 'primary' | 'secondary' | 'light' | 'ghostLight' | 'outline' | 'accent';
type Common = { variant?: Variant; block?: boolean; loading?: boolean };

function cls(variant: Variant, block: boolean, extra?: string) {
  return [styles.button, styles[variant], block ? styles.block : '', extra ?? ''].join(' ');
}

/** A 48 px pill. primary is black, secondary is tonal grey, light is
 *  white on red, ghostLight is a white outline on red, outline is a grey
 *  outline on white, accent is red (one main action, never an error). */
export function Button({ variant = 'primary', block = true, loading = false, className, children, disabled, ...props }: Common & ComponentPropsWithoutRef<typeof PressButton>) {
  return (
    <PressButton className={cls(variant, block, className)} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {children}
    </PressButton>
  );
}

export function ButtonLink({ variant = 'primary', block = true, className, ...props }: Omit<Common, 'loading'> & ComponentPropsWithoutRef<typeof PressLink>) {
  return <PressLink className={cls(variant, block, className)} {...props} />;
}
