'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  HomeIcon,
  FireIcon,
  ChartBarIcon,
  UserIcon,
  BanknotesIcon,
  MegaphoneIcon,
  GlobeAltIcon,
  FilmIcon,
  PlusIcon,
  Squares2X2Icon,
  Cog6ToothIcon,
} from '@/app/_components/shared/flaticon-icons';
import { useOptionalStage } from './stage/StageProvider';
import { brandColor } from '@/app/_lib/brand-color';

type IconType = React.ComponentType<{ className?: string; strokeWidth?: number }>;

interface NavItem { label: string; panel: string | null; icon: IconType }

// The Yepper dock: a slim rail of labelled icons, grouped by job,
// with the user's own channels as avatar bubbles underneath.
const GROUPS: NavItem[][] = [
  [
    { label: 'Home', panel: null, icon: HomeIcon },
    { label: 'Browse', panel: 'advertise', icon: Squares2X2Icon },
    { label: 'Deals', panel: 'deals', icon: FireIcon },
  ],
  [
    { label: 'Ads', panel: 'ads', icon: MegaphoneIcon },
    { label: 'Wallet', panel: 'wallet', icon: BanknotesIcon },
    { label: 'Insights', panel: 'analytics', icon: ChartBarIcon },
  ],
  [
    { label: 'Socials', panel: 'youtube', icon: FilmIcon },
    { label: 'Sites', panel: 'websites', icon: GlobeAltIcon },
  ],
];

const MOBILE_NAV: NavItem[] = [
  { label: 'Home', panel: null, icon: HomeIcon },
  { label: 'Deals', panel: 'deals', icon: FireIcon },
  { label: 'Ads', panel: 'ads', icon: MegaphoneIcon },
  { label: 'Wallet', panel: 'wallet', icon: BanknotesIcon },
  { label: 'Profile', panel: 'profile', icon: UserIcon },
];

const hrefFor = (panel: string | null) => (panel ? `/?panel=${panel}` : '/');

export default function LeftRail() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activePanel = searchParams.get('panel');
  const stage = useOptionalStage();
  const isActive = (panel: string | null) => pathname === '/' && activePanel === panel;
  const channels = stage?.library.channels ?? [];
  const websites = stage?.library.websites ?? [];
  const adsCount = stage?.library.ads.length ?? 0;

  return (
    <>
      <aside aria-label="Main navigation" className="yp-glass-panel hidden h-full w-[88px] shrink-0 flex-col items-center rounded-(--yp-radius-panel) py-4 md:flex">
        <Link href="/" aria-label="Yepper home" className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-glass transition-transform hover:scale-105">
          <Image src="/logos/yepper-logo.png" alt="" width={28} height={28} priority className="h-7 w-7 object-contain" />
        </Link>

        <nav className="yp-dashboard-main flex min-h-0 w-full flex-1 flex-col items-center overflow-y-auto">
          {GROUPS.map((group, index) => (
            <div key={index} className="flex w-full flex-col items-center gap-1">
              {index > 0 && <span className="my-2 h-px w-8 bg-hairline" aria-hidden="true" />}
              {group.map((item) => (
                <DockLink
                  key={item.label}
                  item={item}
                  active={isActive(item.panel)}
                  badge={item.panel === 'ads' && adsCount > 0 ? adsCount : undefined}
                />
              ))}
            </div>
          ))}

          {(channels.length > 0 || websites.length > 0 || stage) && (
            <>
              <span className="my-3 h-px w-8 bg-hairline" aria-hidden="true" />
              <div className="flex flex-col items-center gap-2.5" aria-label="Your channels">
                {channels.slice(0, 4).map((channel) => (
                  <Bubble key={`c-${channel.username}`} href="/?panel=youtube" label={`@${channel.username}`} src={channel.avatar} seed={channel.username} round />
                ))}
                {websites.slice(0, 3).map((website) => (
                  <Bubble key={`w-${website.id}`} href={`/?panel=websites&websiteId=${website.id}`} label={website.websiteName} src={website.imageUrl} seed={website.websiteName} />
                ))}
                {stage && (
                  <button
                    type="button"
                    onClick={stage.openAccountChooser}
                    aria-label="List a channel or website"
                    title="List a channel or website"
                    className="group/dock relative flex h-10 w-10 items-center justify-center rounded-full border-2 border-dashed border-subtle/50 text-subtle transition-colors hover:border-coral hover:text-coral-text"
                  >
                    <PlusIcon className="h-4 w-4" />
                  </button>
                )}
              </div>
            </>
          )}
        </nav>

        <DockLink item={{ label: 'Settings', panel: 'settings', icon: Cog6ToothIcon }} active={isActive('settings')} />
      </aside>

      {/* Mobile: floating pill nav */}
      <nav
        aria-label="Primary navigation"
        className="yp-glass-panel fixed inset-x-3 z-50 grid grid-cols-5 rounded-full px-1.5 py-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.35)] md:hidden"
        style={{ bottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}
      >
        {MOBILE_NAV.map((item) => {
          const active = isActive(item.panel);
          return (
            <Link
              key={item.label}
              href={hrefFor(item.panel)}
              scroll={false}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold transition-colors ${
                active ? 'bg-coral text-on-inverse' : 'text-subtle hover:text-main'
              }`}
            >
              <item.icon className="h-5 w-5" strokeWidth={active ? 2.4 : 2} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}

function DockLink({ item, active, badge }: { item: NavItem; active: boolean; badge?: number }) {
  return (
    <Link
      href={hrefFor(item.panel)}
      scroll={false}
      aria-current={active ? 'page' : undefined}
      className={`group/dock relative flex w-[72px] flex-col items-center gap-1 rounded-2xl py-2 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral ${
        active ? 'text-main' : 'text-subtle hover:text-main'
      }`}
    >
      <span
        className={`relative flex h-9 w-12 items-center justify-center rounded-full transition-colors ${
          active ? 'bg-coral/15 text-coral-text' : 'group-hover/dock:bg-glass'
        }`}
      >
        <item.icon className="h-5 w-5" strokeWidth={active ? 2.4 : 2} />
        {badge !== undefined && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-coral px-1 text-[10px] font-bold text-on-inverse">
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </span>
      {item.label}
      {active && <span aria-hidden="true" className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-coral" />}
    </Link>
  );
}

function Bubble({ href, label, src, seed, round = false }: { href: string; label: string; src: string | null; seed: string; round?: boolean }) {
  const [broken, setBroken] = useState(false);
  const { color, ink } = brandColor(seed);
  return (
    <Link
      href={href}
      scroll={false}
      aria-label={label}
      title={label}
      className={`relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden ring-2 ring-transparent transition-shadow hover:ring-coral ${round ? 'yp-avatar rounded-full' : 'rounded-xl'}`}
      style={{ backgroundColor: color, color: ink }}
    >
      {src && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" onError={() => setBroken(true)} className={`h-full w-full ${round ? 'object-cover' : 'bg-[#fff] object-contain p-1'}`} />
      ) : (
        <span className="text-sm font-bold">{label.replace(/^@+/, '').charAt(0).toUpperCase()}</span>
      )}
    </Link>
  );
}
