import { Suspense } from 'react';
import Header from './Header';
import LeftRail from './LeftRail';
import RightRail from './RightRail';
import CenterPanel from './CenterPanel';
import SocialConnectLauncher from './SocialConnectLauncher';
import WhatsAppReportsSetupPrompt from './WhatsAppReportsSetupPrompt';
import type { PublicWebsite, PublicCreator, HotDeal } from '@/app/_lib/public-home';

function CenterPanelSkeleton() {
  return (
    <div className="space-y-3">
      {[1, 2, 3].map((i) => (
        <div key={i} className="h-24 rounded-2xl bg-surface-2 animate-pulse" />
      ))}
    </div>
  );
}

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
    <div className="flex h-[100dvh] flex-col bg-background font-(--font-inter) md:flex-row">
      <Suspense fallback={<div className="w-64 shrink-0 h-screen bg-background" />}>
        <LeftRail />
      </Suspense>

      {/* Fixed-height shell: only the page rendered inside <main> scrolls
          (each page manages its own header/tabs/scroll-body, see
          PageHeader.tsx), so the sidebar, top header, and right rail never
          move when the page's content does. */}
      <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <Suspense fallback={<div className="h-14 shrink-0" />}>
          <Header />
        </Suspense>
        <div className="flex-1 min-h-0 flex max-w-[1400px] w-full mx-auto gap-3">
          <main className="yp-dashboard-main flex h-full min-w-0 flex-1 flex-col overflow-hidden px-4 pb-20 sm:px-6 md:pb-0">
            <Suspense fallback={<CenterPanelSkeleton />}>
              <CenterPanel websites={websites} creators={creators} hotDeals={hotDeals} />
            </Suspense>
          </main>
          <Suspense fallback={<div className="hidden xl:block w-72 shrink-0" />}>
            <div className="hidden xl:block">
              <RightRail />
            </div>
          </Suspense>
        </div>
      </div>
      <Suspense fallback={null}>
        <WhatsAppReportsSetupPrompt />
      </Suspense>
      <SocialConnectLauncher />
    </div>
  );
}
