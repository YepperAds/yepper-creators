import Image from 'next/image';
import { CheckCircleIcon, EyeIcon, CursorClickIcon, TiktokLogoIcon } from '@phosphor-icons/react/ssr';
import { BrowserMock, Notification, YoutubePlayer } from '@/app/_components/home/Hero';

// Static (image + CSS only) scene for the sign-in page: a booked campaign
// running on a website and a creator's video, with its live results.
const BARS = [28, 42, 36, 58, 50, 72, 64, 88, 80, 96];

function CampaignCard() {
  return (
    <div className="w-[260px] rounded-[20px_20px_20px_6px] bg-[#fff] p-4 text-[#0B0B0C] shadow-[0_40px_90px_-30px_rgba(0,0,0,0.9)]">
      <div className="flex items-center gap-2.5">
        <Image src="/category-photos/fashion.png" alt="" width={72} height={72} className="h-9 w-9 rounded-full object-cover" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 text-[12px] font-bold">
            kigali.style <TiktokLogoIcon size={12} weight="fill" />
          </p>
          <p className="text-[10px] text-[#6A6A70]">Brand visit video · 1 month</p>
        </div>
        <span className="flex items-center gap-1 rounded-[8px_8px_8px_2px] bg-[#E6F6EC] px-2 py-0.5 text-[9.5px] font-bold text-[#1A8F4C]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#1A8F4C]" /> Live
        </span>
      </div>

      <div className="mt-3.5 grid grid-cols-2 gap-2">
        <div className="rounded-[10px] bg-[#F4F2EE] px-2.5 py-2">
          <p className="flex items-center gap-1 text-[9.5px] font-semibold text-[#6A6A70]"><EyeIcon size={11} weight="bold" /> Views</p>
          <p className="mt-0.5 text-[17px] font-bold tabular-nums tracking-tight">48.2K</p>
        </div>
        <div className="rounded-[10px] bg-[#F4F2EE] px-2.5 py-2">
          <p className="flex items-center gap-1 text-[9.5px] font-semibold text-[#6A6A70]"><CursorClickIcon size={11} weight="bold" /> Clicks</p>
          <p className="mt-0.5 text-[17px] font-bold tabular-nums tracking-tight">1,906</p>
        </div>
      </div>

      <div className="mt-3 flex h-14 items-end gap-[5px]" aria-hidden="true">
        {BARS.map((h, i) => (
          <span
            key={i}
            style={{ height: `${h}%` }}
            className={`flex-1 rounded-[3px] ${i === BARS.length - 1 ? 'bg-[#E8472B]' : 'bg-[#E8472B33]'}`}
          />
        ))}
      </div>
      <p className="mt-1.5 flex justify-between text-[9px] text-[#8A8A90]"><span>Day 1</span><span>Today</span></p>

      <p className="mt-3 flex items-center gap-1.5 border-t border-dashed border-[#E4E2DC] pt-2.5 text-[10.5px] font-semibold text-[#3A3A3F]">
        <CheckCircleIcon size={13} weight="fill" className="text-[#1A8F4C]" />
        Paid · 120,000 RWF via mobile money
      </p>
    </div>
  );
}

export default function AuthVisual() {
  return (
    <div className="mkt-dots-dark !bg-[#181818] relative flex h-full min-h-dvh flex-col justify-center overflow-hidden px-10 xl:px-16">
      <div className="relative mx-auto h-[560px] w-full max-w-[600px]">
        <div aria-hidden="true" className="absolute right-[4%] top-[4%] h-[62%] w-[56%] rounded-[48px_48px_48px_10px] bg-[#E8472B]" />
        <div aria-hidden="true" className="absolute bottom-[2%] left-[6%] h-[34%] w-[40%] rounded-[10px_40px_40px_40px] bg-[#1090C8]" />

        <div className="mkt-float-slow absolute left-0 top-[2%] z-10 origin-top-left scale-[0.9] xl:scale-100">
          <BrowserMock />
        </div>
        <div className="mkt-float absolute right-0 top-[18%] z-20">
          <CampaignCard />
        </div>
        <div className="mkt-float-slow absolute bottom-[4%] left-[10%] z-30">
          <YoutubePlayer />
        </div>
        <Notification
          className="mkt-pop absolute bottom-[8%] right-[-2%] z-40 [animation-delay:700ms]"
          title="Payment received"
          body="Kitchen Stories accepted your sponsored segment. It goes live Friday."
          time="now"
        />
      </div>

      <div className="mx-auto mt-10 w-full max-w-[600px]">
        <p className="font-(--font-display) text-[28px] font-bold leading-[1.1] tracking-[-0.03em] text-[#fff]">
          Your ad, inside the content people <span className="mkt-mark">choose to watch.</span>
        </p>
        <p className="mt-3 text-[14px] text-[#ffffff99]">Websites, YouTube channels and TikTok creators, booked and paid in one place.</p>
      </div>
    </div>
  );
}
