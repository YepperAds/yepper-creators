'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUpRightIcon,
  EyeIcon,
  GlobeAltIcon,
  PlayIcon,
  UsersIcon,
  XMarkIcon,
} from '@/app/_components/shared/flaticon-icons';
import type { PublicCreatorProfile, SocialPlatform } from '@/app/_lib/public-home';
import { formatCompact } from '@/app/_lib/brand-color';

const PLATFORM_LABEL: Record<SocialPlatform, string> = {
  youtube: 'YouTube',
  tiktok: 'TikTok',
  instagram: 'Instagram',
};

export default function CreatorProfileDrawer({ profile, onClose, onBook }: {
  profile: PublicCreatorProfile | null;
  onClose: () => void;
  onBook: (creator: PublicCreatorProfile['accounts'][number]['creator']) => void;
}) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const videos = profile?.accounts.flatMap((account) => account.videos
    .filter((video) => video.url || video.thumbnail)
    .slice(0, 4)
    .map((video, index) => ({ ...video, provider: account.provider, key: `${account.provider}-${video.url || index}` }))) || [];

  return (
    <AnimatePresence>
      {profile && (
        <motion.div
          className="fixed inset-0 z-[90] flex justify-end bg-black/70 backdrop-blur-sm"
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
        >
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="creator-profile-drawer-title"
            initial={reduceMotion ? false : { x: 48, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { x: 48, opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            className="flex h-full w-full max-w-[760px] flex-col overflow-y-auto border-l border-hairline bg-panel-solid text-main shadow-2xl"
          >
            <header className="sticky top-0 z-10 flex items-center justify-between border-b border-hairline bg-panel-solid/95 px-5 py-4 backdrop-blur sm:px-7">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-subtle">Creator profile</p>
              <button type="button" onClick={onClose} aria-label="Close creator profile" className="flex h-9 w-9 items-center justify-center rounded-full text-subtle transition-colors hover:bg-glass hover:text-main">
                <XMarkIcon className="h-4 w-4" />
              </button>
            </header>

            <div className="p-5 sm:p-7">
              <section className="flex flex-col gap-5 rounded-3xl bg-glass p-5 ring-1 ring-hairline sm:flex-row sm:items-center sm:p-6">
                <span className="yp-avatar h-28 w-28 shrink-0 overflow-hidden rounded-2xl bg-main/10 ring-1 ring-hairline">
                  {profile.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={profile.avatar} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center font-(--font-display) text-4xl font-bold text-main">
                      {profile.name.charAt(0).toUpperCase()}
                    </span>
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <h1 id="creator-profile-drawer-title" className="font-(--font-display) text-3xl font-extrabold tracking-tight text-main">{profile.name}</h1>
                  {profile.whatTheyDo && <p className="mt-2 text-sm leading-6 text-subtle">{profile.whatTheyDo}</p>}
                  <div className="mt-4 flex flex-wrap gap-2">
                    {profile.accounts.map((account) => (
                      <span key={account.provider} className="inline-flex items-center gap-2 rounded-full bg-panel-solid px-3 py-1.5 text-xs font-semibold text-main ring-1 ring-hairline">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={`/socials-icon/${account.provider}-icon.png`} alt="" className="h-4 w-4 object-contain" />
                        {PLATFORM_LABEL[account.provider]}
                      </span>
                    ))}
                  </div>
                  {profile.profileUsername && (
                    <Link href={`/creator/${encodeURIComponent(profile.profileUsername)}`} onClick={onClose} className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-coral hover:underline">
                      Open Yepper profile <ArrowUpRightIcon className="h-4 w-4" />
                    </Link>
                  )}
                </div>
              </section>

              <section className="mt-7">
                <h2 className="font-(--font-display) text-xl font-bold text-main">Social accounts</h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {profile.accounts.map((account) => (
                    <button
                      key={account.provider}
                      type="button"
                      onClick={() => { onClose(); onBook(account.creator); }}
                      className="rounded-2xl bg-glass p-4 text-left ring-1 ring-hairline transition-colors hover:bg-glass-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral"
                    >
                      <div className="flex items-center gap-3">
                        <span className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-main/10 ring-1 ring-hairline">
                          {account.avatar && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={account.avatar} alt="" className="h-full w-full object-cover" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold uppercase tracking-wide text-subtle">{PLATFORM_LABEL[account.provider]}</p>
                          <p className="truncate font-semibold text-main">
                            {account.provider === 'youtube' ? account.username : `@${account.username.replace(/^@+/, '')}`}
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 grid grid-cols-2 gap-2">
                        <ProfileStat icon={<UsersIcon className="h-4 w-4" />} label={account.provider === 'youtube' ? 'Subscribers' : 'Followers'} value={formatCompact(account.audienceCount)} />
                        <ProfileStat icon={<EyeIcon className="h-4 w-4" />} label="Total views" value={formatCompact(account.totalViews)} />
                      </div>
                      <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-coral">
                        Book campaign <ArrowUpRightIcon className="h-4 w-4" />
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              {videos.length > 0 && (
                <section className="mt-7">
                  <h2 className="font-(--font-display) text-xl font-bold text-main">Recent content</h2>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {videos.map((video) => (
                      <a key={video.key} href={video.url || undefined} target="_blank" rel="noopener noreferrer" className="group overflow-hidden rounded-2xl bg-glass ring-1 ring-hairline">
                        <div className="relative aspect-video bg-main/10">
                          {video.thumbnail && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={video.thumbnail} alt="" loading="lazy" className="h-full w-full object-cover" />
                          )}
                          <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-[#fff] opacity-0 transition-opacity group-hover:opacity-100">
                            <PlayIcon className="h-6 w-6" />
                          </span>
                        </div>
                        <div className="p-3">
                          <p className="truncate text-sm font-semibold text-main">{video.title || `${PLATFORM_LABEL[video.provider]} post`}</p>
                          <p className="mt-1 text-xs text-subtle">{PLATFORM_LABEL[video.provider]} · {formatCompact(video.views)} views</p>
                        </div>
                      </a>
                    ))}
                  </div>
                </section>
              )}

              {profile.websites.length > 0 && (
                <section className="mt-7">
                  <h2 className="font-(--font-display) text-xl font-bold text-main">Websites</h2>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {profile.websites.map((website) => (
                      <button
                        key={website.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          router.push(`/?panel=advertise&websiteId=${encodeURIComponent(website.id)}`, { scroll: false });
                        }}
                        className="flex items-center gap-3 rounded-2xl bg-glass p-3 text-left ring-1 ring-hairline transition-colors hover:bg-glass-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral"
                      >
                        <span className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-main/10">
                          {website.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={website.imageUrl} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center text-subtle"><GlobeAltIcon className="h-6 w-6" /></span>
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-main">{website.websiteName}</span>
                          <span className="mt-1 block truncate text-xs text-subtle">{website.websiteLink}</span>
                          {website.businessCategories.length > 0 && <span className="mt-1 block truncate text-xs text-subtle">{website.businessCategories.join(', ')}</span>}
                        </span>
                        <ArrowUpRightIcon className="h-4 w-4 shrink-0 text-subtle" />
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function ProfileStat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl bg-panel-solid p-2.5 ring-1 ring-hairline">
      <span className="flex items-center gap-1.5 text-xs text-subtle">{icon}{label}</span>
      <span className="mt-1 block text-sm font-bold tabular-nums text-main">{value}</span>
    </div>
  );
}
