'use client';

// The profile (Settings, Profile). The name lives where Dreda keeps it (the
// sign-in account and users/{uid}.name); the avatar, username and phone in
// settings/profile, Dredda's own document beside Dreda's settings. The email
// only changes once the new address is confirmed.

import { useMemo } from 'react';
import { sendPasswordResetEmail, updateProfile, verifyBeforeUpdateEmail } from 'firebase/auth';
import { doc, setDoc, updateDoc, type DocumentReference } from 'firebase/firestore';
import { getFirebaseAuth, getFirebaseFirestore } from '@/src/core/shared/config/firebaseClient';
import { useFirestoreDoc } from '@/src/core/shared/firestore/hooks';
import { userRef } from '@/src/core/shared/firestore/refs';
import { usePreview } from '@/src/shared/lib/usePreview';
import { useAuthUser } from '../model/useAuthUser';

/** The avatars Dredda offers instead of photos (design: Avatar art). */
export const AVATARS = ['woman-6', 'woman-1', 'woman-4', 'man-1', 'man-3'] as const;
export type AvatarId = (typeof AVATARS)[number];
export const isAvatar = (v: unknown): v is AvatarId => AVATARS.includes(v as AvatarId);

interface StoredProfile {
  avatar?: string;
  username?: string;
  phone?: string;
}

const profileRef = (uid: string) => doc(getFirebaseFirestore(), 'users', uid, 'settings', 'profile') as DocumentReference<StoredProfile>;

export interface Profile {
  loading: boolean;
  name: string;
  email: string;
  username: string;
  phone: string;
  avatar: AvatarId | null;
}

const SAMPLE: Profile = { loading: false, name: 'Ama Mbah', email: 'ama.mbah@mail.cm', username: 'ama.mbah', phone: '+237 670 000 000', avatar: 'woman-1' };

export function useProfile(): Profile {
  const preview = usePreview();
  const { user } = useAuthUser();
  const uid = preview === false ? user?.uid : undefined;
  const stored = useFirestoreDoc<StoredProfile>(useMemo(() => (uid ? profileRef(uid) : null), [uid]));
  if (preview) return SAMPLE;
  const p = stored.data;
  return {
    loading: preview === null || !user || stored.loading,
    name: user?.displayName ?? '',
    email: user?.email ?? '',
    username: p?.username ?? '',
    phone: p?.phone ?? '',
    avatar: isAvatar(p?.avatar) ? p.avatar : null,
  };
}

export interface ProfileDraft {
  name: string;
  username: string;
  phone: string;
  avatar: AvatarId | null;
  email: string;
}

/** Saves what changed. Says when a new email needs confirming first. */
export async function saveProfile(before: Profile, d: ProfileDraft): Promise<{ emailSent: boolean }> {
  const user = getFirebaseAuth().currentUser;
  if (!user) throw new Error('Sign in again to save your profile.');
  const name = d.name.trim();
  if (name !== before.name) {
    await updateProfile(user, { displayName: name });
    await updateDoc(userRef(user.uid), { name });
  }
  await setDoc(profileRef(user.uid), { avatar: d.avatar ?? '', username: d.username.trim(), phone: d.phone.trim() }, { merge: true });
  const email = d.email.trim();
  if (email && email !== before.email) {
    await verifyBeforeUpdateEmail(user, email);
    return { emailSent: true };
  }
  return { emailSent: false };
}

/** "Change your password": a link to the address signed in with. */
export async function sendPasswordLink(email: string): Promise<void> {
  await sendPasswordResetEmail(getFirebaseAuth(), email);
}
