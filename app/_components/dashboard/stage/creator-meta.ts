import { getYoutubePricingForCommitment } from '@/app/_lib/pricing/youtubePricing';
import type { PublicCreator } from '@/app/_lib/public-home';

export function creatorDisplayName(creator: PublicCreator) {
  if (creator.provider !== 'youtube' && creator.username) return `@${creator.username.replace(/^@+/, '')}`;
  return creator.channelName || creator.username || creator.name;
}

/** Monthly "from" price, or null when the creator prices per package/quote. */
export function creatorMonthlyPrice(creator: PublicCreator): number | null {
  if (creator.startingPrice !== undefined) return creator.startingPrice ?? null;
  if (creator.provider !== 'youtube') return null;
  return getYoutubePricingForCommitment(creator.subscribers, 1).monthlyPrice;
}

export function creatorAudience(creator: PublicCreator) {
  return creator.followers ?? creator.subscribers ?? 0;
}

/** Link to the creator's public Yepper page, when they have one. */
export function creatorProfileHref(creator: PublicCreator) {
  return creator.profileUsername ? `/creator/${encodeURIComponent(creator.profileUsername)}` : null;
}
