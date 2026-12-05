import { GlobeAltIcon } from "@/app/_components/shared/flaticon-icons";
import type { PublicWebsite, PublicCreator, HotDealItem } from '@/app/_lib/public-home';

function formatCount(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(value);
}

function getDomain(link: string): string {
  try {
    return new URL(link.startsWith('http') ? link : `https://${link}`).hostname.replace(/^www\./, '');
  } catch {
    return link;
  }
}

function IncludedItem({
  item,
  creator,
  website,
  variant,
}: {
  item: HotDealItem;
  creator?: PublicCreator;
  website?: PublicWebsite;
  variant: 'dark' | 'light';
}) {
  const dark = variant === 'dark';
  const isWebsite = item.itemType === 'website';
  const isQuoteOnly = item.itemType === 'custom_quote' || item.isLegacyCustomQuote;
  const platformName = isWebsite ? 'Website' : item.itemType === 'youtube' ? 'YouTube' : 'TikTok';
  const name = isWebsite
    ? website?.websiteName ?? item.websiteDomain ?? 'Website placement'
    : creator?.channelName ?? item.creatorName ?? `${platformName} creator`;
  const avatar = isWebsite ? website?.imageUrl : creator?.avatar ?? item.creatorAvatar;
  const audience = creator && (creator.followers ?? creator.subscribers ?? item.audienceCount);

  return (
    <li className="flex min-w-0 items-center gap-2.5">
      {avatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={avatar} alt="" className={`h-8 w-8 shrink-0 object-cover ${isWebsite ? 'rounded' : 'rounded-full'}`} />
      ) : isWebsite ? (
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded ${
          dark ? 'bg-surface-3 text-subtle' : 'bg-[#F1F1EF] text-[#5A5A60]'
        }`}>
          <GlobeAltIcon className="h-4 w-4" />
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={item.itemType === 'youtube' ? '/socials-icon/youtube-icon.png' : '/socials-icon/tiktok-icon.png'}
          alt=""
          className="h-5 w-5 shrink-0 object-contain"
        />
      )}
      <span className="min-w-0">
        <span className={`block truncate text-sm font-medium ${dark ? 'text-main' : 'text-[#0E0E0F]'}`}>{name}</span>
        <span className={`block truncate text-xs ${dark ? 'text-subtle' : 'text-[#5A5A60]'}`}>
          {isQuoteOnly
            ? item.isLegacyCustomQuote ? 'Custom quote (legacy)' : 'Custom quote (visit)'
            : isWebsite
            ? website?.websiteLink ? getDomain(website.websiteLink) : platformName
            : `${platformName}${audience ? ` · ${formatCount(audience)} audience` : ''}`}
        </span>
      </span>
    </li>
  );
}

export default function HotDealPlatformCard({
  items,
  creators,
  websites,
  variant = 'dark',
}: {
  items: HotDealItem[];
  creators: PublicCreator[];
  websites: PublicWebsite[];
  variant?: 'dark' | 'light';
}) {
  const creatorById = new Map(creators.map((creator) => [`${creator.provider || 'youtube'}:${creator.id}`, creator]));
  const websiteById = new Map(websites.map((website) => [String(website.id), website]));
  const validItems = items.filter((item) =>
    item.itemType === 'website'
      ? (!!item.websiteId && websiteById.has(String(item.websiteId))) || !!item.websiteDomain
      : (item.creatorId != null && creatorById.has(`${item.itemType === 'custom_quote' ? 'tiktok' : item.itemType}:${item.creatorId}`)) || !!item.creatorName,
  );

  if (validItems.length === 0) return null;

  return (
    <ul className="grid gap-3 sm:grid-cols-2" aria-label="Included placements">
      {validItems.map((item) => {
        const creator = item.creatorId == null ? undefined : creatorById.get(`${item.itemType === 'custom_quote' ? 'tiktok' : item.itemType}:${item.creatorId}`);
        const website = item.websiteId == null ? undefined : websiteById.get(String(item.websiteId));
        return <IncludedItem key={item.id} item={item} creator={creator} website={website} variant={variant} />;
      })}
    </ul>
  );
}
