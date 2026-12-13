'use client';

import { useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ArrowRightIcon,
  GlobeAltIcon,
  Instagram,
  PlusIcon,
  Squares2X2Icon,
  TikTok,
  UsersIcon,
  Wallet as WalletIcon,
  YouTube,
} from '@/app/_components/shared/flaticon-icons';
import HotDealsSection from '@/app/_components/home/HotDealsSection';
import type { PublicWebsite, PublicCreator, PublicCreatorProfile, HotDeal } from '@/app/_lib/public-home';
import { useStage } from './stage/StageProvider';
import { CreatorProfileTile, CreatorTile, Shelf, ShelfItem, Spotlight, TrendingRow, WebsiteTile } from './stage/Tiles';
import { creatorAudience, creatorDisplayName, creatorMonthlyPrice } from './stage/creator-meta';
import { brandColor, formatCompact } from '@/app/_lib/brand-color';

type Tab = 'all' | 'creators' | 'youtube' | 'tiktok' | 'instagram' | 'websites';
type Budget = 'any' | 'under-50k' | '50k-150k' | '150k-plus';

const TABS: { id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'all', label: 'All', icon: Squares2X2Icon },
  { id: 'creators', label: 'Creators', icon: UsersIcon },
  { id: 'youtube', label: 'YouTube', icon: YouTube },
  { id: 'tiktok', label: 'TikTok', icon: TikTok },
  { id: 'instagram', label: 'Instagram', icon: Instagram },
  { id: 'websites', label: 'Websites', icon: GlobeAltIcon },
];

const BUDGETS: { id: Budget; label: string }[] = [
  { id: 'under-50k', label: 'Under 50K' },
  { id: '50k-150k', label: '50K–150K' },
  { id: '150k-plus', label: '150K+' },
];

function matchesBudget(creator: PublicCreator, budget: Budget) {
  if (budget === 'any') return true;
  const price = creatorMonthlyPrice(creator);
  if (price === null) return false;
  if (budget === 'under-50k') return price < 50_000;
  if (budget === '50k-150k') return price >= 50_000 && price <= 150_000;
  return price > 150_000;
}

const byAudience = (a: PublicCreator, b: PublicCreator) => creatorAudience(b) - creatorAudience(a);
const noopSubscribe = () => () => {};

function attachCreatorProfiles(creators: PublicCreator[], websites: PublicWebsite[]) {
  const profiles = new Map<string, PublicCreatorProfile>();
  const websitesByOwner = new Map<string, PublicWebsite[]>();
  for (const website of websites) {
    if (!website.ownerId) continue;
    const ownerId = String(website.ownerId);
    if (!websitesByOwner.has(ownerId)) websitesByOwner.set(ownerId, []);
    websitesByOwner.get(ownerId)?.push(website);
  }

  for (const creator of creators) {
    const provider = creator.provider ?? 'youtube';
    const profile = profiles.get(creator.id) ?? {
      id: creator.id,
      profileUsername: creator.profileUsername ?? null,
      name: creator.creatorName || creator.name || creator.username,
      avatar: creator.creatorAvatar || creator.avatar,
      whatTheyDo: creator.whatTheyDo,
      accounts: [],
      websites: websitesByOwner.get(String(creator.id)) || [],
    };
    profile.accounts.push({
      provider,
      username: creator.username,
      profileUrl: creator.channelUrl,
      avatar: creator.avatar,
      audienceCount: creator.followers ?? creator.subscribers ?? 0,
      totalViews: creator.totalViews,
      videos: creator.videos || [],
      creator,
    });
    profiles.set(creator.id, profile);
  }

  return {
    creators: creators.map((creator) => ({ ...creator, creatorProfile: profiles.get(creator.id) })),
    profiles: [...profiles.values()],
  };
}

function greetingFor(hour: number) {
  if (hour < 5) return 'Working late';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function HomeExplore({
  websites,
  creators,
  hotDeals,
  dealId,
}: {
  websites: PublicWebsite[];
  creators: PublicCreator[];
  hotDeals: HotDeal[];
  dealId?: string;
}) {
  const stage = useStage();
  const searchParams = useSearchParams();
  const rawQuery = searchParams.get('q') ?? '';
  const query = rawQuery.trim().toLowerCase();
  const [tab, setTab] = useState<Tab>('all');
  const [budget, setBudget] = useState<Budget>('any');
  // Local time only exists in the browser; the server renders a neutral greeting.
  const greeting = useSyncExternalStore(noopSubscribe, () => greetingFor(new Date().getHours()), () => 'Welcome back');

  const profileData = attachCreatorProfiles(creators, websites);
  const matchingCreators = profileData.creators.filter((creator) => {
    const text = `${creator.creatorProfile?.name ?? ''} ${creator.channelName} ${creator.name} ${creator.username} ${creator.whatTheyDo ?? ''}`.toLowerCase();
    return text.includes(query) && matchesBudget(creator, budget);
  });
  const matchingWebsites = websites.filter((website) => {
    const text = `${website.websiteName} ${website.websiteLink} ${website.businessCategories.join(' ')}`.toLowerCase();
    return text.includes(query) && budget === 'any';
  });

  const ranked = [...matchingCreators].sort(byAudience);
  const visibleProfiles = [...new Map(ranked
    .map((creator) => [creator.creatorProfile?.id, creator.creatorProfile] as const)
    .filter((entry): entry is readonly [string, PublicCreatorProfile] => Boolean(entry[0] && entry[1]))).values()];
  const youtube = ranked.filter((creator) => creator.provider === 'youtube' || !creator.provider);
  const tiktok = ranked.filter((creator) => creator.provider === 'tiktok');
  const instagram = ranked.filter((creator) => creator.provider === 'instagram');
  const affordable = ranked.filter((creator) => {
    const price = creatorMonthlyPrice(creator);
    return price !== null && price < 50_000;
  });
  const spotlight = matchingCreators
    .filter((creator) => !creator.isPartnerChannel && (creator.videos?.[0]?.thumbnail || creator.avatar))
    .sort((a, b) => (b.performance?.multiplier ?? 0) - (a.performance?.multiplier ?? 0) || creatorAudience(b) - creatorAudience(a))[0] ?? null;
  const trending = ranked.filter((creator) => creator !== spotlight).slice(0, 6);

  const isBrowsing = tab === 'all' && !query && budget === 'any';
  const gridCreators = tab === 'all' ? ranked
    : tab === 'creators' || tab === 'websites' ? []
      : ranked.filter((creator) => (creator.provider ?? 'youtube') === tab);
  const gridWebsites = tab === 'all' || tab === 'websites' ? matchingWebsites : [];
  const gridProfiles = tab === 'all' || tab === 'creators' ? visibleProfiles : [];
  const firstName = stage.user?.name?.split(' ')[0];

  return (
    <div className="yp-dashboard-main -mx-4 flex h-full flex-col overflow-y-auto px-4 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
      <div className="space-y-12 pb-36 pt-6 sm:pt-8 md:pb-28">
        {isBrowsing && (
          <CampaignDesk
            greeting={firstName ? `${greeting}, ${firstName}` : greeting}
            creators={ranked}
            websiteCount={websites.length}
            dealCount={hotDeals.length}
            onPick={(next) => setTab(next)}
            onBudget={() => setBudget('under-50k')}
            onJoin={stage.openAccountChooser}
          />
        )}

        {/* Filters */}
        <div className="sticky top-0 z-20 -mx-4 flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-hairline bg-panel-solid px-4 py-3 backdrop-blur-xl sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
          <div role="tablist" aria-label="Platform" className="yp-scroll-row flex max-w-full gap-1 overflow-x-auto rounded-full bg-glass p-1 ring-1 ring-hairline">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-all sm:px-5 ${
                  tab === item.id ? 'bg-main text-background shadow-md' : 'text-subtle hover:text-main'
                }`}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </button>
            ))}
          </div>
          <div className="yp-scroll-row flex max-w-full items-center gap-2 overflow-x-auto" role="group" aria-label="Monthly budget">
            <span className="flex shrink-0 items-center gap-1.5 pr-1 text-sm font-medium text-subtle"><WalletIcon className="h-4 w-4" /> Budget</span>
            {BUDGETS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={budget === item.id}
                onClick={() => setBudget(budget === item.id ? 'any' : item.id)}
                className="h-10 shrink-0 rounded-full px-4 text-sm font-semibold text-main ring-1 ring-hairline transition-colors hover:bg-glass aria-pressed:bg-coral aria-pressed:text-on-inverse aria-pressed:ring-coral"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {isBrowsing ? (
          <>
            {trending.length > 0 && (
              <section>
                <div className="mb-4">
                  <h2 className="font-(--font-display) text-xl font-bold tracking-tight text-main sm:text-2xl">Trending on Yepper</h2>
                  <p className="mt-1 text-sm text-subtle">The biggest audiences you can book right now</p>
                </div>
                <div className="grid gap-x-8 gap-y-1 2xl:grid-cols-2">
                  {trending.map((creator, index) => <TrendingRow key={`${creator.provider}-${creator.id}`} creator={creator} rank={index + 1} />)}
                </div>
              </section>
            )}

            {spotlight && <Spotlight creator={spotlight} />}

            {hotDeals.length > 0 && (
              <section>
                <HotDealsSection deals={hotDeals} initialDealId={dealId} websites={websites} creators={creators} horizontal />
              </section>
            )}

            {visibleProfiles.length > 0 && (
              <Shelf title="Creators" subtitle="One profile for all the places they create" count={visibleProfiles.length}>
                {visibleProfiles.map((profile) => <ShelfItem key={`creator-profile-${profile.id}`}><CreatorProfileTile profile={profile} /></ShelfItem>)}
              </Shelf>
            )}

            {youtube.length > 0 && (
              <Shelf title="YouTube channels" subtitle="Your brand inside their videos, with squeezeback ads" count={youtube.length} onShowAll={() => setTab('youtube')}>
                {youtube.map((creator) => <ShelfItem key={`yt-${creator.id}`}><CreatorTile creator={creator} /></ShelfItem>)}
              </Shelf>
            )}
            {tiktok.length > 0 && (
              <Shelf title="TikTok creators" subtitle="Sponsored posts and brand visits" count={tiktok.length} onShowAll={() => setTab('tiktok')}>
                {tiktok.map((creator) => <ShelfItem key={`tt-${creator.id}`}><CreatorTile creator={creator} /></ShelfItem>)}
              </Shelf>
            )}
            {instagram.length > 0 && (
              <Shelf title="Instagram creators" subtitle="Sponsored posts, stories and branded content" count={instagram.length} onShowAll={() => setTab('instagram')}>
                {instagram.map((creator) => <ShelfItem key={`ig-${creator.id}`}><CreatorTile creator={creator} /></ShelfItem>)}
              </Shelf>
            )}
            {affordable.length > 0 && (
              <Shelf title="Big reach, small budget" subtitle="Strong audiences for smaller budgets" count={affordable.length} onShowAll={() => setBudget('under-50k')}>
                {affordable.map((creator) => <ShelfItem key={`af-${creator.provider}-${creator.id}`}><CreatorTile creator={creator} /></ShelfItem>)}
              </Shelf>
            )}
            {matchingWebsites.length > 0 && (
              <Shelf title="Websites" subtitle="Banner spaces on local sites" count={matchingWebsites.length} onShowAll={() => setTab('websites')}>
                {matchingWebsites.map((website) => <ShelfItem key={`w-${website.id}`}><WebsiteTile website={website} /></ShelfItem>)}
              </Shelf>
            )}

            <JoinBanner onJoin={stage.openAccountChooser} />
          </>
        ) : (
          <section>
            <h1 className="mb-6 font-(--font-display) text-2xl font-bold tracking-tight text-main sm:text-3xl">
              {query ? <>Results for “{rawQuery.trim()}”</> : tab === 'all' ? 'Everything' : TABS.find((item) => item.id === tab)?.label}
              <span className="ml-3 align-middle font-sans text-base font-medium text-subtle">{gridProfiles.length + gridCreators.length + gridWebsites.length} listings</span>
            </h1>
            {gridProfiles.length + gridCreators.length + gridWebsites.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 2xl:grid-cols-5">
                {gridProfiles.map((profile) => <CreatorProfileTile key={`creator-profile-${profile.id}`} profile={profile} />)}
                {gridCreators.map((creator) => <CreatorTile key={`${creator.provider}-${creator.id}`} creator={creator} />)}
                {gridWebsites.map((website) => <WebsiteTile key={`w-${website.id}`} website={website} />)}
              </div>
            ) : (
              <EmptyState searched={!!query} onReset={() => { setTab('all'); setBudget('any'); }} />
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function CampaignDesk({ greeting, creators, websiteCount, dealCount, onPick, onBudget, onJoin }: {
  greeting: string;
  creators: PublicCreator[];
  websiteCount: number;
  dealCount: number;
  onPick: (tab: Tab) => void;
  onBudget: () => void;
  onJoin: () => void;
}) {
  const totalReach = creators.reduce((sum, creator) => sum + creatorAudience(creator), 0);
  const fan = creators.filter((creator) => creator.avatar || creator.videos?.[0]?.thumbnail).slice(0, 3);

  return (
    <section className="relative overflow-hidden rounded-3xl bg-glass p-6 ring-1 ring-hairline sm:p-8 lg:p-10">

      <div className="relative grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-subtle">{greeting}</p>
          <h1 className="mt-2 max-w-2xl font-(--font-display) text-3xl font-extrabold leading-[1.05] tracking-tight text-main sm:text-4xl lg:text-5xl">
            Put your brand where <span className="yp-gradient-text">people are watching.</span>
          </h1>
          <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3">
            <DeskStat value={formatCompact(totalReach)} label="combined audience" />
            <DeskStat value={String(creators.length)} label="creators" />
            <DeskStat value={String(websiteCount)} label="websites" />
            {dealCount > 0 && <DeskStat value={String(dealCount)} label="hot deals" />}
          </dl>
          <div className="mt-7 flex flex-wrap gap-2.5">
            <QuickAction onClick={() => onPick('youtube')} icon={<YouTube className="h-4 w-4 text-[#FF3B30]" />} label="YouTube ads" />
            <QuickAction onClick={() => onPick('tiktok')} icon={<TikTok className="h-4 w-4" />} label="TikTok posts" />
            <QuickAction onClick={() => onPick('instagram')} icon={<Instagram className="h-4 w-4" />} label="Instagram posts" />
            <QuickAction onClick={() => onPick('websites')} icon={<GlobeAltIcon className="h-4 w-4" />} label="Website banners" />
            <QuickAction onClick={onBudget} icon={<WalletIcon className="h-4 w-4" />} label="Under 50K" />
          </div>
        </div>

        {fan.length > 0 ? (
          <div aria-hidden="true" className="relative hidden h-56 w-64 shrink-0 lg:block">
            {fan.map((creator, index) => {
              const name = creatorDisplayName(creator);
              const src = creator.videos?.[0]?.thumbnail || creator.avatar;
              const rotation = [-10, 2, 12][index];
              const offset = [0, 60, 120][index];
              return (
                <span
                  key={`${creator.provider}-${creator.id}`}
                  className="absolute top-4 h-48 w-36 overflow-hidden rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.4)] ring-4 ring-panel-solid"
                  style={{ left: offset, transform: `rotate(${rotation}deg)`, backgroundColor: brandColor(name).color, zIndex: index }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {src && <img src={src} alt="" className="h-full w-full object-cover" />}
                </span>
              );
            })}
          </div>
        ) : (
          <button type="button" onClick={onJoin} className="hidden items-center gap-2 rounded-full bg-coral px-5 py-3 font-bold text-on-inverse lg:flex">
            <PlusIcon className="h-4 w-4" /> List your channel
          </button>
        )}
      </div>
    </section>
  );
}

function DeskStat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <dt className="sr-only">{label}</dt>
      <dd className="font-(--font-display) text-2xl font-bold tabular-nums text-main">{value}<span className="ml-1.5 font-sans text-sm font-medium text-subtle">{label}</span></dd>
    </div>
  );
}

function QuickAction({ onClick, icon, label }: { onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-10 items-center gap-2 rounded-full bg-panel-solid px-4 text-sm font-semibold text-main shadow-sm ring-1 ring-hairline transition-transform hover:-translate-y-0.5"
    >
      {icon}
      {label}
    </button>
  );
}

function EmptyState({ searched, onReset }: { searched: boolean; onReset: () => void }) {
  return (
    <div className="flex flex-col items-center rounded-3xl bg-glass px-6 py-16 text-center ring-1 ring-hairline">
      <p className="font-(--font-display) text-2xl font-bold text-main">{searched ? 'No matches yet' : 'Nothing in this budget yet'}</p>
      <p className="mt-2 max-w-sm text-[15px] text-subtle">
        {searched ? 'Try a different name, platform or budget. New creators join Yepper every week.' : 'Try another range. New listings are added all the time.'}
      </p>
      <button type="button" onClick={onReset} className="mt-6 h-10 rounded-full bg-main px-5 text-sm font-bold text-background">Show everything</button>
    </div>
  );
}

function JoinBanner({ onJoin }: { onJoin: () => void }) {
  return (
    <section
      className="relative overflow-hidden rounded-3xl px-6 py-9 sm:px-10"
      style={{ backgroundColor: '#E8472B' }}
    >
      <div className="relative flex flex-col gap-6 text-[#fff] md:flex-row md:items-center md:justify-between">
        <div className="max-w-xl">
          <p className="text-sm font-bold uppercase tracking-[0.14em] text-[#fff]/80">For creators & media</p>
          <h2 className="mt-2 font-(--font-display) text-3xl font-extrabold leading-tight sm:text-4xl">Your audience is worth money.</h2>
          <p className="mt-2 text-[15px] text-[#fff]/85">List your YouTube, TikTok, Instagram or website. Get a page like yepper.cc/you, share it in your bio, and get booked or receive quote requests from brands.</p>
        </div>
        <button type="button" onClick={onJoin} className="flex h-12 shrink-0 items-center justify-center gap-2 self-start rounded-full bg-[#fff] px-6 text-[15px] font-bold text-neutral-950 transition-transform hover:scale-[1.04] active:scale-[0.98] md:self-auto">
          Start earning <ArrowRightIcon className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}
