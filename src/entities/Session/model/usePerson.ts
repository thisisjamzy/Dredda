'use client';

import { usePreview } from '@/src/shared/lib/usePreview';
import { firstName } from './nextStep';
import { useAuthUser } from './useAuthUser';

/** Whose app this is, for the menus: first name and email. */
export function usePerson(): { name: string; email: string } {
  const { user } = useAuthUser();
  const preview = usePreview();
  if (preview) return { name: 'Ama', email: 'ama@example.com' };
  return { name: firstName(user?.displayName), email: user?.email ?? '' };
}
