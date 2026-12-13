'use client';

import VideoEmbed from '@/app/_components/home/VideoEmbed';
import { getYoutubePricingForCommitment } from '@/app/_lib/pricing/youtubePricing';
import type { PublicCreator } from '@/app/_lib/public-home';
import { ArrowUpRightIcon } from "@/app/_components/shared/flaticon-icons";

function formatCount(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(value);
}

function avatarTint(name: string) {
  const hue = Array.from(name).reduce((total, character) => total + character.charCodeAt(0), 0) % 360;
  return `hsl(${hue} 24% 20%)`;
}

export default function PlatformCreatorCard({
  creator,
  onClick,
  className = '',
  actionText,
  enablePartnerSelection = false,
  selected = false,
}: {
  creator: PublicCreator;
  onClick: () => void;
  className?: string;
  actionText?: string;
  enablePartnerSelection?: boolean;
  selected?: boolean;
}) {
  const platform = creator.provider ?? 'youtube';
  const isYouTube = platform === 'youtube';
  const platformName = platform === 'instagram' ? 'Instagram' : platform === 'tiktok' ? 'TikTok' : 'YouTube';
  const platformIcon = `/socials-icon/${platform}-icon.png`;
  const audienceCount = creator.followers ?? creator.subscribers ?? 0;
  const audienceLabel = isYouTube ? 'subscribers' : 'followers';
  const channelName = creator.channelName || creator.username || creator.name;
  const identityLabel = !isYouTube && creator.username
    ? `@${creator.username.replace(/^@+/, '')}`
    : channelName;
  const video = creator.videos?.[0];
  const monthlyPrice = creator.startingPrice !== undefined
    ? creator.startingPrice
    : isYouTube ? getYoutubePricingForCommitment(creator.subscribers, 1).monthlyPrice : null;
  const performanceSummary = creator.performance?.evaluable && creator.performance.medianViews !== null
    ? `${formatCount(creator.performance.medianViews)} median recent views (${Math.round((creator.performance.medianViewsToAudience ?? 0) * 100)}% of audience)`
    : null;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={creator.isPartnerChannel && !enablePartnerSelection}
      aria-pressed={creator.isPartnerChannel && enablePartnerSelection ? selected : undefined}
      aria-label={`${actionText || 'View packages for'} ${identityLabel}`}
      className={`group relative flex w-full flex-col overflow-hidden rounded-lg text-left transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral disabled:cursor-default ${className}`}
    >
      <span className="relative block aspect-[4/3] w-full overflow-hidden rounded-lg bg-surface-2">
        {video?.thumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={video.thumbnail} alt="" className="h-full w-full object-cover transition-transform duration-150 group-hover:scale-[1.02]" />
        ) : video?.url ? (
          <span className="block h-full w-full">
            <VideoEmbed url={video.url} thumbnail={null} title={video.title || `${channelName} ${platformName} video`} />
          </span>
        ) : creator.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={creator.avatar} alt={`${channelName} profile`} className="h-full w-full object-cover transition-transform duration-150 group-hover:scale-[1.02]" />
        ) : (
          <span
            className="flex h-full w-full items-center justify-center font-(--font-display) text-5xl font-bold text-main"
            style={{ backgroundColor: avatarTint(channelName) }}
            aria-hidden="true"
          >
            {channelName.trim().replace(/^@+/, '').charAt(0).toUpperCase() || 'Y'}
          </span>
        )}
        <span className="absolute bottom-3 right-3 flex h-10 w-10 translate-y-1 items-center justify-center rounded-full bg-coral text-main opacity-0 shadow-lg transition duration-150 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
          <ArrowUpRightIcon className="h-5 w-5" />
        </span>
      </span>

      <span className="flex min-w-0 items-center gap-2 pt-3">
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-main">{identityLabel}</span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={platformIcon} alt={platformName} className="h-4 w-4 shrink-0 object-contain" />
      </span>
      <span className="mt-1 text-sm text-subtle">{formatCount(audienceCount)} {audienceLabel}</span>
      <span className="mt-1 text-xs text-subtle">
        {formatCount(creator.totalViews)} {platformName} views
        {performanceSummary ? ` · ${performanceSummary}` : ''}
      </span>
      <span className="mt-1 tabular-nums text-sm font-medium text-main">
        {monthlyPrice === null ? 'View package pricing' : `From RWF ${monthlyPrice.toLocaleString('en-US')} / month`}
      </span>
    </button>
  );
}
