'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, AUTH_ENDPOINTS } from '@/app/_lib/api';
import type { AuthResponse } from '@/app/_types/auth';
import ConnectAccountsPage from '@/app/(advertiser)/connect-accounts/page';
import CreatorPublicPageSettings from '@/app/(advertiser)/profile/CreatorPublicPageSettings';
import CreatorPricing from './CreatorPricing';
import DapyList from './dapy/DapyList';
import { useOptionalStage } from './stage/StageProvider';
import BrandedQrCode from '@/app/_components/shared/BrandedQrCode';

type ActiveTab = 'Overview' | 'Visitors' | 'Requests' | 'Campaigns' | 'Earnings' | 'dapY' | 'My page' | 'Accounts' | 'Settings';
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

interface OverviewData {
  earningsThisMonth: number;
  previousEarnings: number;
  linkVisits: number;
  previousLinkVisits: number;
  bookingRequests: number;
  previousBookingRequests: number;
  paidCampaigns: number;
  previousPaidCampaigns: number;
  payoutAvailable: number;
  chart: Array<{ date: string; visits: number; requests: number }>;
  actions: {
    newRequests: number;
    adsToPublish: number;
    missingProof: number;
    payoutAvailable: boolean;
  };
}

interface OverviewResponse {
  success: boolean;
  data?: OverviewData;
  message?: string;
}

interface QuoteRequest {
  id: number;
  business_name: string | null;
  advertiser_name: string | null;
  package: string | null;
  platform: 'youtube' | 'tiktok' | 'instagram';
  service_type: string;
  created_at: string;
  contact_phone: string | null;
  advertiser_total: number | null;
  status: 'requested' | 'quoted' | 'accepted' | 'paid' | 'posted' | 'completed' | 'declined' | 'expired';
  business_location: string;
  preferred_dates: string;
  brief: string;
  destination_url: string | null;
  google_maps_link: string | null;
  creator_amount: number | null;
  transport_amount: number | null;
  transport_included: boolean | null;
}

interface QuoteListResponse {
  success: boolean;
  data?: QuoteRequest[];
  message?: string;
}

interface Campaign {
  id: string;
  brand: string;
  platform: string;
  brief: string | null;
  status: 'paid' | 'approved' | 'published' | 'proof_submitted' | 'completed';
  trackingId: string | null;
  assets: string[];
  publishedUrl: string | null;
  campaignUntil?: string | null;
  postId?: number | null;
  createdAt: string;
}

interface CampaignResponse {
  success: boolean;
  data?: Campaign[];
  message?: string;
}

interface EarningsRow {
  id: string;
  date: string;
  brand: string;
  campaign: string;
  gross: number;
  fee: number;
  net: number;
  status: 'Paid by brand' | 'Held' | 'Available' | 'Paid out';
}

interface EarningsData {
  available: number;
  pending: number;
  paidOut: number;
  ledger: EarningsRow[];
  transactions: Array<{ id: string; amount: number; type: string; note: string; created_at: string }>;
  payouts: Array<{ id: string; amount: number; status: string; createdAt: string; processedAt: string | null }>;
}

interface EarningsResponse {
  success: boolean;
  data?: EarningsData;
  message?: string;
}

interface CreatorPreferences {
  payout: {
    method: 'momo' | 'bank';
    accountName: string;
    phoneNumber: string;
    bankName: string;
    accountNumber: string;
  };
  notifications: {
    quoteRequests: boolean;
    campaignUpdates: boolean;
    payoutUpdates: boolean;
  };
  pauseBookings: boolean;
}

const TABS = [
  { label: 'Overview', phase: null },
  { label: 'Visitors', phase: null },
  { label: 'Requests', phase: null },
  { label: 'Campaigns', phase: null },
  { label: 'Earnings', phase: null },
  { label: 'dapY', phase: null },
  { label: 'My page', phase: null },
  { label: 'Accounts', phase: null },
  { label: 'Settings', phase: null },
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
  const stage = useOptionalStage();
  const [activeTab, setActiveTab] = useState<ActiveTab>('Overview');
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [analytics, setAnalytics] = useState<VisitorAnalytics | null>(null);
  const [handle, setHandle] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copyMessage, setCopyMessage] = useState('');
  const [copiedLink, setCopiedLink] = useState('');
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [quotes, setQuotes] = useState<QuoteRequest[]>([]);
  const [drawerQuote, setDrawerQuote] = useState<QuoteRequest | null>(null);
  const [quoteAmount, setQuoteAmount] = useState('');
  const [transportAmount, setTransportAmount] = useState('');
  const [quoteAction, setQuoteAction] = useState<'Accept' | 'Counter' | null>(null);
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestMessage, setRequestMessage] = useState('');
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [earnings, setEarnings] = useState<EarningsData | null>(null);
  const [proofUrl, setProofUrl] = useState('');
  const [proofBusy, setProofBusy] = useState(false);
  const [proofMessage, setProofMessage] = useState('');
  const [pageMessage, setPageMessage] = useState('');
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState('');
  const [creatorPreferences, setCreatorPreferences] = useState<CreatorPreferences>({
    payout: { method: 'momo', accountName: '', phoneNumber: '', bankName: '', accountNumber: '' },
    notifications: { quoteRequests: true, campaignUpdates: true, payoutUpdates: true },
    pauseBookings: false,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    const [visitorResult, overviewResult, quotesResult, campaignsResult, earningsResult, pageSettingsResult, sessionResult] = await Promise.all([
      api.get<VisitorAnalyticsResponse>(`/api/social/creator-page/visitors?days=${days}`),
      api.get<OverviewResponse>('/api/social/creator-page/overview'),
      api.get<QuoteListResponse>('/api/social/custom-quotes/creator'),
      api.get<CampaignResponse>('/api/social/creator-page/campaigns'),
      api.get<EarningsResponse>('/api/social/creator-page/earnings'),
      api.get<{ success: boolean; data?: Record<string, unknown>; message?: string }>('/api/proxy/api/social/creator-page/settings'),
      api.get<AuthResponse>(AUTH_ENDPOINTS.checkSession),
    ]);

    if (overviewResult.ok && overviewResult.data.success && overviewResult.data.data) {
      setOverview(overviewResult.data.data);
    }
    if (quotesResult.ok && quotesResult.data.success && quotesResult.data.data) {
      setQuotes(quotesResult.data.data);
    }
    if (campaignsResult.ok && campaignsResult.data.success && campaignsResult.data.data) {
      setCampaigns(campaignsResult.data.data);
    }
    if (earningsResult.ok && earningsResult.data.success && earningsResult.data.data) {
      setEarnings(earningsResult.data.data);
    }
    if (pageSettingsResult.ok && pageSettingsResult.data.success && pageSettingsResult.data.data) {
      const data = pageSettingsResult.data.data;
      const preferences = data.creatorPreferences as Partial<CreatorPreferences> | undefined;
      if (preferences) {
        setCreatorPreferences({
          payout: {
            method: preferences.payout?.method === 'bank' ? 'bank' : 'momo',
            accountName: preferences.payout?.accountName || '',
            phoneNumber: preferences.payout?.phoneNumber || '',
            bankName: preferences.payout?.bankName || '',
            accountNumber: preferences.payout?.accountNumber || '',
          },
          notifications: {
            quoteRequests: preferences.notifications?.quoteRequests !== false,
            campaignUpdates: preferences.notifications?.campaignUpdates !== false,
            payoutUpdates: preferences.notifications?.payoutUpdates !== false,
          },
          pauseBookings: preferences.pauseBookings === true,
        });
      }
      if (typeof data.slug === 'string') setHandle(data.slug.replace(/^@+/, ''));
    }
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

  const submitQuote = async (action: 'Accept' | 'Counter') => {
    if (!drawerQuote) return;
    const creatorAmount = Number(quoteAmount);
    const transport = Number(transportAmount || 0);
    if (!Number.isFinite(creatorAmount) || creatorAmount <= 0) {
      setRequestMessage('Enter a creator amount greater than zero.');
      return;
    }
    setRequestBusy(true);
    setRequestMessage('');
    const result = await api.post<{ success: boolean; message?: string }>(
      `/api/social/custom-quotes/${drawerQuote.id}/quote`,
      {
        creator_amount: creatorAmount,
        transport_included: transport === 0,
        transport_amount: transport,
      },
    );
    if (!result.ok || !result.data.success) {
      setRequestMessage(result.ok
        ? result.data.message || 'Could not send this quote. Please retry.'
        : result.error.message);
    } else {
      setRequestMessage(action === 'Counter'
        ? 'Counter offer sent.'
        : 'Quote sent. The advertiser can now review it.');
      await loadData();
      setQuoteAction(null);
    }
    setRequestBusy(false);
  };

  const declineRequest = async () => {
    if (!drawerQuote) return;
    setRequestBusy(true);
    setRequestMessage('');
    const result = await api.post<{ success: boolean; message?: string }>(
      `/api/social/custom-quotes/${drawerQuote.id}/decline`,
      {},
    );
    if (!result.ok || !result.data.success) {
      setRequestMessage(result.ok
        ? result.data.message || 'Could not decline this request. Please retry.'
        : result.error.message);
    } else {
      setDrawerQuote(null);
      await loadData();
    }
    setRequestBusy(false);
  };

  const submitCampaignProof = async (campaign: Campaign) => {
    const publishedUrl = proofUrl.trim();
    if (!/^https?:\/\//i.test(publishedUrl)) {
      setProofMessage('Enter a complete published link beginning with http or https.');
      return;
    }
    setProofBusy(true);
    setProofMessage('');
    let path = '';
    let body: Record<string, unknown> = { videoUrl: publishedUrl };
    if (campaign.platform === 'YouTube') {
      if (!campaign.postId) {
        setProofBusy(false);
        setProofMessage('This campaign is paid, but a processed post is not available yet.');
        return;
      }
      path = `/api/proxy/api/social/post-ad/youtube/confirm/${campaign.postId}`;
    } else if (campaign.platform === 'TikTok') {
      const numericId = campaign.id.replace(/^tiktok-/, '');
      path = `/api/proxy/api/social/tiktok/sponsorships/${numericId}/submit`;
      body = { videoUrl: publishedUrl, linkAdded: true };
    } else {
      setProofBusy(false);
      setProofMessage('Proof submission for this campaign will be available with its campaign workflow.');
      return;
    }
    const result = await api.post<{ success: boolean; message?: string }>(path, body);
    if (!result.ok || !result.data.success) {
      setProofMessage(result.ok
        ? result.data.message || 'Could not submit proof. Please retry.'
        : result.error.message);
    } else {
      setProofMessage('Proof submitted. Your campaign is now being tracked.');
      setProofUrl('');
      await loadData();
    }
    setProofBusy(false);
  };

  const saveCreatorPreferences = async () => {
    setSettingsBusy(true);
    setSettingsMessage('');
    const current = await api.get<{ success: boolean; data?: Record<string, unknown>; message?: string }>(
      '/api/proxy/api/social/creator-page/settings',
    );
    if (!current.ok || !current.data.success || !current.data.data) {
      setSettingsMessage(current.ok
        ? current.data.message || 'Could not load your current page settings.'
        : current.error.message);
      setSettingsBusy(false);
      return;
    }
    const data = current.data.data;
    const {
      bio,
      slug,
      creatorPreferences: _ignoredPreferences,
      ...existingSettings
    } = data;
    const result = await api.put<{ success: boolean; message?: string }>(
      '/api/proxy/api/social/creator-page/settings',
      {
        bio: typeof bio === 'string' ? bio : '',
        settings: {
          ...existingSettings,
          creatorPreferences,
        },
      },
    );
    if (!result.ok || !result.data.success) {
      setSettingsMessage(result.ok
        ? result.data.message || 'Could not save settings. Please retry.'
        : result.error.message);
    } else {
      setSettingsMessage('Payout and booking preferences saved.');
      await loadData();
    }
    setSettingsBusy(false);
  };

  if (activeTab === 'Overview') {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-4 pb-8">
        <TabNavigation activeTab={activeTab} onSelect={setActiveTab} />
        <section className="flex items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-main">Overview</h1>
            <p className="mt-1 text-sm text-subtle">A control room for the creator work around your Yepper page.</p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="min-h-11 shrink-0 rounded-lg border border-border px-3 text-sm font-medium text-main hover:bg-surface-3 disabled:opacity-60"
          >
            Refresh
          </button>
        </section>
        <CreatorPricing onConnect={() => setActiveTab('Accounts')} />
        {error && (
          <div className={CARD_CLASS} role="alert">
            <p className="text-sm text-main">{error}</p>
            <button type="button" onClick={() => void loadData()} className="mt-3 min-h-11 rounded-lg border border-border px-4 text-sm font-medium text-main hover:bg-surface-3">
              Retry
            </button>
          </div>
        )}
        {loading && !overview ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[1, 2, 3, 4].map((item) => <SkeletonCard key={item} />)}
          </div>
        ) : (
          <>
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Creator overview totals">
              <ComparisonStatCard label="Earnings this month" value={`RWF ${Number(overview?.earningsThisMonth || 0).toLocaleString('en-US')}`} current={overview?.earningsThisMonth || 0} previous={overview?.previousEarnings || 0} />
              <ComparisonStatCard label="Link visits" value={overview?.linkVisits || 0} current={overview?.linkVisits || 0} previous={overview?.previousLinkVisits || 0} />
              <ComparisonStatCard label="Booking requests" value={overview?.bookingRequests || 0} current={overview?.bookingRequests || 0} previous={overview?.previousBookingRequests || 0} />
              <ComparisonStatCard label="Paid campaigns" value={overview?.paidCampaigns || 0} current={overview?.paidCampaigns || 0} previous={overview?.previousPaidCampaigns || 0} />
            </section>
            <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
              <div className={CARD_CLASS}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-main">Last 30 days</h2>
                    <p className="mt-1 text-xs text-subtle">Visits and quote requests over time</p>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-subtle">
                    <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-coral" />Visits</span>
                    <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-[var(--yp-info)]" />Requests</span>
                  </div>
                </div>
                <OverviewChart chart={overview?.chart || []} />
              </div>
              <aside className={CARD_CLASS} aria-label="Action needed">
                <h2 className="font-semibold text-main">Action needed</h2>
                <div className="mt-3 space-y-3">
                  <ActionRow count={overview?.actions.newRequests || 0} label="new quote request" onClick={() => setActiveTab('Requests')} />
                  <ActionRow count={overview?.actions.adsToPublish || 0} label="ad waiting to publish" />
                  <ActionRow count={overview?.actions.missingProof || 0} label="missing proof link" />
                  <ActionRow count={overview?.actions.payoutAvailable ? 1 : 0} label="payout available" />
                </div>
              </aside>
            </section>
          </>
        )}
      </div>
    );
  }

  if (activeTab === 'Requests') {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-4 pb-8">
        <TabNavigation activeTab={activeTab} onSelect={setActiveTab} />
        <section>
          <h1 className="text-xl font-semibold text-main">Requests</h1>
          <p className="mt-1 text-sm text-subtle">Review briefs, send quotes, and track advertiser decisions.</p>
        </section>
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((item) => <SkeletonCard key={item} />)}
          </div>
        ) : quotes.length === 0 ? (
          <div className={`${CARD_CLASS} text-center`}>
            <h2 className="font-semibold text-main">No quote requests yet</h2>
            <p className="mt-1 text-sm text-subtle">Share your public link where brands can discover your packages.</p>
            <button type="button" onClick={() => setActiveTab('Visitors')} className="mt-4 min-h-11 rounded-lg border border-border px-4 text-sm font-medium text-main hover:bg-surface-3">
              View link options
            </button>
          </div>
        ) : (
          <>
            <div className="hidden overflow-hidden rounded-xl border border-border md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-surface-2 text-xs text-subtle">
                  <tr>
                    {['Business', 'Package', 'Platform', 'Date', 'Budget', 'Status', ''].map((header) => (
                      <th key={header} className="px-3 py-3 font-medium">{header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {quotes.map((quote) => (
                    <tr key={quote.id} className="border-t border-border hover:bg-surface-2">
                      <td className="px-3 py-3 font-medium text-main">{quote.business_name || quote.advertiser_name || 'Brand'}</td>
                      <td className="px-3 py-3 text-subtle">{serviceLabel(quote.service_type)}</td>
                      <td className="px-3 py-3 capitalize text-subtle">{quote.platform}</td>
                      <td className="px-3 py-3 text-subtle">{new Date(quote.created_at).toLocaleDateString()}</td>
                      <td className="px-3 py-3 tabular-nums text-subtle">{quote.advertiser_total ? `RWF ${Number(quote.advertiser_total).toLocaleString('en-US')}` : 'To quote'}</td>
                      <td className="px-3 py-3"><StatusPill status={quote.status} /></td>
                      <td className="px-3 py-3 text-right">
                        <button type="button" onClick={() => openQuoteDrawer(quote, setDrawerQuote, setQuoteAmount, setTransportAmount, setQuoteAction, setRequestMessage)} className="min-h-11 rounded-lg border border-border px-3 text-sm font-medium text-main hover:bg-surface-3">Open</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-3 md:hidden">
              {quotes.map((quote) => (
                <button key={quote.id} type="button" onClick={() => openQuoteDrawer(quote, setDrawerQuote, setQuoteAmount, setTransportAmount, setQuoteAction, setRequestMessage)} className="w-full rounded-xl border border-border bg-surface-2 p-4 text-left">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-main">{quote.business_name || quote.advertiser_name || 'Brand'}</p>
                      <p className="mt-1 text-sm text-subtle">{serviceLabel(quote.service_type)} · {quote.platform}</p>
                    </div>
                    <StatusPill status={quote.status} />
                  </div>
                  <div className="mt-3 flex justify-between text-sm text-subtle">
                    <span>{new Date(quote.created_at).toLocaleDateString()}</span>
                    <span>{quote.advertiser_total ? `RWF ${Number(quote.advertiser_total).toLocaleString('en-US')}` : 'To quote'}</span>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
        {drawerQuote && (
          <div className="fixed inset-0 z-[80] flex justify-end" role="dialog" aria-modal="true" aria-label="Quote request details">
            <button type="button" aria-label="Close request drawer" className="absolute inset-0 bg-black/35" onClick={() => setDrawerQuote(null)} />
            <aside className="relative h-full w-full max-w-md overflow-y-auto border-l border-border bg-surface-1 p-5 text-main sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-subtle">Quote request #{drawerQuote.id}</p>
                  <h2 className="mt-1 text-xl font-semibold">{drawerQuote.business_name || drawerQuote.advertiser_name || 'Brand'}</h2>
                </div>
                <button type="button" onClick={() => setDrawerQuote(null)} className="min-h-11 rounded-lg border border-border px-3 text-sm text-main hover:bg-surface-3">Close</button>
              </div>
              <div className="mt-5 space-y-4">
                <BriefRow label="Package" value={serviceLabel(drawerQuote.service_type)} />
                <BriefRow label="Platform" value={drawerQuote.platform} />
                <BriefRow label="Location" value={drawerQuote.business_location} />
                {drawerQuote.contact_phone && (
                  <div>
                    <p className="text-xs text-subtle">Phone number</p>
                    <a href={`tel:${drawerQuote.contact_phone}`} className="mt-1 inline-block text-sm font-medium text-main underline">
                      {drawerQuote.contact_phone}
                    </a>
                  </div>
                )}
                <BriefRow label="Preferred dates" value={drawerQuote.preferred_dates} />
                <BriefRow label="Brief" value={drawerQuote.brief} />
                {drawerQuote.destination_url && <BriefRow label="Destination" value={drawerQuote.destination_url} />}
                {drawerQuote.google_maps_link && <BriefRow label="Google Maps" value={drawerQuote.google_maps_link} />}
              </div>
              {drawerQuote.status === 'requested' ? (
                <div className="mt-6 space-y-3 border-t border-border pt-5">
                  <p className="text-sm text-subtle">{quoteAction === 'Counter' ? 'Send a counter offer.' : 'Send a clear quote to the advertiser.'}</p>
                  <label className="block text-sm text-main">
                    Creator amount
                    <input type="number" min="1" value={quoteAmount} onChange={(event) => setQuoteAmount(event.target.value)} className="mt-1.5 min-h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-main outline-none focus:ring-2 focus:ring-coral" />
                  </label>
                  <label className="block text-sm text-main">
                    Transport amount
                    <input type="number" min="0" value={transportAmount} onChange={(event) => setTransportAmount(event.target.value)} className="mt-1.5 min-h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-main outline-none focus:ring-2 focus:ring-coral" />
                  </label>
                  {requestMessage && <p className="text-sm text-subtle" aria-live="polite">{requestMessage}</p>}
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" disabled={requestBusy} onClick={() => { void submitQuote('Accept'); }} className="min-h-11 rounded-lg border border-border bg-surface-3 px-3 text-sm font-semibold text-main disabled:opacity-60">
                      Accept
                    </button>
                    <button type="button" disabled={requestBusy} onClick={() => { void submitQuote('Counter'); }} className="min-h-11 rounded-lg border border-border px-3 text-sm font-semibold text-main hover:bg-surface-3 disabled:opacity-60">
                      Counter
                    </button>
                  </div>
                  <button type="button" disabled={requestBusy} onClick={() => void declineRequest()} className="min-h-11 w-full rounded-lg border border-border px-3 text-sm font-medium text-subtle hover:bg-surface-3 disabled:opacity-60">
                    Decline
                  </button>
                </div>
              ) : (
                <div className="mt-6 border-t border-border pt-5">
                  <StatusPill status={drawerQuote.status} />
                  {requestMessage && <p className="mt-3 text-sm text-subtle">{requestMessage}</p>}
                </div>
              )}
            </aside>
          </div>
        )}
      </div>
    );
  }

  if (activeTab === 'Campaigns') {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-4 pb-8">
        <TabNavigation activeTab={activeTab} onSelect={setActiveTab} />
        <section>
          <h1 className="text-xl font-semibold text-main">Campaigns</h1>
          <p className="mt-1 text-sm text-subtle">Move paid work from brief to a submitted proof link.</p>
        </section>
        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((item) => <SkeletonCard key={item} />)}
          </div>
        ) : campaigns.length === 0 ? (
          <div className={`${CARD_CLASS} text-center`}>
            <h2 className="font-semibold text-main">No paid campaigns yet</h2>
            <p className="mt-1 text-sm text-subtle">Accepted and paid brand work will appear here automatically.</p>
            <button type="button" onClick={() => setActiveTab('Requests')} className="mt-4 min-h-11 rounded-lg border border-border px-4 text-sm font-medium text-main hover:bg-surface-3">
              Review requests
            </button>
          </div>
        ) : (
          <section className="grid gap-4 lg:grid-cols-2">
            {campaigns.map((campaign) => (
              <article key={campaign.id} className={CARD_CLASS}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-subtle">{campaign.platform}</p>
                    <h2 className="mt-1 font-semibold text-main">{campaign.brand}</h2>
                  </div>
                  <StatusPill status={campaign.status === 'proof_submitted' ? 'posted' : campaign.status === 'completed' ? 'completed' : campaign.status === 'published' ? 'paid' : 'requested'} />
                </div>
                {campaign.brief && <p className="mt-3 text-sm leading-6 text-subtle">{campaign.brief}</p>}
                <CampaignStepper status={campaign.status} />
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-lg border border-border px-3 py-2.5">
                    <dt className="text-xs text-subtle">Tracking ID</dt>
                    <dd className="mt-1 break-all text-main">{campaign.trackingId || 'Assigned after payment'}</dd>
                  </div>
                  <div className="rounded-lg border border-border px-3 py-2.5">
                    <dt className="text-xs text-subtle">Assets</dt>
                    <dd className="mt-1">
                      {campaign.assets.length ? (
                        campaign.assets.map((asset, index) => (
                          <a key={asset} href={asset} target="_blank" rel="noopener noreferrer" className="block break-all underline underline-offset-2 text-main">
                            Download brand asset {index + 1}
                          </a>
                        ))
                      ) : (
                        <span className="text-subtle">No upload yet</span>
                      )}
                    </dd>
                  </div>
                </dl>
                {campaign.status !== 'completed' && (
                  <div className="mt-4 border-t border-border pt-4">
                    <label className="block text-sm text-main">
                      Published link
                      <input
                        type="url"
                        value={proofUrl}
                        onChange={(event) => setProofUrl(event.target.value)}
                        placeholder="https://..."
                        className="mt-1.5 min-h-11 w-full rounded-lg border border-border bg-surface-1 px-3 text-main outline-none placeholder:text-subtle focus:ring-2 focus:ring-coral"
                      />
                    </label>
                    {proofMessage && <p className="mt-2 text-sm text-subtle" aria-live="polite">{proofMessage}</p>}
                    <button
                      type="button"
                      disabled={proofBusy}
                      onClick={() => void submitCampaignProof(campaign)}
                      className="mt-3 min-h-11 w-full rounded-lg border border-border bg-surface-3 px-4 text-sm font-semibold text-main disabled:opacity-60"
                    >
                      {proofBusy ? 'Submitting proof…' : 'Submit proof'}
                    </button>
                  </div>
                )}
              </article>
            ))}
          </section>
        )}
      </div>
    );
  }

  if (activeTab === 'Earnings') {
    const downloadCsv = () => {
      const rows = earnings?.ledger || [];
      const header = ['Date', 'Brand', 'Campaign', 'Gross', 'Yepper fee', 'Creator net', 'Status'];
      const csv = [
        header,
        ...rows.map((row) => [
          new Date(row.date).toISOString().slice(0, 10),
          row.brand,
          row.campaign,
          row.gross,
          row.fee,
          row.net,
          row.status,
        ]),
      ].map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\n');
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'yepper-earnings.csv';
      anchor.click();
      URL.revokeObjectURL(url);
    };

    return (
      <div className="mx-auto w-full max-w-5xl space-y-4 pb-8">
        <TabNavigation activeTab={activeTab} onSelect={setActiveTab} />
        <section className="flex items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-main">Earnings</h1>
            <p className="mt-1 text-sm text-subtle">See what brands paid and what is ready to withdraw.</p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={downloadCsv} className="min-h-11 rounded-lg border border-border px-3 text-sm font-medium text-main hover:bg-surface-3">
              Download CSV
            </button>
            <button type="button" onClick={() => { window.location.href = '/?panel=wallet'; }} className="min-h-11 rounded-lg border border-border bg-surface-3 px-3 text-sm font-semibold text-main">
              Request payout
            </button>
          </div>
        </section>
        {loading && !earnings ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            {[1, 2, 3].map((item) => <SkeletonCard key={item} />)}
          </div>
        ) : (
          <>
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-3" aria-label="Earnings totals">
              <StatCard label="Available" value={formatRwf(earnings?.available || 0)} />
              <StatCard label="Pending" value={formatRwf(earnings?.pending || 0)} />
              <StatCard label="Paid out" value={formatRwf(earnings?.paidOut || 0)} />
            </section>
            <section className={CARD_CLASS}>
              <h2 className="font-semibold text-main">Payment ledger</h2>
              {earnings?.ledger.length ? (
                <>
                  <div className="mt-4 hidden overflow-x-auto md:block">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead className="text-xs text-subtle">
                        <tr>
                          {['Date', 'Brand', 'Campaign', 'Gross', 'Yepper fee', 'Creator net', 'Status'].map((header) => (
                            <th key={header} className="border-b border-border px-2 py-3 font-medium">{header}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {earnings.ledger.map((row) => (
                          <tr key={row.id} className="border-b border-border last:border-b-0">
                            <td className="px-2 py-3 text-subtle">{new Date(row.date).toLocaleDateString()}</td>
                            <td className="px-2 py-3 font-medium text-main">{row.brand}</td>
                            <td className="px-2 py-3 text-subtle">{row.campaign}</td>
                            <td className="px-2 py-3 tabular-nums text-main">{formatRwf(row.gross)}</td>
                            <td className="px-2 py-3 tabular-nums text-subtle">{formatRwf(row.fee)}</td>
                            <td className="px-2 py-3 tabular-nums font-medium text-main">{formatRwf(row.net)}</td>
                            <td className="px-2 py-3"><EarningsPill status={row.status} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-4 space-y-3 md:hidden">
                    {earnings.ledger.map((row) => (
                      <article key={row.id} className="rounded-lg border border-border p-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold text-main">{row.brand}</p>
                            <p className="mt-1 text-sm text-subtle">{row.campaign}</p>
                          </div>
                          <EarningsPill status={row.status} />
                        </div>
                        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                          <div><dt className="text-xs text-subtle">Gross</dt><dd className="text-main">{formatRwf(row.gross)}</dd></div>
                          <div><dt className="text-xs text-subtle">Creator net</dt><dd className="font-medium text-main">{formatRwf(row.net)}</dd></div>
                        </dl>
                      </article>
                    ))}
                  </div>
                </>
              ) : (
                <p className="mt-4 text-sm text-subtle">No payments yet. Completed brand work will appear here.</p>
              )}
            </section>
            <section className={CARD_CLASS}>
              <h2 className="font-semibold text-main">Payout history</h2>
              {earnings?.payouts.length ? (
                <ul className="mt-3 divide-y divide-border">
                  {earnings.payouts.map((payout) => (
                    <li key={payout.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                      <span className="text-main">{formatRwf(payout.amount)}</span>
                      <span className="text-subtle">{payout.status} · {new Date(payout.createdAt).toLocaleDateString()}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-subtle">No payout requests yet. A payout appears here after you request it.</p>
              )}
            </section>
          </>
        )}
      </div>
    );
  }

  if (activeTab === 'dapY') {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-4 pb-8">
        <TabNavigation activeTab={activeTab} onSelect={setActiveTab} />
        <DapyList onCreate={() => stage?.openDapy()} />
      </div>
    );
  }

  if (activeTab === 'My page') {
    const publicLink = handle
      ? new URL(`/${encodeURIComponent(handle)}`, process.env.NEXT_PUBLIC_APP_URL || 'https://yepper.cc')
      : null;
    const copyPageLink = async () => {
      if (!publicLink) {
        setPageMessage('Add a creator handle before copying your page link.');
        return;
      }
      try {
        await navigator.clipboard.writeText(publicLink.toString());
        setPageMessage('Your Yepper page link is copied.');
      } catch {
        setPageMessage(publicLink.toString());
      }
    };
    const copyCaption = async () => {
      const caption = publicLink
        ? `See my creator page and book a campaign: ${publicLink.toString()}`
        : 'See my creator page on Yepper.';
      try {
        await navigator.clipboard.writeText(caption);
        setPageMessage('Caption text is copied.');
      } catch {
        setPageMessage(caption);
      }
    };
    return (
      <div className="mx-auto w-full max-w-5xl space-y-4 pb-8">
        <TabNavigation activeTab={activeTab} onSelect={setActiveTab} />
        <section className="flex items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-main">My page</h1>
            <p className="mt-1 text-sm text-subtle">Edit what brands see and share before they send a request.</p>
          </div>
          {publicLink && (
            <a href={publicLink.toString()} target="_blank" rel="noopener noreferrer" className="min-h-11 shrink-0 rounded-lg border border-border px-3 py-2.5 text-sm font-medium text-main hover:bg-surface-3">
              Open public page
            </a>
          )}
        </section>
        <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
          <div className={CARD_CLASS}>
            <h2 className="font-semibold text-main">Share</h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <button type="button" onClick={() => void copyPageLink()} className="min-h-11 rounded-lg border border-border px-3 text-sm font-medium text-main hover:bg-surface-3">Copy my link</button>
              <button type="button" onClick={() => void copyCaption()} className="min-h-11 rounded-lg border border-border px-3 text-sm font-medium text-main hover:bg-surface-3">Copy caption text</button>
            </div>
            {pageMessage && <p className="mt-3 break-all text-sm text-subtle" aria-live="polite">{pageMessage}</p>}
          </div>
          {publicLink && (
            <div className={CARD_CLASS}>
              <h2 className="font-semibold text-main">QR code</h2>
              <div className="mx-auto mt-3 w-fit rounded-lg bg-white p-2">
                <BrandedQrCode
                  value={publicLink.toString()}
                  centerImage={stage?.user?.avatar}
                  centerLabel={stage?.user?.name || handle}
                  size={176}
                  title="QR code for your creator page"
                />
              </div>
            </div>
          )}
        </section>
        <section className={CARD_CLASS}>
          <h2 className="font-semibold text-main">Live page preview</h2>
          <p className="mt-1 text-sm text-subtle">Saving in the editor below updates the public page. Open the public page to confirm its full layout.</p>
        </section>
        <CreatorPricing onConnect={() => setActiveTab('Accounts')} />
        <div className="rounded-xl border border-border bg-surface-2 p-4 sm:p-5">
          <CreatorPublicPageSettings />
        </div>
      </div>
    );
  }

  if (activeTab === 'Settings') {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-4 pb-8">
        <TabNavigation activeTab={activeTab} onSelect={setActiveTab} />
        <section>
          <h1 className="text-xl font-semibold text-main">Settings</h1>
          <p className="mt-1 text-sm text-subtle">Control payouts, notifications, and booking availability.</p>
        </section>
        <section className={`${CARD_CLASS} space-y-5`}>
          <div>
            <h2 className="font-semibold text-main">Payout details</h2>
            <p className="mt-1 text-sm text-subtle">Choose MoMo or a bank account for future payout requests.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm text-main">
              Account holder
              <input value={creatorPreferences.payout.accountName} onChange={(event) => setCreatorPreferences((current) => ({ ...current, payout: { ...current.payout, accountName: event.target.value } }))} className="mt-1.5 min-h-11 w-full rounded-lg border border-border bg-surface-1 px-3 text-main outline-none focus:ring-2 focus:ring-coral" />
            </label>
            <label className="block text-sm text-main">
              Payout method
              <select value={creatorPreferences.payout.method} onChange={(event) => setCreatorPreferences((current) => ({ ...current, payout: { ...current.payout, method: event.target.value === 'bank' ? 'bank' : 'momo' } }))} className="mt-1.5 min-h-11 w-full rounded-lg border border-border bg-surface-1 px-3 text-main outline-none focus:ring-2 focus:ring-coral">
                <option value="momo">MoMo</option>
                <option value="bank">Bank account</option>
              </select>
            </label>
            {creatorPreferences.payout.method === 'momo' ? (
              <label className="block text-sm text-main sm:col-span-2">
                MoMo phone number
                <input value={creatorPreferences.payout.phoneNumber} onChange={(event) => setCreatorPreferences((current) => ({ ...current, payout: { ...current.payout, phoneNumber: event.target.value } }))} placeholder="+250 ..." className="mt-1.5 min-h-11 w-full rounded-lg border border-border bg-surface-1 px-3 text-main outline-none placeholder:text-subtle focus:ring-2 focus:ring-coral" />
              </label>
            ) : (
              <>
                <label className="block text-sm text-main">
                  Bank name
                  <input value={creatorPreferences.payout.bankName} onChange={(event) => setCreatorPreferences((current) => ({ ...current, payout: { ...current.payout, bankName: event.target.value } }))} className="mt-1.5 min-h-11 w-full rounded-lg border border-border bg-surface-1 px-3 text-main outline-none focus:ring-2 focus:ring-coral" />
                </label>
                <label className="block text-sm text-main">
                  Account number
                  <input value={creatorPreferences.payout.accountNumber} onChange={(event) => setCreatorPreferences((current) => ({ ...current, payout: { ...current.payout, accountNumber: event.target.value } }))} className="mt-1.5 min-h-11 w-full rounded-lg border border-border bg-surface-1 px-3 text-main outline-none focus:ring-2 focus:ring-coral" />
                </label>
              </>
            )}
          </div>
        </section>
        <section className={CARD_CLASS}>
          <h2 className="font-semibold text-main">Notifications</h2>
          <div className="mt-3 space-y-2">
            {([
              ['quoteRequests', 'New quote requests'],
              ['campaignUpdates', 'Campaign updates'],
              ['payoutUpdates', 'Payout updates'],
            ] as const).map(([key, label]) => (
              <label key={key} className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border px-3 text-sm text-main">
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={creatorPreferences.notifications[key]}
                  onChange={(event) => setCreatorPreferences((current) => ({ ...current, notifications: { ...current.notifications, [key]: event.target.checked } }))}
                  className="h-5 w-5"
                />
              </label>
            ))}
          </div>
        </section>
        <section className={CARD_CLASS}>
          <label className="flex min-h-11 items-center justify-between gap-3">
            <span>
              <span className="block font-semibold text-main">Pause bookings</span>
              <span className="mt-1 block text-sm text-subtle">Keep your page visible while stopping new booking requests.</span>
            </span>
            <input type="checkbox" checked={creatorPreferences.pauseBookings} onChange={(event) => setCreatorPreferences((current) => ({ ...current, pauseBookings: event.target.checked }))} className="h-5 w-5 shrink-0" />
          </label>
        </section>
        {settingsMessage && <p className="text-sm text-subtle" aria-live="polite">{settingsMessage}</p>}
        <button type="button" disabled={settingsBusy} onClick={() => void saveCreatorPreferences()} className="min-h-11 rounded-lg border border-border bg-surface-3 px-5 text-sm font-semibold text-main disabled:opacity-60">
          {settingsBusy ? 'Saving…' : 'Save settings'}
        </button>
      </div>
    );
  }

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

function openQuoteDrawer(
  quote: QuoteRequest,
  setDrawerQuote: (quote: QuoteRequest | null) => void,
  setQuoteAmount: (value: string) => void,
  setTransportAmount: (value: string) => void,
  setQuoteAction: (value: 'Accept' | 'Counter' | null) => void,
  setRequestMessage: (value: string) => void,
) {
  setDrawerQuote(quote);
  setQuoteAmount(quote.creator_amount ? String(quote.creator_amount) : '');
  setTransportAmount(quote.transport_amount ? String(quote.transport_amount) : '');
  setQuoteAction(null);
  setRequestMessage('');
}

function ComparisonStatCard({
  label,
  value,
  current,
  previous,
}: {
  label: string;
  value: number | string;
  current: number;
  previous: number;
}) {
  const difference = previous === 0
    ? (current > 0 ? 'New activity this month' : 'No change')
    : `${current >= previous ? '+' : ''}${Math.round(((current - previous) / previous) * 100)}% vs previous 30 days`;
  return (
    <div className={CARD_CLASS}>
      <p className="text-sm text-subtle">{label}</p>
      <p className="mt-2 text-xl font-semibold tabular-nums text-main sm:text-2xl">{value}</p>
      <p className="mt-2 text-xs text-subtle">{difference}</p>
    </div>
  );
}

function OverviewChart({ chart }: { chart: Array<{ date: string; visits: number; requests: number }> }) {
  if (!chart.length) {
    return <p className="mt-8 text-sm text-subtle">No analytics yet. Share your public link to begin collecting activity.</p>;
  }
  const width = 720;
  const height = 220;
  const padding = 18;
  const maxValue = Math.max(1, ...chart.flatMap((item) => [item.visits, item.requests]));
  const point = (value: number, index: number) => {
    const x = padding + (index / Math.max(1, chart.length - 1)) * (width - padding * 2);
    const y = height - padding - (value / maxValue) * (height - padding * 2);
    return `${x},${y}`;
  };
  const visitPoints = chart.map((item, index) => point(item.visits, index)).join(' ');
  const requestPoints = chart.map((item, index) => point(item.requests, index)).join(' ');

  return (
    <div className="mt-5 overflow-hidden" aria-label="Visits and requests for the last 30 days">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" className="h-56 w-full">
        {[0.25, 0.5, 0.75, 1].map((ratio) => (
          <line
            key={ratio}
            x1={padding}
            x2={width - padding}
            y1={height - padding - ratio * (height - padding * 2)}
            y2={height - padding - ratio * (height - padding * 2)}
            stroke="var(--color-border)"
            strokeWidth="1"
          />
        ))}
        <polyline fill="none" stroke="var(--color-coral)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={visitPoints} />
        <polyline fill="none" stroke="var(--yp-info)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={requestPoints} />
      </svg>
    </div>
  );
}

function ActionRow({ count, label, onClick }: { count: number; label: string; onClick?: () => void }) {
  const content = (
    <>
      <span className="flex h-7 min-w-7 items-center justify-center rounded-full border border-border px-1.5 text-xs tabular-nums text-main">{count}</span>
      <span className="text-sm text-main">{count === 1 ? label : `${label}${label.endsWith('s') ? '' : 's'}`}</span>
    </>
  );
  if (!onClick) {
    return <div className="flex items-center gap-3 rounded-lg border border-border px-3 py-2">{content}</div>;
  }
  return (
    <button type="button" onClick={onClick} className="flex min-h-11 w-full items-center gap-3 rounded-lg border border-border px-3 py-2 text-left hover:bg-surface-3">
      {content}
    </button>
  );
}

function BriefRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border px-3 py-3">
      <p className="text-xs text-subtle">{label}</p>
      {/^https?:\/\//i.test(value)
        ? <a href={value} target="_blank" rel="noopener noreferrer" className="mt-1 block break-all text-sm text-main underline underline-offset-2">{value}</a>
        : <p className="mt-1 whitespace-pre-wrap break-words text-sm text-main">{value}</p>}
    </div>
  );
}

function StatusPill({ status }: { status: QuoteRequest['status'] }) {
  const labels: Record<QuoteRequest['status'], string> = {
    requested: 'New',
    quoted: 'Quote sent',
    accepted: 'Accepted',
    paid: 'Accepted',
    posted: 'Accepted',
    completed: 'Completed',
    declined: 'Declined',
    expired: 'Expired',
  };
  const tone = status === 'declined' || status === 'expired'
    ? 'border-border bg-surface-3 text-subtle'
    : status === 'accepted' || status === 'paid' || status === 'posted' || status === 'completed'
      ? 'border-[color:var(--yp-success)]/30 bg-[var(--yp-success)]/10 text-main'
      : 'border-[color:var(--yp-info)]/30 bg-[var(--yp-info)]/10 text-main';
  return <span className={`inline-flex min-h-7 items-center rounded-full border px-2.5 text-xs font-medium ${tone}`}>{labels[status]}</span>;
}

function serviceLabel(service: string) {
  const labels: Record<string, string> = {
    brand_visit: 'Brand visit',
    business_location_filming: 'Location filming',
    professional_production: 'Professional production',
    multi_location_shoot: 'Multi-location shoot',
    prepared_product_demo: 'Product demo',
    event_coverage: 'Event coverage',
    custom_campaign: 'Custom campaign',
  };
  return labels[service] || 'Custom campaign';
}

function formatRwf(value: number) {
  return `RWF ${Number(value || 0).toLocaleString('en-US')}`;
}

function CampaignStepper({ status }: { status: Campaign['status'] }) {
  const steps: Array<{ key: Campaign['status']; label: string }> = [
    { key: 'paid', label: 'Paid' },
    { key: 'approved', label: 'Brief received' },
    { key: 'approved', label: 'Content approved' },
    { key: 'published', label: 'Published' },
    { key: 'proof_submitted', label: 'Proof submitted' },
    { key: 'completed', label: 'Completed' },
  ];
  const rank: Record<Campaign['status'], number> = {
    paid: 0,
    approved: 2,
    published: 3,
    proof_submitted: 4,
    completed: 5,
  };
  const current = rank[status];
  return (
    <ol className="mt-4 grid grid-cols-3 gap-2 text-xs sm:grid-cols-6">
      {steps.map((step, index) => (
        <li key={`${step.key}-${index}`} className="min-w-0">
          <span className={`block h-1.5 rounded-full ${index <= current ? 'bg-coral' : 'bg-surface-3'}`} />
          <span className={`mt-2 block leading-4 ${index <= current ? 'text-main' : 'text-subtle'}`}>{step.label}</span>
        </li>
      ))}
    </ol>
  );
}

function EarningsPill({ status }: { status: EarningsRow['status'] }) {
  const tone = status === 'Available' || status === 'Paid out'
    ? 'border-[color:var(--yp-success)]/30 bg-[var(--yp-success)]/10 text-main'
    : status === 'Paid by brand'
      ? 'border-[color:var(--yp-info)]/30 bg-[var(--yp-info)]/10 text-main'
      : 'border-border bg-surface-3 text-subtle';
  return <span className={`inline-flex min-h-7 items-center rounded-full border px-2.5 text-xs font-medium ${tone}`}>{status}</span>;
}

function TabNavigation({
  activeTab,
  onSelect,
}: {
  activeTab: ActiveTab;
  onSelect: (tab: ActiveTab) => void;
}) {
  return (
    <nav className="yp-scroll-row flex gap-1.5 overflow-x-auto rounded-full bg-glass p-1.5 ring-1 ring-hairline" aria-label="Creator dashboard tabs">
      {TABS.map((tab) => {
        const available = tab.label === 'Overview'
          || tab.label === 'Visitors'
          || tab.label === 'Requests'
          || tab.label === 'Campaigns'
          || tab.label === 'Earnings'
          || tab.label === 'dapY'
          || tab.label === 'My page'
          || tab.label === 'Settings'
          || tab.label === 'Accounts';
        const active = tab.label === activeTab;
        return (
          <button
            key={tab.label}
            type="button"
            disabled={!available}
            aria-current={active ? 'page' : undefined}
            title={!available ? `${tab.label} will be added in ${tab.phase}` : undefined}
            onClick={() => available && onSelect(tab.label as ActiveTab)}
            className={`h-10 shrink-0 rounded-full px-5 text-sm font-semibold transition-colors ${
              active
                ? 'bg-main text-background shadow-md'
                : available
                  ? 'text-subtle hover:bg-glass hover:text-main'
                  : 'cursor-not-allowed text-subtle/60'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}

function StatCard({ label, value }: { label: string; value: number | string }) {
  return (
    <div className={CARD_CLASS}>
      <p className="text-sm text-subtle">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-main">
        {typeof value === 'number' ? value.toLocaleString() : value}
      </p>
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
