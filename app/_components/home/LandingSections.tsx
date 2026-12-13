import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  CheckIcon,
  CreditCardIcon,
  FireIcon,
  GlobeAltIcon,
  Instagram,
  LinkIcon,
  ShieldCheckIcon,
  Smartphone,
  Tag,
  TikTok,
  UserGroupIcon,
  YouTube,
} from '@/app/_components/shared/flaticon-icons';
import Reveal from '@/app/_components/shared/Reveal';
import { Eyebrow, SectionTitle } from './MarketingType';

export { Eyebrow, SectionTitle };

// ── 1. Category marquee ─────────────────────────────────────────────────────

const CATEGORIES = [
  { label: 'Fashion', src: '/category-photos/fashion.png' },
  { label: 'Technology', src: '/category-photos/technology.jpg' },
  { label: 'Food & drink', src: '/category-photos/food-beverage.jpg' },
  { label: 'Travel', src: '/category-photos/travel-tourism.jpg' },
  { label: 'Real estate', src: '/category-photos/real-estate.jpg' },
  { label: 'Health', src: '/category-photos/health-wellness.jpg' },
  { label: 'Education', src: '/category-photos/education.jpg' },
  { label: 'Entertainment', src: '/category-photos/entertainment.jpg' },
  { label: 'Automotive', src: '/category-photos/automotive.jpg' },
  { label: 'Arts & culture', src: '/category-photos/arts-culture.jpg' },
  { label: 'Retail', src: '/category-photos/general-retail.jpg' },
  { label: 'Events', src: '/category-photos/gifts-events.jpg' },
];

export function CategoryMarquee() {
  const loop = [...CATEGORIES, ...CATEGORIES];
  return (
    <section aria-label="Categories on Yepper" className="border-b border-[#E4E2DC] bg-[#FAFAF8] py-10 sm:py-12">
      <p className="px-5 text-center text-[14px] font-medium text-[#6B6B70]">
        Audiences in every niche your customers care about
      </p>
      <div className="mkt-marquee relative mt-7 overflow-hidden">
        <div className="mkt-marquee-track gap-3 pr-3">
          {loop.map((cat, i) => (
            <div key={`${cat.label}-${i}`} aria-hidden={i >= CATEGORIES.length} className="flex shrink-0 items-center gap-3 rounded-full border border-[#E4E2DC] bg-[#fff] py-1.5 pl-1.5 pr-5">
              <Image src={cat.src} alt="" width={80} height={80} className="h-10 w-10 rounded-full object-cover" />
              <span className="text-[15px] font-semibold text-[#0B0B0C]">{cat.label}</span>
            </div>
          ))}
        </div>
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-[#FAFAF8] [mask-image:linear-gradient(to_right,black,transparent)]" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-[#FAFAF8] [mask-image:linear-gradient(to_left,black,transparent)]" />
      </div>
    </section>
  );
}

// ── 2. Two audiences ────────────────────────────────────────────────────────

const SIDES = [
  {
    key: 'brands',
    eyebrow: 'For brands',
    title: 'Reach customers through voices they already trust.',
    points: [
      'Websites, YouTube channels, TikTok creators and Instagram profiles in one place',
      'See formats, audience and package prices before you sign up',
      'Book and pay online, then follow the campaign from your dashboard',
      'Hot Deals: ready-made bundles across several channels',
    ],
    cta: 'Start advertising',
    href: '/advertisers',
    bg: 'bg-[#0B0B0C]',
    text: 'text-[#fff]',
    muted: 'text-[#ffffffb3]',
    check: 'bg-[#E8472B] text-[#fff]',
    btn: 'mkt-btn-coral',
  },
  {
    key: 'creators',
    eyebrow: 'For creators and website owners',
    title: 'Turn the audience you built into income.',
    points: [
      'Set your own prices; brands see them up front',
      'Keep 100% of the price you set on the marketplace',
      'Get booked by brands you could never reach alone',
      'Closed a deal yourself? Share a dapY link and get paid through Yepper',
    ],
    cta: 'Start earning',
    href: '/publishers',
    bg: 'bg-[#E8472B]',
    text: 'text-[#fff]',
    muted: 'text-[#ffffffe0]',
    check: 'bg-[#fff] text-[#E8472B]',
    btn: 'mkt-btn-ink',
  },
];

export function AudienceSplit() {
  return (
    <section className="bg-[#FAFAF8] py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <Reveal>
          <div className="max-w-3xl">
            <Eyebrow>One marketplace, two sides</Eyebrow>
            <SectionTitle>Built for the people buying ads and the people running them.</SectionTitle>
          </div>
          <div className="mt-12 grid gap-4 lg:grid-cols-2">
            {SIDES.map((side) => (
              <article key={side.key} className={`group relative flex flex-col overflow-hidden rounded-xl p-8 sm:p-10 ${side.bg} ${side.text}`}>
                <p className={`text-[13px] font-semibold uppercase tracking-[0.14em] ${side.muted}`}>{side.eyebrow}</p>
                <h3 className="mt-4 max-w-md font-(--font-display) text-[clamp(1.75rem,3vw,2.5rem)] font-bold leading-[1.05] tracking-[-0.03em]">
                  {side.title}
                </h3>
                <ul className="mt-8 space-y-4">
                  {side.points.map((point) => (
                    <li key={point} className="flex items-start gap-3 text-[16px] leading-6">
                      <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${side.check}`}>
                        <CheckIcon className="h-3 w-3" weight="bold" />
                      </span>
                      <span className={side.muted}>{point}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-10 pt-2">
                  <Link href={side.href} className={`mkt-btn ${side.btn}`}>
                    {side.cta} <ArrowRightIcon className="h-4 w-4" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

// ── 3. Benefits bento ───────────────────────────────────────────────────────

function NoMiddlemenVisual() {
  return (
    <div className="mt-8 flex items-center gap-3">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#0B0B0C] text-[13px] font-bold text-[#fff]">Brand</span>
      <span className="relative h-[2px] flex-1 bg-[#0B0B0C]">
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#E8472B] px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-[#fff]">
          Direct
        </span>
      </span>
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#1090C8] text-[13px] font-bold text-[#fff]">You</span>
    </div>
  );
}

const BENEFITS = [
  {
    icon: Tag,
    title: 'Prices up front',
    body: 'Every listing shows what you will pay. No quote requests, no back-and-forth, no surprises at checkout.',
  },
  {
    icon: CreditCardIcon,
    title: 'Card or mobile money',
    body: 'Secure online checkout, so a campaign can be paid for and booked in one sitting.',
  },
  {
    icon: FireIcon,
    title: 'Hot Deals',
    body: 'Curated bundles that mix website placements and creator channels into one offer, priced and ready to run.',
  },
  {
    icon: LinkIcon,
    title: 'A page that sells for you',
    body: 'Creators get a public page and a branded QR code to share their packages anywhere.',
  },
  {
    icon: Smartphone,
    title: 'Built for your phone',
    body: 'Browse, book and manage campaigns on mobile, or install Yepper like an app.',
  },
];

export function BenefitsBento() {
  return (
    <section className="border-t border-[#E4E2DC] bg-[#F3EFE7] py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <Reveal>
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-3xl">
              <Eyebrow>Why Yepper</Eyebrow>
              <SectionTitle>Advertising without the guesswork.</SectionTitle>
            </div>
            <p className="max-w-md text-[17px] leading-7 text-[#5A5A60]">
              Everything a small team needs to run real campaigns with real people, and everything a creator needs to get paid for them.
            </p>
          </div>

          <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {/* Feature tile */}
            <article className="flex flex-col justify-between rounded-xl bg-[#fff] p-8 md:col-span-2 lg:row-span-2">
              <div>
                <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-[#FDECE8] text-[#E8472B]">
                  <UserGroupIcon className="h-6 w-6" />
                </span>
                <h3 className="mt-6 font-(--font-display) text-[clamp(1.6rem,2.6vw,2.25rem)] font-bold leading-[1.05] tracking-[-0.03em] text-[#0B0B0C]">
                  No agency. No middlemen.
                </h3>
                <p className="mt-4 max-w-md text-[16px] leading-7 text-[#5A5A60]">
                  You deal directly with the person who owns the audience. Less overhead means more of the budget goes into the ad, and more of the money goes to the creator.
                </p>
              </div>
              <NoMiddlemenVisual />
            </article>

            {/* Channels tile */}
            <article className="rounded-xl bg-[#0B0B0C] p-8 text-[#fff] md:col-span-2">
              <h3 className="font-(--font-display) text-2xl font-bold tracking-[-0.02em]">Three channels, one checkout</h3>
              <p className="mt-2 max-w-md text-[15px] leading-6 text-[#ffffffb3]">
                Mix a website banner, a YouTube sponsorship and a TikTok video in the same campaign.
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                {[
                  { label: 'Websites', icon: GlobeAltIcon, cls: 'bg-[#1090C8]' },
                  { label: 'YouTube', icon: YouTube, cls: 'bg-[#FF0000]' },
                  { label: 'TikTok', icon: TikTok, cls: 'bg-[#fff] text-[#0B0B0C]' },
                ].map(({ label, icon: Icon, cls }) => (
                  <span key={label} className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-bold text-[#fff] ${cls}`}>
                    <Icon className="h-4 w-4" /> {label}
                  </span>
                ))}
              </div>
            </article>

            {BENEFITS.slice(0, 2).map((b) => (
              <BenefitTile key={b.title} {...b} />
            ))}
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {BENEFITS.slice(2).map((b) => (
              <BenefitTile key={b.title} {...b} />
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function BenefitTile({ icon: Icon, title, body }: { icon: React.ComponentType<{ className?: string }>; title: string; body: string }) {
  return (
    <article className="rounded-xl bg-[#fff] p-7 transition-transform duration-300 hover:-translate-y-1">
      <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#F3EFE7] text-[#0B0B0C]">
        <Icon className="h-5 w-5" />
      </span>
      <h3 className="mt-5 text-[18px] font-bold text-[#0B0B0C]">{title}</h3>
      <p className="mt-2 text-[15px] leading-6 text-[#5A5A60]">{body}</p>
    </article>
  );
}

// ── 4. Formats showcase ─────────────────────────────────────────────────────

const FORMAT_GROUPS = [
  {
    channel: 'Websites',
    icon: GlobeAltIcon,
    accent: '#1090C8',
    note: 'Banners and video slots on independent sites, placed exactly where you choose.',
    formats: ['Header banner', 'Above the fold', 'Beneath the title', 'In-article', 'Sidebar', 'Sticky sidebar', 'Floating', 'Pop-up', 'Footer', 'Video pre-roll', 'Mid-roll'],
  },
  {
    channel: 'YouTube',
    icon: YouTube,
    accent: '#FF0000',
    note: 'Sponsor a channel for 1, 3 or 6 months. Longer commitments cost less per month.',
    formats: ['1-month sponsorship', '3-month sponsorship', '6-month sponsorship'],
  },
  {
    channel: 'TikTok',
    icon: TikTok,
    accent: '#0B0B0C',
    note: 'Creator-made content that feels native to the feed, not a banner.',
    formats: ['Brand visit video', 'Video at the creator’s location', 'Creator photo post', 'Your image, posted by the creator', 'Story'],
  },
  {
    channel: 'Instagram',
    icon: Instagram,
    accent: '#DD2A7B',
    note: 'Browse tier-priced creator packages and request a quote from the creator’s profile.',
    formats: ['Creator-Location Video', 'Creator-Captured Photo', 'Advertiser-Provided Image Post', 'Story'],
  },
];

export function FormatsShowcase() {
  return (
    <section className="bg-[#0B0B0C] py-20 text-[#fff] sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <Reveal>
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <Eyebrow tone="dark">Ad formats</Eyebrow>
              <SectionTitle tone="dark">From a banner to a full creator video.</SectionTitle>
              <p className="mt-6 max-w-md text-[17px] leading-7 text-[#ffffffb3]">
                Pick the format that fits your goal and budget. Every listing explains its formats in plain words, with a preview of where your ad appears.
              </p>
              <div className="mt-8 grid grid-cols-2 gap-3 sm:max-w-md">
                <figure className="relative overflow-hidden rounded-lg">
                  <Image src="/category-photos/travel-tourism.jpg" alt="Example image ad" width={540} height={675} className="aspect-[4/5] w-full object-cover" />
                  <figcaption className="absolute inset-x-0 bottom-0 bg-[#1090C8] p-3 text-[#fff]">
                    <p className="font-(--font-display) text-[17px] font-bold leading-tight">Weekend escapes from RWF 85,000</p>
                    <span className="mt-2 inline-block rounded-full bg-[#fff] px-2.5 py-1 text-[11px] font-bold text-[#0B0B0C]">Book now</span>
                  </figcaption>
                  <span className="absolute left-2 top-2 rounded-sm bg-[#fff] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#0B0B0C]">Image</span>
                </figure>
                <figure className="relative overflow-hidden rounded-lg bg-[#000]">
                  <video
                    src="/campaigns/videos/ad-7.mp4"
                    autoPlay
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    aria-label="Example video ad"
                    className="aspect-[4/5] w-full object-cover"
                  />
                  <span className="absolute left-2 top-2 rounded-sm bg-[#E8472B] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#fff]">Video</span>
                </figure>
              </div>
            </div>

            <div className="space-y-4">
              {FORMAT_GROUPS.map(({ channel, icon: Icon, accent, note, formats }) => (
                <article key={channel} className="rounded-xl border border-[#ffffff1a] bg-[#141417] p-7 sm:p-8">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-lg text-[#fff]" style={{ background: accent === '#0B0B0C' ? '#26262A' : accent }}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <h3 className="font-(--font-display) text-2xl font-bold tracking-[-0.02em]">{channel}</h3>
                    <span className="ml-auto text-[13px] font-semibold text-[#ffffff66]">{formats.length} formats</span>
                  </div>
                  <p className="mt-4 text-[15px] leading-6 text-[#ffffffb3]">{note}</p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    {formats.map((f) => (
                      <span key={f} className="rounded-full border border-[#ffffff1f] px-3.5 py-1.5 text-[13px] font-medium text-[#ffffffd9]">
                        {f}
                      </span>
                    ))}
                  </div>
                </article>
              ))}
              <Link href="/#explore" className="inline-flex items-center gap-2 pt-2 text-[15px] font-semibold text-[#fff] hover:underline">
                Browse listings and their formats <ArrowUpRightIcon className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

// ── 5. FAQ teaser ───────────────────────────────────────────────────────────

const FAQ_TEASER = [
  {
    q: 'Do I need an account to look around?',
    a: 'No. Every public listing, price and format can be browsed without signing in. You only create an account when you are ready to book or to list your own media.',
  },
  {
    q: 'What does Yepper charge?',
    a: 'Fees and applicable rates are shown before checkout. YouTube and TikTok creator packages include a 5% Yepper fee for brands. Instagram packages use tier-based rates and may require a quote request instead of direct checkout. For dapY deals, Yepper keeps 3%.',
  },
  {
    q: 'How do I pay?',
    a: 'Eligible bookings can be paid online by card or mobile money at checkout. Instagram profiles that are not enabled for direct payment use quote requests instead.',
  },
  {
    q: 'Which channels can I advertise on?',
    a: 'Independent websites, YouTube channels, TikTok creators and Instagram profiles. Book eligible placements or request a quote where direct payment is not available.',
  },
];

export function FaqTeaser() {
  return (
    <section className="border-t border-[#E4E2DC] bg-[#FAFAF8] py-20 sm:py-28">
      <div className="mx-auto grid max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:px-10">
        <Reveal>
          <Eyebrow>Questions</Eyebrow>
          <SectionTitle>Good to know before you start.</SectionTitle>
          <p className="mt-5 max-w-sm text-[16px] leading-7 text-[#5A5A60]">
            Can’t find your answer? Our team replies within one business day.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/faq" className="mkt-btn mkt-btn-ink">All questions</Link>
            <a href="mailto:support@yepper.cc" className="mkt-btn mkt-btn-line">Contact us</a>
          </div>
        </Reveal>
        <Reveal>
          <div className="divide-y divide-[#E4E2DC] border-y border-[#E4E2DC]">
            {FAQ_TEASER.map((item, i) => (
              <details key={item.q} className="group py-6" open={i === 0}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-left text-[18px] font-bold text-[#0B0B0C] marker:hidden [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#D9D5CC] text-xl font-light transition duration-200 group-open:rotate-45 group-open:border-[#E8472B] group-open:bg-[#E8472B] group-open:text-[#fff]">
                    +
                  </span>
                </summary>
                <p className="max-w-2xl pr-12 pt-3 text-[16px] leading-7 text-[#5A5A60]">{item.a}</p>
              </details>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

// ── 6. Final CTA ────────────────────────────────────────────────────────────

export function FinalCta({
  title = 'Your next customer is already watching someone.',
  body = 'Find the website or creator they trust, and put your brand right there. Or list your own audience and let brands come to you.',
}: {
  title?: string;
  body?: string;
}) {
  return (
    <section className="bg-[#FAFAF8] px-4 pb-4 sm:px-6 sm:pb-6">
      <Reveal>
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-xl bg-[#E8472B] px-6 py-16 text-center text-[#fff] sm:px-12 sm:py-24">
          <div aria-hidden="true" className="absolute -left-16 -top-16 h-56 w-56 rounded-full border-[28px] border-[#ffffff1f]" />
          <div aria-hidden="true" className="absolute -bottom-24 -right-10 h-72 w-72 rounded-full bg-[#D13A1F]" />
          <div className="relative mx-auto max-w-3xl">
            <h2 className="font-(--font-display) text-[clamp(2.2rem,5.5vw,4.5rem)] font-bold leading-[1] tracking-[-0.04em]">{title}</h2>
            <p className="mx-auto mt-6 max-w-xl text-[17px] leading-7 text-[#ffffffe6]">{body}</p>
            <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/login" className="mkt-btn mkt-btn-ink">
                Get started free <ArrowRightIcon className="h-4 w-4" />
              </Link>
              <Link href="/#explore" className="mkt-btn mkt-btn-paper">
                Explore listings
              </Link>
            </div>
            <p className="mt-6 inline-flex items-center gap-2 text-[13px] font-medium text-[#ffffffcc]">
              <ShieldCheckIcon className="h-4 w-4" /> Free to join. You only pay when you book.
            </p>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
