'use client';

import Image from 'next/image';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import AdSpacesModal from '@/app/_components/home/AdSpacesModal';
import type { PublicCreator } from '@/app/_lib/public-home';
import type { PublicCreatorPageData, PublicCreatorPlatform } from '@/app/_lib/creator-public-page';
import { getToken } from '@/app/(adsense)/utils/token';
import { getCreatorVisitorId } from '@/app/_lib/creator-visitor';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';
const PAGE_INPUT_CLASS = 'mt-1.5 min-h-11 w-full rounded-xl bg-(--color-surface-3) px-3 py-2.5 text-sm font-normal text-(--color-white) placeholder:text-(--color-muted)';

const SERVICE_OPTIONS = [
  ['brand_visit', 'Brand / business visit'],
  ['business_location_filming', 'Business location filming'],
  ['professional_production', 'Professional production'],
  ['multi_location_shoot', 'Multi-location shoot'],
  ['prepared_product_demo', 'Prepared product demo'],
  ['event_coverage', 'Event coverage'],
  ['custom_campaign', 'Custom campaign'],
] as const;

const PACKAGE_DESCRIPTIONS: Record<string, string> = {
  story: 'A story placement shared with the creator’s audience.',
  advertiser_image_post: 'Your image published as a creator post.',
  creator_captured_photo: 'An original photo captured by the creator.',
  creator_location_video: 'A video featuring your brand, filmed by the creator.',
  youtube_video: 'A placement in the creator’s YouTube content.',
};

interface PackageSelection {
  platform: PublicCreatorPlatform['platform'];
  code: string;
  name: string;
  price: number;
}

interface PackageQuote {
  total: number;
  bundled: boolean;
  bundleDiscountRate: number;
}

const SELECTION_STORAGE_KEY = 'yepper-public-creator-selection';
const QUOTE_DRAFT_STORAGE_KEY = 'yepper-public-creator-quote-draft';

function formatCount(value: number) {
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

function formatPrice(value: number) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);
}

function getTokenUserId(token: string) {
  const payload = token.split('.')[1];
  if (!payload) return '';
  try {
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const decoded = JSON.parse(window.atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')));
    return String(decoded.userId || decoded.id || '');
  } catch (error) {
    console.error('[creator-page] Could not read the current session identity:', error);
    return '';
  }
}

function restoreSelections(value: string | null, creator: PublicCreatorPageData): PackageSelection[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item): PackageSelection[] => {
      if (!item || typeof item !== 'object') return [];
      const selection = item as Partial<PackageSelection>;
      const platform = creator.platforms.find((account) => account.platform === selection.platform);
      const pkg = platform?.packages.find((candidate) => candidate.code === selection.code);
      if (!platform || !pkg || creator.packageSettings?.[pkg.code]?.visible === false) return [];
      return [{ platform: platform.platform, code: pkg.code, name: pkg.name, price: pkg.monthlyPrice }];
    });
  } catch (error) {
    console.error('[creator-page] Could not restore selected packages:', error);
    return [];
  }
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

function isValidStat(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function getProofStats(platform: PublicCreatorPlatform | null, creator: PublicCreatorPageData) {
  if (!platform) return [];
  const recent = platform.videos.slice(0, 15).filter((video) => isValidStat(video.views));
  const views = recent.reduce((sum, video) => sum + video.views, 0);
  const likes = recent.reduce((sum, video) => sum + video.likes, 0);
  const averageViews = recent.length && views > 0 ? Math.round(views / recent.length) : null;
  const engagementRate = views > 0 && likes > 0 ? (likes / views) * 100 : null;
  const stats: Array<{ label: string; value: string; source: 'Connected' | 'Self-reported' }> = [];
  if (isValidStat(platform.audienceCount)) {
    stats.push({
      label: platform.platform === 'youtube' ? 'Subscribers' : 'Followers',
      value: formatCount(platform.audienceCount),
      source: 'Connected',
    });
  }
  if (isValidStat(averageViews)) {
    stats.push({ label: `Avg views · ${recent.length} recent posts`, value: formatCount(averageViews), source: 'Connected' });
  }
  if (isValidStat(engagementRate)) {
    stats.push({ label: 'Engagement rate', value: `${engagementRate.toFixed(1)}%`, source: 'Connected' });
  }
  const rwandanShare = creator.audienceDetails?.rwandanAudiencePercent;
  if (isValidStat(rwandanShare)) {
    stats.push({ label: 'Rwandan audience', value: `${rwandanShare}%`, source: 'Self-reported' });
  }
  return stats.slice(0, 4);
}

function platformTint(platform: PublicCreatorPlatform | null) {
  const level = platform?.performance.level.toLowerCase();
  if (level === 'exceptional') return '--yp-raised';
  if (level === 'strong' || level === 'very strong') return '--yp-pending';
  if (level === 'standard') return '--yp-blue';
  return '--yp-success';
}

export default function CreatorPublicPageClient({ creator }: { creator: PublicCreatorPageData }) {
  const router = useRouter();
  const [selectedPlatform, setSelectedPlatform] = useState<PublicCreatorPlatform | null>(null);
  const [selectedPackageCode, setSelectedPackageCode] = useState<string | null>(null);
  const [selectedPackages, setSelectedPackages] = useState<PackageSelection[]>([]);
  const [packageQuote, setPackageQuote] = useState<PackageQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const [planCommitments, setPlanCommitments] = useState<Record<string, 1 | 3 | 6>>({});
  const [activePlatform, setActivePlatform] = useState<PublicCreatorPlatform | null>(creator.platforms[0] ?? null);
  const [quotePlatform, setQuotePlatform] = useState<PublicCreatorPlatform | null>(null);
  const [serviceType, setServiceType] = useState<string>('brand_visit');
  const [businessName, setBusinessName] = useState('');
  const [location, setLocation] = useState('');
  const [googleMapsLink, setGoogleMapsLink] = useState('');
  const [preferredDates, setPreferredDates] = useState('');
  const [brief, setBrief] = useState('');
  const [destinationUrl, setDestinationUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [shareMessage, setShareMessage] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [isPageOwner, setIsPageOwner] = useState(false);
  const [sourceCreatorId, setSourceCreatorId] = useState<string | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [campaignSource, setCampaignSource] = useState('direct');

  useEffect(() => {
    const token = getToken();
    setAuthenticated(Boolean(token));
    setIsPageOwner(getTokenUserId(token) === creator.id);
    const params = new URLSearchParams(window.location.search);
    const sourceCandidate = (params.get('src') || params.get('utm_campaign') || params.get('utm_source') || 'direct').trim();
    const source = /^[A-Za-z0-9._-]{1,100}$/.test(sourceCandidate) ? sourceCandidate : 'direct';
    const sourceCreatorCandidate = params.get('source_creator_id') || params.get('ref');
    setSourceCreatorId(sourceCreatorCandidate && /^\d+$/.test(sourceCreatorCandidate) ? sourceCreatorCandidate : null);
    setCampaignSource(source);
    const selectionParameter = params.get('selection');
    let storedSelection: string | null = null;
    try {
      storedSelection = sessionStorage.getItem(SELECTION_STORAGE_KEY);
    } catch (error) {
      console.error('[creator-page] Could not restore selected packages from this browser:', error);
    }
    const savedSelection = selectionParameter || storedSelection;
    const restoredSelection = restoreSelections(savedSelection, creator);
    if (restoredSelection.length > 0) setSelectedPackages(restoredSelection);
    if (getTokenUserId(token) !== creator.id) {
      fetch(`/api/creators/public/${encodeURIComponent(creator.slug)}/views`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ src: source, visitor_id: getCreatorVisitorId() }),
        keepalive: true,
      }).catch((error) => console.error('[creator-page] Could not record page view:', error));
    }

    const bookingPlatform = creator.platforms.find((account) => account.platform === params.get('bookPlatform'));
    const bookingCode = params.get('bookCode');
    if (bookingPlatform && bookingCode && token) {
      setSelectedPlatform(bookingPlatform);
      setSelectedPackageCode(bookingCode);
    } else if (params.get('continueBooking') === '1' && token && restoredSelection[0]) {
      const firstSelection = restoredSelection[0];
      const firstPlatform = creator.platforms.find((account) => account.platform === firstSelection.platform);
      if (firstPlatform && creator.acceptsPayments && firstPlatform.platform !== 'instagram') {
        setSelectedPlatform(firstPlatform);
        setSelectedPackageCode(firstSelection.code);
      } else if (firstPlatform) {
        setQuotePlatform(firstPlatform);
        document.getElementById('custom-quote-request')?.scrollIntoView({ behavior: 'smooth' });
      }
    }
    const requestedQuotePlatform = creator.platforms.find((account) => account.platform === params.get('quotePlatform'));
    if (requestedQuotePlatform) {
      setQuotePlatform(requestedQuotePlatform);
      setActivePlatform(requestedQuotePlatform);
    }
    const requestedService = params.get('quoteServiceType');
    if (requestedService && SERVICE_OPTIONS.some(([value]) => value === requestedService)) setServiceType(requestedService);
    if (token && params.has('quotePlatform')) {
      try {
        const quoteDraft = sessionStorage.getItem(`${QUOTE_DRAFT_STORAGE_KEY}:${creator.slug}`);
        if (quoteDraft) {
          const parsed: unknown = JSON.parse(quoteDraft);
          if (parsed && typeof parsed === 'object') {
            const draft = parsed as Record<string, unknown>;
            if (typeof draft.businessName === 'string') setBusinessName(draft.businessName);
            if (typeof draft.location === 'string') setLocation(draft.location);
            if (typeof draft.googleMapsLink === 'string') setGoogleMapsLink(draft.googleMapsLink);
            if (typeof draft.preferredDates === 'string') setPreferredDates(draft.preferredDates);
            if (typeof draft.brief === 'string') setBrief(draft.brief);
            if (typeof draft.destinationUrl === 'string') setDestinationUrl(draft.destinationUrl);
            if (typeof draft.serviceType === 'string' && SERVICE_OPTIONS.some(([value]) => value === draft.serviceType)) {
              setServiceType(draft.serviceType);
            }
          }
          sessionStorage.removeItem(`${QUOTE_DRAFT_STORAGE_KEY}:${creator.slug}`);
        }
      } catch (error) {
        console.error('[creator-page] Could not restore the quote request after login:', error);
      }
      document.getElementById('custom-quote-request')?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [creator, creator.platforms, creator.slug]);

  const loginFor = useCallback((platform?: string, quote = false) => {
    const returnUrl = new URL(window.location.href);
    if (platform) returnUrl.searchParams.set(quote ? 'quotePlatform' : 'bookPlatform', platform);
    if (selectedPackages.length > 0) returnUrl.searchParams.set('selection', JSON.stringify(selectedPackages));
    try {
      sessionStorage.setItem(SELECTION_STORAGE_KEY, JSON.stringify(selectedPackages));
    } catch (error) {
      console.error('[creator-page] Could not persist selected packages for login:', error);
    }
    router.push(`/login?from=${encodeURIComponent(`${returnUrl.pathname}${returnUrl.search}`)}`);
  }, [router, selectedPackages]);

  const recordBookingIntent = useCallback(async (platform: PublicCreatorPlatform, service: string) => {
    const response = await fetch(`${BACKEND_URL}/api/creators/public/${encodeURIComponent(creator.slug)}/booking-intent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        campaign_source: campaignSource,
        platform: platform.platform,
        service_type: service,
        visitor_id: getCreatorVisitorId(),
      }),
    });
    if (!response.ok) console.error('[creator-page] Booking attribution could not be recorded');
  }, [campaignSource, creator.slug]);

  useEffect(() => {
    if (!authenticated || !selectedPlatform) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('bookPlatform') !== selectedPlatform.platform) return;
    url.searchParams.delete('bookPlatform');
    url.searchParams.delete('bookCode');
    url.searchParams.delete('continueBooking');
    window.history.replaceState(null, '', url);
    recordBookingIntent(selectedPlatform, 'package')
      .catch((error) => console.error('[creator-page] Booking attribution failed:', error));
  }, [authenticated, recordBookingIntent, selectedPlatform]);

  useEffect(() => {
    if (selectedPackages.length === 0) {
      setPackageQuote(null);
      setQuoteError('');
      setQuoteLoading(false);
      return;
    }
    const controller = new AbortController();
    setPackageQuote(null);
    setQuoteLoading(true);
    setQuoteError('');
    fetch(`${BACKEND_URL}/api/social/campaigns/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        items: selectedPackages.map((selection) => ({
          creatorId: creator.id,
          platform: selection.platform,
          packageCode: selection.code,
          commitmentMonths: 1,
        })),
      }),
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || 'Could not calculate package total');
        setPackageQuote({
          total: result.data.total,
          bundled: result.data.bundled,
          bundleDiscountRate: result.data.bundleDiscountRate,
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.error('[creator-page] Could not calculate selected package total:', error);
        setPackageQuote(null);
        setQuoteError(error instanceof Error ? error.message : 'Could not calculate package total');
      })
      .finally(() => {
        if (!controller.signal.aborted) setQuoteLoading(false);
      });
    return () => controller.abort();
  }, [creator.id, selectedPackages]);

  const togglePackageSelection = (platform: PublicCreatorPlatform, item: PublicCreatorPlatform['packages'][number]) => {
    const isSelected = selectedPackages.some((selection) => selection.platform === platform.platform && selection.code === item.code);
    if (!isSelected) {
      fetch(`/api/creators/public/${encodeURIComponent(creator.slug)}/package-open`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          src: campaignSource,
          visitor_id: getCreatorVisitorId(),
          platform: platform.platform,
          package_code: item.code,
        }),
        keepalive: true,
      }).catch((error) => console.error('[creator-page] Could not record package view:', error));
    }
    setSelectedPackages((current) => {
      const key = `${platform.platform}:${item.code}`;
      const next = current.some((selection) => `${selection.platform}:${selection.code}` === key)
        ? current.filter((selection) => `${selection.platform}:${selection.code}` !== key)
        : [...current, {
          platform: platform.platform,
          code: item.code,
          name: item.name,
          price: item.monthlyPrice,
        }];
      try {
        if (next.length > 0) sessionStorage.setItem(SELECTION_STORAGE_KEY, JSON.stringify(next));
        else sessionStorage.removeItem(SELECTION_STORAGE_KEY);
      } catch (error) {
        console.error('[creator-page] Could not save selected packages:', error);
      }
      return next;
    });
  };

  const continueBooking = () => {
    if (creator.creatorPreferences?.pauseBookings) {
      setQuoteError('Bookings are paused right now. Please check back when the creator resumes requests.');
      return;
    }
    const firstSelection = selectedPackages[0];
    if (!firstSelection) return;
    const platform = creator.platforms.find((account) => account.platform === firstSelection.platform);
    if (!platform) {
      setQuoteError('The selected platform is no longer available.');
      return;
    }
    if (!authenticated) {
      const returnUrl = new URL(window.location.href);
      returnUrl.searchParams.set('selection', JSON.stringify(selectedPackages));
      returnUrl.searchParams.set('continueBooking', '1');
      returnUrl.searchParams.set('bookPlatform', firstSelection.platform);
      returnUrl.searchParams.set('bookCode', firstSelection.code);
      try {
        sessionStorage.setItem(SELECTION_STORAGE_KEY, JSON.stringify(selectedPackages));
      } catch (error) {
        console.error('[creator-page] Could not persist selections before login:', error);
      }
      router.push(`/login?from=${encodeURIComponent(`${returnUrl.pathname}${returnUrl.search}`)}`);
      return;
    }
    if (platform.platform === 'instagram' || !creator.acceptsPayments) {
      setQuotePlatform(platform);
      document.getElementById('custom-quote-request')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    setSelectedPackageCode(firstSelection.code);
    setSelectedPlatform(platform);
    recordBookingIntent(platform, 'package')
      .catch((error) => console.error('[creator-page] Booking attribution failed:', error));
  };

  const submitQuote = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (creator.creatorPreferences?.pauseBookings) {
      setMessage('Bookings are paused right now. Please check back when the creator resumes requests.');
      return;
    }
    const requestedPlatform = quotePlatform || activePlatform || creator.platforms[0];
    if (!requestedPlatform || submitting) return;
    if (!authenticated) {
      try {
        sessionStorage.setItem(`${QUOTE_DRAFT_STORAGE_KEY}:${creator.slug}`, JSON.stringify({
          businessName,
          location,
          googleMapsLink,
          preferredDates,
          brief,
          destinationUrl,
          serviceType,
        }));
      } catch (error) {
        console.error('[creator-page] Could not preserve the quote request before login:', error);
      }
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
          google_maps_link: googleMapsLink || null,
          source_creator_id: sourceCreatorId,
          preferred_dates: preferredDates,
          brief,
          destination_url: destinationUrl || null,
          campaign_source: campaignSource,
          visitor_id: getCreatorVisitorId(),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) throw new Error(result.message || 'Could not send your quote request');
      setMessage('Request sent. The creator replies with a price before you pay anything.');
      setBusinessName('');
      setLocation('');
      setGoogleMapsLink('');
      setPreferredDates('');
      setBrief('');
      setDestinationUrl('');
      try {
        sessionStorage.removeItem(`${QUOTE_DRAFT_STORAGE_KEY}:${creator.slug}`);
      } catch (error) {
        console.error('[creator-page] Could not clear the completed quote draft:', error);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not send your quote request');
    } finally {
      setSubmitting(false);
    }
  };

  const shareProfile = async () => {
    const url = new URL(`/${encodeURIComponent(creator.slug)}`, window.location.origin);
    url.searchParams.set('utm_campaign', 'creator-share');
    url.searchParams.set('source_creator_id', String(creator.id));
    url.searchParams.set('ref', String(creator.id));
    try {
      await navigator.clipboard.writeText(url.toString());
      setShareMessage('Share link copied');
    } catch {
      setShareMessage(url.toString());
    }
  };

  const proofStats = useMemo(() => getProofStats(activePlatform, creator), [activePlatform, creator]);
  const recentVideos = useMemo(
    () => (activePlatform?.videos ?? []).filter((video) => video.thumbnail && video.url).slice(0, 12),
    [activePlatform],
  );
  const activeProfilePlatform = quotePlatform || activePlatform || creator.platforms[0] || null;
  const coverImage = creator.coverImage || activePlatform?.videos.find((video) => video.thumbnail)?.thumbnail || creator.avatar;
  const tint = platformTint(activePlatform);
  const addOns = Object.entries(creator.addOns ?? {}).filter(([, value]) => value.enabled);
  const audienceDetails = creator.audienceDetails;
  const selectedPlatformCount = new Set(selectedPackages.map((selection) => selection.platform)).size;
  const modalCreator = useMemo(
    () => selectedPlatform && selectedPlatform.platform !== 'instagram' ? toModalCreator(creator, selectedPlatform) : null,
    [creator, selectedPlatform],
  );
  const shareUrl = new URL(`/${encodeURIComponent(creator.slug)}`, process.env.NEXT_PUBLIC_APP_URL || 'https://yepper.cc');
  shareUrl.searchParams.set('utm_campaign', 'creator-share');
  shareUrl.searchParams.set('source_creator_id', String(creator.id));
  shareUrl.searchParams.set('ref', String(creator.id));

  return (
    <main className="min-h-screen bg-(--color-bg) text-(--color-white)">
      <header className="border-b border-(--color-border) bg-(--color-surface-1)">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="text-lg font-black tracking-tight">yepper<span className="text-(--color-coral-text)">.</span></Link>
          <button type="button" onClick={() => setShareOpen(true)} aria-label="Share creator page" className="flex min-h-11 min-w-11 items-center justify-center rounded-full bg-(--color-surface-2) text-(--color-white) transition-transform active:scale-[0.98]">
            <ShareIcon />
          </button>
        </div>
      </header>

      {isPageOwner && (
        <div className="bg-(--color-surface-3)">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-sm sm:px-6">
            <p className="font-medium">This is how businesses see your page</p>
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/profile" className="min-h-11 rounded-lg bg-(--color-surface-2) px-3 py-2 text-sm font-semibold">Edit page</Link>
              <button type="button" onClick={() => void shareProfile()} className="min-h-11 rounded-lg bg-(--color-surface-2) px-3 py-2 text-sm font-semibold">Copy link</button>
              <Link href="/profile#your-page-stats" className="min-h-11 rounded-lg bg-(--color-surface-2) px-3 py-2 text-sm font-semibold">Your page stats</Link>
            </div>
          </div>
        </div>
      )}
      {creator.creatorPreferences?.pauseBookings && (
        <div className="border-b border-(--color-border) bg-(--color-surface-2)">
          <p className="mx-auto max-w-6xl px-4 py-3 text-sm text-(--color-muted) sm:px-6">
            This creator is not accepting new bookings right now. You can still explore their page.
          </p>
        </div>
      )}

      <div className={`mx-auto max-w-6xl px-4 pt-4 sm:px-6 sm:pt-6 ${selectedPackages.length > 0 ? 'pb-36 lg:pb-10' : 'pb-10'}`}>
        {shareMessage && <p role="status" className="mb-3 break-all text-sm text-(--color-muted)">{shareMessage}</p>}

        <section className="overflow-hidden rounded-2xl bg-(--color-surface-2) shadow-sm">
          <div className="relative h-32 overflow-hidden sm:h-48">
            {coverImage ? (
              <Image
                src={coverImage}
                alt=""
                fill
                priority
                unoptimized
                sizes="(max-width: 640px) 100vw, 1152px"
                className={creator.coverImage ? 'object-cover' : 'scale-110 object-cover blur-sm'}
              />
            ) : (
              <div className="absolute inset-0" style={{ backgroundImage: 'linear-gradient(135deg, var(--yp-raised), var(--yp-hover))' }} />
            )}
            <div className="absolute inset-0" style={{ backgroundColor: `color-mix(in srgb, var(${tint}) 18%, transparent)` }} />
            <div className="absolute inset-0 bg-gradient-to-t from-(--color-inverse)/35 to-transparent" />
          </div>

          <div className="px-4 pb-5 sm:px-7 sm:pb-7">
            <div className="-mt-10 flex items-end gap-3 sm:-mt-12 sm:gap-5">
              <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full border-4 border-(--color-white) bg-(--color-surface-3) sm:h-24 sm:w-24">
                {creator.avatar ? (
                  <Image src={creator.avatar} alt={`${creator.name} profile`} fill priority unoptimized sizes="96px" className="object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center font-(--font-display) text-3xl font-bold">{creator.name.charAt(0).toUpperCase()}</div>
                )}
              </div>
              <div className="min-w-0 flex-1 pb-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h1 className="truncate font-(--font-display) text-[26px] font-bold leading-tight sm:text-[28px]">{creator.name}</h1>
                  {creator.platforms.length > 0 && <VerifiedMark />}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-(--color-muted)">
                  {creator.username && <span>@{creator.username}</span>}
                  {(creator.username || creator.city || 'Kigali') && <span aria-hidden="true">·</span>}
                  <span>{creator.city || 'Kigali'}</span>
                </div>
              </div>
            </div>

            {creator.bio && <p className="mt-3 max-w-3xl line-clamp-2 text-sm leading-5 text-(--color-muted)">{creator.bio}</p>}

            {creator.categories?.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {creator.categories.map((category) => <span key={category} className="rounded-full bg-(--color-surface-3) px-3 py-1 text-xs font-medium">{category}</span>)}
              </div>
            )}

            {creator.platforms.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-3" aria-label="Connected platforms">
                {creator.platforms.map((platform) => (
                  <button
                    key={platform.platform}
                    type="button"
                    aria-label={`Show ${platform.platform} audience and packages`}
                    aria-pressed={activePlatform?.platform === platform.platform}
                    onClick={() => {
                      setActivePlatform(platform);
                      setQuotePlatform(platform);
                      document.getElementById('packages')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className="group flex min-h-14 min-w-14 flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-(--color-muted) transition-transform active:scale-[0.98] aria-pressed:text-(--color-white)"
                  >
                    <span className={`flex h-9 w-9 items-center justify-center rounded-full ring-2 ${activePlatform?.platform === platform.platform ? 'bg-(--color-surface-3) ring-(--color-coral)' : 'bg-(--color-surface-2) ring-(--color-border)'}`}>
                      <PlatformIcon platform={platform.platform} />
                    </span>
                    <span className="text-[10px] capitalize">{platform.platform}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => document.getElementById('packages')?.scrollIntoView({ behavior: 'smooth' })} className="min-h-12 flex-1 rounded-xl bg-(--color-coral) px-5 py-3 text-sm font-bold text-on-inverse transition-transform active:scale-[0.98] sm:flex-none">Book a package</button>
              <button type="button" onClick={() => document.getElementById('custom-quote-request')?.scrollIntoView({ behavior: 'smooth' })} className="min-h-12 rounded-xl bg-(--color-surface-3) px-5 py-3 text-sm font-semibold transition-transform active:scale-[0.98]">Request a quote</button>
            </div>
          </div>
        </section>

        <section className="mt-6" aria-labelledby="proof-heading">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="proof-heading" className="font-(--font-display) text-lg font-bold">Audience proof</h2>
            {activePlatform && <span className="text-xs capitalize text-(--color-muted)">{activePlatform.platform}</span>}
          </div>
          {proofStats.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {proofStats.map((stat) => <ProofStat key={stat.label} {...stat} />)}
            </div>
          ) : (
            <p className="inline-flex rounded-full bg-(--color-surface-2) px-3 py-1.5 text-xs font-semibold text-(--color-muted)">New on Yepper</p>
          )}
          {audienceDetails && [
            audienceDetails.ageRange,
            audienceDetails.genderSplit,
            audienceDetails.topCountries?.length > 0 ? audienceDetails.topCountries.join(', ') : '',
            isValidStat(audienceDetails.monthlyReach) ? `${formatCount(audienceDetails.monthlyReach)} monthly reach` : '',
          ].some(Boolean) && (
            <div className="mt-3 flex flex-wrap gap-2">
              {audienceDetails.ageRange && <AudienceChip label={`Age ${audienceDetails.ageRange}`} />}
              {audienceDetails.genderSplit && <AudienceChip label={audienceDetails.genderSplit} />}
              {audienceDetails.topCountries?.length > 0 && <AudienceChip label={`Top countries: ${audienceDetails.topCountries.join(', ')}`} />}
              {isValidStat(audienceDetails.monthlyReach) && <AudienceChip label={`${formatCount(audienceDetails.monthlyReach)} monthly reach`} />}
              <span className="self-center text-[10px] text-(--color-muted)">Self-reported</span>
            </div>
          )}
        </section>

        <section className="mt-8" aria-labelledby="recent-heading">
          <SectionHeading id="recent-heading" title="Recent work" />
          {recentVideos.length > 0 ? (
            <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-3">
              {recentVideos.map((video, index) => (
                <a key={`${video.url}-${index}`} href={video.url || undefined} target="_blank" rel="noopener noreferrer" aria-label={`Open ${video.title || 'creator post'} with ${formatCount(video.views)} views`} className="group relative aspect-square overflow-hidden rounded-2xl bg-(--color-surface-3) transition-transform active:scale-[0.98]">
                  {video.thumbnail && (
                    <Image src={video.thumbnail} alt={video.title || 'Creator post'} fill unoptimized sizes="(max-width: 640px) 33vw, 240px" className="object-cover transition-transform group-hover:scale-105" />
                  )}
                  {isValidStat(video.views) && <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-(--color-inverse)/80 to-transparent px-2 pb-2 pt-6 text-right text-xs font-semibold text-on-inverse">{formatCount(video.views)} views</span>}
                </a>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-(--color-muted)">Recent posts will appear here when available.</p>
          )}
        </section>

        <div className="mt-9 grid items-start gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.8fr)]">
          <section id="packages" className="scroll-mt-6" aria-labelledby="packages-heading">
            <SectionHeading id="packages-heading" title="Packages" description="Choose a platform to see available ways to work together." />

            {creator.platforms.length > 0 && (
              <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
                {creator.platforms.map((platform) => (
                  <button key={platform.platform} type="button" onClick={() => { setActivePlatform(platform); setQuotePlatform(platform); }} aria-pressed={activePlatform?.platform === platform.platform} className="min-h-11 shrink-0 rounded-full bg-(--color-surface-2) px-4 text-sm font-semibold capitalize text-(--color-muted) aria-pressed:bg-(--color-surface-3) aria-pressed:text-(--color-white)">
                    {platform.platform}
                  </button>
                ))}
              </div>
            )}

            <div className="mt-5">
              <h3 className="mb-3 text-sm font-bold text-(--color-muted)">Ready to book</h3>
              {activePlatform?.packages.filter((item) => creator.packageSettings?.[item.code]?.visible !== false).length ? (
                <div className="space-y-3">
                  {activePlatform.packages.filter((item) => creator.packageSettings?.[item.code]?.visible !== false).map((item) => (
                    <PackageCard
                      key={item.code}
                      name={item.name}
                      description={item.description || PACKAGE_DESCRIPTIONS[item.code] || 'Creator campaign placement on this platform.'}
                      leadTime={creator.packageSettings?.[item.code]?.leadTimeDays ?? 7}
                      price={item.monthlyPrice}
                      selected={selectedPackages.some((selection) => selection.platform === activePlatform.platform && selection.code === item.code)}
                      onAction={() => togglePackageSelection(activePlatform, item)}
                    />
                  ))}
                </div>
              ) : (
                <p className="rounded-2xl bg-(--color-surface-2) p-4 text-sm text-(--color-muted)">Packages for this platform are not listed yet. Request a custom quote to discuss a campaign.</p>
              )}
            </div>

            {creator.monthlyPlans?.length > 0 && (
              <div className="mt-7">
                <h3 className="mb-3 text-sm font-bold text-(--color-muted)">Monthly plans</h3>
                <div className="space-y-3">
                  {creator.monthlyPlans.map((plan) => {
                    const months = planCommitments[plan.id] ?? 1;
                    const discount = months === 6 ? 0.1 : months === 3 ? 0.05 : 0;
                    const upfrontTotal = Math.round(plan.monthlyPrice * months * (1 - discount));
                    return (
                      <article key={plan.id} className="rounded-2xl bg-(--color-surface-2) p-4 shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h4 className="font-semibold">{plan.name}</h4>
                          <ul className="mt-2 space-y-1 text-sm text-(--color-muted)">
                            {plan.includedItems.map((item, index) => <li key={`${plan.id}-${index}`}>• {item}</li>)}
                          </ul>
                        </div>
                        <p className="shrink-0 text-right font-(--font-display) text-lg font-bold">RWF {formatPrice(plan.monthlyPrice)}<span className="block font-sans text-xs font-normal text-(--color-muted)">per month</span></p>
                      </div>
                      <p className="mt-3 text-xs text-(--color-muted)">3 months: 5% off · 6 months: 10% off, paid upfront</p>
                      <p className="mt-1 text-xs font-semibold text-(--color-white)">{months} month{months === 1 ? '' : 's'} · RWF {formatPrice(upfrontTotal)} upfront</p>
                      <label className="mt-3 block text-xs font-semibold text-(--color-muted)">Commitment
                        <select
                          value={planCommitments[plan.id] ?? 1}
                          onChange={(event) => {
                            const months = Number(event.target.value);
                            if (months === 1 || months === 3 || months === 6) {
                              setPlanCommitments((current) => ({ ...current, [plan.id]: months }));
                            }
                          }}
                          className={`${PAGE_INPUT_CLASS} mt-1`}
                        >
                          <option value={1}>1 month · no discount</option>
                          <option value={3}>3 months · 5% off</option>
                          <option value={6}>6 months · 10% off, paid upfront</option>
                        </select>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setServiceType('custom_campaign');
                          setBrief(`${plan.name} · ${months} month${months === 1 ? '' : 's'} · RWF ${formatPrice(upfrontTotal)} total${plan.includedItems.length ? ` · Includes: ${plan.includedItems.join(', ')}` : ''}`);
                          document.getElementById('custom-quote-request')?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="mt-3 min-h-11 w-full rounded-xl bg-(--color-surface-3) px-4 text-sm font-semibold transition-transform active:scale-[0.98]"
                      >Request this plan</button>
                    </article>
                    );
                  })}
                </div>
              </div>
            )}

            {addOns.length > 0 && (
              <div className="mt-7">
                <h3 className="mb-3 text-sm font-bold text-(--color-muted)">Add-ons</h3>
                <div className="space-y-3">
                  {addOns.map(([key, addon]) => (
                    <AddOnCard
                      key={key}
                      addon={addon}
                      onRequest={() => {
                        setServiceType('custom_campaign');
                        setBrief(`${addonTitle(addon)}${addon.description ? ` · ${addon.description}` : ''}`);
                        document.getElementById('custom-quote-request')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                    />
                  ))}
                </div>
              </div>
            )}

            <article className="mt-7 rounded-2xl bg-(--color-surface-2) p-5 shadow-sm">
              <h3 className="font-(--font-display) text-lg font-bold">Custom quote</h3>
              <p className="mt-1 text-sm text-(--color-muted)">For business visits, event coverage, professional production, multi-location shoots, or a custom campaign.</p>
              <button type="button" onClick={() => document.getElementById('custom-quote-request')?.scrollIntoView({ behavior: 'smooth' })} className="mt-4 min-h-11 rounded-xl bg-(--color-surface-3) px-4 text-sm font-semibold transition-transform active:scale-[0.98]">Request a quote</button>
            </article>
          </section>

          <aside className="space-y-7">
            {selectedPackages.length > 0 && (
              <div className="hidden lg:block">
                <div className="sticky top-5">
                  <BookingSummary
                    count={selectedPackages.length}
                    selectedPlatformCount={selectedPlatformCount}
                    quote={packageQuote}
                    loading={quoteLoading}
                    error={quoteError}
                    onContinue={continueBooking}
                  />
                </div>
              </div>
            )}
            {activeProfilePlatform && (
              <section id="custom-quote-request" className="scroll-mt-6 rounded-2xl bg-(--color-surface-2) p-5 shadow-sm sm:p-6">
                <SectionHeading title="Request a quote" description="The creator will reply with a price. You won’t pay until you accept it." />
                <form onSubmit={submitQuote} className="mt-4 space-y-3">
                  <Field label="Platform">
                    <select value={activeProfilePlatform.platform} onChange={(event) => {
                      const platform = creator.platforms.find((item) => item.platform === event.target.value) || null;
                      setQuotePlatform(platform);
                      if (platform) setActivePlatform(platform);
                    }} className={PAGE_INPUT_CLASS}>
                      {creator.platforms.map((platform) => <option key={platform.platform} value={platform.platform}>{platform.platform}</option>)}
                    </select>
                  </Field>
                  <Field label="Service">
                    <select value={serviceType} onChange={(event) => setServiceType(event.target.value)} className={PAGE_INPUT_CLASS}>
                      {SERVICE_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </Field>
                  <Field label={<>Business name <span className="font-normal text-(--color-muted)">(optional)</span></>}>
                    <input value={businessName} onChange={(event) => setBusinessName(event.target.value)} maxLength={160} className={PAGE_INPUT_CLASS} />
                  </Field>
                  <Field label="Business location (area and landmark)">
                    <input value={location} onChange={(event) => setLocation(event.target.value)} required maxLength={500} placeholder="Area and nearby landmark" className={PAGE_INPUT_CLASS} />
                  </Field>
                  <Field label={<>Google Maps link <span className="font-normal text-(--color-muted)">(optional)</span></>}>
                    <input type="url" value={googleMapsLink} onChange={(event) => setGoogleMapsLink(event.target.value)} placeholder="https://maps.google.com/…" className={PAGE_INPUT_CLASS} />
                  </Field>
                  <Field label="Preferred dates">
                    <input value={preferredDates} onChange={(event) => setPreferredDates(event.target.value)} required maxLength={300} placeholder="Dates or date range" className={PAGE_INPUT_CLASS} />
                  </Field>
                  <Field label="Brief">
                    <textarea value={brief} onChange={(event) => setBrief(event.target.value)} required maxLength={3000} rows={3} placeholder="What would you like the creator to make?" className={`${PAGE_INPUT_CLASS} resize-y`} />
                  </Field>
                  <Field label={<>Destination URL <span className="font-normal text-(--color-muted)">(optional)</span></>}>
                    <input type="url" value={destinationUrl} onChange={(event) => setDestinationUrl(event.target.value)} placeholder="https://yourbusiness.example" className={PAGE_INPUT_CLASS} />
                  </Field>
                  {message && <p role="status" className="rounded-xl bg-(--color-surface-3) p-3 text-sm text-(--color-muted)">{message}</p>}
                  <button type="submit" disabled={submitting || !location.trim() || !preferredDates.trim() || !brief.trim()} className="min-h-12 w-full rounded-xl bg-(--color-coral) px-5 py-3 text-sm font-bold text-on-inverse transition-transform active:scale-[0.98] disabled:opacity-50">
                    {submitting ? 'Sending request…' : authenticated ? 'Send quote request' : 'Continue'}
                  </button>
                </form>
              </section>
            )}

            <section className="rounded-2xl bg-(--color-surface-2) p-5 shadow-sm sm:p-6" aria-labelledby="how-heading">
              <SectionHeading id="how-heading" title="How it works" />
              <ol className="mt-4 space-y-4">
                <HowStep icon="package" title="Choose a package" description="Select the creator’s platform and service." />
                <HowStep icon="payment" title="Pay Yepper" description="Complete payment for your selected package." />
                <HowStep icon="report" title="Creator posts" description="Receive a proof report when the work is done." />
              </ol>
            </section>
          </aside>
        </div>

        <footer className="mt-10 flex flex-col gap-2 border-t border-(--color-border) pt-5 text-xs text-(--color-muted) sm:flex-row sm:items-center sm:justify-between">
          <p>Powered by <Link href="/" className="font-semibold text-(--color-white)">Yepper</Link></p>
          <p>Are you a creator? <Link href="/login" className="font-semibold text-(--color-white)">Get your own page</Link></p>
        </footer>
      </div>

      {shareOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-(--color-inverse)/70 p-4" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShareOpen(false);
        }}>
          <section role="dialog" aria-modal="true" aria-labelledby="share-dialog-title" className="w-full max-w-sm rounded-2xl bg-(--color-surface-2) p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="share-dialog-title" className="font-(--font-display) text-xl font-bold">Share this page</h2>
                <p className="mt-1 break-all text-xs text-(--color-muted)">{shareUrl.toString()}</p>
              </div>
              <button type="button" onClick={() => setShareOpen(false)} aria-label="Close share options" className="min-h-11 min-w-11 rounded-full bg-(--color-surface-3)">×</button>
            </div>
            <button type="button" onClick={() => void shareProfile()} className="mt-4 min-h-11 w-full rounded-xl bg-(--color-coral) px-4 text-sm font-bold text-on-inverse">Copy link</button>
            <a href={`https://wa.me/?text=${encodeURIComponent(shareUrl.toString())}`} target="_blank" rel="noopener noreferrer" className="mt-2 flex min-h-11 w-full items-center justify-center rounded-xl bg-(--color-surface-3) px-4 text-sm font-semibold">Share on WhatsApp</a>
            <div className="mt-5 flex flex-col items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(shareUrl.toString())}`} alt={`QR code for ${creator.name}'s Yepper page`} loading="lazy" className="h-44 w-44 rounded-lg bg-white p-2" />
              <p className="text-xs text-(--color-muted)">Scan to open the creator page</p>
            </div>
          </section>
        </div>
      )}

      {selectedPackages.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 bg-(--color-surface-2) p-3 shadow-[0_-8px_24px_rgba(0,0,0,0.12)] lg:hidden" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}>
          <BookingSummary
            count={selectedPackages.length}
            selectedPlatformCount={selectedPlatformCount}
            quote={packageQuote}
            loading={quoteLoading}
            error={quoteError}
            onContinue={continueBooking}
          />
        </div>
      )}

      <AdSpacesModal
        creator={modalCreator}
        initialPackageCode={selectedPackageCode}
        initialCommitmentMonths={1}
        open={Boolean(selectedPlatform && selectedPlatform.platform !== 'instagram')}
        onClose={() => {
          setSelectedPlatform(null);
          setSelectedPackageCode(null);
          const url = new URL(window.location.href);
          url.searchParams.delete('bookPlatform');
          url.searchParams.delete('bookCode');
          url.searchParams.delete('continueBooking');
          window.history.replaceState(null, '', url);
        }}
        campaignSource={campaignSource}
        sourceCreatorId={sourceCreatorId}
      />
    </main>
  );
}

function ProofStat({ label, value, source }: { label: string; value: string; source: 'Connected' | 'Self-reported' }) {
  return (
    <article className="rounded-2xl bg-(--color-surface-2) p-3 shadow-sm sm:p-4">
      <p className="font-(--font-display) text-2xl font-bold leading-tight sm:text-3xl">{value}</p>
      <p className="mt-1 text-xs font-medium">{label}</p>
      <p className="mt-1 text-[10px] text-(--color-muted)">{source}</p>
    </article>
  );
}

function AudienceChip({ label }: { label: string }) {
  return <span className="rounded-full bg-(--color-surface-2) px-3 py-1.5 text-xs text-(--color-muted)">{label}</span>;
}

function PackageCard({ name, description, leadTime, price, selected, onAction }: {
  name: string;
  description: string;
  leadTime: number;
  price: number;
  selected: boolean;
  onAction: () => void;
}) {
  return (
    <article className="rounded-2xl bg-(--color-surface-2) p-4 shadow-sm transition-transform active:scale-[0.98]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-semibold">{name}</h4>
          </div>
          <p className="mt-1 text-sm text-(--color-muted)">{description}</p>
          <p className="mt-2 text-xs text-(--color-muted)">Posted within {leadTime} days</p>
        </div>
        <p className="shrink-0 text-right font-(--font-display) text-lg font-bold">RWF {formatPrice(price)}</p>
      </div>
      <button type="button" onClick={onAction} aria-pressed={selected} className={`mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-transform active:scale-[0.98] ${selected ? 'bg-(--color-coral) text-on-inverse' : 'bg-(--color-surface-3)'}`}>
        <span className="flex h-5 w-5 items-center justify-center rounded-full border border-current text-xs">{selected ? '✓' : '+'}</span>
        {selected ? 'Selected' : 'Select package'}
      </button>
    </article>
  );
}

function AddOnCard({ addon, onRequest }: {
  addon: PublicCreatorPageData['addOns'][keyof PublicCreatorPageData['addOns']];
  onRequest: () => void;
}) {
  const description = addon.description;
  const price = 'price' in addon ? addon.price : null;
  const promo = 'customerDiscountPercent' in addon
    ? [
      isValidStat(addon.customerDiscountPercent) ? `Customers get ${addon.customerDiscountPercent}% off` : '',
      isValidStat(addon.creatorCommissionPercent) ? `creator earns ${addon.creatorCommissionPercent}% commission` : '',
      'pay only for results',
    ].filter(Boolean).join(' · ')
    : '';
  const hours = 'hoursPerEvent' in addon
    ? `${addon.hoursPerEvent ?? 'Flexible'} hours per event · ${addon.eventsPerMonth ?? 'Flexible'} events per month`
    : 'hours' in addon ? `${addon.hours ?? 'Flexible'} hours` : '';
  return (
    <article className="flex items-start justify-between gap-3 rounded-2xl bg-(--color-surface-2) p-4 shadow-sm">
      <div>
        <h4 className="font-semibold">{addonTitle(addon)}</h4>
        {description && <p className="mt-1 text-sm text-(--color-muted)">{description}</p>}
        {promo && <p className="mt-1 text-xs text-(--color-muted)">{promo}</p>}
        {hours && <p className="mt-1 text-xs text-(--color-muted)">{hours}</p>}
      </div>
      <div className="shrink-0 text-right">
        <p className="text-sm font-semibold">{isValidStat(price) ? `RWF ${formatPrice(price)}` : 'Request'}</p>
        <button type="button" onClick={onRequest} className="mt-2 min-h-11 rounded-lg bg-(--color-surface-3) px-3 text-xs font-semibold">Request</button>
      </div>
    </article>
  );
}

function BookingSummary({ count, selectedPlatformCount, quote, loading, error, onContinue }: {
  count: number;
  selectedPlatformCount: number;
  quote: PackageQuote | null;
  loading: boolean;
  error: string;
  onContinue: () => void;
}) {
  return (
    <section aria-label="Selected packages" className="rounded-2xl bg-(--color-surface-2) p-4 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="font-semibold">{count} {count === 1 ? 'package' : 'packages'}</p>
        <p className="font-(--font-display) text-lg font-bold">
          {loading ? 'Calculating…' : quote ? `RWF ${formatPrice(quote.total)}` : 'Total unavailable'}
        </p>
      </div>
      {selectedPlatformCount >= 2 && quote?.bundled && quote.bundleDiscountRate > 0 && (
        <p className="mt-1 text-right text-xs font-medium text-(--color-muted)">
          Includes {Math.round(quote.bundleDiscountRate * 100)}% cross-platform discount in this quote
        </p>
      )}
      {error && <p role="alert" className="mt-2 text-xs text-(--color-coral-text)">{error}</p>}
      <button
        type="button"
        onClick={onContinue}
        className="mt-3 min-h-11 w-full rounded-xl bg-(--color-coral) px-4 text-sm font-bold text-on-inverse transition-transform active:scale-[0.98]"
      >
        Continue
      </button>
      <p className="mt-2 text-xs text-(--color-muted)">Continue opens booking for the first selected package; selected packages are booked separately.</p>
    </section>
  );
}

function addonTitle(addon: PublicCreatorPageData['addOns'][keyof PublicCreatorPageData['addOns']]) {
  if ('customerDiscountPercent' in addon) return 'Promo code campaign';
  if ('hoursPerEvent' in addon) return 'Pop-up appearance';
  if ('hours' in addon) return 'In-store appearance';
  return 'Story add-on';
}

function Field({ label, children }: { label: ReactNode; children: ReactNode }) {
  return   <label className="block text-xs font-semibold text-(--color-muted)">{label}{children}</label>;
}

function SectionHeading({ id, title, description }: { id?: string; title: string; description?: string }) {
  return (
    <div>
      <h2 id={id} className="font-(--font-display) text-xl font-bold sm:text-2xl">{title}</h2>
      {description && <p className="mt-1 text-sm text-(--color-muted)">{description}</p>}
    </div>
  );
}

function HowStep({ icon, title, description }: { icon: 'package' | 'payment' | 'report'; title: string; description: string }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-(--color-surface-3) text-(--color-white)">
        {icon === 'package' && <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current stroke-2"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="m4 7.5 8 4.5 8-4.5M12 12v9" /></svg>}
        {icon === 'payment' && <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current stroke-2"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18m-14 5h4" /></svg>}
        {icon === 'report' && <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current stroke-2"><path d="M5 3h10l4 4v14H5z" /><path d="M14 3v5h5m-11 5h8m-8 4h5" /></svg>}
      </span>
      <div><h3 className="text-sm font-semibold">{title}</h3><p className="mt-0.5 text-xs text-(--color-muted)">{description}</p></div>
    </li>
  );
}

function PlatformIcon({ platform }: { platform: PublicCreatorPlatform['platform'] }) {
  if (platform === 'youtube') {
    return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 fill-current"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.3 3.6-6.3 3.6Z" /></svg>;
  }
  if (platform === 'instagram') {
    return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current stroke-2"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" className="fill-current stroke-none" /></svg>;
  }
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 fill-current"><path d="M19.6 7.1a5.8 5.8 0 0 1-3.5-1.2v8.2a6.1 6.1 0 1 1-5.3-6.1v3.3a2.8 2.8 0 1 0 2 2.7V0h3.3a5.8 5.8 0 0 0 3.5 4.1v3Z" /></svg>;
}

function VerifiedMark() {
  return <span aria-label="Verified connected account" title="Verified account" className="flex h-5 w-5 items-center justify-center rounded-full bg-(--yp-blue) text-on-inverse"><svg aria-hidden="true" viewBox="0 0 20 20" className="h-3 w-3 fill-current"><path d="m8 13.2-3-3 1.4-1.4L8 10.4l5.6-5.6L15 6.2l-7 7Z" /></svg></span>;
}

function ShareIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current stroke-2"><path d="M12 16V4m0 0L7 9m5-5 5 5" /><path d="M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6" /></svg>;
}
