'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import AdSpacesModal from '@/app/_components/home/AdSpacesModal';
import type { PublicCreator } from '@/app/_lib/public-home';
import type { PublicCreatorPageData, PublicCreatorPlatform } from '@/app/_lib/creator-public-page';
import { getToken } from '@/app/(adsense)/utils/token';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';

const SERVICE_OPTIONS = [
  ['brand_visit', 'Brand / business visit video'],
  ['business_location_filming', 'Business location filming'],
  ['professional_production', 'Professional production'],
  ['multi_location_shoot', 'Multi-location shoot'],
  ['prepared_product_demo', 'Prepared product demo'],
  ['event_coverage', 'Event coverage'],
  ['custom_campaign', 'Other custom campaign'],
] as const;

function formatCount(value: number) {
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

function toModalCreator(creator: PublicCreatorPageData, platform: PublicCreatorPlatform): PublicCreator {
  return {
    id: creator.id,
    provider: platform.platform === 'tiktok' ? 'tiktok' : 'youtube',
    profileUsername: creator.username,
    acceptsPayments: creator.acceptsPayments,
    username: platform.username || creator.username || creator.name,
    name: creator.name,
    avatar: platform.avatar || creator.avatar,
    whatTheyDo: creator.bio,
    channelName: platform.username || creator.name,
    channelUrl: platform.profileUrl,
    subscribers: platform.platform === 'youtube' ? platform.audienceCount : 0,
    followers: platform.platform === 'tiktok' ? platform.audienceCount : 0,
    startingPrice: platform.packages[0]?.monthlyPrice ?? null,
    totalViews: platform.totalViews,
    videos: platform.videos.map((video) => ({
      title: video.title,
      views: video.views,
      likes: video.likes,
      published_at: video.publishedAt,
      thumbnail: video.thumbnail,
      url: video.url,
      embedUrl: video.embedUrl,
    })),
    tiktokProfile: platform.tiktokProfile,
  };
}

export default function CreatorPublicPageClient({ creator }: { creator: PublicCreatorPageData }) {
  const router = useRouter();
  const [selectedPlatform, setSelectedPlatform] = useState<PublicCreatorPlatform | null>(null);
  const [quotePlatform, setQuotePlatform] = useState<PublicCreatorPlatform | null>(null);
  const [serviceType, setServiceType] = useState<string>('brand_visit');
  const [businessName, setBusinessName] = useState('');
  const [location, setLocation] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [preferredDates, setPreferredDates] = useState('');
  const [brief, setBrief] = useState('');
  const [destinationUrl, setDestinationUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [shareMessage, setShareMessage] = useState('');
  const [authenticated, setAuthenticated] = useState(false);
  const [campaignSource, setCampaignSource] = useState('direct');

  useEffect(() => {
    setAuthenticated(Boolean(getToken()));
    const params = new URLSearchParams(window.location.search);
    const sourceCandidate = (params.get('utm_campaign') || params.get('utm_source') || 'direct').trim();
    const source = /^[A-Za-z0-9._-]{1,100}$/.test(sourceCandidate) ? sourceCandidate : 'direct';
    setCampaignSource(source);
    const headers: HeadersInit = { 'Content-Type': 'application/json' };
    fetch(`${BACKEND_URL}/api/creators/public/${encodeURIComponent(creator.slug)}/views`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ campaign_source: source }),
      keepalive: true,
    }).catch((error) => console.error('[creator-page] Could not record page view:', error));

    const bookingPlatform = creator.platforms.find((account) => account.platform === params.get('bookPlatform'));
    if (bookingPlatform) setSelectedPlatform(bookingPlatform);
    const requestedQuotePlatform = creator.platforms.find((account) => account.platform === params.get('quotePlatform'));
    if (requestedQuotePlatform) setQuotePlatform(requestedQuotePlatform);
    const requestedService = params.get('quoteServiceType');
    if (requestedService && SERVICE_OPTIONS.some(([value]) => value === requestedService)) setServiceType(requestedService);
  }, [creator.platforms, creator.slug]);

  const loginFor = useCallback((platform?: string, quote = false) => {
    const returnUrl = new URL(window.location.href);
    if (platform) returnUrl.searchParams.set(quote ? 'quotePlatform' : 'bookPlatform', platform);
    router.push(`/login?from=${encodeURIComponent(`${returnUrl.pathname}${returnUrl.search}`)}`);
  }, [router]);

  const recordBookingIntent = useCallback(async (platform: PublicCreatorPlatform, service: string) => {
    const response = await fetch(`${BACKEND_URL}/api/creators/public/${encodeURIComponent(creator.slug)}/booking-intent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        campaign_source: campaignSource,
        platform: platform.platform,
        service_type: service,
      }),
    });
    if (!response.ok) console.error('[creator-page] Booking attribution could not be recorded');
  }, [campaignSource, creator.slug]);

  useEffect(() => {
    if (!authenticated || !selectedPlatform) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('bookPlatform') !== selectedPlatform.platform) return;
    url.searchParams.delete('bookPlatform');
    window.history.replaceState(null, '', url);
    recordBookingIntent(selectedPlatform, 'package')
      .catch((error) => console.error('[creator-page] Booking attribution failed:', error));
  }, [authenticated, recordBookingIntent, selectedPlatform]);

  const openPackages = (platform: PublicCreatorPlatform) => {
    if (platform.platform === 'instagram' || !creator.acceptsPayments) {
      setQuotePlatform(platform);
      document.getElementById('custom-quote-request')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (!authenticated) {
      loginFor(platform.platform);
      return;
    }
    recordBookingIntent(platform, 'package').catch((error) => console.error('[creator-page] Booking attribution failed:', error));
    setSelectedPlatform(platform);
  };

  const submitQuote = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const requestedPlatform = quotePlatform || creator.platforms[0];
    if (!requestedPlatform || submitting) return;
    if (!authenticated) {
      loginFor(requestedPlatform.platform, true);
      return;
    }
    setSubmitting(true);
    setMessage('');
    try {
      const response = await fetch(`${BACKEND_URL}/api/social/custom-quotes`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
        },
        body: JSON.stringify({
          creator_id: creator.id,
          platform: requestedPlatform.platform,
          service_type: serviceType,
          business_name: businessName || null,
          business_location: location,
          location_latitude: latitude || null,
          location_longitude: longitude || null,
          preferred_dates: preferredDates,
          brief,
          destination_url: destinationUrl || null,
          campaign_source: campaignSource,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) throw new Error(result.message || 'Could not send your quote request');
      setMessage('Quote request sent. The creator will reply in your Yepper dashboard.');
      setBusinessName('');
      setLocation('');
      setLatitude('');
      setLongitude('');
      setPreferredDates('');
      setBrief('');
      setDestinationUrl('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not send your quote request');
    } finally {
      setSubmitting(false);
    }
  };

  const shareProfile = async () => {
    const url = new URL(`/creator/${encodeURIComponent(creator.slug)}`, window.location.origin);
    url.searchParams.set('utm_campaign', 'creator-share');
    try {
      await navigator.clipboard.writeText(url.toString());
      setShareMessage('Share link copied');
    } catch {
      setShareMessage(url.toString());
    }
  };

  const activeProfilePlatform = quotePlatform || creator.platforms[0] || null;

  return (
    <main className="min-h-screen bg-(--color-bg) text-(--color-white)">
      <header className="border-b border-(--color-border) bg-(--color-surface-1)">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <Link href="/" className="text-lg font-black tracking-tight">yepper<span className="text-coral">.</span></Link>
          <div className="flex items-center gap-3">
            <button type="button" onClick={shareProfile} className="rounded-lg border border-(--color-border) px-3 py-2 text-sm font-semibold">Share profile</button>
            <Link href="/login" className="text-sm font-semibold text-(--color-muted) hover:text-(--color-white)">Log in</Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
        {shareMessage && <p role="status" className="mb-4 break-all text-sm text-(--color-muted)">{shareMessage}</p>}
        <section className="grid gap-6 rounded-2xl border border-(--color-border) bg-(--color-surface-1) p-5 sm:grid-cols-[auto_1fr_auto] sm:items-center sm:p-8">
          {creator.avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={creator.avatar} alt="" className="h-24 w-24 rounded-full object-cover" />
          ) : (
            <div className="flex h-24 w-24 items-center justify-center rounded-full bg-(--color-surface-3) text-3xl font-bold">{creator.name.charAt(0).toUpperCase()}</div>
          )}
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-coral">Yepper creator</p>
            <h1 className="mt-2 text-3xl font-bold sm:text-4xl">{creator.name}</h1>
            {creator.username && <p className="mt-1 text-sm text-(--color-muted)">@{creator.username}</p>}
            {creator.bio && <p className="mt-3 max-w-2xl text-sm leading-6 text-(--color-muted)">{creator.bio}</p>}
          </div>
          {activeProfilePlatform && (
                <button type="button" onClick={() => openPackages(activeProfilePlatform)} className="rounded-lg bg-coral px-5 py-3 text-sm font-bold text-main hover:bg-coral-dark">
                  {activeProfilePlatform.platform === 'instagram' || !creator.acceptsPayments
                    ? 'Request a custom quote'
                    : authenticated ? 'Explore packages' : 'Log in to book'}
            </button>
          )}
        </section>

        <section className="mt-6 grid grid-cols-3 gap-3">
          <SummaryCard label="Profile visits" value={creator.campaignSummary.profile_views} />
          <SummaryCard label="Booking interests" value={creator.campaignSummary.booking_intents} />
          <SummaryCard label="Quote requests" value={creator.campaignSummary.quote_requests} />
        </section>

        <section className="mt-10">
          <SectionHeading title="Channels and packages" description="Review each platform's audience, recent content, and starting package price." />
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {creator.platforms.map((platform) => (
              <article key={platform.platform} className="rounded-2xl border border-(--color-border) bg-(--color-surface-1) p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-(--color-muted)">{platform.platform}</p>
                    <h2 className="mt-1 text-xl font-bold">{platform.username ? `@${platform.username}` : creator.name}</h2>
                  </div>
                  {platform.profileUrl && <a href={platform.profileUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-coral">Social profile ↗</a>}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <Metric label={platform.platform === 'youtube' ? 'Subscribers' : 'Followers'} value={formatCount(platform.audienceCount)} />
                  <Metric label={`${platform.platform} views`} value={formatCount(platform.totalViews)} />
                  <Metric label="Recent median views" value={platform.performance.evaluable && platform.performance.medianViews !== null ? formatCount(platform.performance.medianViews) : 'Not enough data'} />
                  <Metric label="Performance tier" value={platform.performance.evaluable ? platform.performance.level : 'Standard'} />
                </div>
                <div className="mt-4 space-y-2">
                  {platform.packages.map((item) => (
                    <div key={item.code} className="flex items-center justify-between gap-3 rounded-lg bg-(--color-surface-2) px-3 py-2.5">
                      <div><p className="text-sm font-semibold">{item.name}</p>{item.description && <p className="mt-0.5 text-xs text-(--color-muted)">{item.description}</p>}</div>
                      <p className="shrink-0 text-right text-sm font-bold">RWF {item.monthlyPrice.toLocaleString()}<span className="block text-xs font-normal text-(--color-muted)">/ month</span></p>
                    </div>
                  ))}
                </div>
                <button type="button" onClick={() => openPackages(platform)} className="mt-4 w-full rounded-lg border border-(--color-border) px-4 py-2.5 text-sm font-semibold hover:bg-(--color-surface-2)">
                  {platform.platform === 'instagram' || !creator.acceptsPayments
                    ? 'Request custom quote'
                    : authenticated ? `Book ${platform.platform} package` : 'Log in to book'}
                </button>
                {platform.videos.length > 0 && (
                  <div className="mt-5 border-t border-(--color-border) pt-4">
                    <h3 className="text-sm font-bold">Recent campaign content</h3>
                    <div className="mt-3 grid gap-2">
                      {platform.videos.slice(0, 3).map((video, index) => (
                        <div key={`${video.url || video.title}-${index}`} className="flex items-center gap-3 rounded-lg bg-(--color-surface-2) p-2">
                          {video.thumbnail && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={video.thumbnail} alt="" className="h-14 w-20 rounded object-cover" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-sm font-medium">{video.title || 'Creator video'}</p>
                            <p className="mt-1 text-xs text-(--color-muted)">{formatCount(video.views)} views · {formatCount(video.likes)} likes</p>
                          </div>
                          {video.url && <a href={video.url} target="_blank" rel="noopener noreferrer" className="shrink-0 text-xs font-semibold text-coral">Watch ↗</a>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>

        {activeProfilePlatform && (
          <section id="custom-quote-request" className="mt-10 rounded-2xl border border-(--color-border) bg-(--color-surface-1) p-5 sm:p-7">
            <SectionHeading title="Request a custom quote" description="For location visits, event coverage, professional production, or another custom campaign. No payment is taken until you accept a quote." />
            <form onSubmit={submitQuote} className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-semibold">Platform
                <select value={activeProfilePlatform.platform} onChange={(event) => {
                  setQuotePlatform(creator.platforms.find((platform) => platform.platform === event.target.value) || null);
                }} className="mt-1.5 w-full rounded-lg border border-(--color-border) bg-(--color-surface-2) px-3 py-2.5 font-normal">
                  {creator.platforms.map((platform) => <option key={platform.platform} value={platform.platform}>{platform.platform}</option>)}
                </select>
              </label>
              <label className="text-sm font-semibold">Service
                <select value={serviceType} onChange={(event) => setServiceType(event.target.value)} className="mt-1.5 w-full rounded-lg border border-(--color-border) bg-(--color-surface-2) px-3 py-2.5 font-normal">
                  {SERVICE_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="text-sm font-semibold">Business name <span className="font-normal text-(--color-muted)">(optional)</span>
                <input value={businessName} onChange={(event) => setBusinessName(event.target.value)} maxLength={160} className="mt-1.5 w-full rounded-lg border border-(--color-border) bg-(--color-surface-2) px-3 py-2.5 font-normal" />
              </label>
              <label className="text-sm font-semibold">Business location
                <input value={location} onChange={(event) => setLocation(event.target.value)} required maxLength={500} placeholder="Address, venue, or area" className="mt-1.5 w-full rounded-lg border border-(--color-border) bg-(--color-surface-2) px-3 py-2.5 font-normal placeholder:text-(--color-muted)" />
              </label>
              <label className="text-sm font-semibold">Latitude <span className="font-normal text-(--color-muted)">(optional)</span>
                <input type="number" min="-90" max="90" step="any" value={latitude} onChange={(event) => setLatitude(event.target.value)} className="mt-1.5 w-full rounded-lg border border-(--color-border) bg-(--color-surface-2) px-3 py-2.5 font-normal" />
              </label>
              <label className="text-sm font-semibold">Longitude <span className="font-normal text-(--color-muted)">(optional)</span>
                <input type="number" min="-180" max="180" step="any" value={longitude} onChange={(event) => setLongitude(event.target.value)} className="mt-1.5 w-full rounded-lg border border-(--color-border) bg-(--color-surface-2) px-3 py-2.5 font-normal" />
              </label>
              <label className="text-sm font-semibold">Preferred dates
                <input value={preferredDates} onChange={(event) => setPreferredDates(event.target.value)} required maxLength={300} placeholder="Dates or date range" className="mt-1.5 w-full rounded-lg border border-(--color-border) bg-(--color-surface-2) px-3 py-2.5 font-normal placeholder:text-(--color-muted)" />
              </label>
              <label className="text-sm font-semibold sm:col-span-2">Campaign brief
                <textarea value={brief} onChange={(event) => setBrief(event.target.value)} required maxLength={3000} rows={4} placeholder="Describe the requested deliverable and key details" className="mt-1.5 w-full resize-y rounded-lg border border-(--color-border) bg-(--color-surface-2) px-3 py-2.5 font-normal placeholder:text-(--color-muted)" />
              </label>
              <label className="text-sm font-semibold sm:col-span-2">Destination URL <span className="font-normal text-(--color-muted)">(optional)</span>
                <input type="url" value={destinationUrl} onChange={(event) => setDestinationUrl(event.target.value)} placeholder="https://brand.example" className="mt-1.5 w-full rounded-lg border border-(--color-border) bg-(--color-surface-2) px-3 py-2.5 font-normal placeholder:text-(--color-muted)" />
              </label>
              {message && <p role="status" className="text-sm text-(--color-muted) sm:col-span-2">{message}</p>}
              <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
                <p className="text-xs text-(--color-muted)">Your request will be linked to the {campaignSource} campaign source.</p>
                <button type="submit" disabled={submitting || !location.trim() || !preferredDates.trim() || !brief.trim() || (!!latitude !== !!longitude)} className="rounded-lg bg-coral px-5 py-2.5 text-sm font-bold text-main disabled:opacity-50">
                  {submitting ? 'Sending request…' : authenticated ? 'Send quote request' : 'Log in to request quote'}
                </button>
              </div>
            </form>
          </section>
        )}

        {creator.campaigns.length > 0 && (
          <section className="mt-10">
            <SectionHeading title="Campaign summary" description="Profile visits, booking interests, and quote requests attributed to campaign links." />
            <div className="mt-4 overflow-x-auto rounded-xl border border-(--color-border)">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="bg-(--color-surface-1) text-xs uppercase text-(--color-muted)">
                  <tr><th className="px-4 py-3">Campaign source</th><th className="px-4 py-3">Visits</th><th className="px-4 py-3">Booking interests</th><th className="px-4 py-3">Quote requests</th></tr>
                </thead>
                <tbody>
                  {creator.campaigns.map((campaign) => (
                    <tr key={campaign.campaign_source} className="border-t border-(--color-border)">
                      <td className="px-4 py-3 font-semibold">{campaign.campaign_source}</td>
                      <td className="px-4 py-3">{campaign.profile_views}</td>
                      <td className="px-4 py-3">{campaign.booking_intents}</td>
                      <td className="px-4 py-3">{campaign.quote_requests}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      <AdSpacesModal
        creator={selectedPlatform && selectedPlatform.platform !== 'instagram'
          ? toModalCreator(creator, selectedPlatform)
          : null}
        open={Boolean(selectedPlatform && selectedPlatform.platform !== 'instagram')}
        onClose={() => {
          setSelectedPlatform(null);
          const url = new URL(window.location.href);
          url.searchParams.delete('bookPlatform');
          window.history.replaceState(null, '', url);
        }}
        campaignSource={campaignSource}
      />
    </main>
  );
}

function SummaryCard({ label, value }: { label: string; value: number }) {
  return <div className="rounded-xl border border-(--color-border) bg-(--color-surface-1) p-4 text-center">
    <p className="text-xl font-bold">{formatCount(value)}</p><p className="mt-1 text-xs text-(--color-muted)">{label}</p>
  </div>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg bg-(--color-surface-2) p-3">
    <p className="text-xs text-(--color-muted)">{label}</p><p className="mt-1 text-sm font-bold">{value}</p>
  </div>;
}

function SectionHeading({ title, description }: { title: string; description: string }) {
  return <div>
    <h2 className="text-xl font-bold sm:text-2xl">{title}</h2><p className="mt-1 text-sm text-(--color-muted)">{description}</p>
  </div>;
}
