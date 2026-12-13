// ─────────────────────────────────────────────────────────────────────────────
// Public homepage data: server-side only.
// Calls the backend directly (no auth needed, nothing to forward) for the
// logged-out landing page: all websites + all creators with YouTube videos.
// ─────────────────────────────────────────────────────────────────────────────

const BACKEND_URL = process.env.ADSENSE_BACKEND_URL ?? 'http://localhost:5000';

export interface PublicWebsite {
  id: string;
  ownerId?: string | null;
  websiteName: string;
  websiteLink: string;
  imageUrl: string | null;
  businessCategories: string[];
  trafficTier: string;
  isProspect?: boolean;
  acceptsPayments?: boolean;
}

export interface PublicVideo {
  title: string;
  views: number;
  likes: number;
  published_at: string | null;
  thumbnail: string | null;
  url: string | null;
  embedUrl?: string | null;
}

export interface TikTokMediaKit {
  postsPerWeek: number;
  sponsoredPostsPerMonth: number;
  enabledPackages?: string[];
}

export type SocialPlatform = 'youtube' | 'tiktok' | 'instagram';

export interface PublicCreatorSocialAccount {
  provider: SocialPlatform;
  username: string;
  profileUrl: string | null;
  avatar: string | null;
  audienceCount: number;
  totalViews: number;
  videos: PublicVideo[];
  creator: PublicCreator;
}

export interface PublicCreatorProfile {
  id: string;
  profileUsername: string | null;
  name: string;
  avatar: string | null;
  whatTheyDo: string | null;
  accounts: PublicCreatorSocialAccount[];
  websites: PublicWebsite[];
}

export interface PublicCreator {
  id: string;
  profileUsername?: string | null;
  creatorName?: string | null;
  creatorAvatar?: string | null;
  creatorProfile?: PublicCreatorProfile;
  provider?: SocialPlatform;
  isPartnerChannel?: boolean;
  acceptsPayments?: boolean;
  username: string;
  name: string;
  avatar: string | null;
  whatTheyDo: string | null;
  channelName: string;
  channelUrl: string | null;
  subscribers: number;
  followers?: number;
  startingPrice?: number | null;
  totalViews: number;
  performance?: {
    level: string;
    multiplier: number;
    medianViews: number | null;
    medianViewsToAudience: number | null;
    eligibleVideoCount: number;
    evaluable: boolean;
  };
  videos: PublicVideo[];
  tiktokProfile?: TikTokMediaKit | null;
}

export async function getPublicWebsites(): Promise<PublicWebsite[]> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/websites`, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export async function getPublicCreators(): Promise<PublicCreator[]> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/creators/public`, { cache: 'no-store' });
    if (!res.ok) return [];
    const json = await res.json();
    return json?.success && Array.isArray(json.data) ? json.data : [];
  } catch {
    return [];
  }
}

export interface HotDealItem {
  id: string;
  itemType: 'youtube' | 'tiktok' | 'website' | 'custom_quote';
  creatorId: number | null;
  slotType: string | null;
  durationBand: string | null;
  packageCode: string | null;
  serviceType?: string | null;
  creatorUsername?: string | null;
  isLegacyCustomQuote?: boolean;
  commitmentMonths: number | null;
  adType: string | null;
  websiteId: string | null;
  categoryId: string | null;
  creatorName?: string | null;
  creatorAvatar?: string | null;
  audienceCount?: number | null;
  websiteDomain?: string | null;
  systemPrice: number | null;
  dealPrice: number | null;
}

export interface HotDeal {
  id: string;
  title: string;
  description: string | null;
  businessCategory: string;
  coverImageUrl: string | null;
  status: string;
  items: HotDealItem[];
  totalPrice: number;
}

export async function getPublicHotDeals(): Promise<HotDeal[]> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/hot-deals`, { cache: 'no-store' });
    if (!res.ok) return [];
    const json = await res.json();
    return json?.success && Array.isArray(json.data) ? json.data : [];
  } catch {
    return [];
  }
}
