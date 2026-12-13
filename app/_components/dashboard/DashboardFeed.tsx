'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRightIcon, GlobeAltIcon } from "@/app/_components/shared/flaticon-icons";
import YoutubeChannelPackagePicker from './YoutubeChannelPackagePicker';
import type { PublicWebsite, PublicCreator } from '@/app/_lib/public-home';
import PlatformCreatorCard from './PlatformCreatorCard';
import TierBadge from '@/app/_components/shared/TierBadge';
import WebsiteAdPreview from './WebsiteAdPreview';

function WebsiteCard({ website, onOpen }: { website: PublicWebsite; onOpen: (website: PublicWebsite) => void }) {
  const [logoBroken, setLogoBroken] = useState(false);
  const realCategories = (website.businessCategories ?? []).filter((item) => item !== 'any');
  let domain = website.websiteLink;
  try {
    domain = new URL(website.websiteLink).hostname.replace(/^www\./, '');
  } catch {
    domain = website.websiteLink.replace(/^https?:\/\//, '').replace(/\/$/, '');
  }

  return (
    <article className="flex h-full min-w-0 flex-col rounded-2xl border border-border bg-surface-2 p-4 transition-colors hover:border-border sm:p-5">
      <div className="mb-4 flex min-w-0 items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-white text-slate-500">
          {website.imageUrl && !logoBroken ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={website.imageUrl} alt="" className="h-full w-full object-contain" onError={() => setLogoBroken(true)} />
          ) : <GlobeAltIcon className="h-6 w-6" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-main">{website.websiteName}</span>
          <span className="mt-0.5 block truncate text-xs text-main">{domain}</span>
        </span>
        <span className="shrink-0" title={`${website.trafficTier} tier`}>
          <TierBadge tier={website.trafficTier} className="h-5 w-5" />
        </span>
      </div>

      <WebsiteAdPreview website={website} />

      <div className="mb-4 min-h-16 flex-1 border-t border-border/[0.08] pt-3">
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-main">Ad categories</p>
        {realCategories.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {realCategories.slice(0, 3).map((category) => (
              <span key={category} className="rounded-md bg-white/[0.07] px-2 py-1 text-[11px] font-medium text-main">{category}</span>
            ))}
            {realCategories.length > 3 && (
              <span className="rounded-md bg-white/[0.07] px-2 py-1 text-[11px] font-medium text-main">+{realCategories.length - 3}</span>
            )}
          </div>
        ) : <p className="text-xs text-main">Categories not listed</p>}
      </div>

      <button
        type="button"
        onClick={() => onOpen(website)}
        className="flex w-full items-center justify-between gap-2 rounded-lg bg-white px-3.5 py-2.5 text-left text-sm font-semibold text-black transition hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral"
      >
        <span>View ad spaces</span>
        <ArrowRightIcon className="h-4 w-4 shrink-0" />
      </button>
    </article>
  );
}

export default function DashboardFeed({
  websites,
  creators = [],
  onCreatorClick,
  layout = 'grid',
}: {
  websites: PublicWebsite[];
  creators?: PublicCreator[];
  onCreatorClick?: (creator: PublicCreator) => void;
  layout?: 'grid' | 'horizontal';
}) {
  const router = useRouter();
  const [selectedPartnerChannel, setSelectedPartnerChannel] = useState<PublicCreator | null>(null);
  const openWebsite = (website: PublicWebsite) => router.push(`/?panel=advertise&websiteId=${website.id}`, { scroll: false });
  const openCreator = (creator: PublicCreator) => {
    if (creator.isPartnerChannel) {
      setSelectedPartnerChannel(creator);
      return;
    }
    if (creator.provider === 'instagram' && creator.profileUsername) {
      router.push(`/creator/${encodeURIComponent(creator.profileUsername)}`);
      return;
    }
    if (onCreatorClick) onCreatorClick(creator);
    else router.push(`/?panel=advertise&creatorId=${creator.id}`, { scroll: false });
  };

  if (websites.length === 0 && creators.length === 0) {
    return <p className="py-8 text-sm text-subtle">No listings match these filters.</p>;
  }

  return (
    <>
      <div className={layout === 'horizontal'
        ? 'flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain pb-3'
        : 'grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 xl:grid-cols-3'}>
        {creators.map((creator) => (
          <div key={`creator-${creator.provider ?? 'youtube'}-${creator.id}`} className={layout === 'horizontal' ? 'w-[82vw] max-w-[270px] shrink-0 snap-start' : 'min-w-0'}>
            <PlatformCreatorCard
              creator={creator}
              onClick={() => openCreator(creator)}
              className="w-full"
              actionText={creator.isPartnerChannel ? 'View packages' : `View ${creator.provider === 'instagram' ? 'Instagram' : creator.provider === 'tiktok' ? 'TikTok' : 'YouTube'} profile`}
              enablePartnerSelection={creator.isPartnerChannel}
            />
          </div>
        ))}
        {websites.map((website) => (
          <div key={website.id} className={layout === 'horizontal' ? 'w-[82vw] max-w-[300px] shrink-0 snap-start' : 'min-w-0'}>
            <WebsiteCard website={website} onOpen={openWebsite} />
          </div>
        ))}
      </div>
      <YoutubeChannelPackagePicker
        key={selectedPartnerChannel?.id ?? 'closed'}
        channel={selectedPartnerChannel}
        onClose={() => setSelectedPartnerChannel(null)}
      />
    </>
  );
}
