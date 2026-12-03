'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowUpRightIcon, BanknotesIcon, MegaphoneIcon, RectangleGroupIcon } from '@heroicons/react/24/outline';
import { fetchDashboardAds, type MyAd, type OwnWebsite, type YoutubeChannel } from '@/app/_lib/my-ads';

export default function RightRail() {
  const searchParams = useSearchParams();
  const [websites, setWebsites] = useState<OwnWebsite[]>([]);
  const [myAds, setMyAds] = useState<MyAd[]>([]);
  const [youtubeChannels, setYoutubeChannels] = useState<YoutubeChannel[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const summary = await fetchDashboardAds();
      setWebsites(summary.websites);
      setMyAds(summary.ads);
      setYoutubeChannels(summary.youtubeChannels);
    } catch (error) {
      console.error('Failed to load dashboard campaign summary', error);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadSummary(); }, [loadSummary]);

  if (searchParams.get('panel') === 'websites' && searchParams.get('websiteId')) return null;

  return (
    <aside className="hidden w-64 shrink-0 self-start py-5 pr-5 xl:block">
      <div className="space-y-6">
        <section aria-labelledby="campaign-summary-title">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="campaign-summary-title" className="font-(--font-display) text-lg font-bold text-white">Campaign summary</h2>
            <Link href="/?panel=analytics" scroll={false} aria-label="View campaign analytics" className="rounded-md p-1.5 text-subtle transition-colors hover:bg-surface-2 hover:text-white">
              <ArrowUpRightIcon className="h-4 w-4" />
            </Link>
          </div>

          {loading ? (
            <div className="space-y-3" aria-label="Loading campaign summary">
              <div className="h-20 animate-pulse rounded-lg bg-surface-2" />
              <div className="h-16 animate-pulse rounded-lg bg-surface-2" />
            </div>
          ) : loadError ? (
            <div className="space-y-3 rounded-lg bg-surface-2 p-4">
              <p className="text-sm text-subtle">Campaign data could not be loaded.</p>
              <button type="button" onClick={() => void loadSummary()} className="text-sm font-semibold text-white underline underline-offset-4">
                Try again
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-lg bg-surface-2 p-4">
                <div className="flex items-center gap-2 text-sm text-subtle">
                  <MegaphoneIcon className="h-4 w-4" />
                  Ads running
                </div>
                <p className="mt-2 font-(--font-display) text-3xl font-bold tabular-nums text-white">{myAds.length}</p>
                {myAds.length === 0 && (
                  <p className="mt-2 text-sm text-subtle">Explore creators and placements to start a campaign.</p>
                )}
              </div>

              <div className="rounded-lg bg-surface-2 p-4">
                <div className="flex items-center gap-2 text-sm text-subtle">
                  <RectangleGroupIcon className="h-4 w-4" />
                  Connected listings
                </div>
                <p className="mt-2 font-(--font-display) text-2xl font-bold tabular-nums text-white">
                  {websites.length + youtubeChannels.length}
                </p>
                <p className="mt-1 text-sm text-subtle">
                  {websites.length} website{websites.length === 1 ? '' : 's'} · {youtubeChannels.length} channel{youtubeChannels.length === 1 ? '' : 's'}
                </p>
              </div>

              <Link
                href="/?panel=wallet"
                scroll={false}
                className="flex items-center gap-3 rounded-lg bg-raised p-4 text-sm font-medium text-white transition-colors hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral"
              >
                <BanknotesIcon className="h-5 w-5 text-subtle" />
                <span className="flex-1">Wallet balance and payouts</span>
                <ArrowUpRightIcon className="h-4 w-4 text-subtle" />
              </Link>
            </div>
          )}
        </section>
      </div>
    </aside>
  );
}
