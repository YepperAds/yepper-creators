'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowUpRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  EyeIcon,
  GlobeAltIcon,
  Instagram,
  MegaphoneIcon,
  SparklesIcon,
  TikTok,
  UsersIcon,
  YouTube,
} from '@/app/_components/shared/flaticon-icons';
import { brandColor, formatCompact } from '@/app/_lib/brand-color';
import type { PublicCreator, PublicCreatorProfile, PublicWebsite } from '@/app/_lib/public-home';
import { useStage } from './StageProvider';
import { creatorAudience, creatorDisplayName, creatorProfileHref } from './creator-meta';

/** Wide screens preview in the Creator brief panel; smaller ones go straight to booking. */
function useCreatorActions(creator: PublicCreator) {
  const stage = useStage();
  const name = creatorDisplayName(creator);
  const { color } = brandColor(name);
  const preview = () => stage.select(creator);
  return {
    stage,
    name,
    color,
    hover: () => stage.setTint(color),
    leave: () => stage.setTint(null),
    open: preview,
    book: () => stage.openPackages(creator),
  };
}

export function PlatformBadge({ platform, className = '' }: { platform: 'youtube' | 'tiktok' | 'instagram'; className?: string }) {
  const Icon = platform === 'instagram' ? Instagram : platform === 'tiktok' ? TikTok : YouTube;
  const label = platform === 'instagram' ? 'Instagram' : platform === 'tiktok' ? 'TikTok' : 'YouTube';
  const iconClass = platform === 'youtube' ? 'text-[#FF3B30]' : '';
  return (
    <span className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-[#fff] backdrop-blur-md ${platform === 'instagram' ? 'bg-[#DD2A7B]/90' : 'bg-black/55'} ${className}`}>
      <Icon className={`h-3.5 w-3.5 ${iconClass}`} />
      {label}
    </span>
  );
}

function audienceUnit(platform: PublicCreator['provider']) {
  return platform === 'youtube' ? 'subscribers' : 'followers';
}

function CreatorArt({ creator, name, className = '', preferAvatar = false }: { creator: PublicCreator; name: string; className?: string; preferAvatar?: boolean }) {
  const [broken, setBroken] = useState(false);
  const { color, ink } = brandColor(name);
  const src = preferAvatar ? creator.avatar || creator.videos?.[0]?.thumbnail : creator.videos?.[0]?.thumbnail || creator.avatar;
  return (
    <span className={`relative block overflow-hidden ${className}`} style={{ backgroundColor: color }}>
      {src && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" onError={() => setBroken(true)} className="h-full w-full object-cover" />
      ) : (
        <span className="flex h-full w-full items-center justify-center font-(--font-display) text-5xl font-bold" style={{ color: ink }}>
          {name.replace(/^@+/, '').charAt(0).toUpperCase() || 'Y'}
        </span>
      )}
    </span>
  );
}

/** Portrait media-kit card for a creator. */
export function CreatorTile({ creator }: { creator: PublicCreator }) {
  const { name, color, hover, leave, open, book, stage } = useCreatorActions(creator);
  const platform = creator.provider ?? 'youtube';
  const selected = stage.selected?.id === creator.id && stage.selected?.provider === creator.provider;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={(event) => { if (event.key === 'Enter') open(); }}
      onMouseEnter={hover}
      onMouseLeave={leave}
      onFocus={hover}
      onBlur={leave}
      aria-label={`${name}, ${formatCompact(creatorAudience(creator))} ${audienceUnit(platform)}`}
      aria-pressed={selected}
      style={{ ['--tile' as string]: color }}
      className={`group relative block aspect-[4/5] w-full cursor-pointer overflow-hidden rounded-2xl text-left shadow-[0_10px_30px_rgba(0,0,0,0.25)] ring-1 transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(0,0,0,0.35)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral ${selected ? 'ring-2 ring-coral' : 'ring-hairline'}`}
    >
      <CreatorArt creator={creator} name={name} className="absolute inset-0 h-full w-full transition-transform duration-500 group-hover:scale-105" />

      <span className="absolute inset-x-3 top-3 flex items-start">
        <PlatformBadge platform={platform} />
      </span>

      <span className="absolute inset-x-0 bottom-0 border-t-4 border-transparent bg-[#0c0c11]/88 p-3.5 text-[#fff] transition-colors duration-300 group-hover:border-(--tile)">
        <span className="flex items-center gap-2">
          {creator.avatar && creator.videos?.[0]?.thumbnail && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={creator.avatar} alt="" loading="lazy" className="h-7 w-7 shrink-0 rounded-full object-cover ring-2 ring-[#fff]/70" />
          )}
          <span className="min-w-0 truncate text-[15px] font-bold leading-tight">{name}</span>
        </span>
        <span className="mt-1.5 flex items-center gap-3 text-[13px] text-[#fff]/80">
          <span className="inline-flex items-center gap-1"><UsersIcon className="h-3.5 w-3.5" />{formatCompact(creatorAudience(creator))}</span>
          {creator.totalViews > 0 && <span className="inline-flex items-center gap-1"><EyeIcon className="h-3.5 w-3.5" />{formatCompact(creator.totalViews)}</span>}
        </span>
        <span className="grid grid-rows-[0fr] transition-[grid-template-rows] duration-300 group-hover:grid-rows-[1fr] group-focus-visible:grid-rows-[1fr]">
          <span className="overflow-hidden">
            <span
              role="button"
              tabIndex={-1}
              onClick={(event) => { event.stopPropagation(); book(); }}
              className="mt-3 flex h-9 items-center justify-center gap-1.5 rounded-full bg-coral text-sm font-bold text-on-inverse transition-colors hover:bg-coral-dark"
            >
              <MegaphoneIcon className="h-4 w-4" />
              Book
            </span>
          </span>
        </span>
      </span>
    </div>
  );
}

export function CreatorProfileTile({ profile }: { profile: PublicCreatorProfile }) {
  const stage = useStage();
  const [broken, setBroken] = useState(false);
  const { color, ink } = brandColor(profile.name);
  const avatar = profile.avatar || profile.accounts[0]?.avatar;
  const open = () => stage.openCreatorProfile(profile);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          open();
        }
      }}
      aria-label={`View ${profile.name}'s creator profile`}
      style={{ backgroundColor: color }}
      className="group relative block aspect-square w-full cursor-pointer overflow-hidden rounded-2xl text-left shadow-[0_10px_30px_rgba(0,0,0,0.25)] ring-1 ring-hairline transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(0,0,0,0.35)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral"
    >
      {avatar && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={avatar} alt="" loading="lazy" onError={() => setBroken(true)} className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center font-(--font-display) text-6xl font-bold" style={{ color: ink }}>
          {profile.name.replace(/^@+/, '').charAt(0).toUpperCase() || 'Y'}
        </span>
      )}
      <span className="absolute inset-x-3 top-3 flex flex-wrap gap-1.5">
        {profile.accounts.map((account) => (
          <span key={account.provider} title={account.provider} className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0c0c11]/75 ring-1 ring-[#fff]/20">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/socials-icon/${account.provider}-icon.png`} alt={account.provider} className="h-4 w-4 object-contain" />
          </span>
        ))}
      </span>
      <span className="absolute inset-x-0 bottom-0 border-t-4 border-transparent bg-[#0c0c11]/88 p-3.5 text-[#fff] transition-colors duration-300 group-hover:border-coral">
        <span className="block truncate text-[15px] font-bold leading-tight">{profile.name}</span>
        <span className="mt-1.5 flex items-center gap-2 text-[12px] text-[#fff]/80">
          <span>{profile.accounts.length} {profile.accounts.length === 1 ? 'account' : 'accounts'}</span>
          {profile.websites.length > 0 && <span>· {profile.websites.length} {profile.websites.length === 1 ? 'website' : 'websites'}</span>}
        </span>
      </span>
    </div>
  );
}

/** Numbered chart row for the Trending list. */
export function TrendingRow({ creator, rank }: { creator: PublicCreator; rank: number }) {
  const { name, hover, leave, open, book } = useCreatorActions(creator);
  const platform = creator.provider ?? 'youtube';
  const Icon = platform === 'instagram' ? Instagram : platform === 'tiktok' ? TikTok : YouTube;
  const iconClass = platform === 'youtube' ? 'text-[#FF3B30]' : '';
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={(event) => { if (event.key === 'Enter') open(); }}
      onMouseEnter={hover}
      onMouseLeave={leave}
      onFocus={hover}
      onBlur={leave}
      className="@container group cursor-pointer rounded-2xl p-2 pr-3 transition-colors hover:bg-glass focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral"
    >
      {/* The row sizes itself to its own width (container query), so it
          stays tidy in both the one- and two-column layouts. */}
      <span className="flex items-center gap-3 @[24rem]:gap-4">
      <span
        aria-hidden="true"
        className="w-9 shrink-0 text-center font-(--font-display) text-2xl font-extrabold tabular-nums text-transparent @[24rem]:w-12 @[24rem]:text-4xl"
        style={{ WebkitTextStroke: '1.5px var(--yp-text-secondary)' }}
      >
        {String(rank).padStart(2, '0')}
      </span>
      <CreatorArt creator={creator} name={name} preferAvatar className="yp-avatar h-12 w-12 shrink-0 rounded-full text-lg ring-2 ring-hairline @[24rem]:h-14 @[24rem]:w-14 @[24rem]:text-xl" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold text-main">{name}</span>
        <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-sm text-subtle">
          <Icon className={`h-3.5 w-3.5 shrink-0 ${iconClass}`} />
          <span className="truncate">{formatCompact(creatorAudience(creator))} {audienceUnit(platform)}</span>
        </span>
      </span>
      <span
        role="button"
        tabIndex={-1}
        aria-label={`Book ${name}`}
        onClick={(event) => { event.stopPropagation(); book(); }}
        className="flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-hairline px-3.5 text-sm font-bold text-main transition-colors group-hover:border-coral group-hover:bg-coral group-hover:text-on-inverse"
      >
        Book
      </span>
      </span>
    </div>
  );
}

/** Wide "Creator of the week" feature card. */
export function Spotlight({ creator }: { creator: PublicCreator }) {
  const { name, color, hover, leave, open, book } = useCreatorActions(creator);
  const platform = creator.provider ?? 'youtube';
  const Icon = platform === 'instagram' ? Instagram : platform === 'tiktok' ? TikTok : YouTube;
  const iconClass = platform === 'youtube' ? 'text-[#FF3B30]' : '';
  const profile = creatorProfileHref(creator);
  const median = creator.performance?.evaluable ? creator.performance.medianViews : null;

  return (
    <article
      onMouseEnter={hover}
      onMouseLeave={leave}
      className="relative isolate overflow-hidden rounded-3xl ring-1 ring-hairline"
      style={{ backgroundColor: `color-mix(in srgb, ${color} 55%, #0c0c11)` }}
    >

      <div className="flex flex-col gap-6 p-5 sm:flex-row sm:items-center sm:p-7 lg:gap-10 lg:p-9">
        <button type="button" onClick={open} aria-label={`Preview ${name}`} className="mx-auto w-44 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral sm:mx-0 sm:w-52 lg:w-60">
          <CreatorArt creator={creator} name={name} className="aspect-[4/5] w-full shadow-[0_16px_40px_rgba(0,0,0,0.45)]" />
        </button>
        <div className="min-w-0 text-[#fff]">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fff]/15 px-3 py-1 text-xs font-bold uppercase tracking-[0.12em] backdrop-blur">
            <SparklesIcon className="h-3.5 w-3.5" /> Creator of the week
          </span>
          <h3 className="mt-3 break-words font-(--font-display) text-3xl font-extrabold leading-[1.05] tracking-tight sm:text-4xl lg:text-5xl">{name}</h3>
          <p className="mt-3 line-clamp-2 max-w-xl text-[15px] leading-relaxed text-[#fff]/80">
            {creator.whatTheyDo || 'Strong recent views and a loyal audience: a safe bet for your next campaign.'}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Stat icon={<Icon className={`h-4 w-4 ${iconClass}`} />} label={`${formatCompact(creatorAudience(creator))} ${audienceUnit(platform)}`} />
            {creator.totalViews > 0 && <Stat icon={<EyeIcon className="h-4 w-4" />} label={`${formatCompact(creator.totalViews)} views`} />}
            {median ? <Stat icon={<SparklesIcon className="h-4 w-4" />} label={`${formatCompact(median)} median views`} /> : null}
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={book}
              className="flex h-12 items-center gap-2 rounded-full bg-coral px-6 text-[15px] font-bold text-on-inverse transition-transform hover:scale-[1.03] hover:bg-coral-dark active:scale-[0.98]"
            >
              <MegaphoneIcon className="h-5 w-5" />
              Book a campaign
            </button>
            {profile && platform !== 'instagram' && (
              <Link href={profile} className="flex h-12 items-center gap-1.5 rounded-full bg-[#fff]/15 px-5 text-[15px] font-bold text-[#fff] backdrop-blur transition-colors hover:bg-[#fff]/25">
                View page <ArrowUpRightIcon className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

function Stat({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <span className="inline-flex h-9 items-center gap-2 rounded-full bg-black/30 px-3.5 text-sm font-semibold text-[#fff] backdrop-blur">
      {icon}
      {label}
    </span>
  );
}

/** Media-kit card for a website's ad spaces. */
export function WebsiteTile({ website }: { website: PublicWebsite }) {
  const router = useRouter();
  const stage = useStage();
  const [broken, setBroken] = useState(false);
  const { color } = brandColor(website.websiteName);
  let domain = website.websiteLink;
  try { domain = new URL(website.websiteLink).hostname.replace(/^www\./, ''); } catch { /* keep raw */ }
  const categories = (website.businessCategories ?? []).filter((item) => item !== 'any');
  const open = () => router.push(`/?panel=advertise&websiteId=${website.id}`, { scroll: false });

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={(event) => { if (event.key === 'Enter') open(); }}
      onMouseEnter={() => stage.setTint(color)}
      onMouseLeave={() => stage.setTint(null)}
      aria-label={`${website.websiteName}, see ad spaces`}
      className="group relative block aspect-[4/5] w-full cursor-pointer overflow-hidden rounded-2xl text-left shadow-[0_10px_30px_rgba(0,0,0,0.25)] ring-1 ring-hairline transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(0,0,0,0.35)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral"
      style={{ backgroundColor: color, ['--tile' as string]: color }}
    >
      <span className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
        <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-black/55 px-2.5 text-xs font-semibold text-[#fff] backdrop-blur-md">
          <GlobeAltIcon className="h-3.5 w-3.5" /> Website
        </span>
        {website.trafficTier && <span className="inline-flex h-7 items-center rounded-md bg-[#fff] px-2.5 text-xs font-bold capitalize text-neutral-950 shadow-lg">{website.trafficTier}</span>}
      </span>
      <span className="absolute inset-x-0 top-[22%] flex justify-center">
        <span className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-3xl bg-[#fff] p-3 shadow-2xl transition-transform duration-500 group-hover:scale-105 sm:h-28 sm:w-28">
          {website.imageUrl && !broken ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={website.imageUrl} alt="" loading="lazy" onError={() => setBroken(true)} className="h-full w-full object-contain" />
          ) : (
            <GlobeAltIcon className="h-10 w-10 text-neutral-500" />
          )}
        </span>
      </span>
      <span className="absolute inset-x-0 bottom-0 bg-[#0c0c11]/88 p-3.5 text-[#fff]">
        <span className="block truncate text-[15px] font-bold">{website.websiteName}</span>
        <span className="mt-1 block truncate text-[13px] text-[#fff]/75">{categories.length ? categories.slice(0, 2).join(' · ') : domain}</span>
      </span>
    </div>
  );
}

/** Horizontal shelf with heading, count and scroll arrows. */
export function Shelf({ title, subtitle, count, onShowAll, children }: {
  title: string;
  subtitle?: string;
  count?: number;
  onShowAll?: () => void;
  children: React.ReactNode;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const scrollBy = (direction: 1 | -1) => {
    const row = rowRef.current;
    if (row) row.scrollBy({ left: direction * row.clientWidth * 0.8, behavior: 'smooth' });
  };
  return (
    <section className="group/shelf">
      <div className="mb-4 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2.5 font-(--font-display) text-xl font-bold tracking-tight text-main sm:text-2xl">
            <span className="truncate">{title}</span>
            {count !== undefined && count > 0 && (
              <span className="rounded-full bg-glass-strong px-2.5 py-0.5 font-sans text-sm font-semibold text-subtle">{count}</span>
            )}
          </h2>
          {subtitle && <p className="mt-1 text-sm text-subtle">{subtitle}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {onShowAll && (
            <button type="button" onClick={onShowAll} className="h-9 rounded-full bg-glass px-4 text-sm font-semibold text-main transition-colors hover:bg-glass-strong">
              See all
            </button>
          )}
          <button type="button" onClick={() => scrollBy(-1)} aria-label={`Scroll ${title} left`} className="hidden h-9 w-9 items-center justify-center rounded-full bg-glass text-main transition-colors hover:bg-glass-strong sm:flex">
            <ChevronLeftIcon className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => scrollBy(1)} aria-label={`Scroll ${title} right`} className="hidden h-9 w-9 items-center justify-center rounded-full bg-glass text-main transition-colors hover:bg-glass-strong sm:flex">
            <ChevronRightIcon className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div ref={rowRef} className="yp-scroll-row -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto overscroll-x-contain px-4 pb-2 pt-1 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:-mx-10 lg:scroll-px-10 lg:px-10">
        {children}
      </div>
    </section>
  );
}

/** Fixed-width slot for one card inside a Shelf. */
export function ShelfItem({ children }: { children: React.ReactNode }) {
  return <div className="w-[58vw] max-w-[230px] shrink-0 snap-start sm:w-[200px] lg:w-[210px] 2xl:w-[230px]">{children}</div>;
}
