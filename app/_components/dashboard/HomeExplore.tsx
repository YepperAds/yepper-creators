'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRightIcon, CheckIcon, GlobeAltIcon, MagnifyingGlassIcon, PlusCircleIcon, XMarkIcon } from '@heroicons/react/24/outline';
import HotDealsSection from '@/app/_components/home/HotDealsSection';
import DashboardFeed from './DashboardFeed';
import AdSpacesModal from '@/app/_components/home/AdSpacesModal';
import { getYoutubePricingForCommitment } from '@/app/_lib/pricing/youtubePricing';
import type { PublicWebsite, PublicCreator, HotDeal } from '@/app/_lib/public-home';

type Tab = 'all' | 'websites' | 'youtube' | 'tiktok' | 'instagram';
type Budget = 'any' | 'under-50k' | '50k-150k' | '150k-plus';

const TABS: { id: Tab; label: string }[] = [
  { id: 'all',      label: 'All' },
  { id: 'youtube',  label: 'YouTube' },
  { id: 'tiktok',   label: 'TikTok' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'websites', label: 'Websites' },
];

function TabPill({ active, onClick, children }: { active: boolean; onClick?: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={!onClick}
      className={`shrink-0 px-4 py-2 rounded-full text-sm font-semibold transition-colors ${
        active
          ? 'bg-surface-3 text-white'
          : onClick
          ? 'text-subtle hover:text-white hover:bg-surface-2'
          : 'text-muted cursor-default'
      }`}
    >
      {children}
    </button>
  );
}

function audienceOf(creator: PublicCreator) {
  return creator.provider === 'tiktok'
    ? creator.followers ?? creator.subscribers ?? 0
    : creator.subscribers;
}

function monthlyPriceOf(creator: PublicCreator) {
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
  const [websiteIntroOpen, setWebsiteIntroOpen] = useState(false);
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
  const filteredCreators = tab === 'all' || tab === 'websites' || tab === 'instagram'
    ? allMatchingCreators
    : allMatchingCreators.filter((creator) => creator.provider === tab);
  const filteredWebsites = tab === 'all' || tab === 'websites' ? allMatchingWebsites : [];
  const restaurantAndSalonCreators = allMatchingCreators.filter((creator) => /restaurant|salon/i.test(creator.whatTheyDo ?? ''));
  const restaurantAndSalonWebsites = allMatchingWebsites.filter((website) =>
    website.businessCategories.some((category) => /restaurant|salon/i.test(category)),
  );
  const biggestCreators = [...allMatchingCreators].sort((a, b) => audienceOf(b) - audienceOf(a));
  const budgetCreators = allMatchingCreators.filter((creator) => {
    const price = monthlyPriceOf(creator);
    return price !== null && price < 50_000;
  });

  useEffect(() => {
    if (!websiteIntroOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setWebsiteIntroOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [websiteIntroOpen]);

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <header className="shrink-0 space-y-4 pb-4 pt-2">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-(--font-display) text-2xl font-bold tracking-tight text-white">Explore advertising</h1>
            <p className="mt-1 text-sm text-subtle">Find the right audience for your next campaign.</p>
          </div>
          <button
            type="button"
            onClick={() => setWebsiteIntroOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={websiteIntroOpen}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-coral px-4 text-sm font-semibold text-white transition-colors hover:bg-coral-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral"
          >
            <PlusCircleIcon className="h-4 w-4" />
            Add your website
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
            className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-subtle"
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
            className="min-h-9 shrink-0 rounded-full border border-border bg-surface-2 px-3 text-sm text-white focus-visible:ring-2 focus-visible:ring-coral"
          >
            <option value="any">Any budget</option>
            <option value="under-50k">Under 50k</option>
            <option value="50k-150k">50k to 150k</option>
            <option value="150k-plus">150k+</option>
          </select>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto pb-8">
        {tab === 'all' && budget === 'any' && !normalizedQuery ? (
          <div className="space-y-8">
            {hotDeals.length > 0 && (
              <HotDealsSection deals={hotDeals} initialDealId={dealId} websites={websites} creators={creators} horizontal />
            )}
            {budgetCreators.length > 0 && (
              <section>
                <ShelfHeading title="Under 50,000 RWF" onShowAll={() => setBudget('under-50k')} />
                <DashboardFeed websites={[]} creators={budgetCreators} onCreatorClick={setSelectedCreator} />
              </section>
            )}
            {(restaurantAndSalonCreators.length > 0 || restaurantAndSalonWebsites.length > 0) && (
              <section>
                <ShelfHeading title="Best for restaurants and salons" onShowAll={() => setQuery('restaurant')} />
                <DashboardFeed websites={restaurantAndSalonWebsites} creators={restaurantAndSalonCreators} onCreatorClick={setSelectedCreator} />
              </section>
            )}
            {biggestCreators.length > 0 && (
              <section>
                <ShelfHeading title="Biggest audiences" onShowAll={() => setTab('youtube')} />
                <DashboardFeed websites={[]} creators={biggestCreators} onCreatorClick={setSelectedCreator} />
              </section>
            )}
            {websites.length > 0 && (
              <section>
                <ShelfHeading title="Websites" onShowAll={() => setTab('websites')} />
                <DashboardFeed websites={websites} creators={[]} />
              </section>
            )}
          </div>
        ) : tab === 'all' && !normalizedQuery && budget !== 'any' ? (
          <DashboardFeed websites={filteredWebsites} creators={filteredCreators} onCreatorClick={setSelectedCreator} />
        ) : tab === 'all' && !normalizedQuery ? (
          <div className="space-y-8">
            <DashboardFeed websites={filteredWebsites} creators={filteredCreators} onCreatorClick={setSelectedCreator} />
          </div>
        ) : tab === 'instagram' ? (
          <p className="py-12 text-center text-sm text-subtle">Instagram listings will appear here when creators connect their accounts.</p>
        ) : (
          <DashboardFeed websites={filteredWebsites} creators={filteredCreators} onCreatorClick={setSelectedCreator} />
        )}
        {filteredCreators.length === 0 && filteredWebsites.length === 0 && tab !== 'all' && tab !== 'instagram' && (
          <p className="py-12 text-center text-sm text-subtle">No listings match these filters. Try another platform or budget.</p>
        )}
      </div>
      <AdSpacesModal
        creator={selectedCreator}
        open={!!selectedCreator}
        onClose={() => setSelectedCreator(null)}
      />

      <AnimatePresence>
        {websiteIntroOpen && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
            initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.15 }}
            onMouseDown={(event) => { if (event.target === event.currentTarget) setWebsiteIntroOpen(false); }}
          >
            <motion.section
              role="dialog" aria-modal="true" aria-labelledby="website-intro-title"
              initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
              transition={{ duration: reduceMotion ? 0 : 0.15, ease: 'easeOut' }}
              className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg bg-surface-2 p-6 text-white sm:p-8"
            >
              <button type="button" onClick={() => setWebsiteIntroOpen(false)} aria-label="Close dialog" className="absolute right-4 top-4 rounded-full p-2 text-muted transition-colors duration-150 hover:bg-surface-3 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--yp-accent)]">
                <XMarkIcon className="h-4 w-4" />
              </button>

              <div className="mx-auto mb-5 flex w-full max-w-xs items-center justify-between gap-4" aria-hidden="true">
                <div className="flex flex-col items-center gap-2">
                  <span className="flex h-14 w-14 items-center justify-center rounded-lg bg-surface-3">
                    <GlobeAltIcon className="h-7 w-7 text-muted" />
                  </span>
                  <span className="text-sm font-medium text-muted">Your website</span>
                </div>
                <ArrowRightIcon className="h-5 w-5 shrink-0 text-muted" />
                <div className="flex flex-col items-center gap-2">
                  <span className="flex h-14 w-14 items-center justify-center rounded-lg bg-surface-3 p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/logos/yepper-logo.png" alt="" className="h-full w-full object-contain" />
                  </span>
                  <span className="text-sm font-medium text-muted">Yepper</span>
                </div>
              </div>

              <div className="text-center">
                <p className="mb-2 text-sm font-medium text-muted">For website owners</p>
                <h2 id="website-intro-title" className="text-xl font-bold sm:text-2xl">Bring your website to Yepper</h2>
                <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-white/60">Register your site so advertisers can discover it and explore its ad opportunities.</p>
              </div>

              <div className="mt-5 rounded-lg bg-surface-3 p-4">
                <ol className="space-y-3 text-sm text-secondary">
                  <li className="flex gap-3"><span className="text-white">1.</span><span>Add your website name and URL.</span></li>
                  <li className="flex gap-3"><span className="text-white">2.</span><span>Choose the categories that describe your site.</span></li>
                  <li className="flex gap-3"><span className="text-white">3.</span><span>Optionally list pages where you plan to offer ad placements.</span></li>
                </ol>
              </div>

              <button
                type="button"
                onClick={() => { setWebsiteIntroOpen(false); router.push('/?panel=add-website'); }}
                className="mt-6 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--yp-accent)] px-5 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C73820] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--yp-accent)]"
              >
                Continue to website setup <ArrowRightIcon className="h-4 w-4" />
              </button>
              <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-sm text-muted"><CheckIcon className="h-4 w-4 text-success" />You can review everything before submitting.</p>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ShelfHeading({ title, onShowAll }: { title: string; onShowAll: () => void }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="font-(--font-display) text-xl font-bold text-white">{title}</h2>
      <button type="button" onClick={onShowAll} className="shrink-0 rounded px-2 py-1 text-sm font-medium text-subtle transition-colors hover:bg-surface-2 hover:text-white">
        Show all
      </button>
    </div>
  );
}




// 'use client';

// import { useState } from 'react';
// import Link from 'next/link';
// import { FireIcon } from '@heroicons/react/24/solid';
// import { MegaphoneIcon, PlusCircleIcon } from '@heroicons/react/24/outline';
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
//           ? 'bg-surface-3 text-white'
//           : onClick
//           ? 'text-white opacity-70 hover:opacity-100 hover:bg-surface-2'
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
