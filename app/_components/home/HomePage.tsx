import Link from 'next/link';
import LightChrome from '@/app/_components/shared/LightChrome';
import Reveal from '@/app/_components/shared/Reveal';
import { ArrowRightIcon } from '@/app/_components/shared/flaticon-icons';
import { MOCK_WEBSITES, MOCK_CREATORS } from '@/app/_lib/mock-home-data';
import type { PublicWebsite, PublicCreator, HotDeal } from '@/app/_lib/public-home';
import HomeHeader from './HomeHeader';
import MarketingFooter from './MarketingFooter';
import Hero from './Hero';
import ExploreDirectory from './ExploreDirectory';
import HotDealsSection from './HotDealsSection';
import HowItWorksTabs from './HowItWorksTabs';
import PricingSection from './PricingSection';
import { Eyebrow, SectionTitle } from './MarketingType';
import {
  AudienceSplit,
  BenefitsBento,
  CategoryMarquee,
  FaqTeaser,
  FinalCta,
  FormatsShowcase,
} from './LandingSections';

export default function HomePage({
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
  const displayWebsites = websites.length > 0 ? websites : MOCK_WEBSITES;
  const displayCreators = creators.length > 0 ? creators : MOCK_CREATORS;
  const usesSampleWebsites = websites.length === 0;
  const usesSampleCreators = creators.length === 0;

  return (
    <LightChrome>
      <div className="min-h-screen bg-[#FAFAF8] text-[#0B0B0C]">
        <div data-yepper-space="f997d5cb-85c4-47ea-adc8-214bc2fbc293" />
        <HomeHeader />
        <main>
          <Hero />
          <CategoryMarquee />
          <AudienceSplit />

          {/* How it works */}
          <section id="how" className="scroll-mt-20 border-t border-[#E4E2DC] bg-[#F3EFE7] py-20 sm:py-28">
            <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
              <Reveal>
                <div className="mb-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
                  <div className="max-w-3xl">
                    <Eyebrow>How it works</Eyebrow>
                    <SectionTitle>From first search to first payment in four steps.</SectionTitle>
                  </div>
                  <Link href="/how-it-works" className="inline-flex items-center gap-2 text-[15px] font-semibold text-[#0B0B0C] hover:underline">
                    The full walkthrough <ArrowRightIcon className="h-4 w-4" />
                  </Link>
                </div>
                <HowItWorksTabs />
              </Reveal>
            </div>
          </section>

          <BenefitsBento />
          <FormatsShowcase />

          {hotDeals.length > 0 && (
            <section className="border-t border-[#E4E2DC] bg-[#fff] py-20 sm:py-28">
              <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                <Reveal>
                  <div className="mb-10 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
                    <div className="max-w-2xl">
                      <Eyebrow>Hot Deals</Eyebrow>
                      <SectionTitle>Ready-made campaigns, priced and ready to run.</SectionTitle>
                      <p className="mt-5 max-w-xl text-[17px] leading-7 text-[#5A5A60]">
                        Bundles of website placements and creator channels put together by Yepper. Pick one and launch across several channels at once.
                      </p>
                    </div>
                  </div>
                  <HotDealsSection
                    deals={hotDeals}
                    initialDealId={dealId}
                    requireLogin
                    websites={displayWebsites}
                    creators={displayCreators}
                    variant="light"
                    horizontal
                  />
                </Reveal>
              </div>
            </section>
          )}

          {/* Live marketplace */}
          <section id="explore" className="scroll-mt-20 border-t border-[#E4E2DC] bg-[#FAFAF8] py-20 sm:py-28">
            <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
              <Reveal>
                <div className="mb-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
                  <div className="max-w-3xl">
                    <Eyebrow>Explore the marketplace</Eyebrow>
                    <SectionTitle>Find the audience that fits.</SectionTitle>
                    <p className="mt-5 max-w-xl text-[17px] leading-7 text-[#5A5A60]">
                      {usesSampleWebsites || usesSampleCreators
                        ? 'Browse websites and creator channels. Open any listing to see its formats and audience, no account needed.'
                        : 'These are live listings. Open any of them to see its formats and audience, no account needed.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Link href="/advertisers" className="mkt-btn mkt-btn-line !h-11 !text-[14px]">For brands</Link>
                    <Link href="/publishers" className="mkt-btn mkt-btn-line !h-11 !text-[14px]">For creators</Link>
                  </div>
                </div>
                <ExploreDirectory
                  websites={displayWebsites}
                  creators={displayCreators}
                  usesSampleWebsites={usesSampleWebsites}
                  usesSampleCreators={usesSampleCreators}
                />
              </Reveal>
            </div>
          </section>

          <PricingSection />
          <FaqTeaser />
          <FinalCta />
        </main>
        <MarketingFooter />
      </div>
    </LightChrome>
  );
}
