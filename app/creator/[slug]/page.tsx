import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import CreatorPublicPageClient from './CreatorPublicPageClient';
import { getPublicCreatorPage } from '@/app/_lib/creator-public-page';

const SITE_URL = process.env.NEXT_PUBLIC_APP_URL || process.env.FRONTEND_URL || 'https://yepper.cc';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const creator = await getPublicCreatorPage(slug);
  if (!creator) return { title: 'Creator page not found | Yepper' };
  const title = `${creator.name} | Yepper Creator`;
  const description = creator.bio || `Explore ${creator.name}'s creator channels, audience, recent content, and bookable packages on Yepper.`;
  const url = new URL(`/creator/${encodeURIComponent(creator.slug)}`, SITE_URL).toString();
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: 'profile',
      url,
      title,
      description,
      ...(creator.avatar ? { images: [{ url: creator.avatar, alt: `${creator.name} on Yepper` }] } : {}),
    },
    twitter: {
      card: creator.avatar ? 'summary_large_image' : 'summary',
      title,
      description,
      ...(creator.avatar ? { images: [creator.avatar] } : {}),
    },
  };
}

export default async function CreatorPublicPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const creator = await getPublicCreatorPage(slug);
  if (!creator) notFound();
  return <CreatorPublicPageClient creator={creator} />;
}
