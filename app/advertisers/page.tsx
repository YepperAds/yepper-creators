import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRightIcon,
  CheckCircleIcon,
  CheckIcon,
  GlobeAltIcon,
  Instagram,
  TikTok,
  XMarkIcon,
  YouTube,
} from '@/app/_components/shared/flaticon-icons';
import MarketingPageLayout from '@/app/_components/home/MarketingPageLayout';
import MarketingPageHero from '@/app/_components/home/MarketingPageHero';
import { Eyebrow, SectionTitle } from '@/app/_components/home/MarketingType';
import { FinalCta } from '@/app/_components/home/LandingSections';
import Reveal from '@/app/_components/shared/Reveal';

export const metadata: Metadata = {
  title: 'For Brands — Yepper',
  description: 'Reach audiences through independent websites, YouTube, TikTok and Instagram creators. Compare prices, book eligible placements or request a quote.',
};

const CHANNELS = [
  {
    title: 'Website placements',
    detail: 'Banners and video slots on independent sites your customers already read. Pick the exact spot, from the header to inside the article.',
    icon: GlobeAltIcon,
    iconBg: 'bg-[#1090C8]',
    photo: '/category-photos/technology.jpg',
    cta: 'Browse websites',
  },
  {
    title: 'YouTube sponsorships',
    detail: 'Sponsor a channel whose subscribers match your customer, for 1, 3 or 6 months. Longer plans cost less per month.',
    icon: YouTube,
    iconBg: 'bg-[#FF0000]',
    photo: '/category-photos/food-beverage.jpg',
    cta: 'Find YouTube channels',
  },
  {
    title: 'TikTok creator content',
    detail: 'Brand visit videos, photo posts and stories made by the creator, so your ad feels like part of the feed.',
    icon: TikTok,
    iconBg: 'bg-[#0B0B0C]',
    photo: '/category-photos/fashion.png',
    cta: 'Discover TikTok creators',
  },
  {
    title: 'Instagram creator packages',
    detail: 'Browse Instagram creators, compare tier-based package prices and request a quote from their profile.',
    icon: Instagram,
    iconBg: 'bg-[#DD2A7B]',
    photo: '/category-photos/entertainment.jpg',
    cta: 'Discover Instagram creators',
  },
];

const STEPS = [
  { title: 'Search', text: 'Filter by platform, niche and audience size to find media your customers already follow.' },
  { title: 'Compare', text: 'Listings show their formats, audience and package prices. Some Instagram profiles start with a quote request.' },
  { title: 'Book or request', text: 'Pay online for eligible bookings, or send a quote request from a creator profile.' },
  { title: 'Go live', text: 'Your ad runs on their channel or site, and you follow every booking from your dashboard.' },
];

const OLD_WAY = [
  'Ask for a quote and wait for a reply',
  'Pay an agency to find media for you',
  'Ads shown on sites you never chose',
  'Pricing changes from one call to the next',
];

const YEPPER_WAY = [
  'See the price on every listing, right away',
  'Deal directly with the creator or site owner',
  'Pick the exact channel, site and format',
  'One small, visible fee, shown before you pay',
];

function CampaignAside() {
  const rows = [
    { icon: <GlobeAltIcon className="h-4 w-4" />, bg: 'bg-[#1090C8]', title: 'News website', sub: 'Header banner · 1 month' },
    { icon: <YouTube className="h-4 w-4" />, bg: 'bg-[#FF0000]', title: 'Cooking channel', sub: '3-month sponsorship' },
    { icon: <TikTok className="h-4 w-4" />, bg: 'bg-[#26262A]', title: 'Lifestyle creator', sub: 'Brand visit video' },
  ];
  return (
    <div className="relative mx-auto max-w-md">
      <div aria-hidden="true" className="absolute -right-4 -top-4 h-full w-full rounded-xl bg-[#E8472B]" />
      <div className="relative rounded-xl bg-[#fff] p-6 text-[#0B0B0C] shadow-[0_30px_80px_-24px_rgba(0,0,0,0.8)]">
        <div className="flex items-center justify-between">
          <p className="font-(--font-display) text-xl font-bold">Your campaign</p>
          <span className="rounded-full bg-[#F3EFE7] px-3 py-1 text-[12px] font-bold">3 channels</span>
        </div>
        <ul className="mt-5 space-y-2.5">
          {rows.map((r) => (
            <li key={r.title} className="flex items-center gap-3 rounded-lg border border-[#EEE] p-3">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[#fff] ${r.bg}`}>{r.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-bold">{r.title}</span>
                <span className="block text-[12px] text-[#7A7A80]">{r.sub}</span>
              </span>
              <CheckCircleIcon className="h-5 w-5 text-[#16A34A]" weight="fill" />
            </li>
          ))}
        </ul>
        <div className="mt-5 rounded-full bg-[#0B0B0C] py-3 text-center text-[14px] font-bold text-[#fff]">Pay and book</div>
      </div>
    </div>
  );
}

export default function AdvertisersPage() {
  return (
    <MarketingPageLayout>
      <MarketingPageHero
        eyebrow="For brands"
        title={<>Reach people through the voices they <span className="text-[#E8472B]">trust.</span></>}
        body="Discover independent websites, YouTube channels, TikTok creators and Instagram profiles. Compare packages, book eligible placements or request a quote directly."
        primaryLabel="Start advertising"
        secondaryLabel="Explore listings"
        aside={<CampaignAside />}
      />

      {/* Channels */}
      <section className="bg-[#FAFAF8] py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <Reveal>
            <div className="max-w-3xl">
              <Eyebrow>Choose your channel</Eyebrow>
              <SectionTitle>One campaign, three places to be seen.</SectionTitle>
            </div>
            <div className="mt-12 grid gap-4 md:grid-cols-3">
              {CHANNELS.map(({ title, detail, icon: Icon, iconBg, photo, cta }) => (
                <article key={title} className="group flex flex-col overflow-hidden rounded-xl border border-[#E4E2DC] bg-[#fff]">
                  <div className="relative overflow-hidden">
                    <Image src={photo} alt="" width={640} height={400} className="aspect-[16/10] w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                    <span className={`absolute left-4 top-4 flex h-11 w-11 items-center justify-center rounded-lg text-[#fff] ${iconBg}`}>
                      <Icon className="h-5 w-5" />
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-7">
                    <h3 className="text-[20px] font-bold">{title}</h3>
                    <p className="mt-2 flex-1 text-[15px] leading-6 text-[#5A5A60]">{detail}</p>
                    <Link href="/#explore" className="mt-6 inline-flex items-center gap-1.5 text-[14px] font-bold text-[#0B0B0C] transition-all hover:gap-2.5">
                      {cta} <ArrowRightIcon className="h-4 w-4" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* Old way vs Yepper */}
      <section className="border-t border-[#E4E2DC] bg-[#F3EFE7] py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <Reveal>
            <div className="max-w-3xl">
              <Eyebrow>Why brands switch</Eyebrow>
              <SectionTitle>Know where your money goes, before it goes.</SectionTitle>
            </div>
            <div className="mt-12 grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl bg-[#fff] p-8 sm:p-10">
                <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-[#7A7A80]">The usual way</p>
                <ul className="mt-6 space-y-4">
                  {OLD_WAY.map((t) => (
                    <li key={t} className="flex items-start gap-3 text-[16px] text-[#5A5A60]">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EEE] text-[#7A7A80]"><XMarkIcon className="h-3.5 w-3.5" weight="bold" /></span>
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl bg-[#0B0B0C] p-8 text-[#fff] sm:p-10">
                <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-[#ffffff99]">With Yepper</p>
                <ul className="mt-6 space-y-4">
                  {YEPPER_WAY.map((t) => (
                    <li key={t} className="flex items-start gap-3 text-[16px] text-[#ffffffe0]">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E8472B] text-[#fff]"><CheckIcon className="h-3.5 w-3.5" weight="bold" /></span>
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Steps */}
      <section className="bg-[#0B0B0C] py-20 text-[#fff] sm:py-28">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <Reveal>
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
              <div className="max-w-3xl">
                <Eyebrow tone="dark">How it works</Eyebrow>
                <SectionTitle tone="dark">From idea to live campaign in four steps.</SectionTitle>
              </div>
              <Link href="/how-it-works" className="inline-flex items-center gap-2 text-[15px] font-semibold hover:underline">
                See the full walkthrough <ArrowRightIcon className="h-4 w-4" />
              </Link>
            </div>
            <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((step, i) => (
                <li key={step.title} className="rounded-xl border border-[#ffffff1a] bg-[#141417] p-7">
                  <span className="font-(--font-display) text-5xl font-bold text-[#E8472B]">{String(i + 1).padStart(2, '0')}</span>
                  <h3 className="mt-6 text-[20px] font-bold">{step.title}</h3>
                  <p className="mt-2 text-[15px] leading-6 text-[#ffffffb3]">{step.text}</p>
                </li>
              ))}
            </ol>
          </Reveal>
        </div>
      </section>

      <div className="pt-4 sm:pt-6">
        <FinalCta
          title="Ready to find your next placement?"
          body="Browse the marketplace for free. Create an account when you find the audience you want."
        />
      </div>
    </MarketingPageLayout>
  );
}
