'use client';

import { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowUpRightIcon, MegaphoneIcon, PlayIcon, XMarkIcon, LinkIcon, PanelRight } from '@/app/_components/shared/flaticon-icons';
import { useOptionalStage } from './stage/StageProvider';
import type { PublicCreator } from '@/app/_lib/public-home';
import { brandColor, formatCompact } from '@/app/_lib/brand-color';
import { creatorDisplayName, creatorProfileHref } from './stage/creator-meta';

// "Now viewing": the Spotify right panel, reimagined as a creator preview.
// Click any creator tile and its details land here, with the booking CTA a
// thumb's reach away. With nothing selected it becomes a summary of the
// user's own Yepper (ads running + their shareable page).
// Collapsed/expanded is remembered per browser. A tiny external store keeps
// the server render (expanded) and the client in agreement without effects.
const COLLAPSE_KEY = 'yepper-brief-collapsed';
const COLLAPSE_EVENT = 'yepper-brief-collapse';

function subscribeCollapse(onChange: () => void) {
  window.addEventListener(COLLAPSE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(COLLAPSE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

function readCollapsed() {
  try { return localStorage.getItem(COLLAPSE_KEY) === '1'; } catch { return false; }
}

function setCollapsed(value: boolean) {
  try { localStorage.setItem(COLLAPSE_KEY, value ? '1' : '0'); } catch { /* storage blocked */ }
  window.dispatchEvent(new Event(COLLAPSE_EVENT));
}

export default function RightRail() {
  const searchParams = useSearchParams();
  const stage = useOptionalStage();
  const collapsed = useSyncExternalStore(subscribeCollapse, readCollapsed, () => false);
  if (!stage) return null;
  // A website's expanded detail view wants the full width.
  if (searchParams.get('panel') === 'websites' && searchParams.get('websiteId')) return null;

  return (
    <aside
      aria-label="Creator details"
      className={`yp-glass-panel yp-dashboard-main hidden h-full shrink-0 flex-col overflow-y-auto rounded-(--yp-radius-panel) transition-[width] duration-300 ease-out xl:flex ${
        collapsed ? 'w-[72px]' : 'w-[340px] 2xl:w-[380px]'
      }`}
    >
      {collapsed ? (
        <CollapsedRail />
      ) : stage.selected ? (
        <CreatorPreview key={`${stage.selected.provider}-${stage.selected.id}`} creator={stage.selected} />
      ) : (
        <YourYepper />
      )}
    </aside>
  );
}

function CollapseButton() {
  return (
    <button
      type="button"
      onClick={() => setCollapsed(true)}
      aria-label="Collapse side panel"
      title="Collapse"
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-subtle transition-colors hover:bg-glass hover:text-main"
    >
      <PanelRight className="h-4 w-4" />
    </button>
  );
}

function CollapsedRail() {
  const stage = useOptionalStage()!;
  const selected = stage.selected;
  const name = selected ? selected.creatorProfile?.name || creatorDisplayName(selected) : '';
  const art = selected ? selected.creatorProfile?.avatar || selected.avatar || selected.videos?.[0]?.thumbnail : null;
  const adsCount = stage.library.ads.length;

  return (
    <div className="flex flex-col items-center gap-3 py-4">
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        aria-label="Expand side panel"
        title="Expand"
        className="flex h-10 w-10 items-center justify-center rounded-full bg-glass text-main transition-colors hover:bg-glass-strong"
      >
        <PanelRight className="h-5 w-5" />
      </button>
      <span className="h-px w-8 bg-hairline" aria-hidden="true" />
      {selected ? (
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          aria-label={`Show brief for ${name}`}
          title={name}
          className="yp-avatar relative h-11 w-11 overflow-hidden rounded-full ring-2 ring-coral transition-transform hover:scale-105"
          style={{ backgroundColor: brandColor(name).color }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {art ? <img src={art} alt="" className="h-full w-full object-cover" /> : <span className="text-sm font-bold">{name.replace(/^@+/, '').charAt(0).toUpperCase()}</span>}
        </button>
      ) : (
        <Link
          href="/?panel=ads"
          scroll={false}
          aria-label={`Your ads: ${adsCount} running`}
          title={`${adsCount} ads running`}
          className="relative flex h-11 w-11 items-center justify-center rounded-full text-[#fff]"
          style={{ backgroundColor: '#E8472B' }}
        >
          <MegaphoneIcon className="h-5 w-5" />
          {adsCount > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-main px-1 text-[11px] font-bold text-background">{adsCount}</span>}
        </Link>
      )}
    </div>
  );
}

function CreatorPreview({ creator }: { creator: PublicCreator }) {
  const stage = useOptionalStage()!;
  const [artBroken, setArtBroken] = useState(false);
  const accountName = creatorDisplayName(creator);
  const name = creator.creatorProfile?.name || accountName;
  const creatorProfile = creator.creatorProfile;
  const { color, ink } = brandColor(name);
  const platform = creator.provider ?? 'youtube';
  const isYouTube = platform === 'youtube';
  const platformName = platform === 'instagram' ? 'Instagram' : platform === 'tiktok' ? 'TikTok' : 'YouTube';
  const platformIcon = `/socials-icon/${platform}-icon.png`;
  const audience = creator.followers ?? creator.subscribers ?? 0;
  const art = creatorProfile?.avatar || creator.videos?.[0]?.thumbnail || creator.avatar;
  const profileHref = creatorProfileHref(creator);
  const median = creator.performance?.evaluable ? creator.performance.medianViews : null;

  return (
    <div className="flex flex-col">
      <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-hairline bg-panel-solid px-5 py-3.5 backdrop-blur-xl">
        {creatorProfile ? (
          <button
            type="button"
            onClick={() => stage.openCreatorProfile(creatorProfile)}
            aria-label={`Open ${name}'s creator profile`}
            className="min-w-0 flex-1 text-left"
          >
            <span className="block truncate text-sm font-bold text-main">{name}</span>
            <span className="mt-1 flex items-center gap-1.5">
              {creatorProfile.accounts.map((account) => (
                <span key={account.provider} title={account.provider} className="flex h-6 w-6 items-center justify-center rounded-full bg-glass">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/socials-icon/${account.provider}-icon.png`} alt="" className="h-3.5 w-3.5 object-contain" />
                </span>
              ))}
            </span>
          </button>
        ) : (
          <p className="min-w-0 flex-1 truncate text-sm font-bold text-main">{name}</p>
        )}
        <span className="flex items-center gap-1">
        <CollapseButton />
        <button type="button" onClick={() => stage.select(null)} aria-label="Close preview" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-subtle transition-colors hover:bg-glass hover:text-main">
          <XMarkIcon className="h-4 w-4" />
        </button>
        </span>
      </div>

      <div className="px-5">
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl shadow-2xl ring-1 ring-hairline" style={{ backgroundColor: color }}>
          {art && !artBroken ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={art} alt="" onError={() => setArtBroken(true)} className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center font-(--font-display) text-8xl font-bold" style={{ color: ink }}>
              {name.replace(/^@+/, '').charAt(0).toUpperCase()}
            </span>
          )}
        </div>

        <div className="mt-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate font-(--font-display) text-2xl font-bold text-main">{accountName}</h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-subtle">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={platformIcon} alt="" className="h-4 w-4 object-contain" />
              {platform === 'instagram' ? 'Instagram creator' : platform === 'tiktok' ? 'TikTok creator' : 'YouTube channel'}
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <Stat label={isYouTube ? 'Subscribers' : 'Followers'} value={formatCompact(audience)} />
          <Stat label="Total views" value={formatCompact(creator.totalViews)} />
          {median !== null && median !== undefined && <Stat label="Median views" value={formatCompact(median)} />}
          {creator.performance?.evaluable && <Stat label="Performance" value={creator.performance.level} />}
        </div>

        <div className="mt-4 rounded-2xl p-4 ring-1 ring-hairline" style={{ backgroundColor: `color-mix(in srgb, ${color} 18%, transparent)` }}>
          <p className="text-[15px] font-bold text-main">Ready to advertise?</p>
          <p className="mt-1 text-sm text-subtle">
            {creator.provider === 'instagram'
              ? 'See available packages or request a quote from the creator profile.'
              : 'See packages, pick your slot and check the price when you book.'}
          </p>
          <button
            type="button"
            onClick={() => stage.openPackages(creator)}
            className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-coral text-[15px] font-bold text-on-inverse transition-transform hover:scale-[1.02] hover:bg-coral-dark active:scale-[0.98]"
          >
            <MegaphoneIcon className="h-4 w-4" />
            Book an ad
          </button>
          {profileHref && (
            <Link href={profileHref} target="_blank" className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-glass text-sm font-bold text-main transition-colors hover:bg-glass-strong">
              Open {platformName} account
              <ArrowUpRightIcon className="h-4 w-4" />
            </Link>
          )}
        </div>

        {creator.videos?.length > 0 && (
          <section className="mt-6">
            <h3 className="text-base font-bold text-main">Recent work</h3>
            <ul className="mt-2 space-y-1">
              {creator.videos.slice(0, 4).map((video, index) => (
                <li key={`${video.url}-${index}`}>
                  <a
                    href={video.url || undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-center gap-3 rounded-xl p-1.5 transition-colors hover:bg-glass"
                  >
                    <span className="relative h-11 w-16 shrink-0 overflow-hidden rounded-lg bg-glass">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {video.thumbnail && <img src={video.thumbnail} alt="" className="h-full w-full object-cover" />}
                      <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-[#fff] opacity-0 transition-opacity group-hover:opacity-100">
                        <PlayIcon className="h-4 w-4" />
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-main">{video.title || 'Untitled post'}</span>
                      <span className="block text-sm text-subtle">{formatCompact(video.views)} views</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mb-5 mt-6 rounded-2xl bg-glass p-4 ring-1 ring-hairline">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-subtle">About</p>
            <p className="mt-2 text-sm leading-6 text-main/85">
              {creator.whatTheyDo || `${name} reaches ${formatCompact(audience)} ${isYouTube ? 'subscribers on YouTube' : `followers on ${platformName}`}. ${creator.provider === 'instagram' ? 'Open the profile to review packages and request a quote.' : 'Book a placement and Yepper handles payment and proof of posting.'}`}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-glass p-3 ring-1 ring-hairline">
      <p className="font-(--font-display) text-xl font-bold capitalize tabular-nums text-main">{value}</p>
      <p className="mt-0.5 text-sm text-subtle">{label}</p>
    </div>
  );
}

function YourYepper() {
  const stage = useOptionalStage()!;
  const { ads, loading } = stage.library;
  const pageUrl = stage.user?.creatorPageUrl ?? null;
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (!pageUrl) return;
    try {
      await navigator.clipboard.writeText(pageUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.open(pageUrl, '_blank', 'noopener');
    }
  };

  return (
    <div className="flex flex-col gap-4 p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-subtle">Your Yepper</h2>
        <CollapseButton />
      </div>

      <Link href="/?panel=ads" scroll={false} className="group overflow-hidden rounded-2xl bg-glass ring-1 ring-hairline transition-colors hover:bg-glass-strong">
        <div className="relative grid h-40 grid-cols-3 gap-0.5 overflow-hidden" style={{ backgroundColor: '#E8472B' }}>
          {ads.filter((ad) => ad.image).slice(0, 6).map((ad) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={ad.id} src={ad.image!} alt="" className="h-full w-full object-cover" />
          ))}
          <span className="absolute inset-0 bg-black/35" />
          <span className="absolute bottom-3 left-4 text-[#fff]">
            <span className="block font-(--font-display) text-3xl font-bold tabular-nums">{loading ? '—' : ads.length}</span>
            <span className="text-sm font-semibold">{ads.length === 1 ? 'ad running' : 'ads running'}</span>
          </span>
        </div>
        <p className="flex items-center justify-between px-4 py-3 text-sm font-semibold text-main">
          Manage your campaigns
          <ArrowUpRightIcon className="h-4 w-4 text-subtle transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </p>
      </Link>

      {pageUrl ? (
        <section className="rounded-2xl p-4 ring-1 ring-hairline" style={{ backgroundColor: 'color-mix(in srgb, var(--yp-blue) 18%, var(--yp-panel-solid))' }}>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-subtle">Your creator page</p>
          <p className="mt-1 break-all text-[15px] font-bold text-main">{pageUrl.replace(/^https?:\/\//, '')}</p>
          <p className="mt-1 text-sm text-subtle">Put it in your bio. Brands can book you straight from it.</p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => void copy()} className="flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-main text-sm font-bold text-background transition-transform hover:scale-[1.02]">
              <LinkIcon className="h-4 w-4" />
              {copied ? 'Copied!' : 'Copy link'}
            </button>
            <Link href={pageUrl} target="_blank" className="flex h-10 items-center rounded-full bg-glass px-4 text-sm font-bold text-main hover:bg-glass-strong">View</Link>
          </div>
        </section>
      ) : (
        <section className="rounded-2xl bg-glass p-4 ring-1 ring-hairline">
          <p className="text-[15px] font-bold text-main">Get your own Yepper page</p>
          <p className="mt-1 text-sm text-subtle">Connect a YouTube or TikTok account and you get a link like yepper.cc/you, ready for your bio.</p>
          <button type="button" onClick={stage.openAccountChooser} className="mt-3 h-10 rounded-full bg-main px-4 text-sm font-bold text-background transition-transform hover:scale-[1.03]">
            Get started
          </button>
        </section>
      )}

      <p className="px-1 text-sm text-subtle">Tip: click any creator card to see their brief here.</p>
    </div>
  );
}
