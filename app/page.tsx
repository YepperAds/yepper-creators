
// app/page.tsx: server component
import { cookies } from 'next/headers';
import type { Metadata } from 'next';
import HomePage from '@/app/_components/home/HomePage';
import DashboardHome from '@/app/_components/dashboard/DashboardHome';
import ProtectedRoute from '@/app/_components/auth/ProtectedRoute';
import { getPublicWebsites, getPublicCreators, getPublicHotDeals } from '@/app/_lib/public-home';

const SITE_URL = process.env.NEXT_PUBLIC_APP_URL || process.env.FRONTEND_URL || 'https://yepper.cc';

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ dealId?: string }>;
}): Promise<Metadata> {
  const { dealId } = await searchParams;
  const deals = dealId ? await getPublicHotDeals() : [];
  const deal = deals.find((item) => item.id === dealId);
  if (!deal) {
    return {
      title: 'A direct advertising marketplace',
      description: 'Discover website and creator ad placements, or make your audience visible to brands with Yepper.',
    };
  }

  const title = `${deal.title} Hot Deal`;
  const description = deal.description || `Explore this Yepper Hot Deal for ${deal.totalPrice.toLocaleString()} RWF.`;
  const shareUrl = new URL('/', SITE_URL);
  shareUrl.searchParams.set('dealId', deal.id);

  return {
    title,
    description,
    openGraph: {
      type: 'website',
      url: shareUrl.toString(),
      title,
      description,
      ...(deal.coverImageUrl ? { images: [{ url: deal.coverImageUrl, alt: `${deal.title} Hot Deal flyer` }] } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      ...(deal.coverImageUrl ? { images: [deal.coverImageUrl] } : {}),
    },
  };
}

export default async function RootPage({
  searchParams,
}: {
  searchParams: Promise<{ dealId?: string }>;
}) {
  const cookieStore = await cookies();
  const session = cookieStore.get('yepper_session');
  const { dealId } = await searchParams;

  const [websites, creators, hotDeals] = await Promise.all([
    getPublicWebsites(),
    getPublicCreators(),
    getPublicHotDeals(),
  ]);

  if (session?.value) {
    // Cookie presence is just a fast routing heuristic; ProtectedRoute does
    // the real session validation (and bounces to /login if it's stale/forged).
    return (
      <ProtectedRoute>
        <DashboardHome websites={websites} creators={creators} hotDeals={hotDeals} />
      </ProtectedRoute>
    );
  }

  return <HomePage websites={websites} creators={creators} hotDeals={hotDeals} dealId={dealId} />;
}
