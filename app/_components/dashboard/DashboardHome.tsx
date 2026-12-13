import { Suspense } from 'react';
import Header from './Header';
import LeftRail from './LeftRail';
import RightRail from './RightRail';
import CenterPanel from './CenterPanel';
import WhatsAppReportsSetupPrompt from './WhatsAppReportsSetupPrompt';
import StageProvider from './stage/StageProvider';
import StageTint from './stage/StageTint';
import CampaignTray from './stage/CampaignBar';
import TooltipLayer from '@/app/_components/shared/TooltipLayer';
import type { PublicWebsite, PublicCreator, HotDeal } from '@/app/_lib/public-home';

function CenterPanelSkeleton() {
  return (
    <div className="space-y-8 pt-8" aria-hidden="true">
      <div className="h-48 animate-pulse rounded-3xl bg-glass" />
      <div className="flex gap-4 overflow-hidden">
        {[0, 1, 2, 3, 4].map((i) => <div key={i} className="aspect-[4/5] w-52 shrink-0 animate-pulse rounded-2xl bg-glass" />)}
      </div>
    </div>
  );
}

// The Yepper stage: glass panels floating over a soft coral/blue aurora.
//   ┌ dock ┐┌──────── search · actions ───────┐
//   │      ││  feed / panel  (campaign tray)  │ creator brief │
//   └──────┘└─────────────────────────────────┘
// Only content inside each panel scrolls; the frame itself never moves.
export default function DashboardHome({
  websites,
  creators,
  hotDeals,
}: {
  websites: PublicWebsite[];
  creators: PublicCreator[];
  hotDeals: HotDeal[];
}) {
  return (
    <StageProvider>
      <div className="yp-app yp-aurora flex h-[100dvh] gap-3 font-(--font-inter) text-main md:p-3">
        <Suspense fallback={<div className="yp-glass-panel hidden w-[88px] shrink-0 rounded-(--yp-radius-panel) md:block" />}>
          <LeftRail />
        </Suspense>

        <div className="flex min-w-0 flex-1 flex-col md:gap-3">
          <Suspense fallback={<div className="h-16 shrink-0 md:h-[60px]" />}>
            <Header />
          </Suspense>

          <div className="flex min-h-0 flex-1 gap-3">
            <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden md:yp-glass-panel md:rounded-(--yp-radius-panel)">
              <Suspense fallback={null}>
                <StageTint />
              </Suspense>
              <div className="yp-dashboard-main relative flex h-full min-h-0 flex-col px-4 pb-28 sm:px-6 md:pb-0 lg:px-10">
                <Suspense fallback={<CenterPanelSkeleton />}>
                  <CenterPanel websites={websites} creators={creators} hotDeals={hotDeals} />
                </Suspense>
              </div>
              <CampaignTray />
            </main>

            <Suspense fallback={null}>
              <RightRail />
            </Suspense>
          </div>
        </div>
      </div>
      <Suspense fallback={null}>
        <WhatsAppReportsSetupPrompt />
      </Suspense>
      <TooltipLayer />
    </StageProvider>
  );
}
