'use client';

import { useMemo, useState } from 'react';
import {
  ArrowUpRightIcon,
  GlobeAltIcon,
  Instagram,
  TikTok,
  YouTube,
} from '@/app/_components/shared/flaticon-icons';
import type { PublicWebsite, PublicCreator } from '@/app/_lib/public-home';

const PAGE_SIZE = 10;

// Flat label colours the tiles cycle through. `ink` is the text colour that
// stays readable on that label.
const ACCENTS = [
  { bg: '#22D3EE', ink: '#0B0B0C' },
  { bg: '#FDE047', ink: '#0B0B0C' },
  { bg: '#E8472B', ink: '#FFFFFF' },
  { bg: '#F9A8D4', ink: '#0B0B0C' },
  { bg: '#BEF264', ink: '#0B0B0C' },
  { bg: '#1090C8', ink: '#FFFFFF' },
];

type Platform = 'youtube' | 'tiktok' | 'instagram' | 'website';

const PLATFORM = {
  youtube: { label: 'YouTube', icon: YouTube, bg: '#FF0000' },
  tiktok: { label: 'TikTok', icon: TikTok, bg: '#0B0B0C' },
  instagram: { label: 'Instagram', icon: Instagram, bg: '#DD2A7B' },
  website: { label: 'Website', icon: GlobeAltIcon, bg: '#1090C8' },
} as const;

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const formatReach = (n: number) => compact.format(Math.max(0, n || 0));

// "general-retail" -> "General retail"
function prettyCategory(slug: string): string {
  const text = slug.replace(/[-_]+/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function cleanDomain(link: string): string {
  try {
    return new URL(link).hostname.replace(/^www\./, '');
  } catch {
    return link.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0] || link;
  }
}

function websiteHref(id: string) {
  // Logged-out visitors log in, then land on the advertise panel with this site open.
  return `/login?from=${encodeURIComponent(`/?panel=advertise&websiteId=${encodeURIComponent(id)}`)}`;
}

function creatorHref(creator: PublicCreator) {
  return creator.profileUsername ? `/creator/${encodeURIComponent(creator.profileUsername)}` : null;
}

// ── One square media tile ────────────────────────────────────────────────────

function MediaTile({
  index,
  platform,
  label,
  reach,
  reachUnit,
  image: imageProp,
  logo: logoProp,
  initial,
  sample,
}: {
  index: number;
  platform: Platform;
  label: string;
  reach: string;
  reachUnit: string;
  image?: string | null;
  logo?: string | null;
  initial: string;
  sample?: boolean;
}) {
  const accent = ACCENTS[index % ACCENTS.length];
  const { icon: Icon, bg, label: platformLabel } = PLATFORM[platform];
  const [broken, setBroken] = useState<string | null>(null);
  // A failed picture falls back to the coloured initial tile.
  const image = imageProp && broken !== imageProp ? imageProp : null;
  const logo = logoProp && broken !== logoProp ? logoProp : null;
  const wordReach = /[a-z]{3}/i.test(reach); // "Starter" vs "1.6M"

  return (
    <div className="relative aspect-square overflow-hidden rounded-lg" style={{ background: image ? '#18181B' : accent.bg }}>
      {image ? (
        // Social profile pictures come from provider CDNs, so use a plain img.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={image}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setBroken(image ?? null)}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center pb-8">
          {logo ? (
            <span className="flex h-[38%] w-[38%] items-center justify-center rounded-lg bg-[#fff] p-[7%] shadow-[0_12px_30px_-12px_rgba(0,0,0,0.45)] transition-transform duration-500 group-hover:scale-105">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logo} alt="" loading="lazy" onError={() => setBroken(logo ?? null)} className="h-full w-full object-contain" />
            </span>
          ) : (
            <span className="font-(--font-display) text-[clamp(3rem,9vw,5rem)] font-bold leading-none opacity-90 transition-transform duration-500 group-hover:scale-105" style={{ color: accent.ink }}>
              {initial}
            </span>
          )}
        </div>
      )}

      {/* Platform mark, top left */}
      <span
        title={platformLabel}
        className="absolute left-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full text-[#fff] ring-2 ring-[#ffffff40]"
        style={{ background: bg }}
      >
        <Icon className="h-3.5 w-3.5" />
      </span>

      {sample && (
        <span className="absolute right-2.5 top-2.5 rounded-sm bg-[#0B0B0C] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#fff]">
          Sample
        </span>
      )}

      {/* Name label + reach, bottom */}
      <div className="absolute inset-x-2.5 bottom-2.5 flex items-end justify-between gap-2">
        <span
          className="min-w-0 truncate rounded-sm px-1.5 py-0.5 text-[13px] font-bold leading-tight sm:text-[14px]"
          style={{ background: accent.bg, color: accent.ink, outline: image ? 'none' : '2px solid #0B0B0C' }}
        >
          {label}
        </span>
        <span
          className="flex shrink-0 flex-col items-end rounded-sm px-1.5 pb-0.5 pt-1 leading-none"
          style={{ background: accent.bg, color: accent.ink, outline: image ? 'none' : '2px solid #0B0B0C' }}
        >
          <span className={`font-(--font-display) font-bold tracking-[-0.03em] ${wordReach ? 'text-[14px] sm:text-[16px]' : 'text-[22px] sm:text-[26px]'}`}>{reach}</span>
          <span className="text-[9px] font-bold uppercase tracking-wider opacity-80">{reachUnit}</span>
        </span>
      </div>
    </div>
  );
}

// ── Directory ────────────────────────────────────────────────────────────────

export default function ExploreDirectory({
  websites,
  creators,
  usesSampleWebsites,
  usesSampleCreators,
}: {
  websites: PublicWebsite[];
  creators: PublicCreator[];
  usesSampleWebsites?: boolean;
  usesSampleCreators?: boolean;
}) {
  const [activeTab, setActiveTab] = useState<'all' | 'websites' | 'youtube' | 'tiktok' | 'instagram'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [visible, setVisible] = useState(PAGE_SIZE);

  const allCategories = useMemo(() => {
    const set = new Set<string>();
    websites.forEach((w) => w.businessCategories?.forEach((c) => c !== 'any' && set.add(c)));
    return Array.from(set);
  }, [websites]);

  const filteredWebsites = useMemo(() => {
    if (activeTab === 'youtube' || activeTab === 'tiktok' || activeTab === 'instagram') return [];
    if (selectedCategory === 'all') return websites;
    return websites.filter((w) => w.businessCategories?.some((c) => c.toLowerCase() === selectedCategory.toLowerCase()));
  }, [websites, activeTab, selectedCategory]);

  const filteredCreators = useMemo(() => {
    if (activeTab === 'websites') return [];
    if (activeTab === 'youtube') return creators.filter((c) => (c.provider ?? 'youtube') === 'youtube');
    if (activeTab === 'tiktok') return creators.filter((c) => c.provider === 'tiktok');
    if (activeTab === 'instagram') return creators.filter((c) => c.provider === 'instagram');
    return creators;
  }, [creators, activeTab]);

  // Interleave so "All media" doesn't open on a wall of one kind
  // (two creators, then one website, repeating).
  const items = useMemo(() => {
    const out: ({ kind: 'website'; website: PublicWebsite } | { kind: 'creator'; creator: PublicCreator })[] = [];
    let w = 0;
    let c = 0;
    while (w < filteredWebsites.length || c < filteredCreators.length) {
      for (let k = 0; k < 2 && c < filteredCreators.length; k++) out.push({ kind: 'creator', creator: filteredCreators[c++] });
      if (w < filteredWebsites.length) out.push({ kind: 'website', website: filteredWebsites[w++] });
    }
    return out;
  }, [filteredWebsites, filteredCreators]);

  const resetPaging = () => setVisible(PAGE_SIZE);

  const tabs = [
    { id: 'all', label: 'All media', count: websites.length + creators.length },
    { id: 'youtube', label: 'YouTube', count: creators.filter((c) => (c.provider ?? 'youtube') === 'youtube').length },
    { id: 'tiktok', label: 'TikTok', count: creators.filter((c) => c.provider === 'tiktok').length },
    { id: 'instagram', label: 'Instagram', count: creators.filter((c) => c.provider === 'instagram').length },
    { id: 'websites', label: 'Websites', count: websites.length },
  ] as const;

  const renderCreator = (creator: PublicCreator, index: number) => {
    const platform: Platform = creator.provider === 'instagram' ? 'instagram' : creator.provider === 'tiktok' ? 'tiktok' : 'youtube';
    const usesFollowers = platform !== 'youtube';
    const audience = creator.followers ?? creator.subscribers ?? 0;
    const name = creator.channelName || creator.name;
    const handle = creator.username ? `@${creator.username.replace(/^@+/, '')}` : null;
    const profileHref = creatorHref(creator);
    const stats = [
      `${formatReach(audience)} ${usesFollowers ? 'followers' : 'subscribers'}`,
      creator.totalViews ? `${formatReach(creator.totalViews)} views` : null,
    ].filter(Boolean).join(' · ');
    const tile = (
      <>
        <MediaTile
          index={index}
          platform={platform}
          label={name}
          reach={formatReach(audience)}
          reachUnit={usesFollowers ? 'followers' : 'subs'}
          image={creator.avatar}
          initial={(name || 'C').charAt(0).toUpperCase()}
          sample={usesSampleCreators}
        />
        <p className="mt-3 truncate text-[15px] font-bold text-[#0B0B0C] transition-colors group-hover:text-[#E8472B]">{name}</p>
      </>
    );

    return (
      <article key={`creator-${platform}-${creator.id}-${index}`} className="min-w-0">
        {usesSampleCreators || !profileHref ? (
          <div className="group block">{tile}</div>
        ) : (
          <a href={profileHref} className="group block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E8472B]">
            {tile}
          </a>
        )}
        <p className="mt-0.5 line-clamp-2 text-[13px] leading-5 text-[#6B6B70]">
          {stats}
          {creator.whatTheyDo ? ` · ${creator.whatTheyDo}` : ''}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold">
          {creator.channelUrl && (
            <a
              href={creator.channelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[#3A3A3F] hover:text-[#0B0B0C] hover:underline"
            >
              {platform === 'tiktok' ? (handle ?? 'TikTok') : platform === 'instagram' ? 'Instagram' : 'Channel'} <ArrowUpRightIcon className="h-3 w-3" />
            </a>
          )}
          {!usesSampleCreators && profileHref && (
            <a href={profileHref} className="text-[#E8472B] hover:underline">
              Media kit
            </a>
          )}
        </div>
      </article>
    );
  };

  const renderWebsite = (website: PublicWebsite, index: number) => {
    const domain = cleanDomain(website.websiteLink);
    const categories = (website.businessCategories ?? []).filter((c) => c !== 'any').slice(0, 2).map(prettyCategory);
    const tier = website.trafficTier || 'Standard';

    return (
      <article key={`site-${website.id}-${index}`} className="min-w-0">
        <a href={websiteHref(website.id)} className="group block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E8472B]">
          <MediaTile
            index={index}
            platform="website"
            label={website.websiteName}
            reach={tier.charAt(0).toUpperCase() + tier.slice(1).toLowerCase()}
            reachUnit="traffic"
            logo={website.imageUrl}
            initial={(website.websiteName || 'W').charAt(0).toUpperCase()}
            sample={usesSampleWebsites}
          />
          <p className="mt-3 truncate text-[15px] font-bold text-[#0B0B0C] transition-colors group-hover:text-[#E8472B]">{website.websiteName}</p>
        </a>
        <p className="mt-0.5 line-clamp-2 text-[13px] leading-5 text-[#6B6B70]">
          {[website.websiteLink && website.websiteLink !== '#' ? domain : null, ...categories].filter(Boolean).join(' · ')}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold">
          <a
            href={website.websiteLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[#3A3A3F] hover:text-[#0B0B0C] hover:underline"
          >
            Visit site <ArrowUpRightIcon className="h-3 w-3" />
          </a>
          <a href={websiteHref(website.id)} className="text-[#E8472B] hover:underline">
            Ad spaces
          </a>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-8">
      {/* ── Filters ─────────────────────────────────────────────── */}
      <div className="flex flex-col gap-4 border-b border-[#E4E2DC] pb-6">
        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => { setActiveTab(tab.id); resetPaging(); }}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-semibold transition-colors ${
                  active ? 'bg-[#0B0B0C] text-[#fff]' : 'border border-[#E4E2DC] bg-[#fff] text-[#3A3A3F] hover:border-[#0B0B0C]'
                }`}
              >
                {tab.label}
                <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${active ? 'bg-[#ffffff26]' : 'bg-[#F0EDE8] text-[#7A7A80]'}`}>{tab.count}</span>
              </button>
            );
          })}
        </div>

        {allCategories.length > 0 && (activeTab === 'all' || activeTab === 'websites') && (
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
            <span className="mr-1 shrink-0 self-center text-[12px] font-medium text-[#9A9A9F]">Website niche</span>
            {['all', ...allCategories].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => { setSelectedCategory(cat); resetPaging(); }}
                className={`shrink-0 rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                  selectedCategory === cat ? 'bg-[#0B0B0C] text-[#fff]' : 'bg-[#F0EDE8] text-[#5A5A60] hover:bg-[#E4E2DC]'
                }`}
              >
                {cat === 'all' ? 'All' : prettyCategory(cat)}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── Tiles ───────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 lg:grid-cols-5 lg:gap-x-5">
        {items.slice(0, visible).map((item, index) =>
          item.kind === 'website' ? renderWebsite(item.website, index) : renderCreator(item.creator, index),
        )}
      </div>

      {items.length > visible && (
        <div className="flex flex-col items-center gap-2 pt-2">
          <button type="button" onClick={() => setVisible((v) => v + PAGE_SIZE)} className="mkt-btn mkt-btn-ink">
            Show more
          </button>
          <p className="text-[13px] text-[#7A7A80]">Showing {visible} of {items.length}</p>
        </div>
      )}

      {items.length === 0 && (
        <div className="rounded-xl border border-dashed border-[#D9D5CC] py-16 text-center">
          <p className="text-[15px] font-medium text-[#5A5A60]">Nothing matches this filter yet.</p>
          <button
            type="button"
            onClick={() => { setActiveTab('all'); setSelectedCategory('all'); resetPaging(); }}
            className="mt-3 text-[14px] font-bold text-[#E8472B] underline"
          >
            Reset filters
          </button>
        </div>
      )}
    </div>
  );
}
