'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRightIcon, CheckIcon, GlobeAltIcon, LinkIcon, TikTok, YouTube } from '@/app/_components/shared/flaticon-icons';
import Reveal from '@/app/_components/shared/Reveal';
import BubbleTabs from './BubbleTabs';
import { Eyebrow, SectionTitle } from './MarketingType';

const MARKETPLACE_FEE = 0.05;
const DAPY_FEE = 0.03;

const MIN = 10_000;
const MAX = 1_000_000;
const STEP = 5_000;

const rwf = (n: number) => `RWF ${Math.round(n).toLocaleString('en-US')}`;

const PLANS = [
  {
    key: 'creators',
    title: 'Creator packages',
    icons: [YouTube, TikTok],
    headline: '5%',
    sub: 'added on top for the brand',
    points: ['Creators set their own price', 'Creators keep 100% of it', 'Brands see the full price before paying'],
  },
  {
    key: 'websites',
    title: 'Website placements',
    icons: [GlobeAltIcon],
    headline: '100%',
    sub: 'of the listed price goes to the site owner',
    points: ['Site owners set their own rates', 'Yepper’s fee is added on the advertiser side', 'Nothing is taken from the owner’s rate'],
  },
  {
    key: 'dapy',
    title: 'dapY deals',
    icons: [LinkIcon],
    headline: '3%',
    sub: 'kept by Yepper, nothing added for the client',
    points: ['For deals a creator closed themselves', 'Share one payment link with the client', 'The client pays online; you get 97%'],
  },
];

function Calculator() {
  const [price, setPrice] = useState(100_000);
  const [mode, setMode] = useState<'marketplace' | 'dapy'>('marketplace');

  const brandPays = mode === 'marketplace' ? price * (1 + MARKETPLACE_FEE) : price;
  const creatorEarns = mode === 'marketplace' ? price : price * (1 - DAPY_FEE);
  const yepper = brandPays - creatorEarns;
  const pct = ((price - MIN) / (MAX - MIN)) * 100;

  return (
    <div className="rounded-[36px_36px_36px_8px] bg-[#0B0B0C] p-6 text-[#fff] sm:p-9">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-(--font-display) text-xl font-bold">Try the numbers</p>
        <BubbleTabs
          label="Deal type"
          tone="dark"
          size="sm"
          value={mode}
          onChange={setMode}
          tabs={[
            { id: 'marketplace', label: 'Marketplace' },
            { id: 'dapy', label: 'dapY deal' },
          ]}
        />
      </div>

      <label htmlFor="mkt-price" className="mt-8 block text-[13px] font-semibold text-[#ffffff99]">
        {mode === 'marketplace' ? 'The creator’s price' : 'The price agreed with the client'}
      </label>
      <p className="mt-1 font-(--font-display) text-[clamp(2.2rem,5vw,3.25rem)] font-bold leading-none tabular-nums tracking-[-0.03em]">
        {rwf(price)}
      </p>
      <input
        id="mkt-price"
        type="range"
        min={MIN}
        max={MAX}
        step={STEP}
        value={price}
        onChange={(e) => setPrice(Number(e.target.value))}
        className="mkt-range mt-6 h-2 w-full cursor-pointer appearance-none rounded-full accent-[#E8472B]"
        style={{ background: `linear-gradient(to right, #E8472B ${pct}%, #2A2A2F ${pct}%)` }}
      />
      <div className="mt-2 flex justify-between text-[12px] text-[#ffffff66]">
        <span>{rwf(MIN)}</span>
        <span>{rwf(MAX)}</span>
      </div>

      <dl className="mt-8 grid gap-3 sm:grid-cols-3">
        <div className="rounded-[16px_16px_16px_4px] bg-[#1C1C20] p-4">
          <dt className="text-[12px] font-semibold text-[#ffffff99]">{mode === 'marketplace' ? 'Brand pays' : 'Client pays'}</dt>
          <dd className="mt-1 text-[18px] font-bold tabular-nums">{rwf(brandPays)}</dd>
        </div>
        <div className="rounded-[16px_16px_16px_4px] bg-[#E8472B] p-4">
          <dt className="text-[12px] font-semibold text-[#ffffffd9]">Creator earns</dt>
          <dd className="mt-1 text-[18px] font-bold tabular-nums">{rwf(creatorEarns)}</dd>
        </div>
        <div className="rounded-[16px_16px_16px_4px] bg-[#1C1C20] p-4">
          <dt className="text-[12px] font-semibold text-[#ffffff99]">Yepper fee ({mode === 'marketplace' ? '5%' : '3%'})</dt>
          <dd className="mt-1 text-[18px] font-bold tabular-nums">{rwf(yepper)}</dd>
        </div>
      </dl>
    </div>
  );
}

export default function PricingSection() {
  return (
    <section id="pricing" className="scroll-mt-20 bg-[#FAFAF8] py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <Reveal>
          <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-end">
            <div>
              <Eyebrow n={7}>Simple pricing</Eyebrow>
              <SectionTitle>Free to join. Fees you can read in one line.</SectionTitle>
            </div>
            <p className="max-w-xl text-[17px] leading-7 text-[#5A5A60] lg:justify-self-end">
              No subscriptions, no setup costs and no hidden commission. Yepper only earns when a campaign is booked, and the fee is always shown before anyone pays.
            </p>
          </div>

          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {PLANS.map((plan) => (
              <article
                key={plan.key}
                className="group flex flex-col rounded-[24px] bg-[#fff] p-7 shadow-[inset_0_0_0_1px_#E4E2DC] transition-transform duration-300 hover:-translate-y-1.5 hover:-rotate-[0.6deg]"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-[16px] font-bold text-[#0B0B0C]">{plan.title}</h3>
                  <span className="flex gap-1.5 text-[#0B0B0C]">
                    {plan.icons.map((Icon, i) => <Icon key={i} className="h-[18px] w-[18px]" />)}
                  </span>
                </div>
                <p className="mt-6 font-(--font-display) text-6xl font-bold tracking-[-0.04em] text-[#0B0B0C] transition-colors duration-300 group-hover:text-[#E8472B]">{plan.headline}</p>
                <p className="mt-1 text-[14px] text-[#5A5A60]">{plan.sub}</p>
                <ul className="relative mt-7 space-y-3 border-t-2 border-dashed border-[#E4E2DC] pt-6">
                  {/* Ticket punch-outs, cut in the page colour. */}
                  <span aria-hidden="true" className="absolute -left-[42px] -top-[14px] h-[26px] w-[26px] rounded-full bg-[#FAFAF8] shadow-[inset_-1px_0_0_#E4E2DC]" />
                  <span aria-hidden="true" className="absolute -right-[42px] -top-[14px] h-[26px] w-[26px] rounded-full bg-[#FAFAF8] shadow-[inset_1px_0_0_#E4E2DC]" />
                  {plan.points.map((p) => (
                    <li key={p} className="flex items-start gap-2.5 text-[14px] leading-5 text-[#3A3A3F]">
                      <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#E8472B]" weight="bold" />
                      {p}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_0.6fr]">
            <Calculator />
            <div className="flex flex-col justify-between rounded-[8px_36px_36px_36px] bg-[#F3EFE7] p-7 sm:p-9">
              <div>
                <h3 className="font-(--font-display) text-2xl font-bold tracking-[-0.02em] text-[#0B0B0C]">Booking for longer?</h3>
                <p className="mt-3 text-[15px] leading-6 text-[#5A5A60]">
                  YouTube sponsorships come in 1, 3 or 6-month plans. The longer the plan, the lower the price per month.
                </p>
              </div>
              <Link href="/login" className="mkt-btn mkt-btn-ink mt-8 w-full">
                Get started <ArrowRightIcon className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
