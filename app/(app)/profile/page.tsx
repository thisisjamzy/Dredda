import { redirect } from 'next/navigation';

/** The account menu's Profile is the Profile section of Settings. */
export default function ProfilePage() {
  redirect('/settings/profile');
}
