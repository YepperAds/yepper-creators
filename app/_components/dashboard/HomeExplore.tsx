'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRightIcon, GlobeAltIcon, MagnifyingGlassIcon, PlusCircleIcon, XMarkIcon } from "@/app/_components/shared/flaticon-icons";
import HotDealsSection from '@/app/_components/home/HotDealsSection';
import DashboardFeed from './DashboardFeed';
import AdSpacesModal from '@/app/_components/home/AdSpacesModal';
import { getYoutubePricingForCommitment } from '@/app/_lib/pricing/youtubePricing';
import type { PublicWebsite, PublicCreator, HotDeal } from '@/app/_lib/public-home';

type Tab = 'all' | 'websites' | 'youtube' | 'tiktok';
type Budget = 'any' | 'under-50k' | '50k-150k' | '150k-plus';

const TABS: { id: Tab; label: string }[] = [
  { id: 'all',      label: 'All' },
  { id: 'youtube',  label: 'YouTube' },
  { id: 'tiktok',   label: 'TikTok' },
  { id: 'websites', label: 'Websites' },
];

function TabPill({ active, onClick, children }: { active: boolean; onClick?: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={!onClick}
      className={`shrink-0 px-4 py-2 rounded-full text-sm font-semibold transition-colors ${
        active
          ? 'bg-surface-3 text-main'
          : onClick
          ? 'text-subtle hover:text-main hover:bg-surface-2'
          : 'text-muted cursor-default'
      }`}
    >
      {children}
    </button>
  );
}

function monthlyPriceOf(creator: PublicCreator) {
  if (creator.startingPrice !== undefined) return creator.startingPrice;
  if (creator.provider === 'tiktok') return null;
  return getYoutubePricingForCommitment(creator.subscribers, 1).monthlyPrice;
}

function matchesBudget(creator: PublicCreator, budget: Budget) {
  if (budget === 'any') return true;
  const price = monthlyPriceOf(creator);
  if (price === null) return false;
  if (budget === 'under-50k') return price < 50_000;
  if (budget === '50k-150k') return price >= 50_000 && price <= 150_000;
  return price > 150_000;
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
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [tab, setTab] = useState<Tab>('all');
  const [query, setQuery] = useState('');
  const [budget, setBudget] = useState<Budget>('any');
  const [selectedCreator, setSelectedCreator] = useState<PublicCreator | null>(null);
  const [accountChooserOpen, setAccountChooserOpen] = useState(false);
  const normalizedQuery = query.trim().toLowerCase();
  const matchesCreator = (creator: PublicCreator) => {
    const text = `${creator.channelName} ${creator.name} ${creator.username} ${creator.whatTheyDo ?? ''}`.toLowerCase();
    return text.includes(normalizedQuery) && matchesBudget(creator, budget);
  };
  const matchesWebsite = (website: PublicWebsite) => {
    const text = `${website.websiteName} ${website.websiteLink} ${website.businessCategories.join(' ')}`.toLowerCase();
    return text.includes(normalizedQuery) && budget === 'any';
  };
  const allMatchingCreators = creators.filter(matchesCreator);
  const allMatchingWebsites = websites.filter(matchesWebsite);
  const filteredCreators = tab === 'all'
    ? allMatchingCreators
    : tab === 'websites'
      ? []
      : allMatchingCreators.filter((creator) => creator.provider === tab);
  const filteredWebsites = tab === 'all' || tab === 'websites' ? allMatchingWebsites : [];
  const youtubeCreators = filteredCreators.filter((creator) => creator.provider !== 'tiktok');
  const tiktokCreators = filteredCreators.filter((creator) => creator.provider === 'tiktok');

  useEffect(() => {
    if (!accountChooserOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAccountChooserOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [accountChooserOpen]);

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <header className="shrink-0 space-y-4 pb-4 pt-2">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-(--font-display) text-2xl font-bold tracking-tight text-main">Explore advertising</h1>
            <p className="mt-1 text-sm text-subtle">Find the right audience for your next campaign.</p>
          </div>
          <button
            type="button"
            onClick={() => setAccountChooserOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={accountChooserOpen}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-coral px-4 text-sm font-semibold text-main transition-colors hover:bg-coral-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral"
          >
            <PlusCircleIcon className="h-4 w-4" />
            Add your account
          </button>
        </div>
        <label className="flex h-11 max-w-2xl items-center gap-3 rounded-lg border border-border bg-surface-2 px-3.5 focus-within:ring-2 focus-within:ring-coral">
          <MagnifyingGlassIcon className="h-5 w-5 shrink-0 text-subtle" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search channels, creators, websites"
            aria-label="Search channels, creators, websites"
            className="min-w-0 flex-1 bg-transparent text-sm text-main outline-none placeholder:text-subtle"
          />
        </label>
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {TABS.map((t) => (
            <TabPill key={t.id} active={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</TabPill>
          ))}
          <select
            value={budget}
            onChange={(event) => setBudget(event.target.value as Budget)}
            aria-label="Filter by monthly budget"
            className="min-h-9 shrink-0 cursor-pointer rounded-full border border-border bg-surface-2 px-3 text-sm font-medium text-main focus-visible:ring-2 focus-visible:ring-coral"
          >
            <option value="any">Any budget</option>
            <option value="under-50k">Under 50,000 RWF</option>
            <option value="50k-150k">50,000 to 150,000 RWF</option>
            <option value="150k-plus">150,000+ RWF</option>
          </select>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto pb-8">
        {tab === 'all' ? (
          <div className="space-y-8">
            {budget === 'any' && !normalizedQuery && hotDeals.length > 0 && (
              <HotDealsSection deals={hotDeals} initialDealId={dealId} websites={websites} creators={creators} horizontal />
            )}
            {youtubeCreators.length > 0 && (
              <section>
                <ShelfHeading title="YouTube" onShowAll={() => setTab('youtube')} />
                <DashboardFeed websites={[]} creators={youtubeCreators} onCreatorClick={setSelectedCreator} layout="horizontal" />
              </section>
            )}
            {tiktokCreators.length > 0 && (
              <section>
                <ShelfHeading title="TikTok" onShowAll={() => setTab('tiktok')} />
                <DashboardFeed websites={[]} creators={tiktokCreators} onCreatorClick={setSelectedCreator} layout="horizontal" />
              </section>
            )}
            {filteredWebsites.length > 0 && (
              <section>
                <ShelfHeading title="Websites" onShowAll={() => setTab('websites')} />
                <DashboardFeed websites={filteredWebsites} layout="horizontal" />
              </section>
            )}
            {filteredCreators.length === 0 && filteredWebsites.length === 0 && (
              <p className="py-12 text-center text-sm text-subtle">No listings match these filters. Try another search or budget.</p>
            )}
          </div>
        ) : (
          filteredCreators.length > 0 || filteredWebsites.length > 0 ? (
            <DashboardFeed websites={filteredWebsites} creators={filteredCreators} onCreatorClick={setSelectedCreator} />
          ) : null
        )}
        {tab !== 'all' && filteredCreators.length === 0 && filteredWebsites.length === 0 && (
          <p className="py-12 text-center text-sm text-subtle">No listings match these filters. Try another platform or budget.</p>
        )}
      </div>
      <AdSpacesModal
        creator={selectedCreator}
        open={!!selectedCreator}
        onClose={() => setSelectedCreator(null)}
      />

      <AnimatePresence>
        {accountChooserOpen && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-inverse p-4"
            initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.15 }}
            onMouseDown={(event) => { if (event.target === event.currentTarget) setAccountChooserOpen(false); }}
          >
            <motion.section
              role="dialog" aria-modal="true" aria-labelledby="account-chooser-title"
              initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
              transition={{ duration: reduceMotion ? 0 : 0.15, ease: 'easeOut' }}
              className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg bg-surface-2 p-6 text-main sm:p-8"
            >
              <button type="button" onClick={() => setAccountChooserOpen(false)} aria-label="Close dialog" className="absolute right-4 top-4 rounded-full p-2 text-muted transition-colors duration-150 hover:bg-surface-3 hover:text-main focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--yp-accent)]">
                <XMarkIcon className="h-4 w-4" />
              </button>

              <div className="text-center">
                <p className="mb-2 text-sm font-medium text-muted">Grow your presence on Yepper</p>
                <h2 id="account-chooser-title" className="text-xl font-bold sm:text-2xl">Add your account</h2>
                <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-subtle">Choose a platform to connect. Add your website, YouTube channel, or TikTok account.</p>
              </div>

              <div className="mt-6 grid gap-3">
                <AccountPlatformButton
                  label="Website"
                  description="Register a site and its ad spaces"
                  onClick={() => { setAccountChooserOpen(false); router.push('/?panel=add-website'); }}
                >
                  <GlobeAltIcon className="h-6 w-6" />
                </AccountPlatformButton>
                <AccountPlatformButton
                  label="YouTube"
                  description="Connect your YouTube channel"
                  onClick={() => { setAccountChooserOpen(false); router.push('/?panel=youtube'); }}
                  image="/socials-icon/youtube-icon.png"
                />
                <AccountPlatformButton
                  label="TikTok"
                  description="Connect your TikTok account"
                  onClick={() => { setAccountChooserOpen(false); router.push('/?panel=youtube'); }}
                  image="/socials-icon/tiktok-icon.png"
                />
              </div>

            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function AccountPlatformButton({
  label,
  description,
  onClick,
  children,
  image,
}: {
  label: string;
  description: string;
  onClick: () => void;
  children?: React.ReactNode;
  image?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-16 items-center gap-4 rounded-lg border border-border bg-surface-3 px-4 py-3 text-left transition-colors hover:border-border hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-main">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" className="h-7 w-7 object-contain" />
        ) : children}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-main">{label}</span>
        <span className="mt-0.5 block text-xs text-muted">{description}</span>
      </span>
      <ArrowRightIcon className="h-4 w-4 shrink-0 text-muted" />
    </button>
  );
}

function ShelfHeading({ title, onShowAll }: { title: string; onShowAll: () => void }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="font-(--font-display) text-xl font-bold text-main">{title}</h2>
      <button type="button" onClick={onShowAll} className="shrink-0 rounded px-2 py-1 text-sm font-medium text-subtle transition-colors hover:bg-surface-2 hover:text-main">
        Show all
      </button>
    </div>
  );
}




// 'use client';

// import { useState } from 'react';
// import Link from 'next/link';
// import { FireIcon } from "@/app/_components/shared/flaticon-icons";
// import { MegaphoneIcon, PlusCircleIcon } from "@/app/_components/shared/flaticon-icons";
// import HotDealsSection from '@/app/_components/home/HotDealsSection';
// import DashboardFeed from './DashboardFeed';
// import PageHeader from './PageHeader';
// import { MOCK_WEBSITES, MOCK_CREATORS } from '@/app/_lib/mock-home-data';
// import type { PublicWebsite, PublicCreator, HotDeal } from '@/app/_lib/public-home';

// type Tab = 'all' | 'deals' | 'websites';

// const TABS: { id: Tab; label: string }[] = [
//   { id: 'all',      label: 'All' },
//   { id: 'deals',    label: 'Hot Deals' },
//   { id: 'websites', label: 'Websites' },
// ];

// function TabPill({ active, onClick, children }: { active: boolean; onClick?: () => void; children: React.ReactNode }) {
//   return (
//     <button
//       onClick={onClick}
//       disabled={!onClick}
//       className={`px-4 py-2 rounded-full text-sm font-semibold transition-colors ${
//         active
//           ? 'bg-surface-3 text-on-inverse'
//           : onClick
//           ? 'text-on-inverse opacity-70 hover:opacity-100 hover:bg-surface-2'
//           : 'text-muted cursor-default'
//       }`}
//     >
//       {children}
//     </button>
//   );
// }

// export default function HomeExplore({
//   websites,
//   creators,
//   hotDeals,
//   dealId,
// }: {
//   websites: PublicWebsite[];
//   creators: PublicCreator[];
//   hotDeals: HotDeal[];
//   dealId?: string;
// }) {
//   const [tab, setTab] = useState<Tab>('all');
//   const displayWebsites = websites.length > 0 ? websites : MOCK_WEBSITES;
//   const displayCreators = creators.length > 0 ? creators : MOCK_CREATORS;

//   return (
//     <div className="h-full flex flex-col overflow-hidden">
//       <PageHeader title="Explore Hot Deals, Websites & Broadcast Media" />

//       <div className="shrink-0 flex items-center justify-center gap-2 pb-4 pt-2">
//         {TABS.map((t) => (
//           <TabPill key={t.id} active={tab === t.id} onClick={() => setTab(t.id)}>
//             {t.label}
//           </TabPill>
//         ))}
//       </div>

//       <div className="shrink-0 flex items-center justify-between gap-2 pb-4 px-2">
//         <Link
//           href="/?panel=advertise"
//           className="flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-background hover:opacity-90 transition-colors"
//         >
//           <MegaphoneIcon className="w-4 h-4" />
//           Advertise
//         </Link>

//         <Link
//           href="/?panel=add-website"
//           className="flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-background hover:opacity-90 transition-colors"
//         >
//           <PlusCircleIcon className="w-4 h-4" />
//           Add Your Website
//         </Link>
//       </div>

//       {/* px-2: the hot-deal card's pulsing glow (box-shadow, see .hotdeal-glow
//           in globals.css) needs a few pixels of clearance before it hits
//           <main>'s own overflow-hidden edge (DashboardHome.tsx), otherwise the
//           glow gets visibly clipped on whichever side sits flush against it. */}
//       <div key={tab} className="flex-1 overflow-y-auto px-2">
//         {tab === 'all' ? (
//           <>
//             <HotDealsSection
//               deals={hotDeals}
//               initialDealId={dealId}
//               websites={displayWebsites}
//               creators={displayCreators}
//             />
//             <div className="rounded-3xl border border-border bg-surface-2 p-4 sm:p-6">
//               <p className="text-xs font-bold uppercase tracking-wide text-muted mb-4">Platforms</p>
//               <DashboardFeed websites={displayWebsites} />
//             </div>
//           </>
//         ) : tab === 'deals' ? (
//           hotDeals.length > 0 ? (
//             <HotDealsSection
//               deals={hotDeals}
//               initialDealId={dealId}
//               websites={displayWebsites}
//               creators={displayCreators}
//             />
//           ) : (
//             <div className="flex flex-col items-center justify-center text-center px-6 py-16">
//               <FireIcon className="w-10 h-10 text-(--color-coral) mb-3" />
//               <h1 className="text-xl font-bold text-(--color-white)">No Hot Deals right now</h1>
//               <p className="text-sm text-(--color-muted) mt-1.5 max-w-sm">
//                 Admin-curated bundles of YouTube slots and website ad spaces show up here, with a fixed package price, as soon as one goes live.
//               </p>
//             </div>
//           )
//         ) : (
//           <div className="rounded-3xl border border-border bg-surface-2 p-4 sm:p-6">
//             <p className="text-xs font-bold uppercase tracking-wide text-muted mb-4">Platforms</p>
//             <DashboardFeed websites={displayWebsites} />
//           </div>
//         )}
//       </div>
//     </div>
//   );
// }
