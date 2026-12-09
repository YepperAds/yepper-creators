'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeftIcon } from "@/app/_components/shared/flaticon-icons";
import AdvertiseBrowser from './AdvertiseBrowser';
import HomeExplore from './HomeExplore';
import AdsPage from './AdsPage';
import PageHeader from './PageHeader';
import AddWebsiteForm from '@/app/(adsense)/ad-promoter/pages/add-website/AddWebsiteForm';
import AnalyticsPage from '@/app/(advertiser)/analytics/page';
import WalletPage from '@/app/(advertiser)/wallet/page';
import ProfilePage from '@/app/(advertiser)/profile/page';
import NotificationsPage from '@/app/(advertiser)/notifications/page';
import ConnectAccountsPage from '@/app/(advertiser)/connect-accounts/page';
import SupportPage from '@/app/(advertiser)/support/page';
import DealsGrid from '@/app/(advertiser)/_components/DealsGrid';
import WebsitesList from '@/app/(advertiser)/_components/WebsitesList';
import SettingsPanel from './SettingsPanel';
import CreatorSocialControlRoom from './CreatorSocialControlRoom';
import type { PublicWebsite, PublicCreator, HotDeal } from '@/app/_lib/public-home';

// Solid pill, not just bare text on the mesh backdrop. The panels using
// this (websites, wallet, analytics, etc.) render directly on `yp-mesh`
// with no card behind them, so `text-subtle` alone has poor contrast
// against the vivid light-mode gradient.
function BackToFeed({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="mb-5 inline-flex h-9 items-center gap-1.5 rounded-full bg-glass px-3.5 text-sm font-semibold text-subtle ring-1 ring-hairline transition-colors hover:bg-glass-strong hover:text-main"
    >
      <ArrowLeftIcon className="w-4 h-4" /> Back to feed
    </button>
  );
}

// Every panel that renders in the center column shares this exact card
// treatment (width, margins, padding) with the default feed's "Contents on
// Yepper" card below, so no panel ever looks narrower/smaller than another.
const PANEL_CARD = 'rounded-3xl bg-glass p-5 ring-1 ring-hairline sm:p-8';

// These older panels don't manage their own header/scroll region (see
// PageHeader.tsx for the ones that do: HomeExplore, DealsGrid,
// NotificationsPage). <main> itself no longer scrolls (each page owns its
// scroll now), so they need this wrapper to stay reachable at all.
function LegacyPanel({ onBack, children }: { onBack: () => void; children: React.ReactNode }) {
  return (
    <div className="h-full overflow-y-auto pb-32 pt-6 sm:pt-8 md:pb-10">
      <BackToFeed onClick={onBack} />
      <div className={PANEL_CARD}>{children}</div>
    </div>
  );
}

// The `useSearchParams()` boundary: this is the only part of the dashboard
// that needs to be wrapped in <Suspense> by the parent. `panel` drives which
// content shows in the center column; switching panels never leaves `/`.
export default function CenterPanel({
  websites,
  creators,
  hotDeals,
}: {
  websites: PublicWebsite[];
  creators: PublicCreator[];
  hotDeals: HotDeal[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const panel = searchParams.get('panel');
  const dealId = searchParams.get('dealId') ?? undefined;

  const backToFeed = () => router.replace('/', { scroll: false });

  let content: React.ReactNode;
  if (panel === 'add-website') {
    content = (
      <div className="h-full overflow-y-auto pb-32 pt-6 sm:pt-8 md:pb-10">
        <AddWebsiteForm
          embedded
          onCreated={(websiteId: string) => router.replace(`/?panel=websites&websiteId=${websiteId}`, { scroll: false })}
          onCancel={backToFeed}
        />
      </div>
    );
  } else if (panel === 'ads') {
    content = <AdsPage onBack={backToFeed} />;
  } else if (panel === 'websites') {
    content = (
      <div className="h-full flex flex-col overflow-hidden">
        <PageHeader title="Websites" onBack={backToFeed} />
        <div className="flex-1 overflow-y-auto pb-32 pt-2 md:pb-10">
          <WebsitesList addWebsiteHref="/?panel=add-website" initialExpandedId={searchParams.get('websiteId') ?? undefined} />
        </div>
      </div>
    );
  } else if (panel === 'youtube') {
    content = (
      <div className="h-full flex flex-col overflow-hidden">
        <PageHeader title="Social Media" onBack={backToFeed} />
        <div className="flex-1 overflow-y-auto pb-32 pt-2 md:pb-10">
          <CreatorSocialControlRoom />
        </div>
      </div>
    );
  } else if (panel === 'analytics') {
    content = <LegacyPanel onBack={backToFeed}><AnalyticsPage /></LegacyPanel>;
  } else if (panel === 'wallet') {
    content = <LegacyPanel onBack={backToFeed}><WalletPage /></LegacyPanel>;
  } else if (panel === 'profile') {
    content = <LegacyPanel onBack={backToFeed}><ProfilePage /></LegacyPanel>;
  } else if (panel === 'settings') {
    content = <SettingsPanel />;
  } else if (panel === 'notifications') {
    content = <NotificationsPage onBack={backToFeed} />;
  } else if (panel === 'connect-accounts') {
    content = <LegacyPanel onBack={backToFeed}><ConnectAccountsPage /></LegacyPanel>;
  } else if (panel === 'support') {
    content = <LegacyPanel onBack={backToFeed}><SupportPage /></LegacyPanel>;
  } else if (panel === 'deals') {
    content = <DealsGrid deals={hotDeals} websites={websites} creators={creators} onBack={backToFeed} />;
  } else if (panel === 'advertise') {
    content = (
      <div className="h-full overflow-y-auto pb-32 pt-6 sm:pt-8 md:pb-10">
        <AdvertiseBrowser websites={websites} creators={creators} hotDeals={hotDeals} initialDealId={dealId} onBackToFeed={backToFeed} />
      </div>
    );
  } else {
    content = <HomeExplore websites={websites} creators={creators} hotDeals={hotDeals} dealId={dealId} />;
  }

  return content;
}
