import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRightIcon,
  BellIcon,
  CreditCardIcon,
  MagnifyingGlassIcon,
  ShieldCheckIcon,
} from '@/app/_components/shared/flaticon-icons';
import MarketingPageLayout from '@/app/_components/home/MarketingPageLayout';
import MarketingPageHero from '@/app/_components/home/MarketingPageHero';
import HowItWorksTabs from '@/app/_components/home/HowItWorksTabs';
import { Eyebrow, SectionTitle } from '@/app/_components/home/MarketingType';
import { FinalCta } from '@/app/_components/home/LandingSections';
import Reveal from '@/app/_components/shared/Reveal';

export const metadata: Metadata = {
  title: 'How Yepper Works',
  description: 'See how brands discover and book media on Yepper, and how creators and website owners list their audiences and get paid.',
};

const PROMISES = [
  { icon: MagnifyingGlassIcon, title: 'Look before you sign up', body: 'Listings, formats and prices are public. You only need an account to book or to list your media.' },
  { icon: CreditCardIcon, title: 'Pay when you book', body: 'Payment happens online at checkout, by card or mobile money. There is nothing to pay to join.' },
  { icon: BellIcon, title: 'Both sides stay informed', body: 'When a campaign is booked, the creator or website owner is notified with what they need.' },
  { icon: ShieldCheckIcon, title: 'Fees shown up front', body: 'Yepper’s fee is always visible before anyone pays. No hidden commission later.' },
];

export default function HowItWorksPage() {
  return (
    <MarketingPageLayout>
      <MarketingPageHero
        eyebrow="How it works"
        title={<>Simple for brands. <span className="text-[#E8472B]">Fair for creators.</span></>}
        body="Yepper puts brands and independent media in one place, so finding an audience, agreeing on a price and getting paid all happen without anyone in the middle."
        primaryLabel="Get started free"
        secondaryLabel="Explore listings"
      />

      <section className="bg-[#F3EFE7] py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <Reveal>
            <div className="mb-10 max-w-3xl">
              <Eyebrow>Pick your side</Eyebrow>
              <SectionTitle>Four steps, whichever side you’re on.</SectionTitle>
            </div>
            <HowItWorksTabs />
          </Reveal>
        </div>
      </section>

      <section className="bg-[#0B0B0C] py-20 text-[#fff] sm:py-28">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <Reveal>
            <div className="max-w-3xl">
              <Eyebrow tone="dark">What you can count on</Eyebrow>
              <SectionTitle tone="dark">No surprises along the way.</SectionTitle>
            </div>
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {PROMISES.map(({ icon: Icon, title, body }) => (
                <article key={title} className="rounded-xl border border-[#ffffff1a] bg-[#141417] p-7">
                  <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#E8472B] text-[#fff]">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-6 text-[19px] font-bold">{title}</h3>
                  <p className="mt-2 text-[15px] leading-6 text-[#ffffffb3]">{body}</p>
                </article>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      <section className="bg-[#FAFAF8] py-16 sm:py-20">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10">
          <div>
            <h2 className="font-(--font-display) text-3xl font-bold tracking-[-0.02em]">Still have questions?</h2>
            <p className="mt-2 text-[16px] text-[#5A5A60]">Find answers about accounts, listings, payments and campaigns.</p>
          </div>
          <Link href="/faq" className="mkt-btn mkt-btn-ink shrink-0">
            Visit the FAQ <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <FinalCta />
    </MarketingPageLayout>
  );
}
