import { redirect } from 'next/navigation';

/** One income has its own page under Income now; old links still work. */
export default async function OldIncomePage({ params, searchParams }: { params: Promise<{ line: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ line }, { month, preview }] = await Promise.all([params, searchParams]);
  const query = new URLSearchParams({ ...(typeof month === 'string' ? { month } : {}), ...(preview !== undefined ? { preview: '' } : {}) }).toString();
  redirect(`/income/${encodeURIComponent(decodeURIComponent(line))}${query ? `?${query}` : ''}`);
}
