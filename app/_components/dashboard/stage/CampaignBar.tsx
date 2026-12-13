'use client';

import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { MegaphoneIcon, XMarkIcon } from '@/app/_components/shared/flaticon-icons';
import { useStage } from './StageProvider';
import { brandColor, formatCompact } from '@/app/_lib/brand-color';
import type { PublicCreator } from '@/app/_lib/public-home';
import { creatorAudience, creatorDisplayName } from './creator-meta';

// The campaign tray: a floating glass capsule that rises from the bottom of
// the feed only when you've lined up a creator, holding who they are, what
// they cost and the one button that matters. Out of the way otherwise.
export default function CampaignTray() {
  const stage = useStage();
  const reduceMotion = useReducedMotion();
  const creator = stage.selected;

  return (
    <AnimatePresence>
      {creator && (
        <motion.div
          key={`${creator.provider}-${creator.id}`}
          initial={reduceMotion ? false : { y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={reduceMotion ? { opacity: 0 } : { y: 24, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          className="pointer-events-none absolute inset-x-0 bottom-24 z-30 flex justify-center px-3 md:bottom-5"
        >
          {/* The creator is passed in (not read from the stage) so the
              exit animation still has it after the selection is cleared. */}
          <TrayContent creator={creator} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function TrayContent({ creator }: { creator: PublicCreator }) {
  const stage = useStage();
  const [broken, setBroken] = useState(false);
  const creatorProfile = creator.creatorProfile;
  const name = creatorProfile?.name || creatorDisplayName(creator);
  const { color, ink } = brandColor(name);
  const art = creatorProfile?.avatar || creator.avatar || creator.videos?.[0]?.thumbnail || null;

  return (
    <div
      role="region"
      aria-label="Campaign tray"
      className="pointer-events-auto flex w-full max-w-[620px] items-center gap-3 border border-hairline bg-panel-solid p-2 pr-2.5 shadow-[0_18px_50px_rgba(0,0,0,0.45)]"
    >
      <button
        type="button"
        onClick={() => creatorProfile && stage.openCreatorProfile(creatorProfile)}
        disabled={!creatorProfile}
        aria-label={creatorProfile ? `Open ${name}'s creator profile` : name}
        className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-default"
      >
        <span className="yp-avatar relative h-12 w-12 shrink-0 overflow-hidden rounded-full" style={{ backgroundColor: color }}>
          {art && !broken ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={art} alt="" onError={() => setBroken(true)} className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center font-(--font-display) text-lg font-bold" style={{ color: ink }}>
              {name.replace(/^@+/, '').charAt(0).toUpperCase()}
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-bold text-main">{name}</span>
          {creatorProfile && (
            <span className="mt-1 flex items-center gap-1.5">
              {creatorProfile.accounts.map((account) => (
                <span key={account.provider} title={account.provider} className="flex h-5 w-5 items-center justify-center rounded-full bg-glass">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/socials-icon/${account.provider}-icon.png`} alt="" className="h-3 w-3 object-contain" />
                </span>
              ))}
            </span>
          )}
          <span className="mt-1 block truncate text-xs text-subtle">
            {formatCompact(creatorAudience(creator))} {creator.provider === 'youtube' ? 'subscribers' : 'followers'} · see prices when you book
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={() => stage.openPackages(creator)}
        className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-coral px-5 text-sm font-bold text-on-inverse transition-transform hover:scale-[1.03] hover:bg-coral-dark active:scale-[0.98]"
      >
        <MegaphoneIcon className="h-4 w-4" />
        <span className="hidden sm:inline">Book campaign</span>
        <span className="sm:hidden">Book</span>
      </button>
      <button
        type="button"
        onClick={() => stage.select(null)}
        aria-label="Clear selection"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-subtle transition-colors hover:bg-glass hover:text-main"
      >
        <XMarkIcon className="h-4 w-4" />
      </button>
    </div>
  );
}
