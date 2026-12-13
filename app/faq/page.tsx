import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRightIcon, EnvelopeIcon } from '@/app/_components/shared/flaticon-icons';
import MarketingPageLayout from '@/app/_components/home/MarketingPageLayout';
import MarketingPageHero from '@/app/_components/home/MarketingPageHero';
import Reveal from '@/app/_components/shared/Reveal';

export const metadata: Metadata = {
  title: 'FAQ & Support — Yepper',
  description: 'Answers about using Yepper as a brand, website owner or creator.',
};

const GROUPS = [
  {
    id: 'general',
    title: 'Getting started',
    questions: [
      {
        q: 'What is Yepper?',
        a: 'Yepper is a direct marketplace where brands discover independent websites, YouTube channels, TikTok creators and Instagram profiles. Brands can book eligible packages or request a quote where direct payment is not available.',
      },
      {
        q: 'Which channels can I advertise on?',
        a: 'Independent websites, YouTube channels, TikTok creators and Instagram profiles. Listings show their available formats, audience and package prices; some creators accept quote requests instead of direct bookings.',
      },
      {
        q: 'Can I browse before creating an account?',
        a: 'Yes. You can explore every public listing without signing in. You only create an account when you decide to book a placement or list your own media.',
      },
      {
        q: 'Does it cost anything to join?',
        a: 'No. Creating an account is free for brands, creators and website owners. Yepper only earns a fee when a campaign is booked.',
      },
    ],
  },
  {
    id: 'brands',
    title: 'For brands',
    questions: [
      {
        q: 'How do I book a campaign?',
        a: 'Open a listing and choose an eligible package or ad slot to pay at checkout. For Instagram profiles that use quote requests, send a request from the profile page instead.',
      },
      {
        q: 'What are Hot Deals?',
        a: 'Hot Deals are ready-made bundles that combine website placements and creator channels into one offer, priced and ready to run.',
      },
      {
        q: 'Do YouTube plans get cheaper for longer bookings?',
        a: 'Yes. YouTube sponsorships come in 1, 3 and 6-month plans, and the longer plans have a lower price per month.',
      },
    ],
  },
  {
    id: 'creators',
    title: 'For creators and website owners',
    questions: [
      {
        q: 'How do creators connect their channels?',
        a: 'Creators connect their YouTube, TikTok or Instagram account where that connection is available. Once connected and listed, their profile and packages become visible to brands.',
      },
      {
        q: 'Who sets the price?',
        a: 'You set YouTube and TikTok prices in your dashboard. Instagram packages use Yepper’s tier-based rates.',
      },
      {
        q: 'How do I add my website?',
        a: 'Create a website listing, select its business categories and choose the slots where you offer ad placements. Yepper’s tag confirms you own the domain and tracks impressions.',
      },
      {
        q: 'What is a dapY?',
        a: 'A dapY is a deal you agreed with a client yourself. You pick the packages and price, Yepper creates a payment link for your client, and Yepper keeps 3% of the total.',
      },
    ],
  },
  {
    id: 'payments',
    title: 'Fees and payments',
    questions: [
      {
        q: 'What does Yepper charge?',
        a: 'Fees and applicable rates are shown before checkout. YouTube and TikTok creator packages include a 5% Yepper fee for brands. Instagram packages use tier-based rates and may require a quote request instead of direct checkout. For dapY deals, Yepper keeps 3%.',
      },
      {
        q: 'How can I pay?',
        a: 'Eligible bookings can be paid online by card or mobile money at checkout. Instagram profiles that are not enabled for direct payment use quote requests instead.',
      },
      {
        q: 'How can I contact support?',
        a: 'Email our team at support@yepper.cc. We reply within one business day.',
      },
    ],
  },
];

export default function FaqPage() {
  return (
    <MarketingPageLayout>
      <MarketingPageHero
        eyebrow="FAQ and support"
        title={<>Answers, <span className="text-[#E8472B]">before you ask.</span></>}
        body="How listings, accounts, fees and campaigns work on Yepper. If you need help with a specific account or campaign, our team is one email away."
        primaryLabel="Browse questions"
        primaryHref="/faq#questions"
        secondaryLabel="Email support"
        secondaryHref="mailto:support@yepper.cc"
      />

      <section id="questions" className="scroll-mt-20 bg-[#FAFAF8] py-20 sm:py-28">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-[260px_1fr] lg:gap-16 lg:px-10">
          <aside className="lg:sticky lg:top-28 lg:self-start">
            <nav aria-label="FAQ topics" className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1">
              {GROUPS.map((g) => (
                <a
                  key={g.id}
                  href={`#${g.id}`}
                  className="shrink-0 rounded-full border border-[#E4E2DC] bg-[#fff] px-4 py-2 text-[14px] font-semibold text-[#3A3A3F] transition hover:border-[#0B0B0C] lg:rounded-lg lg:border-transparent lg:bg-transparent lg:px-3 lg:hover:bg-[#fff]"
                >
                  {g.title}
                </a>
              ))}
            </nav>
            <div className="mt-8 hidden rounded-xl bg-[#0B0B0C] p-6 text-[#fff] lg:block">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#E8472B]"><EnvelopeIcon className="h-5 w-5" /></span>
              <p className="mt-4 text-[16px] font-bold">Still stuck?</p>
              <p className="mt-1 text-[14px] leading-6 text-[#ffffffb3]">We reply within one business day.</p>
              <a href="mailto:support@yepper.cc" className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-bold hover:underline">
                support@yepper.cc <ArrowRightIcon className="h-4 w-4" />
              </a>
            </div>
          </aside>

          <div className="space-y-14">
            {GROUPS.map((group) => (
              <Reveal key={group.id}>
                <div id={group.id} className="scroll-mt-24">
                  <h2 className="font-(--font-display) text-3xl font-bold tracking-[-0.025em]">{group.title}</h2>
                  <div className="mt-6 divide-y divide-[#E4E2DC] border-y border-[#E4E2DC]">
                    {group.questions.map((item) => (
                      <details key={item.q} className="group py-6">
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
                </div>
              </Reveal>
            ))}

            <div className="flex flex-col gap-3 rounded-xl border border-[#E4E2DC] bg-[#fff] p-6 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[15px] text-[#5A5A60]">For legal and data-use details, see our policies.</p>
              <div className="flex gap-6 text-[15px] font-bold">
                <Link href="/privacy" className="hover:text-[#E8472B]">Privacy Policy</Link>
                <Link href="/terms" className="hover:text-[#E8472B]">Terms of Service</Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </MarketingPageLayout>
  );
}
