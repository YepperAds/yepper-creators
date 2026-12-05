import type { TikTokMediaKit } from './public-home';

const BACKEND_URL = process.env.ADSENSE_BACKEND_URL ?? 'http://localhost:5000';

export interface PublicCreatorPlatform {
  platform: 'youtube' | 'tiktok' | 'instagram';
  username: string;
  profileUrl: string | null;
  avatar: string | null;
  audienceCount: number;
  totalViews: number;
  totalPosts: number;
  performance: {
    level: string;
    multiplier: number;
    medianViews: number | null;
    medianViewsToAudience: number | null;
    eligibleVideoCount: number;
    evaluable: boolean;
  };
  packages: Array<{ code: string; name: string; description?: string; monthlyPrice: number }>;
  videos: Array<{
    title: string;
    views: number;
    likes: number;
    publishedAt: string | null;
    thumbnail: string | null;
    url: string | null;
    embedUrl: string | null;
  }>;
  tiktokProfile: TikTokMediaKit | null;
}

export interface PublicCreatorPageData {
  id: string;
  slug: string;
  name: string;
  username: string | null;
  acceptsPayments: boolean;
  avatar: string | null;
  bio: string | null;
  platforms: PublicCreatorPlatform[];
  campaignSummary: {
    profile_views: number;
    booking_intents: number;
    quote_requests: number;
  };
  campaigns: Array<{
    campaign_source: string;
    profile_views: number;
    booking_intents: number;
    quote_requests: number;
  }>;
}

export async function getPublicCreatorPage(slug: string): Promise<PublicCreatorPageData | null> {
  try {
    const response = await fetch(`${BACKEND_URL}/api/creators/public/${encodeURIComponent(slug)}`, {
      cache: 'no-store',
    });
    if (!response.ok) return null;
    const result = await response.json();
    return result?.success && result.data ? result.data : null;
  } catch {
    return null;
  }
}
