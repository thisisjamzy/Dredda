'use client';

import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { PressButton } from './PressButton';
import { PressLink } from './PressLink';
import { LinkSpinner } from './Spinner';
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
    <PressButton className={cls(variant, block, className)} disabled={disabled} loading={loading} {...props}>
      {children}
    </PressButton>
  );
}

/** A link that looks like a button: the same busy circle while its page loads. */
export function ButtonLink({ variant = 'primary', block = true, className, children, ...props }: Omit<Common, 'loading'> & ComponentPropsWithoutRef<typeof PressLink>) {
  return (
    <PressLink className={cls(variant, block, className)} {...props}>
      {children as ReactNode}
      <LinkSpinner />
    </PressLink>
  );
}
