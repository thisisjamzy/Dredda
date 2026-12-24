import { useLayoutEffect, useRef } from 'react';

/** The latest value in a ref, so an effect can call a callback prop without
 *  re-running each time the parent passes a new function. Windows use it for
 *  onClose: their focus effect must run only when they open and close, or
 *  every letter typed (a re-render) would move the focus and shut the phone
 *  keyboard. */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}
