import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRightIcon,
  CheckCircleIcon,
  GlobeAltIcon,
  HeartIcon,
  ChatBubbleLeftIcon,
  BanknotesIcon,
  TikTok,
  YouTube,
} from '@/app/_components/shared/flaticon-icons';

const PROOF = ['Browse free, no account needed', 'Prices shown before you book', 'Pay by card or mobile money'];

// ── Stage pieces (illustrative product mockups, not real listings) ──────────

function PhoneAd() {
  return (
    <div className="relative w-[190px] shrink-0 rounded-[26px] border-[6px] border-[#1C1C20] bg-[#000] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] sm:w-[220px]">
      <div className="relative aspect-[9/17] overflow-hidden rounded-[20px]">
        <video
          src="/campaigns/videos/ad-8.mp4"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-x-0 top-0 flex items-center justify-between px-3 pt-3 text-[10px] font-semibold text-[#fff]">
          <span className="flex items-center gap-1"><TikTok className="h-3.5 w-3.5" /> For You</span>
          <span className="rounded-sm bg-[#E8472B] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide">Sponsored</span>
        </div>
        <div className="absolute bottom-3 right-2 flex flex-col items-center gap-3 text-[#fff]">
          <span className="flex flex-col items-center text-[9px] font-semibold"><HeartIcon className="h-5 w-5" weight="fill" />24.1K</span>
          <span className="flex flex-col items-center text-[9px] font-semibold"><ChatBubbleLeftIcon className="h-5 w-5" weight="fill" />812</span>
        </div>
        <div className="absolute bottom-3 left-3 right-12 text-[#fff]">
          <p className="text-[11px] font-bold">@creator</p>
          <p className="mt-0.5 text-[10px] leading-snug text-[#ffffffcc]">Paid partnership, booked on Yepper</p>
        </div>
      </div>
    </div>
  );
}

function WebsiteMock() {
  return (
    <div className="w-[260px] overflow-hidden rounded-lg bg-[#fff] shadow-[0_30px_80px_-24px_rgba(0,0,0,0.75)] sm:w-[300px]">
      <div className="flex h-7 items-center gap-1.5 border-b border-[#EEE] bg-[#F6F5F2] px-2.5">
        <i className="h-2 w-2 rounded-full bg-[#FF5F57]" />
        <i className="h-2 w-2 rounded-full bg-[#FEBC2E]" />
        <i className="h-2 w-2 rounded-full bg-[#28C840]" />
        <span className="ml-1.5 flex items-center gap-1 rounded-sm bg-[#fff] px-2 py-0.5 text-[9px] text-[#888]">
          <GlobeAltIcon className="h-2.5 w-2.5" /> yournews.rw
        </span>
      </div>
      <div className="space-y-1.5 p-3">
        <div className="h-2.5 w-3/4 rounded-sm bg-[#1A1A1A]" />
        <div className="h-1.5 w-full rounded-sm bg-[#E6E4DF]" />
        <div className="h-1.5 w-11/12 rounded-sm bg-[#E6E4DF]" />
        <div className="relative mt-2 overflow-hidden rounded-md">
          <Image src="/category-photos/fashion.png" alt="" width={600} height={400} className="aspect-[16/7] w-full object-cover" />
          <div className="absolute inset-y-0 left-0 flex w-1/2 flex-col justify-center bg-[#E8472B] px-2.5 text-[#fff]">
            <p className="font-(--font-display) text-[13px] font-bold leading-tight">New season, new shirts.</p>
            <span className="mt-1.5 w-fit rounded-full bg-[#fff] px-2 py-0.5 text-[8px] font-bold text-[#0B0B0C]">Shop now</span>
          </div>
          <span className="absolute right-1.5 top-1.5 rounded-sm bg-[#fff] px-1 text-[8px] font-bold text-[#0B0B0C]">Ad</span>
        </div>
        <div className="h-1.5 w-full rounded-sm bg-[#E6E4DF]" />
        <div className="h-1.5 w-2/3 rounded-sm bg-[#E6E4DF]" />
      </div>
    </div>
  );
}

function YoutubeCard() {
  return (
    <div className="w-[230px] overflow-hidden rounded-lg bg-[#16161A] shadow-[0_30px_80px_-24px_rgba(0,0,0,0.8)] ring-1 ring-[#ffffff14]">
      <div className="relative">
        <Image src="/category-photos/food-beverage.jpg" alt="" width={460} height={258} className="aspect-video w-full object-cover" />
        <span className="absolute bottom-1.5 left-1.5 rounded-sm bg-[#FFCC00] px-1.5 py-0.5 text-[9px] font-bold text-[#0B0B0C]">Ad · 0:06</span>
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-9 w-12 items-center justify-center rounded-lg bg-[#FF0000] text-[#fff]">
            <YouTube className="h-5 w-5" />
          </span>
        </span>
      </div>
      <div className="flex items-center gap-2 p-2.5">
        <span className="h-7 w-7 shrink-0 rounded-full bg-[#E8472B]" />
        <div className="min-w-0">
          <p className="truncate text-[11px] font-bold text-[#fff]">Kitchen stories, episode 12</p>
          <p className="text-[10px] text-[#ffffff80]">Sponsored segment</p>
        </div>
      </div>
    </div>
  );
}

function Toast({ className, icon, title, body }: { className?: string; icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className={`flex items-center gap-3 rounded-lg bg-[#fff] py-2.5 pl-2.5 pr-4 text-[#0B0B0C] shadow-[0_20px_50px_-15px_rgba(0,0,0,0.6)] ${className ?? ''}`}>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#E8F7EE] text-[#16A34A]">{icon}</span>
      <span>
        <span className="block text-[12px] font-bold leading-tight">{title}</span>
        <span className="block text-[11px] text-[#6B6B70]">{body}</span>
      </span>
    </div>
  );
}

function HeroStage() {
  return (
    <div className="relative mx-auto h-[430px] w-full max-w-[560px] sm:h-[520px]">
      {/* Solid colour blocks behind the mockups (flat, no glow). */}
      <div aria-hidden="true" className="absolute right-[6%] top-[4%] h-[70%] w-[62%] rounded-xl bg-[#E8472B]" />
      <div aria-hidden="true" className="absolute bottom-[2%] left-[4%] hidden h-[38%] w-[46%] rounded-xl bg-[#1090C8] sm:block" />

      <div className="mkt-float-slow absolute left-0 top-[6%] z-10 sm:left-[2%]">
        <WebsiteMock />
      </div>
      <div className="mkt-float absolute right-[2%] top-[14%] z-20 sm:right-[8%]">
        <PhoneAd />
      </div>
      <div className="mkt-float-slow absolute bottom-[4%] left-[6%] z-30 hidden sm:block">
        <YoutubeCard />
      </div>

      <Toast
        className="mkt-pop absolute bottom-[20%] right-0 z-40 [animation-delay:900ms]"
        icon={<BanknotesIcon className="h-5 w-5" />}
        title="Campaign booked"
        body="Paid, and the creator has been notified"
      />
      <Toast
        className="mkt-pop absolute left-[30%] top-0 z-40 hidden [animation-delay:1400ms] sm:flex"
        icon={<CheckCircleIcon className="h-5 w-5" weight="fill" />}
        title="Price shown up front"
        body="No quote, no waiting"
      />
    </div>
  );
}

export default function Hero() {
  return (
    <section className="mkt-dots-dark relative overflow-hidden text-[#fff]">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 pb-16 pt-12 sm:px-8 sm:pb-24 sm:pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-8 lg:px-10 lg:pb-28 lg:pt-20">
        <div className="max-w-2xl">
          <Link
            href="/publishers#dapy"
            className="mkt-pop group inline-flex items-center gap-2 rounded-full border border-[#ffffff26] py-1 pl-1 pr-3.5 text-[13px] font-medium text-[#ffffffcc] transition hover:border-[#ffffff66]"
          >
            <span className="rounded-full bg-[#E8472B] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#fff]">New</span>
            dapY: get paid for deals you close yourself
            <ArrowRightIcon className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
          </Link>

          <h1 className="mkt-pop mt-7 font-(--font-display) text-[clamp(2.7rem,7vw,5.6rem)] font-bold leading-[0.98] tracking-[-0.045em] [animation-delay:80ms]">
            Advertise where people already{' '}
            <span className="mkt-mark">pay attention.</span>
          </h1>

          <p className="mkt-pop mt-7 max-w-xl text-[17px] leading-8 text-[#ffffffb3] [animation-delay:160ms] sm:text-lg">
            Yepper is the marketplace for direct ad deals with websites, YouTube channels and TikTok creators. See real prices, book in minutes and pay online, without an agency in the middle.
          </p>

          <div className="mkt-pop mt-9 flex flex-col gap-3 [animation-delay:240ms] sm:flex-row">
            <Link href="/login" className="mkt-btn mkt-btn-coral">
              Start advertising <ArrowRightIcon className="h-4 w-4" />
            </Link>
            <Link href="/publishers" className="mkt-btn mkt-btn-line-dark">
              Earn from your audience
            </Link>
          </div>

          <ul className="mkt-pop mt-9 flex flex-col gap-2.5 [animation-delay:320ms] sm:flex-row sm:flex-wrap sm:gap-x-6">
            {PROOF.map((item) => (
              <li key={item} className="flex items-center gap-2 text-[14px] text-[#ffffffb3]">
                <CheckCircleIcon className="h-[18px] w-[18px] text-[#E8472B]" weight="fill" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <HeroStage />
      </div>
    </section>
  );
}
