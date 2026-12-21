import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { tourIndex } from '@/src/entities/Session';
import { TourScreen } from '@/src/screens/Start';

export const metadata: Metadata = { title: 'Welcome to Dredda' };

export default async function Page({ params }: { params: Promise<{ step: string }> }) {
  const index = tourIndex((await params).step);
  if (index === null) notFound();
  return <TourScreen index={index} />;
}
