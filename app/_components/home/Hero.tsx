import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowClockwiseIcon,
  ArrowLeftIcon,
  BatteryFullIcon,
  BookmarkSimpleIcon,
  CaretRightIcon,
  CellSignalFullIcon,
  ChatCircleDotsIcon,
  ChatTeardropDotsIcon,
  CheckIcon,
  CornersOutIcon,
  GearSixIcon,
  HeartIcon,
  HouseIcon,
  LockSimpleIcon,
  MagnifyingGlassIcon,
  MusicNotesIcon,
  PlayIcon,
  PlusIcon,
  ShareFatIcon,
  SpeakerHighIcon,
  UserIcon,
  UsersIcon,
  WifiHighIcon,
} from '@phosphor-icons/react/ssr';
import { ArrowRightIcon } from '@/app/_components/shared/flaticon-icons';

const PROOF = ['Browse free', 'Prices up front', 'Card or mobile money'];

// ── Stage pieces: illustrative mockups of where a Yepper ad runs ────────────

function StatusBar() {
  return (
    <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-6 pt-[11px] text-[11px] font-semibold text-[#fff]">
      <span className="tabular-nums">9:41</span>
      <span className="flex items-center gap-1">
        <CellSignalFullIcon size={12} weight="fill" />
        <WifiHighIcon size={12} weight="bold" />
        <BatteryFullIcon size={16} weight="fill" />
      </span>
    </div>
  );
}

function PhoneAd() {
  return (
    <div className="relative w-[214px] shrink-0 sm:w-[228px]">
      {/* Side buttons */}
      <span aria-hidden="true" className="absolute -left-[3px] top-[88px] h-7 w-[3px] rounded-l-sm bg-[#2A2A2E]" />
      <span aria-hidden="true" className="absolute -left-[3px] top-[126px] h-11 w-[3px] rounded-l-sm bg-[#2A2A2E]" />
      <span aria-hidden="true" className="absolute -right-[3px] top-[110px] h-16 w-[3px] rounded-r-sm bg-[#2A2A2E]" />

      <div className="rounded-[44px] bg-[#1A1A1D] p-[8px] shadow-[0_40px_90px_-30px_rgba(0,0,0,0.9),inset_0_0_0_1.5px_#3A3A40]">
        <div className="relative aspect-[9/19.5] overflow-hidden rounded-[36px] bg-[#000]">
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
          {/* Readability scrims are solid, low-opacity bars (no gradients). */}
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-24 bg-[#00000040]" />
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[46%] bg-[#00000059]" />

          <span aria-hidden="true" className="absolute left-1/2 top-[9px] z-30 h-[22px] w-[76px] -translate-x-1/2 rounded-full bg-[#000]" />
          <StatusBar />

          {/* Top tabs */}
          <div className="absolute inset-x-0 top-[40px] z-20 flex items-center justify-center gap-4 text-[12px] font-semibold text-[#ffffffb3]">
            <span>Following</span>
            <span className="relative text-[#fff]">
              For You
              <span className="absolute -bottom-1.5 left-1/2 h-[2px] w-5 -translate-x-1/2 rounded-full bg-[#fff]" />
            </span>
            <MagnifyingGlassIcon size={15} weight="bold" className="absolute right-4 text-[#fff]" />
          </div>

          {/* Right rail */}
          <div className="absolute bottom-[74px] right-2 z-20 flex flex-col items-center gap-3.5 text-[#fff]">
            <span className="relative mb-1">
              <Image src="/category-photos/fashion.png" alt="" width={72} height={72} className="h-9 w-9 rounded-full border-[1.5px] border-[#fff] object-cover" />
              <span className="absolute -bottom-2 left-1/2 flex h-4 w-4 -translate-x-1/2 items-center justify-center rounded-full bg-[#FE2C55]">
                <PlusIcon size={10} weight="bold" />
              </span>
            </span>
            <span className="flex flex-col items-center text-[9px] font-bold"><HeartIcon size={24} weight="fill" className="text-[#FE2C55]" />24.1K</span>
            <span className="flex flex-col items-center text-[9px] font-bold"><ChatCircleDotsIcon size={23} weight="fill" />812</span>
            <span className="flex flex-col items-center text-[9px] font-bold"><BookmarkSimpleIcon size={22} weight="fill" />3.4K</span>
            <span className="flex flex-col items-center text-[9px] font-bold"><ShareFatIcon size={22} weight="fill" />1.1K</span>
            <span className="mkt-spin mt-1 flex h-8 w-8 items-center justify-center rounded-full border-[5px] border-[#222] bg-[#111]">
              <Image src="/category-photos/fashion.png" alt="" width={40} height={40} className="h-4 w-4 rounded-full object-cover" />
            </span>
          </div>

          {/* Caption */}
          <div className="absolute bottom-[58px] left-3 right-14 z-20 text-[#fff]">
            <p className="text-[12px] font-bold">kigali.style</p>
            <p className="mt-1 text-[10.5px] leading-snug text-[#ffffffe6]">New drop is live. Come try it on with me this weekend <span className="font-bold">#ad</span></p>
            <p className="mt-1.5 flex items-center gap-1 text-[10px] text-[#ffffffcc]">
              <MusicNotesIcon size={11} weight="fill" /> original sound · kigali.style
            </p>
            <span className="mt-2 inline-flex items-center gap-1 rounded-[6px_6px_6px_2px] bg-[#ffffff2e] px-2 py-1 text-[9.5px] font-bold">
              Sponsored · Shop now <CaretRightIcon size={9} weight="bold" />
            </span>
          </div>

          {/* Progress + bottom nav */}
          <div className="absolute inset-x-0 bottom-[44px] z-20 h-[2px] bg-[#ffffff33]">
            <span className="block h-full w-[38%] bg-[#fff]" />
          </div>
          <nav aria-hidden="true" className="absolute inset-x-0 bottom-0 z-20 flex h-[44px] items-start justify-around bg-[#000] px-3 pt-2 text-[8px] font-semibold text-[#ffffffb3]">
            <span className="flex flex-col items-center text-[#fff]"><HouseIcon size={17} weight="fill" />Home</span>
            <span className="flex flex-col items-center"><UsersIcon size={17} />Friends</span>
            <span className="mt-0.5 flex h-[22px] w-[34px] items-center justify-center rounded-[7px] bg-[#fff] text-[#000] shadow-[-3px_0_0_#25F4EE,3px_0_0_#FE2C55]"><PlusIcon size={13} weight="bold" /></span>
            <span className="flex flex-col items-center"><ChatTeardropDotsIcon size={17} />Inbox</span>
            <span className="flex flex-col items-center"><UserIcon size={17} />Profile</span>
          </nav>
        </div>
      </div>
    </div>
  );
}

export function BrowserMock() {
  return (
    <div className="w-[300px] overflow-hidden rounded-[12px] bg-[#fff] shadow-[0_40px_90px_-30px_rgba(0,0,0,0.85),0_0_0_1px_rgba(0,0,0,0.25)] sm:w-[340px]">
      {/* Tab strip */}
      <div className="flex h-8 items-end gap-1 bg-[#DEE1E6] px-2">
        <span className="mb-2.5 mr-1 flex gap-1.5">
          <i className="h-[9px] w-[9px] rounded-full bg-[#FF5F57]" />
          <i className="h-[9px] w-[9px] rounded-full bg-[#FEBC2E]" />
          <i className="h-[9px] w-[9px] rounded-full bg-[#28C840]" />
        </span>
        <span className="flex h-[26px] w-[150px] items-center gap-1.5 rounded-t-[8px] bg-[#fff] px-2.5 text-[9.5px] font-medium text-[#3C4043]">
          <span className="flex h-3 w-3 items-center justify-center rounded-[3px] bg-[#0B0B0C] text-[7px] font-black text-[#fff]">Y</span>
          <span className="truncate">Yournews · Business</span>
        </span>
        <PlusIcon size={11} className="mb-2 text-[#5F6368]" />
      </div>
      {/* Address bar */}
      <div className="flex items-center gap-2 border-b border-[#E8EAED] px-2.5 py-1.5 text-[#5F6368]">
        <ArrowLeftIcon size={11} weight="bold" />
        <ArrowClockwiseIcon size={11} weight="bold" />
        <span className="flex flex-1 items-center gap-1.5 rounded-full bg-[#F1F3F4] px-2.5 py-[3px] text-[9.5px] text-[#202124]">
          <LockSimpleIcon size={9} weight="fill" className="text-[#5F6368]" />
          yournews.rw<span className="text-[#80868B]">/business/small-shops-go-online</span>
        </span>
      </div>
      {/* Site */}
      <div className="px-3.5 pb-3.5">
        <div className="flex items-center justify-between border-b border-[#EEE] py-2">
          <span className="font-(--font-display) text-[13px] font-black tracking-tight text-[#0B0B0C]">YOURNEWS<span className="text-[#E8472B]">.</span></span>
          <span className="flex gap-2.5 text-[8.5px] font-semibold text-[#5A5A60]"><span>News</span><span className="text-[#0B0B0C] underline decoration-[#E8472B] decoration-2 underline-offset-2">Business</span><span>Sport</span><span>Tech</span></span>
        </div>
        <p className="mt-2.5 text-[8px] font-bold uppercase tracking-wider text-[#E8472B]">Business</p>
        <p className="mt-1 font-(--font-display) text-[15px] font-bold leading-[1.15] tracking-tight text-[#0B0B0C]">How Kigali’s small shops are finding customers online</p>
        <p className="mt-1.5 text-[8.5px] text-[#8A8A90]">By Aline M. · 4 min read</p>
        <p className="mt-2 text-[9.5px] leading-[1.5] text-[#3A3A3F]">From tailors to coffee roasters, more owners now sell through the channels their customers already follow every day.</p>

        {/* The ad slot */}
        <div className="relative mt-2.5 overflow-hidden rounded-[6px] ring-1 ring-[#EEE]">
          <div className="flex">
            <div className="flex w-[52%] flex-col justify-center bg-[#E8472B] px-3 py-2.5 text-[#fff]">
              <p className="font-(--font-display) text-[13px] font-bold leading-[1.1]">New season, new shirts.</p>
              <span className="mt-2 w-fit rounded-[6px_6px_6px_2px] bg-[#fff] px-2 py-0.5 text-[8.5px] font-bold text-[#0B0B0C]">Shop now</span>
            </div>
            <Image src="/category-photos/fashion.png" alt="" width={300} height={200} className="h-[74px] w-[48%] object-cover" />
          </div>
          <span className="absolute right-1 top-1 rounded-[3px] bg-[#fff] px-1 text-[7px] font-bold text-[#5A5A60] ring-1 ring-[#E4E2DC]">Ad</span>
        </div>
        <p className="mt-2 text-[9.5px] leading-[1.5] text-[#3A3A3F]">“My regulars found me on TikTok first,” says one owner in Kimironko.</p>
      </div>
    </div>
  );
}

// A creator's own video with a squeeze-back sponsor segment: the video
// shrinks into the corner and the brand's frame fills the L-shape around it.
// This is placed by the creator inside their video, not a platform ad.
export function YoutubePlayer() {
  return (
    <div className="w-[268px] overflow-hidden rounded-[14px] bg-[#0F0F0F] shadow-[0_40px_90px_-30px_rgba(0,0,0,0.9),0_0_0_1px_#ffffff14]">
      <div className="relative aspect-video overflow-hidden bg-[#E2762F]">
        {/* Sponsor frame, nudged right so its copy clears the squeezed video. */}
        <Image
          src="/youtube-ad-preview/ad.png"
          alt=""
          width={480}
          height={270}
          className="absolute bottom-0 right-0 w-[86%]"
        />
        <span className="mkt-squeeze-label absolute bottom-[26px] left-2 z-10 rounded-[6px_6px_6px_2px] bg-[#0F0F0F] px-1.5 py-[3px] text-[8px] font-bold text-[#fff]">
          Sponsored · Fresh Juice
        </span>

        {/* The creator's video. */}
        <div className="mkt-squeeze absolute inset-0 z-20 overflow-hidden shadow-[0_6px_18px_rgba(0,0,0,0.45)]">
          <Image src="/category-photos/food-beverage.jpg" alt="" width={536} height={302} className="h-full w-full object-cover" />
          <span className="absolute left-2 top-2 flex items-center gap-1 rounded-[4px] bg-[#000000a6] px-1.5 py-0.5 text-[8.5px] font-semibold text-[#fff]">
            Kitchen Stories
          </span>
        </div>

        {/* Controls */}
        <div className="absolute inset-x-0 bottom-0 z-30 px-2 pb-1">
          <div className="relative h-[3px] w-full rounded-full bg-[#ffffff40]">
            <div className="h-full w-[42%] rounded-full bg-[#FF0033]" />
            {/* Sponsor chapter on the timeline */}
            <span className="absolute left-[38%] top-0 h-full w-[9%] bg-[#FFFFFF8c]" />
            <span className="absolute left-[42%] top-1/2 h-[9px] w-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FF0033]" />
          </div>
          <div className="mt-1 flex items-center gap-2 text-[#fff]">
            <PlayIcon size={11} weight="fill" />
            <SpeakerHighIcon size={11} weight="fill" />
            <span className="text-[8.5px] tabular-nums">4:12 / 9:48</span>
            <span className="ml-auto flex items-center gap-2"><GearSixIcon size={11} weight="fill" /><CornersOutIcon size={11} weight="bold" /></span>
          </div>
        </div>
      </div>
      <div className="flex items-start gap-2.5 p-3">
        <Image src="/category-photos/food-beverage.jpg" alt="" width={56} height={56} className="h-8 w-8 shrink-0 rounded-full object-cover" />
        <div className="min-w-0">
          <p className="line-clamp-1 text-[11.5px] font-semibold text-[#F1F1F1]">Isombe three ways | Kitchen Stories Ep. 12</p>
          <p className="mt-0.5 text-[9.5px] text-[#AAAAAA]">184K views · Includes paid promotion</p>
        </div>
      </div>
    </div>
  );
}

// iOS-style notification from the Yepper app.
export function Notification({ className, title, body, time }: { className?: string; title: string; body: string; time: string }) {
  return (
    <div className={`w-[248px] rounded-[18px] bg-[#F5F5F7] p-2.5 text-[#0B0B0C] shadow-[0_24px_50px_-18px_rgba(0,0,0,0.7)] ${className ?? ''}`}>
      <div className="flex items-start gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#0B0B0C]">
          <Image src="/logos/yepper-logo.png" alt="" width={20} height={24} className="h-5 w-auto" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center justify-between text-[11px]">
            <span className="font-semibold">{title}</span>
            <span className="text-[10px] text-[#8A8A8E]">{time}</span>
          </p>
          <p className="mt-0.5 text-[11px] leading-[1.35] text-[#3A3A3C]">{body}</p>
        </div>
      </div>
    </div>
  );
}

function HeroStage() {
  return (
    <div className="relative mx-auto h-[440px] w-full max-w-[560px] sm:h-[500px]">
      {/* Flat brand shapes behind the devices, in the bubble shape. */}
      <div aria-hidden="true" className="absolute right-[2%] top-[6%] h-[74%] w-[58%] rounded-[48px_48px_48px_10px] bg-[#E8472B]" />
      <div aria-hidden="true" className="absolute bottom-[1%] left-[2%] hidden h-[34%] w-[44%] rounded-[10px_40px_40px_40px] bg-[#1090C8] sm:block" />

      <div className="mkt-float-slow absolute left-0 top-[3%] z-10 origin-top-left scale-[0.82] sm:scale-100">
        <BrowserMock />
      </div>
      <div className="mkt-float absolute right-[3%] top-[6%] z-20 sm:right-[6%]">
        <PhoneAd />
      </div>
      <div className="mkt-float-slow absolute bottom-[3%] left-[4%] z-30 hidden sm:block">
        <YoutubePlayer />
      </div>

      <Notification
        className="mkt-pop absolute bottom-[14%] right-0 z-40 [animation-delay:900ms] sm:bottom-[16%] sm:right-[-4%]"
        title="Campaign booked"
        body="kigali.style accepted your brand visit video. Payment received."
        time="now"
      />
    </div>
  );
}

export default function Hero() {
  return (
    <div className="bg-[#FAFAF8]">
      <section className="mkt-dots-dark relative flex overflow-hidden rounded-b-[40px] text-[#fff] sm:rounded-b-[72px] lg:min-h-[calc(92svh-64px)] lg:items-center">
        <div className="mx-auto grid w-full max-w-7xl items-center gap-12 px-5 pb-12 pt-8 sm:px-8 sm:pb-16 sm:pt-10 lg:grid-cols-[1fr_1fr] lg:gap-6 lg:px-10 lg:pb-14 lg:pt-8">
          <div className="max-w-2xl">
            <Link
              href="/publishers#dapy"
              className="mkt-pop group inline-flex items-center gap-2.5 rounded-[14px_14px_14px_4px] bg-[#ffffff12] py-1.5 pl-1.5 pr-3 text-[13px] font-medium text-[#ffffffcc] transition-colors hover:bg-[#ffffff1f]"
            >
              <span className="rounded-[9px_9px_9px_2px] bg-[#E8472B] px-2 py-0.5 text-[11px] font-bold text-[#fff]">New</span>
              dapY: get paid for deals you close yourself
              <ArrowRightIcon className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-rotate-45" />
            </Link>

            <h1 className="mkt-pop mt-6 font-(--font-display) text-[clamp(2.5rem,5.4vw,4.5rem)] font-bold leading-[0.98] tracking-[-0.045em] [animation-delay:80ms]">
              Advertise where people already{' '}
              <span className="mkt-mark">pay attention.</span>
            </h1>

            <p className="mkt-pop mt-6 max-w-lg text-[16px] leading-7 text-[#ffffffb3] [animation-delay:160ms] sm:text-lg">
              Book ads directly with websites, YouTube channels and TikTok creators. Real prices, booked in minutes, no agency in the middle.
            </p>

            <div className="mkt-pop mt-7 flex flex-col gap-3 [animation-delay:240ms] sm:flex-row">
              <Link href="/login" className="mkt-btn mkt-btn-coral">
                Start advertising <ArrowRightIcon className="h-4 w-4" />
              </Link>
              <Link href="/publishers" className="mkt-btn mkt-btn-line-dark">
                Earn from your audience
              </Link>
            </div>

            <ul className="mkt-pop mt-7 flex flex-wrap gap-x-5 gap-y-2 [animation-delay:320ms]">
              {PROOF.map((item) => (
                <li key={item} className="flex items-center gap-2 text-[13px] text-[#ffffffb3]">
                  <span className="flex h-[18px] w-[18px] items-center justify-center rounded-[6px_6px_6px_2px] bg-[#E8472B] text-[#fff]">
                    <CheckIcon size={11} weight="bold" />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <HeroStage />
        </div>
      </section>
    </div>
  );
}
