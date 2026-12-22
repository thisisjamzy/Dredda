import { redirect } from 'next/navigation';

/** Income has its own page now; old links still work. */
export default async function OldIncomePlanPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { month, preview } = await searchParams;
  const query = new URLSearchParams({ ...(typeof month === 'string' ? { month } : {}), ...(preview !== undefined ? { preview: '' } : {}) }).toString();
  redirect(`/income${query ? `?${query}` : ''}`);
}
