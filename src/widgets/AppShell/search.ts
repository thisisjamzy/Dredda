'use client';

import { createContext, useContext } from 'react';

/** Opens Search, from anywhere inside the signed-in frame. */
export const SearchContext = createContext<() => void>(() => {});
export const useOpenSearch = () => useContext(SearchContext);

/** How this computer writes the shortcut. Both keys work on every one. */
export const searchKeys = () => (typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform) ? '⌘ K' : 'Ctrl K');
