'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { LockSimpleIcon } from '@phosphor-icons/react/ssr';
import BubbleTabs from './BubbleTabs';
import {
  BanknotesIcon,
  BellIcon,
  CheckCircleIcon,
  Code,
  CreditCardIcon,
  GlobeAltIcon,
  MagnifyingGlassIcon,
  PencilIcon,
  TikTok,
  YouTube,
} from '@/app/_components/shared/flaticon-icons';

type VisualKey =
  | 'browse' | 'compare' | 'pay' | 'track'
  | 'connect' | 'price' | 'booked' | 'paid'
  | 'site' | 'tag' | 'slots';

type Step = { title: string; body: string; visual: VisualKey };

const JOURNEYS: { key: string; label: string; steps: Step[] }[] = [
  {
    key: 'brands',
    label: 'Brands',
    steps: [
      { title: 'Find your audience', body: 'Browse websites, YouTube channels, TikTok creators and Instagram profiles by niche and audience size.', visual: 'browse' },
      { title: 'Compare the details', body: 'Check formats, audience and price on each listing before you commit to anything.', visual: 'compare' },
      { title: 'Book or request a quote', body: 'Pay for eligible bookings online, or send a quote request when a creator is not accepting direct payments.', visual: 'pay' },
      { title: 'Follow your campaign', body: 'Track bookings and results from your dashboard while the creator or site runs your ad.', visual: 'track' },
    ],
  },
  {
    key: 'creators',
    label: 'Creators',
    steps: [
      { title: 'Connect your channel', body: 'Link your YouTube, TikTok or Instagram account where available, then build your profile for brands.', visual: 'connect' },
      { title: 'Set your prices', body: 'Set YouTube or TikTok prices yourself; Instagram packages use Yepper’s tier-based rates.', visual: 'price' },
      { title: 'Get booked or requested', body: 'Brands can book eligible packages or send a quote request from your profile.', visual: 'booked' },
      { title: 'Get paid', body: 'Receive payments for eligible bookings. Closed a deal yourself? Send a dapY link instead.', visual: 'paid' },
    ],
  },
  {
    key: 'websites',
    label: 'Website owners',
    steps: [
      { title: 'Add your website', body: 'Register your site and choose the categories that describe your readers.', visual: 'site' },
      { title: 'Install the tag', body: 'One small script confirms you own the domain and reports how ads perform.', visual: 'tag' },
      { title: 'Choose your ad slots', body: 'Pick where ads can appear, from header banners to in-article and video slots.', visual: 'slots' },
      { title: 'Get paid', body: 'You keep 100% of your listed price. Yepper’s fee is added on the advertiser’s side.', visual: 'paid' },
    ],
  },
];

// ── Visuals: small, flat product mockups for each step ──────────────────────

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-[16px_16px_16px_4px] bg-[#fff] p-5 text-[#0B0B0C] shadow-[0_1px_0_#E4E2DC,0_10px_30px_-18px_rgba(0,0,0,0.35)] ${className}`}>{children}</div>;
}

// Where each step happens inside Yepper, shown in the window's address bar.
const SCREEN_URL: Record<VisualKey, string> = {
  browse: 'yepper.cc/explore?q=food',
  compare: 'yepper.cc/creator/kigali.style',
  pay: 'yepper.cc/checkout',
  track: 'yepper.cc/campaigns',
  connect: 'yepper.cc/settings/channels',
  price: 'yepper.cc/?panel=prices',
  booked: 'yepper.cc/notifications',
  paid: 'yepper.cc/wallet',
  site: 'yepper.cc/websites/new',
  tag: 'yepper.cc/websites/verify',
  slots: 'yepper.cc/websites/ad-slots',
};

// A browser window around each step's screen, so it reads as the real app.
function AppWindow({ url, children }: { url: string; children: React.ReactNode }) {
  return (
    <div className="w-full max-w-[440px] overflow-hidden rounded-[18px_18px_18px_6px] bg-[#fff] shadow-[0_40px_80px_-30px_rgba(0,0,0,0.55),0_0_0_1px_rgba(0,0,0,0.12)]">
      <div className="flex items-center gap-2 border-b border-[#ECEAE5] bg-[#F6F5F2] px-3 py-2">
        <span className="flex gap-1.5">
          <i className="h-[9px] w-[9px] rounded-full bg-[#FF5F57]" />
          <i className="h-[9px] w-[9px] rounded-full bg-[#FEBC2E]" />
          <i className="h-[9px] w-[9px] rounded-full bg-[#28C840]" />
        </span>
        <span className="mx-auto flex items-center gap-1.5 rounded-[8px_8px_8px_2px] bg-[#fff] px-3 py-1 text-[11px] text-[#5A5A60] shadow-[inset_0_0_0_1px_#ECEAE5]">
          <LockSimpleIcon size={10} weight="fill" /> {url}
        </span>
        <span className="w-[39px]" />
      </div>
      <div className="flex min-h-[290px] items-center justify-center bg-[#F3F2EF] p-5">{children}</div>
    </div>
  );
}

function Visual({ k }: { k: VisualKey }) {
  switch (k) {
    case 'browse':
      return (
        <Card className="w-full max-w-sm">
          <div className="flex items-center gap-2 rounded-full border border-[#E4E2DC] px-3 py-2 text-[13px] text-[#8A8A90]">
            <MagnifyingGlassIcon className="h-4 w-4" /> Food creators in Kigali
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {['/category-photos/food-beverage.jpg', '/category-photos/fashion.png', '/category-photos/travel-tourism.jpg', '/category-photos/technology.jpg'].map((src, i) => (
              <div key={src} className="overflow-hidden rounded-md border border-[#EEE]">
                <Image src={src} alt="" width={240} height={150} className="aspect-[8/5] w-full object-cover" />
                <div className="flex items-center gap-1.5 p-2 text-[11px] font-semibold">
                  {i % 3 === 0 ? <YouTube className="h-3.5 w-3.5 text-[#FF0000]" /> : i % 3 === 1 ? <TikTok className="h-3.5 w-3.5" /> : <GlobeAltIcon className="h-3.5 w-3.5 text-[#1090C8]" />}
                  {['Channel', 'Creator', 'Website', 'Channel'][i]}
                </div>
              </div>
            ))}
          </div>
        </Card>
      );
    case 'compare':
      return (
        <Card className="w-full max-w-sm">
          <div className="flex items-center gap-3">
            <span className="h-11 w-11 rounded-full bg-[#E8472B]" />
            <div>
              <p className="text-[15px] font-bold">Creator media kit</p>
              <p className="text-[12px] text-[#8A8A90]">48.2K followers · Food</p>
            </div>
          </div>
          <div className="mt-4 divide-y divide-[#EEE] rounded-md border border-[#EEE]">
            {['Brand visit video', 'Creator photo post', 'Story'].map((p) => (
              <div key={p} className="flex items-center justify-between px-3 py-2.5 text-[13px]">
                <span className="font-medium">{p}</span>
                <span className="font-bold tabular-nums">RWF ···</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[12px] text-[#8A8A90]">Formats, audience and price, all on one page.</p>
        </Card>
      );
    case 'pay':
      return (
        <Card className="w-full max-w-sm">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-[#8A8A90]">Checkout</p>
          <div className="mt-3 space-y-2 text-[14px]">
            <div className="flex justify-between"><span>Brand visit video</span><span className="tabular-nums">RWF 100,000</span></div>
            <div className="flex justify-between text-[#8A8A90]"><span>Yepper fee (5%)</span><span className="tabular-nums">RWF 5,000</span></div>
            <div className="flex justify-between border-t border-[#EEE] pt-2 text-[16px] font-bold"><span>Total</span><span className="tabular-nums">RWF 105,000</span></div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 text-[12px] font-semibold">
            <span className="flex items-center justify-center gap-1.5 rounded-md border-2 border-[#0B0B0C] py-2.5"><CreditCardIcon className="h-4 w-4" /> Card</span>
            <span className="flex items-center justify-center gap-1.5 rounded-md border border-[#E4E2DC] py-2.5"><BanknotesIcon className="h-4 w-4" /> Mobile money</span>
          </div>
          <div className="mt-3 rounded-full bg-[#E8472B] py-3 text-center text-[14px] font-bold text-[#fff]">Pay and book</div>
        </Card>
      );
    case 'track':
      return (
        <Card className="w-full max-w-sm">
          <div className="flex items-center justify-between">
            <p className="text-[15px] font-bold">Your campaign</p>
            <span className="rounded-full bg-[#E8F7EE] px-2.5 py-1 text-[11px] font-bold text-[#16A34A]">Live</span>
          </div>
          <div className="mt-5 flex h-28 items-end gap-2">
            {[34, 48, 40, 62, 58, 76, 92].map((h, i) => (
              <span key={i} className={`flex-1 rounded-t-sm ${i === 6 ? 'bg-[#E8472B]' : 'bg-[#F3EFE7]'}`} style={{ height: `${h}%` }} />
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 text-[12px]">
            <div className="rounded-md bg-[#FAFAF8] p-2.5"><p className="text-[#8A8A90]">Status</p><p className="font-bold">Posted</p></div>
            <div className="rounded-md bg-[#FAFAF8] p-2.5"><p className="text-[#8A8A90]">Channel</p><p className="font-bold">TikTok</p></div>
          </div>
        </Card>
      );
    case 'connect':
      return (
        <Card className="w-full max-w-sm space-y-2.5">
          {[
            { label: 'YouTube', icon: <YouTube className="h-5 w-5 text-[#FF0000]" />, done: true },
            { label: 'TikTok', icon: <TikTok className="h-5 w-5" />, done: false },
          ].map((row) => (
            <div key={row.label} className="flex items-center justify-between rounded-md border border-[#EEE] p-3.5">
              <span className="flex items-center gap-3 text-[14px] font-bold">{row.icon} {row.label}</span>
              {row.done ? (
                <span className="flex items-center gap-1 text-[12px] font-bold text-[#16A34A]"><CheckCircleIcon className="h-4 w-4" weight="fill" /> Connected</span>
              ) : (
                <span className="rounded-full bg-[#0B0B0C] px-3.5 py-1.5 text-[12px] font-bold text-[#fff]">Connect</span>
              )}
            </div>
          ))}
          <p className="pt-1 text-[12px] text-[#8A8A90]">Follower and subscriber counts are read from the platform.</p>
        </Card>
      );
    case 'price':
      return (
        <Card className="w-full max-w-sm">
          <p className="text-[15px] font-bold">Brand visit video</p>
          <div className="mt-3 flex items-center gap-2 rounded-md border-2 border-[#0B0B0C] px-3 py-2.5">
            <span className="text-[13px] font-semibold text-[#8A8A90]">RWF</span>
            <span className="text-[18px] font-bold tabular-nums">100,000</span>
            <PencilIcon className="ml-auto h-4 w-4 text-[#8A8A90]" />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-[12px]">
            <div className="rounded-md bg-[#FAFAF8] p-2.5"><p className="text-[#8A8A90]">Brands see</p><p className="font-bold tabular-nums">RWF 105,000</p></div>
            <div className="rounded-md bg-[#E8F7EE] p-2.5"><p className="text-[#16A34A]">You earn</p><p className="font-bold tabular-nums text-[#16A34A]">RWF 100,000</p></div>
          </div>
        </Card>
      );
    case 'booked':
      return (
        <div className="w-full max-w-sm space-y-3">
          {[
            { t: 'New booking', b: 'Brand visit video · paid', delay: '0ms' },
            { t: 'Campaign details', b: 'Brief and assets are ready', delay: '120ms' },
          ].map((n) => (
            <div key={n.t} className="mkt-pop flex items-center gap-3 rounded-lg bg-[#fff] p-4 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.45)]" style={{ animationDelay: n.delay }}>
              <span className="flex h-10 w-10 items-center justify-center rounded-md bg-[#FDECE8] text-[#E8472B]"><BellIcon className="h-5 w-5" /></span>
              <span>
                <span className="block text-[14px] font-bold text-[#0B0B0C]">{n.t}</span>
                <span className="block text-[12px] text-[#8A8A90]">{n.b}</span>
              </span>
            </div>
          ))}
        </div>
      );
    case 'paid':
      return (
        <Card className="w-full max-w-sm text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#E8F7EE] text-[#16A34A]"><BanknotesIcon className="h-7 w-7" /></span>
          <p className="mt-4 text-[13px] font-semibold text-[#8A8A90]">You earn</p>
          <p className="font-(--font-display) text-4xl font-bold tabular-nums tracking-tight">RWF 100,000</p>
          <p className="mt-2 text-[12px] text-[#8A8A90]">100% of the price you set</p>
        </Card>
      );
    case 'site':
      return (
        <Card className="w-full max-w-sm space-y-3">
          <div className="rounded-md border border-[#EEE] px-3 py-2.5 text-[14px]"><span className="text-[#8A8A90]">https://</span>yournews.rw</div>
          <div className="flex flex-wrap gap-1.5">
            {['News', 'Technology', 'Business', 'Sport'].map((c, i) => (
              <span key={c} className={`rounded-full px-3 py-1 text-[12px] font-semibold ${i < 2 ? 'bg-[#0B0B0C] text-[#fff]' : 'border border-[#E4E2DC] text-[#5A5A60]'}`}>{c}</span>
            ))}
          </div>
        </Card>
      );
    case 'tag':
      return (
        <div className="w-full max-w-sm overflow-hidden rounded-lg bg-[#16161A] shadow-[0_24px_60px_-24px_rgba(0,0,0,0.6)] ring-1 ring-[#ffffff14]">
          <div className="flex items-center gap-2 border-b border-[#ffffff14] px-4 py-2.5 text-[12px] text-[#ffffff99]"><Code className="h-4 w-4" /> index.html</div>
          <pre className="overflow-x-auto p-4 text-[12px] leading-6 text-[#ffffffcc]"><code>{'<script\n  src="https://…/yepper/site.js"\n  async>\n</script>'}</code></pre>
          <div className="flex items-center gap-2 border-t border-[#ffffff14] px-4 py-2.5 text-[12px] font-semibold text-[#4ADE80]"><CheckCircleIcon className="h-4 w-4" weight="fill" /> Domain verified</div>
        </div>
      );
    case 'slots':
      return (
        <Card className="w-full max-w-sm">
          <div className="space-y-1.5">
            <div className="flex h-7 items-center justify-center rounded-sm border-2 border-dashed border-[#E8472B] bg-[#FDECE8] text-[10px] font-bold text-[#E8472B]">Header banner</div>
            <div className="grid grid-cols-[1fr_70px] gap-1.5">
              <div className="space-y-1.5 py-1">
                <div className="h-2 w-full rounded-sm bg-[#EEE]" />
                <div className="h-2 w-5/6 rounded-sm bg-[#EEE]" />
                <div className="flex h-10 items-center justify-center rounded-sm border-2 border-dashed border-[#1090C8] bg-[#E7F3FA] text-[10px] font-bold text-[#1090C8]">In-article</div>
                <div className="h-2 w-full rounded-sm bg-[#EEE]" />
                <div className="h-2 w-2/3 rounded-sm bg-[#EEE]" />
              </div>
              <div className="flex items-center justify-center rounded-sm border-2 border-dashed border-[#0B0B0C] bg-[#F3EFE7] text-[10px] font-bold">Sidebar</div>
            </div>
          </div>
        </Card>
      );
  }
}

export default function HowItWorksTabs() {
  const [journey, setJourney] = useState(0);
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);

  const steps = JOURNEYS[journey].steps;

  // Gently walk through the steps until the visitor takes over.
  useEffect(() => {
    if (paused) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    const id = window.setInterval(() => setStep((s) => (s + 1) % steps.length), 4500);
    return () => window.clearInterval(id);
  }, [paused, steps.length]);

  return (
    <div>
      <BubbleTabs
        label="Choose your journey"
        value={JOURNEYS[journey].key}
        onChange={(key) => { setJourney(JOURNEYS.findIndex((j) => j.key === key)); setStep(0); setPaused(true); }}
        tabs={JOURNEYS.map((j) => ({ id: j.key, label: j.label }))}
      />

      <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_1.05fr] lg:gap-12">
        <ol className="space-y-2">
          {steps.map((s, i) => {
            const active = i === step;
            return (
              <li key={s.title}>
                <button
                  type="button"
                  onClick={() => { setStep(i); setPaused(true); }}
                  aria-current={active ? 'step' : undefined}
                  className={`relative w-full overflow-hidden p-5 text-left transition-all duration-500 sm:p-6 ${active ? 'rounded-[22px_22px_22px_6px] bg-[#fff] shadow-[0_18px_40px_-28px_rgba(0,0,0,0.5)]' : 'rounded-[22px] hover:bg-[#ffffff80]'}`}
                >
                  <div className="flex items-start gap-4">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center font-(--font-display) text-[14px] font-bold tabular-nums transition-all duration-500 ${active ? 'rounded-[12px_12px_12px_3px] bg-[#E8472B] text-[#fff]' : 'rounded-[12px] bg-[#E9E5DC] text-[#5A5A60]'}`}>
                      {i + 1}
                    </span>
                    <div>
                      <h3 className={`text-[18px] font-bold ${active ? 'text-[#0B0B0C]' : 'text-[#5A5A60]'}`}>{s.title}</h3>
                      {active && <p className="mkt-swap mt-1.5 text-[15px] leading-6 text-[#5A5A60]">{s.body}</p>}
                    </div>
                  </div>
                  {active && !paused && (
                    <span key={`${journey}-${step}`} className="absolute bottom-0 left-0 h-[3px] w-full origin-left bg-[#E8472B] [animation:mkt-progress_4.5s_linear_both]" />
                  )}
                </button>
              </li>
            );
          })}
        </ol>

        <div className="relative flex min-h-[420px] items-center justify-center overflow-hidden rounded-[40px_40px_40px_10px] bg-[#1090C8] p-5 sm:p-10">
          <div aria-hidden="true" className="absolute -right-16 -top-16 h-64 w-64 rounded-[10px_90px_90px_90px] bg-[#0E7FB0]" />
          <div aria-hidden="true" className="absolute -bottom-16 -left-10 h-48 w-48 rounded-[60px_60px_60px_12px] border-[22px] border-[#ffffff1f]" />
          <div key={`${journey}-${step}`} className="mkt-swap relative flex w-full justify-center">
            <AppWindow url={SCREEN_URL[steps[step].visual]}>
              <Visual k={steps[step].visual} />
            </AppWindow>
          </div>
        </div>
      </div>
    </div>
  );
}
