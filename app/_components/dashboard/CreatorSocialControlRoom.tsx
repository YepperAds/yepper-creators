'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, AUTH_ENDPOINTS } from '@/app/_lib/api';
import type { AuthResponse } from '@/app/_types/auth';
import ConnectAccountsPage from '@/app/(advertiser)/connect-accounts/page';

type ActiveTab = 'Visitors' | 'Accounts';
type ShareSource = 'bio' | 'caption' | 'story' | 'whatsapp';

interface VisitorAnalytics {
  days: number;
  clicks: number;
  uniqueVisitors: number;
  lastUpdated: string | null;
  sources: Array<{ source: string; clicks: number }>;
  locations: Array<{ label: string; country_code: string | null; city: string | null; visitors: number }>;
  devices: Array<{ device: string; visitors: number }>;
  busiestHours: Array<{ hour: number; clicks: number }>;
  funnel: {
    visited: number;
    openedPackage: number;
    startedRequest: number;
    sentRequest: number;
    paid: number;
  };
}

interface VisitorAnalyticsResponse {
  success: boolean;
  data?: VisitorAnalytics;
  message?: string;
}

const TABS = [
  { label: 'Overview', phase: 'Phase 2' },
  { label: 'Visitors', phase: null },
  { label: 'Requests', phase: 'Phase 2' },
  { label: 'Campaigns', phase: 'Phase 3' },
  { label: 'Earnings', phase: 'Phase 3' },
  { label: 'My page', phase: 'Phase 4' },
  { label: 'Accounts', phase: null },
  { label: 'Settings', phase: 'Phase 4' },
] as const;

const SHARE_SOURCES: Array<{ source: ShareSource; label: string }> = [
  { source: 'bio', label: 'Copy link for bio' },
  { source: 'caption', label: 'Copy link for caption' },
  { source: 'story', label: 'Copy link for story' },
  { source: 'whatsapp', label: 'Copy link for WhatsApp' },
];

const SOURCE_LABELS: Record<string, string> = {
  bio: 'Bio',
  caption: 'Caption',
  story: 'Story',
  whatsapp: 'WhatsApp',
  direct: 'Direct',
};

const CARD_CLASS = 'rounded-xl border border-border bg-surface-2 p-4 sm:p-5';

function formatUpdated(value: string | null) {
  if (!value) return 'No visits recorded yet';
  return `Last updated ${new Date(value).toLocaleString()}`;
}

function SkeletonCard() {
  return <div className={`${CARD_CLASS} h-28 animate-pulse bg-surface-3`} aria-hidden="true" />;
}

export default function CreatorSocialControlRoom() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('Visitors');
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [analytics, setAnalytics] = useState<VisitorAnalytics | null>(null);
  const [handle, setHandle] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copyMessage, setCopyMessage] = useState('');
  const [copiedLink, setCopiedLink] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    const [visitorResult, sessionResult] = await Promise.all([
      api.get<VisitorAnalyticsResponse>(`/api/social/creator-page/visitors?days=${days}`),
      api.get<AuthResponse>(AUTH_ENDPOINTS.checkSession),
    ]);

    if (!visitorResult.ok) {
      setAnalytics(null);
      setError(visitorResult.error.message || 'Visitor analytics could not be loaded.');
      setLoading(false);
      return;
    }

    if (!visitorResult.data.success || !visitorResult.data.data) {
      setAnalytics(null);
      setError(visitorResult.data.message || 'Visitor analytics could not be loaded.');
      setLoading(false);
      return;
    }

    setAnalytics(visitorResult.data.data);
    if (sessionResult.ok) setHandle(sessionResult.data.data?.user?.username?.replace(/^@+/, '') || '');
    setLoading(false);
  }, [days]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const publicLink = handle
    ? new URL(`/${encodeURIComponent(handle)}`, process.env.NEXT_PUBLIC_APP_URL || 'https://yepper.cc')
    : null;

  const copyLink = async (source: ShareSource) => {
    if (!publicLink) {
      setCopyMessage('Add a creator handle to your account before copying a public link.');
      return;
    }
    const url = new URL(publicLink);
    url.searchParams.set('src', source);
    setCopiedLink(url.toString());
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopyMessage(`Your ${source} link is copied and ready to share.`);
    } catch {
      setCopyMessage('Your link is shown below; select it and copy it to share.');
    }
  };

  if (activeTab === 'Accounts') {
    return (
      <div className="mx-auto w-full max-w-5xl">
        <TabNavigation activeTab={activeTab} onSelect={setActiveTab} />
        <div className="mt-4">
          <ConnectAccountsPage />
        </div>
      </div>
    );
  }

  const maxHourClicks = Math.max(1, ...(analytics?.busiestHours.map((item) => item.clicks) || []));
  const maxSourceClicks = Math.max(1, ...(analytics?.sources.map((item) => item.clicks) || []));
  const maxFunnel = Math.max(1, analytics?.funnel.visited || 0);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 pb-8">
      <TabNavigation activeTab={activeTab} onSelect={setActiveTab} />

      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-main">Visitors</h1>
          <p className="mt-1 text-sm text-subtle">Understand how people find and use your public Yepper page.</p>
        </div>
        <div className="flex min-h-11 items-center gap-2 text-xs text-subtle" aria-live="polite">
          {loading && <span className="h-3 w-3 animate-pulse rounded-full bg-surface-3" aria-hidden="true" />}
          <span>{formatUpdated(analytics?.lastUpdated || null)}</span>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="min-h-11 rounded-lg border border-border px-3 text-sm font-medium text-main hover:bg-surface-3 disabled:opacity-60"
          >
            Refresh
          </button>
        </div>
      </section>

      {error && (
        <div className={CARD_CLASS} role="alert">
          <p className="text-sm text-main">{error}</p>
          <button
            type="button"
            onClick={() => void loadData()}
            className="mt-3 min-h-11 rounded-lg border border-border px-4 text-sm font-medium text-main hover:bg-surface-3"
          >
            Retry
          </button>
        </div>
      )}

      <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Analytics date range">
        {([7, 30, 90] as const).map((range) => (
          <button
            key={range}
            type="button"
            aria-pressed={days === range}
            onClick={() => setDays(range)}
            className={`min-h-11 shrink-0 rounded-lg border px-4 text-sm font-medium ${
              days === range
                ? 'border-border bg-surface-3 text-main'
                : 'border-border text-subtle hover:bg-surface-2 hover:text-main'
            }`}
          >
            {range} days
          </button>
        ))}
      </div>

      {loading && (!analytics || analytics.days !== days) ? (
        <div className="grid grid-cols-2 gap-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3" aria-label="Visitor totals">
            <StatCard label="Clicks" value={analytics?.clicks ?? 0} />
            <StatCard label="Unique visitors" value={analytics?.uniqueVisitors ?? 0} />
          </section>

          {!loading && analytics?.clicks === 0 && (
            <section className={`${CARD_CLASS} text-center`}>
              <h2 className="font-semibold text-main">No visits yet</h2>
              <p className="mt-1 text-sm text-subtle">Add your link to your bio and captions to start finding out who visits.</p>
              <ShareButtons onCopy={copyLink} />
              {copyMessage && <p className="mt-3 text-sm text-subtle" aria-live="polite">{copyMessage}</p>}
                {copiedLink && <p className="mt-2 break-all text-xs text-subtle">{copiedLink}</p>}
            </section>
          )}

          <section className="grid gap-4 lg:grid-cols-2">
            <div className={CARD_CLASS}>
              <h2 className="font-semibold text-main">Where they came from</h2>
              <p className="mt-1 text-xs text-subtle">Add a source tag to each shared link to compare channels.</p>
              <div className="mt-4 space-y-3">
                {['bio', 'caption', 'story', 'whatsapp', 'direct'].map((source) => {
                  const clicks = analytics?.sources.find((item) => item.source === source)?.clicks ?? 0;
                  return (
                    <div key={source}>
                      <div className="mb-1 flex justify-between gap-3 text-sm">
                        <span className="text-main">{SOURCE_LABELS[source]}</span>
                        <span className="tabular-nums text-subtle">{clicks}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                        <div className="h-full rounded-full bg-coral" style={{ width: `${(clicks / maxSourceClicks) * 100}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              <ShareButtons onCopy={copyLink} compact />
              {copyMessage && <p className="mt-2 text-xs text-subtle" aria-live="polite">{copyMessage}</p>}
              {copiedLink && <p className="mt-2 break-all text-xs text-subtle">{copiedLink}</p>}
            </div>

            <div className={CARD_CLASS}>
              <h2 className="font-semibold text-main">Approximate location</h2>
              <p className="mt-1 text-xs text-subtle">Country and city are shown only when the visitor’s network provides them.</p>
              {analytics?.locations.length ? (
                <ul className="mt-4 space-y-3">
                  {analytics.locations.map((location, index) => (
                    <li key={`${location.label}-${index}`} className="flex justify-between gap-3 text-sm">
                      <span className="text-main">{[location.city, location.country_code].filter(Boolean).join(', ') || location.label}</span>
                      <span className="shrink-0 tabular-nums text-subtle">{location.visitors} visitors</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-sm text-subtle">Location details are not available for these visits yet.</p>
              )}
            </div>

            <div className={CARD_CLASS}>
              <h2 className="font-semibold text-main">Devices</h2>
              {analytics?.devices.length ? (
                <ul className="mt-4 space-y-3">
                  {analytics.devices.map((item) => (
                    <li key={item.device} className="flex justify-between gap-3 text-sm">
                      <span className="capitalize text-main">{item.device}</span>
                      <span className="tabular-nums text-subtle">{item.visitors} visitors</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-sm text-subtle">Device details will appear when your link gets visits.</p>
              )}
            </div>

            <div className={CARD_CLASS}>
              <h2 className="font-semibold text-main">Busiest hours</h2>
              <p className="mt-1 text-xs text-subtle">Times shown in UTC.</p>
              {analytics?.busiestHours.length ? (
                <div className="mt-4 grid h-20 grid-cols-12 items-end gap-1" aria-label="Visits by hour of day">
                  {Array.from({ length: 24 }, (_, hour) => {
                    const count = analytics.busiestHours.find((item) => item.hour === hour)?.clicks ?? 0;
                    return (
                      <div key={hour} className="flex h-full flex-col items-center justify-end gap-1">
                        <div
                          title={`${hour}:00 UTC · ${count} clicks`}
                          className="w-full min-h-1 rounded-t bg-coral"
                          style={{ height: `${Math.max(4, (count / maxHourClicks) * 100)}%` }}
                        />
                        {hour % 6 === 0 && <span className="text-[9px] text-subtle">{hour}</span>}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-4 text-sm text-subtle">Hourly activity will appear when your link gets visits.</p>
              )}
            </div>
          </section>

          <section className={CARD_CLASS}>
            <h2 className="font-semibold text-main">Visitor funnel</h2>
            <p className="mt-1 text-sm text-subtle">
              {analytics?.funnel.visited
                ? 'See where visitors are moving from your page toward a paid campaign.'
                : 'Your funnel will appear here as people visit and interact with your page.'}
            </p>
            <div className="mt-4 grid gap-2 sm:grid-cols-5">
              {[
                ['Visited', analytics?.funnel.visited ?? 0],
                ['Opened a package', analytics?.funnel.openedPackage ?? 0],
                ['Started a request', analytics?.funnel.startedRequest ?? 0],
                ['Sent a request', analytics?.funnel.sentRequest ?? 0],
                ['Paid', analytics?.funnel.paid ?? 0],
              ].map(([label, count]) => (
                <div key={label} className="rounded-lg border border-border bg-background p-3">
                  <p className="text-xs text-subtle">{label}</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums text-main">{count}</p>
                  <div className="mt-2 h-1 overflow-hidden rounded-full bg-surface-3">
                    <div className="h-full rounded-full bg-coral" style={{ width: `${Math.min(100, (Number(count) / maxFunnel) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-sm text-subtle">
              {getFunnelHint(analytics?.funnel)}
            </p>
          </section>
        </>
      )}
    </div>
  );
}

function TabNavigation({
  activeTab,
  onSelect,
}: {
  activeTab: ActiveTab;
  onSelect: (tab: ActiveTab) => void;
}) {
  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-border" aria-label="Creator dashboard tabs">
      {TABS.map((tab) => {
        const available = tab.label === 'Visitors' || tab.label === 'Accounts';
        const active = tab.label === activeTab;
        return (
          <button
            key={tab.label}
            type="button"
            disabled={!available}
            aria-current={active ? 'page' : undefined}
            title={!available ? `${tab.label} will be added in ${tab.phase}` : undefined}
            onClick={() => available && onSelect(tab.label as ActiveTab)}
            className={`min-h-11 shrink-0 border-b-2 px-3 text-sm font-medium transition-colors ${
              active
                ? 'border-coral text-main'
                : available
                  ? 'border-transparent text-subtle hover:text-main'
                  : 'cursor-not-allowed border-transparent text-subtle/60'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className={CARD_CLASS}>
      <p className="text-sm text-subtle">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-main">{value.toLocaleString()}</p>
    </div>
  );
}

function ShareButtons({ onCopy, compact = false }: { onCopy: (source: ShareSource) => void; compact?: boolean }) {
  return (
    <div className={`mt-4 grid gap-2 ${compact ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`}>
      {SHARE_SOURCES.map((item) => (
        <button
          key={item.source}
          type="button"
          onClick={() => void onCopy(item.source)}
          className="min-h-11 rounded-lg border border-border px-3 text-sm font-medium text-main hover:bg-surface-3"
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

function getFunnelHint(funnel?: VisitorAnalytics['funnel']) {
  if (!funnel?.visited) return 'Share your link to start collecting anonymous, privacy-friendly visit data.';
  const steps = [
    { label: 'visited', value: funnel.visited },
    { label: 'opened a package', value: funnel.openedPackage },
    { label: 'started a request', value: funnel.startedRequest },
    { label: 'sent a request', value: funnel.sentRequest },
    { label: 'paid', value: funnel.paid },
  ];
  const dropoff = steps.slice(0, -1).reduce((largest, step, index) => {
    const next = steps[index + 1];
    const difference = step.value - next.value;
    return difference > largest.difference
      ? { from: step.label, to: next.label, difference }
      : largest;
  }, { from: '', to: '', difference: 0 });

  if (dropoff.difference === 0) return 'Visitors are moving through the funnel; keep sharing your page to collect more data.';
  return `The biggest drop-off is between visitors who ${dropoff.from} and those who ${dropoff.to}.`;
}
