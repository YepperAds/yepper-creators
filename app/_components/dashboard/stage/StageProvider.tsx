'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRightIcon, GlobeAltIcon, XMarkIcon } from '@/app/_components/shared/flaticon-icons';
import AdSpacesModal from '@/app/_components/home/AdSpacesModal';
import InstagramPackagePicker from '../InstagramPackagePicker';
import YoutubeChannelPackagePicker from '../YoutubeChannelPackagePicker';
import CreatorProfileDrawer from '../CreatorProfileDrawer';
import DapyModal from '../dapy/DapyModal';
import { fetchDashboardAds, type MyAd, type OwnWebsite, type YoutubeChannel } from '@/app/_lib/my-ads';
import type { PublicCreator, PublicCreatorProfile } from '@/app/_lib/public-home';

// The dashboard "stage": shared state for the Spotify-style shell, so the
// Library (left), the feed (center), Now Viewing (right) and the Campaign
// bar (bottom) all react to the same selection without prop-drilling.

interface StageUser {
  name: string;
  avatar: string | null;
  creatorPageUrl: string | null;
}

interface StageValue {
  /** Creator currently previewed in Now Viewing + the Campaign bar. */
  selected: PublicCreator | null;
  select: (creator: PublicCreator | null) => void;
  /** Signature color the feed header fades from (hovered or selected tile). */
  tint: string | null;
  setTint: (color: string | null) => void;
  /** Opens the right booking flow for a creator. */
  openPackages: (creator: PublicCreator) => void;
  openCreatorProfile: (profile: PublicCreatorProfile) => void;
  openAccountChooser: () => void;
  /** Opens the dapY creator (a deal the creator agreed with a client). */
  openDapy: () => void;
  library: { websites: OwnWebsite[]; channels: YoutubeChannel[]; ads: MyAd[]; loading: boolean };
  user: StageUser | null;
}

const StageContext = createContext<StageValue | null>(null);

export function useStage() {
  const value = useContext(StageContext);
  if (!value) throw new Error('useStage must be used inside <StageProvider>');
  return value;
}

/** Same as useStage, but safe to call from panels that may render outside the shell. */
export function useOptionalStage() {
  return useContext(StageContext);
}

export default function StageProvider({ children }: { children: React.ReactNode }) {
  const [selected, setSelected] = useState<PublicCreator | null>(null);
  const [tint, setTint] = useState<string | null>(null);
  const [modalCreator, setModalCreator] = useState<PublicCreator | null>(null);
  const [creatorProfile, setCreatorProfile] = useState<PublicCreatorProfile | null>(null);
  const [instagramCreator, setInstagramCreator] = useState<PublicCreator | null>(null);
  const [partnerChannel, setPartnerChannel] = useState<PublicCreator | null>(null);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [dapyOpen, setDapyOpen] = useState(false);
  const [library, setLibrary] = useState<StageValue['library']>({ websites: [], channels: [], ads: [], loading: true });
  const [user, setUser] = useState<StageUser | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetchDashboardAds()
      .then(({ websites, ads, youtubeChannels }) => {
        if (!cancelled) setLibrary({ websites, channels: youtubeChannels, ads, loading: false });
      })
      .catch((error) => {
        console.error('[stage] Could not load your library:', error);
        if (!cancelled) setLibrary((current) => ({ ...current, loading: false }));
      });

    fetch('/api/auth/session', { credentials: 'include', cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Could not load the current user session');
        return response.json();
      })
      .then(async (json) => {
        const account = json?.data?.user;
        if (!account || cancelled) return;
        const name = String(account.fullname || account.name || account.username || 'You');
        setUser({ name, avatar: account.avatar ?? null, creatorPageUrl: null });
        const userId = account.id ?? account._id ?? account.user_uuid;
        if (!userId) return;
        const response = await fetch(`/api/social/stats?user_uuid=${encodeURIComponent(userId)}`, {
          credentials: 'include',
          cache: 'no-store',
        });
        if (!response.ok) throw new Error('Could not load connected social accounts');
        const social = await response.json();
        if (!social?.success || !Array.isArray(social.data) || social.data.length === 0) return;
        const slug = String(account.username || userId).trim();
        if (slug && !cancelled) {
          setUser((current) => current && { ...current, creatorPageUrl: `https://yepper.cc/${encodeURIComponent(slug)}` });
        }
      })
      .catch((error) => console.error('[stage] Could not load your account:', error));

    return () => { cancelled = true; };
  }, []);

  const openPackages = useCallback((creator: PublicCreator) => {
    if (creator.provider === 'instagram') {
      setModalCreator(null);
      setPartnerChannel(null);
      setInstagramCreator(creator);
      return;
    }
    setInstagramCreator(null);
    if (creator.isPartnerChannel) setPartnerChannel(creator);
    else setModalCreator(creator);
  }, []);
  const openCreatorProfile = useCallback((profile: PublicCreatorProfile) => {
    setCreatorProfile(profile);
  }, []);

  const value = useMemo<StageValue>(() => ({
    selected,
    select: setSelected,
    tint,
    setTint,
    openPackages,
    openCreatorProfile,
    openAccountChooser: () => setChooserOpen(true),
    openDapy: () => setDapyOpen(true),
    library,
    user,
  }), [selected, tint, openPackages, openCreatorProfile, library, user]);

  return (
    <StageContext.Provider value={value}>
      {children}
      <AdSpacesModal creator={modalCreator} open={!!modalCreator} onClose={() => setModalCreator(null)} />
      <InstagramPackagePicker
        key={instagramCreator?.id ?? 'instagram-closed'}
        creator={instagramCreator}
        onClose={() => setInstagramCreator(null)}
      />
      <YoutubeChannelPackagePicker
        key={partnerChannel?.id ?? 'youtube-closed'}
        channel={partnerChannel}
        onClose={() => setPartnerChannel(null)}
      />
      <CreatorProfileDrawer
        profile={creatorProfile}
        onClose={() => setCreatorProfile(null)}
        onBook={openPackages}
      />
      <AccountChooser open={chooserOpen} onClose={() => setChooserOpen(false)} />
      <DapyModal open={dapyOpen} onClose={() => setDapyOpen(false)} />
    </StageContext.Provider>
  );
}

function AccountChooser({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [open, onClose]);

  const go = (href: string) => { onClose(); router.push(href, { scroll: false }); };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.15 }}
          onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
        >
          <motion.section
            role="dialog" aria-modal="true" aria-labelledby="account-chooser-title"
            initial={reduceMotion ? false : { opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }}
            transition={{ duration: reduceMotion ? 0 : 0.18, ease: 'easeOut' }}
            className="relative w-full max-w-md overflow-hidden rounded-3xl bg-panel-solid text-main shadow-2xl ring-1 ring-hairline"
          >
            <div className="relative px-6 pb-5 pt-8 sm:px-8" style={{ backgroundColor: 'var(--yp-surface)', borderTop: '6px solid var(--yp-accent)' }}>
              <button type="button" onClick={onClose} aria-label="Close dialog" className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-black/30 text-[#fff] transition-colors hover:bg-black/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral">
                <XMarkIcon className="h-4 w-4" />
              </button>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-main/80">Get paid for your audience</p>
              <h2 id="account-chooser-title" className="mt-2 font-(--font-display) text-3xl font-bold leading-tight">List your channel</h2>
              <p className="mt-2 text-sm text-subtle">Connect once. Brands find you, book you and pay through Yepper.</p>
            </div>
            <div className="grid gap-2 px-4 pb-6 sm:px-6">
              <ChooserRow label="YouTube channel" description="Sell squeezeback slots in your videos" image="/socials-icon/youtube-icon.png" onClick={() => go('/?panel=youtube')} />
              <ChooserRow label="TikTok account" description="Sell sponsored posts and brand visits" image="/socials-icon/tiktok-icon.png" onClick={() => go('/?panel=youtube')} />
              <ChooserRow label="Instagram account" description="Sell branded posts and stories" image="/socials-icon/instagram-icon.png" onClick={() => go('/connect-accounts')} />
              <ChooserRow label="Website or blog" description="Sell banner spaces on your pages" onClick={() => go('/?panel=add-website')}>
                <GlobeAltIcon className="h-6 w-6" />
              </ChooserRow>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function ChooserRow({ label, description, onClick, image, children }: {
  label: string;
  description: string;
  onClick: () => void;
  image?: string;
  children?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex min-h-16 items-center gap-4 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-glass focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral"
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-glass-strong text-main">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {image ? <img src={image} alt="" className="h-7 w-7 object-contain" /> : children}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold text-main">{label}</span>
        <span className="mt-0.5 block text-sm text-subtle">{description}</span>
      </span>
      <ArrowRightIcon className="h-4 w-4 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}
