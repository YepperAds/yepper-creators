import type { TikTokMediaKit } from './public-home';

const BACKEND_URL = process.env.ADSENSE_BACKEND_URL ?? 'http://localhost:5000';

export interface CreatorMonthlyPlan {
  id: string;
  name: string;
  includedItems: string[];
  monthlyPrice: number;
}

export interface CreatorPublicPageSettings {
  coverImage: string | null;
  categories: string[];
  city: string;
  packageSettings: Record<string, { visible: boolean; leadTimeDays: number }>;
  monthlyPlans: CreatorMonthlyPlan[];
  addOns: {
    promoCode: {
      enabled: boolean;
      customerDiscountPercent: number | null;
      creatorCommissionPercent: number | null;
      description: string;
    };
    popupAppearance: {
      enabled: boolean;
      hoursPerEvent: number | null;
      eventsPerMonth: number | null;
      description: string;
      price: number | null;
    };
    inStoreAppearance: {
      enabled: boolean;
      hours: number | null;
      description: string;
      price: number | null;
    };
    storyAddOn: { enabled: boolean; description: string; price: number | null };
  };
  audienceDetails: {
    ageRange: string;
    genderSplit: string;
    topCountries: string[];
    rwandanAudiencePercent: number | null;
    monthlyReach: number | null;
  };
  creatorPreferences?: {
    payout: {
      method: 'momo' | 'bank';
      accountName: string;
      phoneNumber: string;
      bankName: string;
      accountNumber: string;
    };
    notifications: {
      quoteRequests: boolean;
      campaignUpdates: boolean;
      payoutUpdates: boolean;
    };
    pauseBookings: boolean;
  };
}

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
  profileSource: 'account' | 'manual';
  bookingEnabled: boolean;
  avatar: string | null;
  bio: string | null;
  coverImage: string | null;
  categories: string[];
  city: string;
  packageSettings: CreatorPublicPageSettings['packageSettings'];
  monthlyPlans: CreatorMonthlyPlan[];
  addOns: CreatorPublicPageSettings['addOns'];
  audienceDetails: CreatorPublicPageSettings['audienceDetails'];
  creatorPreferences?: CreatorPublicPageSettings['creatorPreferences'];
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
