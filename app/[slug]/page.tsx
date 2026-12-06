import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import CreatorPublicPageClient from '@/app/creator/[slug]/CreatorPublicPageClient';
import { getPublicCreatorPage } from '@/app/_lib/creator-public-page';

const SITE_URL = process.env.NEXT_PUBLIC_APP_URL || process.env.FRONTEND_URL || 'https://yepper.cc';

function absoluteHttpsUrl(path: string) {
  const url = new URL(path, SITE_URL);
  url.protocol = 'https:';
  return url.toString();
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const creator = await getPublicCreatorPage(slug);
  if (!creator) return { title: 'Page not found | Yepper' };
  const title = `Advertise with ${creator.name} on Yepper`;
  const description = creator.bio || `Explore ${creator.name}'s audience, recent work, and creator packages on Yepper.`;
  const url = absoluteHttpsUrl(`/${encodeURIComponent(creator.slug)}`);
  const image = absoluteHttpsUrl(`/${encodeURIComponent(creator.slug)}/opengraph-image`);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: 'profile',
      url,
      title,
      description,
      images: [{ url: image, width: 1200, height: 630, alt: `${creator.name} on Yepper` }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [image],
    },
  };
}

export default async function ShortCreatorPublicPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const creator = await getPublicCreatorPage(slug);
  if (!creator) notFound();
  return <CreatorPublicPageClient creator={creator} />;
}
