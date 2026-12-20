'use client';

import { createContext, useContext } from 'react';

/** Opens the notifications panel, and how many are unread, from anywhere inside the signed-in frame. */
export const NotificationsContext = createContext<{ open: () => void; unread: number }>({ open: () => {}, unread: 0 });
export const useNotificationsPanel = () => useContext(NotificationsContext);
