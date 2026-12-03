'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUpRightIcon, GlobeAltIcon } from "@/app/_components/shared/flaticon-icons";
import YoutubeChannelPackagePicker from './YoutubeChannelPackagePicker';
import type { PublicWebsite, PublicCreator } from '@/app/_lib/public-home';
import PlatformCreatorCard from './PlatformCreatorCard';

function WebsiteCard({ website, onOpen }: { website: PublicWebsite; onOpen: (website: PublicWebsite) => void }) {
  const [logoBroken, setLogoBroken] = useState(false);
  let domain = website.websiteLink;
  try {
    domain = new URL(website.websiteLink).hostname.replace(/^www\./, '');
  } catch {
    domain = website.websiteLink.replace(/^https?:\/\//, '').replace(/\/$/, '');
  }

  return (
    <button
      type="button"
      onClick={() => onOpen(website)}
      aria-label={`View ad spaces on ${website.websiteName}`}
      className="group flex w-52 shrink-0 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral"
    >
      <span className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-lg bg-surface-2">
        {website.imageUrl && !logoBroken ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={website.imageUrl} alt="" className="h-full w-full object-cover transition-transform duration-150 group-hover:scale-[1.02]" onError={() => setLogoBroken(true)} />
        ) : (
          <span className="flex h-full w-full items-center justify-center bg-raised text-subtle">
            <GlobeAltIcon className="h-10 w-10" />
          </span>
        )}
        <span className="absolute bottom-3 right-3 flex h-10 w-10 translate-y-1 items-center justify-center rounded-full bg-coral text-white opacity-0 shadow-lg transition duration-150 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
          <ArrowUpRightIcon className="h-5 w-5" />
        </span>
      </span>
      <span className="mt-3 truncate text-sm font-semibold text-white">{website.websiteName}</span>
      <span className="mt-1 truncate text-sm text-subtle">{domain}</span>
      <span className="mt-1 truncate text-sm text-subtle">{website.businessCategories.filter((item) => item !== 'any').slice(0, 2).join(' · ') || 'Website'}</span>
    </button>
  );
}

export default function DashboardFeed({
  websites,
  creators = [],
  onCreatorClick,
}: {
  websites: PublicWebsite[];
  creators?: PublicCreator[];
  onCreatorClick?: (creator: PublicCreator) => void;
}) {
  const router = useRouter();
  const [selectedPartnerChannel, setSelectedPartnerChannel] = useState<PublicCreator | null>(null);
  const openWebsite = (website: PublicWebsite) => router.push(`/?panel=advertise&websiteId=${website.id}`, { scroll: false });
  const openCreator = (creator: PublicCreator) => {
    if (creator.isPartnerChannel) {
      setSelectedPartnerChannel(creator);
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
      <div className="-mx-1 flex gap-5 overflow-x-auto px-1 pb-3">
        {creators.map((creator) => (
          <div key={`creator-${creator.provider ?? 'youtube'}-${creator.id}`} className="w-52 shrink-0">
            <PlatformCreatorCard
              creator={creator}
              onClick={() => openCreator(creator)}
              className="w-full"
              actionText={creator.isPartnerChannel ? 'View packages' : `Choose a ${creator.provider === 'tiktok' ? 'TikTok' : 'YouTube'} ad space`}
              enablePartnerSelection={creator.isPartnerChannel}
            />
          </div>
        ))}
        {websites.map((website) => (
          <WebsiteCard key={website.id} website={website} onOpen={openWebsite} />
        ))}
      </div>
      <YoutubeChannelPackagePicker
        channel={selectedPartnerChannel}
        onClose={() => setSelectedPartnerChannel(null)}
      />
    </>
  );
}
