import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRightIcon,
  BanknotesIcon,
  CheckIcon,
  Copy,
  GlobeAltIcon,
  Instagram,
  LinkIcon,
  PencilIcon,
  TikTok,
  YouTube,
} from '@/app/_components/shared/flaticon-icons';
import MarketingPageLayout from '@/app/_components/home/MarketingPageLayout';
import MarketingPageHero from '@/app/_components/home/MarketingPageHero';
import PricingSection from '@/app/_components/home/PricingSection';
import { Eyebrow, SectionTitle } from '@/app/_components/home/MarketingType';
import { FinalCta } from '@/app/_components/home/LandingSections';
import Reveal from '@/app/_components/shared/Reveal';

export const metadata: Metadata = {
  title: 'For Creators & Publishers — Yepper',
  description: 'List a website or creator profile and get discovered by brands on Yepper.',
};

const MEDIA = [
  {
    id: 'youtube',
    title: 'YouTube creators',
    icon: YouTube,
    iconBg: 'bg-[#FF0000]',
    points: ['Connect your channel in a few clicks', 'Set your own monthly sponsorship price', 'Brands book 1, 3 or 6-month plans'],
  },
  {
    id: 'tiktok',
    title: 'TikTok creators',
    icon: TikTok,
    iconBg: 'bg-[#0B0B0C]',
    points: ['Connect your profile', 'Price each package yourself: videos, photo posts, stories', 'A media kit page brands can book from'],
  },
  {
    id: 'instagram',
    title: 'Instagram creators',
    icon: Instagram,
    iconBg: 'bg-[#DD2A7B]',
    points: ['Connect an Instagram professional account where available', 'Use Yepper’s tier-based package rates', 'Receive quote requests through your public profile'],
  },
  {
    id: 'websites',
    title: 'Website owners',
    icon: GlobeAltIcon,
    iconBg: 'bg-[#1090C8]',
    points: ['Add your site and its categories', 'Install one small tag to verify and track', 'Choose which ad slots to offer'],
  },
];

const STEPS = [
  { title: 'Create your account', text: 'Sign up for free. There is no subscription and no setup cost.' },
  { title: 'Connect or add your media', text: 'Link your YouTube, TikTok or Instagram account where available, or add your website.' },
  { title: 'Set your prices', text: 'Set YouTube or TikTok prices yourself; Instagram packages use Yepper’s tier-based rates.' },
  { title: 'Get booked or requested', text: 'Brands can pay for eligible bookings or send a quote request. Follow activity from your dashboard.' },
];

function EarningsAside() {
  return (
    <div className="relative mx-auto max-w-md">
      <div aria-hidden="true" className="absolute -left-4 -top-4 h-full w-full rounded-xl bg-[#1090C8]" />
      <div className="relative space-y-3 rounded-xl bg-[#fff] p-6 text-[#0B0B0C] shadow-[0_30px_80px_-24px_rgba(0,0,0,0.8)]">
        <div className="flex items-center justify-between">
          <p className="font-(--font-display) text-xl font-bold">Your prices</p>
          <TikTok className="h-5 w-5" />
        </div>
        {[
          { name: 'Brand visit video', price: '100,000' },
          { name: 'Creator photo post', price: '40,000' },
          { name: 'Story', price: '15,000' },
        ].map((p, i) => (
          <div key={p.name} className={`flex items-center gap-3 rounded-lg p-3 ${i === 0 ? 'border-2 border-[#0B0B0C]' : 'border border-[#EEE]'}`}>
            <span className="flex-1 text-[14px] font-semibold">{p.name}</span>
            <span className="text-[14px] font-bold tabular-nums">RWF {p.price}</span>
            <PencilIcon className="h-4 w-4 text-[#7A7A80]" />
          </div>
        ))}
        <div className="flex items-center gap-3 rounded-lg bg-[#E8F7EE] p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-md bg-[#16A34A] text-[#fff]"><BanknotesIcon className="h-5 w-5" /></span>
          <span>
            <span className="block text-[12px] font-semibold text-[#16A34A]">You keep</span>
            <span className="block text-[18px] font-bold tabular-nums">100% of your price</span>
          </span>
        </div>
      </div>
    </div>
  );
}

export default function PublishersPage() {
  return (
    <MarketingPageLayout>
      <MarketingPageHero
        eyebrow="For creators and website owners"
        title={<>Your audience has value. <span className="text-[#E8472B]">Get paid for it.</span></>}
        body="Connect a supported social account or add your website. Set your YouTube or TikTok prices, or use Yepper’s Instagram package rates, then let brands find and contact you."
        primaryLabel="Start earning"
        secondaryLabel="See pricing"
        secondaryHref="#pricing"
        aside={<EarningsAside />}
      />

      {/* Media types */}
      <section className="bg-[#FAFAF8] py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <Reveal>
            <div className="max-w-3xl">
              <Eyebrow>Choose your media</Eyebrow>
              <SectionTitle>Whatever you publish, there’s a place for it.</SectionTitle>
            </div>
            <div className="mt-12 grid gap-4 md:grid-cols-3">
              {MEDIA.map(({ id, title, icon: Icon, iconBg, points }) => (
                <article key={id} id={id} className="scroll-mt-24 rounded-xl border border-[#E4E2DC] bg-[#fff] p-7 sm:p-8">
                  <span className={`flex h-12 w-12 items-center justify-center rounded-lg text-[#fff] ${iconBg}`}>
                    <Icon className="h-6 w-6" />
                  </span>
                  <h3 className="mt-6 text-[22px] font-bold">{title}</h3>
                  <ul className="mt-5 space-y-3">
                    {points.map((p) => (
                      <li key={p} className="flex items-start gap-2.5 text-[15px] leading-6 text-[#5A5A60]">
                        <CheckIcon className="mt-1 h-4 w-4 shrink-0 text-[#E8472B]" weight="bold" />
                        {p}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* dapY */}
      <section id="dapy" className="scroll-mt-20 bg-[#0B0B0C] py-20 text-[#fff] sm:py-28">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 sm:px-8 lg:grid-cols-2 lg:gap-16 lg:px-10">
          <Reveal>
            <Eyebrow tone="dark">dapY</Eyebrow>
            <SectionTitle tone="dark">Found a client yourself? Get paid through Yepper.</SectionTitle>
            <p className="mt-6 max-w-lg text-[17px] leading-7 text-[#ffffffb3]">
              A dapY is a deal you agreed with a client on your own. Name it, pick the packages and the price you agreed, and Yepper gives you a payment link to send them. The client pays online, and Yepper keeps only 3%.
            </p>
            <ul className="mt-8 space-y-3">
              {['No marketplace fee added for your client', 'One link they can pay from any phone', 'You choose the packages and the price'].map((t) => (
                <li key={t} className="flex items-center gap-3 text-[16px] text-[#ffffffe0]">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E8472B]"><CheckIcon className="h-3.5 w-3.5" weight="bold" /></span>
                  {t}
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal>
            <div className="mx-auto max-w-md rounded-xl bg-[#fff] p-6 text-[#0B0B0C]">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-[#7A7A80]">New dapY</p>
              <p className="mt-1 font-(--font-display) text-2xl font-bold">Coffee shop launch week</p>
              <div className="mt-5 space-y-2 text-[14px]">
                <div className="flex justify-between"><span>Brand visit video</span><span className="font-semibold tabular-nums">RWF 120,000</span></div>
                <div className="flex justify-between"><span>Story</span><span className="font-semibold tabular-nums">RWF 15,000</span></div>
                <div className="flex justify-between border-t border-[#EEE] pt-2 font-bold"><span>Client pays</span><span className="tabular-nums">RWF 135,000</span></div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-[12px]">
                <div className="rounded-md bg-[#FAFAF8] p-3"><p className="text-[#7A7A80]">Yepper 3%</p><p className="text-[15px] font-bold tabular-nums">RWF 4,050</p></div>
                <div className="rounded-md bg-[#E8F7EE] p-3"><p className="text-[#16A34A]">You receive</p><p className="text-[15px] font-bold tabular-nums text-[#16A34A]">RWF 130,950</p></div>
              </div>
              <div className="mt-4 flex items-center gap-2 rounded-full border border-[#E4E2DC] py-1.5 pl-4 pr-1.5">
                <LinkIcon className="h-4 w-4 shrink-0 text-[#7A7A80]" />
                <span className="flex-1 truncate text-[13px] text-[#5A5A60]">yepper.cc/d/…</span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0B0B0C] px-3.5 py-2 text-[12px] font-bold text-[#fff]"><Copy className="h-3.5 w-3.5" /> Copy link</span>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Steps */}
      <section className="bg-[#F3EFE7] py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <Reveal>
            <div className="max-w-3xl">
              <Eyebrow>Getting started</Eyebrow>
              <SectionTitle>Set up once. Get booked again and again.</SectionTitle>
            </div>
            <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((step, i) => (
                <li key={step.title} className="rounded-xl bg-[#fff] p-7">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E8472B] text-[15px] font-bold text-[#fff]">{i + 1}</span>
                  <h3 className="mt-6 text-[19px] font-bold">{step.title}</h3>
                  <p className="mt-2 text-[15px] leading-6 text-[#5A5A60]">{step.text}</p>
                </li>
              ))}
            </ol>
            <Link href="/login" className="mkt-btn mkt-btn-ink mt-10">
              Create your free account <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </Reveal>
        </div>
      </section>

      <PricingSection />

      <FinalCta
        title="Your audience is worth more than likes."
        body="Join Yepper for free, set your prices and let brands come to you."
      />
    </MarketingPageLayout>
  );
}
