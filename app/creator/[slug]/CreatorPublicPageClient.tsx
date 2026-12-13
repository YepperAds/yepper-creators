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
import { brandColor } from '@/app/_lib/brand-color';
import BrandedQrCode from '@/app/_components/shared/BrandedQrCode';
import CountryPhoneField from '@/app/_components/shared/CountryPhoneField';
import { getCountries, parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';
const PAGE_INPUT_CLASS = 'mt-1.5 min-h-11 w-full rounded-md bg-surface-3 px-3 py-2.5 text-[15px] font-normal text-main outline-none ring-main/70 transition-shadow placeholder:text-subtle focus:ring-2';

const PACKAGE_DESCRIPTIONS: Record<string, string> = {
  brand_visit_video: 'The creator visits your business and films a video there.',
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
  const [businessName, setBusinessName] = useState('');
  const [location, setLocation] = useState('');
  const [phoneCountry, setPhoneCountry] = useState<CountryCode>('RW');
  const [contactPhone, setContactPhone] = useState('');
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
    if (creator.canRequest && restoredSelection.length > 0) setSelectedPackages(restoredSelection);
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
    if (creator.canRequest && bookingPlatform && bookingCode && token) {
      setSelectedPlatform(bookingPlatform);
      setSelectedPackageCode(bookingCode);
      if (bookingPlatform.platform === 'instagram') {
        setActivePlatform(bookingPlatform);
        setQuotePlatform(bookingPlatform);
        if (restoredSelection.length > 0) {
          setBrief(restoredSelection
            .map((selection) => `${platformLabel(selection.platform)}: ${selection.name}`)
            .join('; '));
        }
        document.getElementById('custom-quote-request')?.scrollIntoView({ behavior: 'smooth' });
      }
    } else if (creator.canRequest && params.get('continueBooking') === '1' && token && restoredSelection[0]) {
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
    if (token && params.has('quotePlatform')) {
      try {
        const quoteDraft = sessionStorage.getItem(`${QUOTE_DRAFT_STORAGE_KEY}:${creator.slug}`);
        if (quoteDraft) {
          const parsed: unknown = JSON.parse(quoteDraft);
          if (parsed && typeof parsed === 'object') {
            const draft = parsed as Record<string, unknown>;
            if (typeof draft.businessName === 'string') setBusinessName(draft.businessName);
            if (typeof draft.location === 'string') setLocation(draft.location);
            if (typeof draft.contactPhone === 'string') setContactPhone(draft.contactPhone);
            if (typeof draft.phoneCountry === 'string') {
              const restoredCountry = getCountries().find((country) => country === draft.phoneCountry);
              if (restoredCountry) setPhoneCountry(restoredCountry);
            }
            if (typeof draft.googleMapsLink === 'string') setGoogleMapsLink(draft.googleMapsLink);
            if (typeof draft.preferredDates === 'string') setPreferredDates(draft.preferredDates);
            if (typeof draft.brief === 'string') setBrief(draft.brief);
            if (typeof draft.destinationUrl === 'string') setDestinationUrl(draft.destinationUrl);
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
    const response = await fetch(`/api/creators/public/${encodeURIComponent(creator.slug)}/booking-intent`, {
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
    // The exact quote endpoint requires a signed-in user (it applies the
    // live pricing config). Visitors who aren't logged in see an estimate
    // built from the listed package prices instead; the exact total is
    // calculated once they log in to continue booking.
    const token = getToken();
    if (selectedPackages.length === 0 || !authenticated || !token) {
      setPackageQuote(null);
      setQuoteError('');
      setQuoteLoading(false);
      return;
    }
    const controller = new AbortController();
    setPackageQuote(null);
    setQuoteLoading(true);
    setQuoteError('');
    fetch('/api/social/campaigns/quote', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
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
  }, [authenticated, creator.id, selectedPackages]);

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
    if (!creator.canRequest) {
      setQuoteError('This creator is finishing their Yepper setup. Booking will be available once they accept their invite.');
      return;
    }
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
      if (selectedPackages.length > 0) {
        setBrief(selectedPackages
          .map((selection) => `${platformLabel(selection.platform)}: ${selection.name}`)
          .join('; '));
      }
      setQuotePlatform(platform);
      document.getElementById('custom-quote-request')?.scrollIntoView({ behavior: 'smooth' });
      if (creator.acceptsPayments && platform.platform === 'instagram') {
        recordBookingIntent(platform, 'package')
          .catch((error) => console.error('[creator-page] Booking attribution failed:', error));
      }
      return;
    }
    setSelectedPackageCode(firstSelection.code);
    setSelectedPlatform(platform);
    recordBookingIntent(platform, 'package')
      .catch((error) => console.error('[creator-page] Booking attribution failed:', error));
  };

  const submitQuote = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!creator.canRequest) {
      setMessage('This creator is finishing their Yepper setup. Requests will be available once they accept their invite.');
      return;
    }
    if (creator.creatorPreferences?.pauseBookings) {
      setMessage('Bookings are paused right now. Please check back when the creator resumes requests.');
      return;
    }
    const requestedPlatform = quotePlatform || activePlatform || creator.platforms[0];
    if (!requestedPlatform || submitting) return;
    const parsedPhone = parsePhoneNumberFromString(contactPhone, phoneCountry);
    if (!parsedPhone?.isValid()) {
      setMessage('Enter a valid phone number for the selected country.');
      return;
    }
    if (!authenticated) {
      try {
        sessionStorage.setItem(`${QUOTE_DRAFT_STORAGE_KEY}:${creator.slug}`, JSON.stringify({
          businessName,
          location,
          phoneCountry,
          contactPhone,
          googleMapsLink,
          preferredDates,
          brief,
          destinationUrl,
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
      if (creator.acceptsPayments && requestedPlatform.platform === 'instagram') {
        const instagramSelections = selectedPackages.filter((selection) => selection.platform === 'instagram');
        if (selectedPackages.length !== 1 || instagramSelections.length !== 1) {
          setMessage('Choose one Instagram package at a time for direct checkout.');
          return;
        }
        const response = await fetch(`${BACKEND_URL}/api/social/instagram/package-bookings`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
          },
          body: JSON.stringify({
            creator_id: creator.id,
            package_code: instagramSelections[0].code,
            business_name: businessName || null,
            business_location: location,
            contact_phone: parsedPhone.number,
            google_maps_link: googleMapsLink || null,
            preferred_dates: preferredDates,
            brief,
            destination_url: destinationUrl || null,
            campaign_source: campaignSource,
            source_creator_id: sourceCreatorId,
          }),
        });
        const booking = await response.json().catch(() => ({}));
        if (!response.ok || !booking.success || !booking.data?.id) {
          throw new Error(booking.message || 'Could not create this Instagram package booking');
        }
        const paymentResponse = await fetch(
          `${BACKEND_URL}/api/social/custom-quotes/${encodeURIComponent(booking.data.id)}/pay`,
          {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
            },
          },
        );
        const payment = await paymentResponse.json().catch(() => ({}));
        if (!paymentResponse.ok || !payment.success || !payment.data?.paymentUrl) {
          throw new Error(payment.message || 'Your booking was created, but checkout could not be started.');
        }
        window.location.assign(payment.data.paymentUrl);
        return;
      }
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
          service_type: 'custom_campaign',
          business_name: businessName || null,
          business_location: location,
          contact_phone: parsedPhone.number,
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
      setPhoneCountry('RW');
      setContactPhone('');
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
  const activePlatformCanCheckout = creator.acceptsPayments;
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

  const [showAllWork, setShowAllWork] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 280);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const brand = brandColor(creator.name);
  const estimatedTotal = selectedPackages.reduce((sum, selection) => sum + selection.price, 0);
  const totalAudience = creator.platforms.reduce((sum, platform) => sum + (isValidStat(platform.audienceCount) ? platform.audienceCount : 0), 0);
  const visibleWork = showAllWork ? recentVideos : recentVideos.slice(0, 6);
  const visiblePackages = activePlatform?.packages.filter((item) => creator.packageSettings?.[item.code]?.visible !== false) ?? [];
  const aboutImage = creator.coverImage || creator.avatar;
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <main className="yp-app yp-aurora min-h-screen text-main">
      <div className="mx-auto max-w-[1440px] md:p-2">
        <div className="relative overflow-hidden bg-panel-solid md:rounded-(--yp-radius-panel) md:ring-1 md:ring-hairline">
          {/* Sticky top bar: transparent over the hero, takes the creator's color once you scroll */}
          <header
            className="sticky top-0 z-40 flex h-16 items-center gap-3 px-4 transition-[background-color] duration-300 sm:px-8"
            style={{ backgroundColor: scrolled ? `color-mix(in srgb, ${brand.color} 55%, #121214)` : 'transparent' }}
          >
            <Link href="/" aria-label="Yepper home" className="flex h-10 shrink-0 items-center rounded-full bg-black/35 px-3 backdrop-blur transition-colors hover:bg-black/55">
              <Image src="/logos/yepper-logo.png" alt="Yepper" width={84} height={24} priority className="h-6 w-auto object-contain" />
            </Link>
            <div className={`flex min-w-0 items-center gap-3 transition-opacity duration-300 ${scrolled ? 'opacity-100' : 'pointer-events-none opacity-0'}`} aria-hidden={!scrolled}>
              <button type="button" tabIndex={scrolled ? 0 : -1} onClick={() => scrollTo('packages')} className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-coral px-4 text-sm font-bold text-on-inverse shadow-lg transition-transform hover:scale-105">
                <BookIcon className="h-4 w-4" /> Book
              </button>
              <span className="truncate font-(--font-display) text-lg font-bold text-white sm:text-xl">{creator.name}</span>
            </div>
            <span className="flex-1" />
            <button type="button" onClick={() => setShareOpen(true)} aria-label="Share creator page" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur transition-colors hover:bg-black/55">
              <ShareIcon />
            </button>
            {!authenticated && (
              <Link href="/login" className="hidden h-10 shrink-0 items-center rounded-full px-4 text-sm font-bold text-white/85 transition-colors hover:text-white sm:flex">Log in</Link>
            )}
            {!isPageOwner && (
              <Link href="/login" className="hidden h-10 shrink-0 items-center rounded-full bg-white px-5 text-sm font-bold text-neutral-950 transition-transform hover:scale-[1.04] sm:flex">Get your own page</Link>
            )}
          </header>

          {/* Hero: a link-in-bio style profile card, centered on phones */}
          <section className="relative -mt-16 overflow-hidden px-4 pb-8 pt-24 sm:px-8 sm:pb-10 sm:pt-28" style={{ backgroundColor: brand.color }}>
            {creator.coverImage && (
              <Image src={creator.coverImage} alt="" fill priority unoptimized sizes="(max-width: 1440px) 100vw, 1440px" className="object-cover" />
            )}
            {/* Flat, even dim so the white text reads on any photo or color. */}
            <div className={`absolute inset-0 ${creator.coverImage ? 'bg-black/50' : 'bg-black/25'}`} />

            <div className="relative grid items-end gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
              <div className="flex flex-col items-center text-center text-white sm:flex-row sm:items-end sm:gap-7 sm:text-left">
                <div className="yp-avatar rounded-full p-1 shadow-[0_16px_48px_rgba(0,0,0,0.5)]" style={{ backgroundColor: '#E8472B' }}>
                  <div className="yp-avatar relative h-32 w-32 overflow-hidden rounded-full bg-surface-3 ring-4 ring-black/40 sm:h-40 sm:w-40 lg:h-44 lg:w-44">
                    {creator.avatar ? (
                      <Image src={creator.avatar} alt={`${creator.name} profile`} fill priority unoptimized sizes="176px" className="object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center font-(--font-display) text-6xl font-bold" style={{ backgroundColor: brand.color, color: brand.ink }}>{creator.name.charAt(0).toUpperCase()}</div>
                    )}
                  </div>
                </div>
                <div className="mt-5 min-w-0 sm:mt-0 sm:pb-2">
                  {creator.platforms.length > 0 && (
                    <p className="inline-flex items-center gap-1.5 rounded-full bg-black/35 px-3 py-1 text-sm font-semibold backdrop-blur"><VerifiedMark /> Verified on Yepper</p>
                  )}
                  <h1 className="mt-3 break-words font-(--font-display) text-4xl font-extrabold leading-[1.02] tracking-tight drop-shadow-sm sm:text-5xl lg:text-6xl">{creator.name}</h1>
                  <p className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[15px] font-medium text-white/90 sm:justify-start">
                    {creator.username && <span>@{creator.username}</span>}
                    {creator.username && <span aria-hidden="true">·</span>}
                    <span>{creator.city || 'Kigali'}</span>
                  </p>
                  {creator.categories?.length > 0 && (
                    <div className="mt-4 flex flex-wrap justify-center gap-2 sm:justify-start">
                      {creator.categories.slice(0, 4).map((category) => <span key={category} className="rounded-full bg-white/15 px-3 py-1 text-sm font-semibold text-white backdrop-blur">{category}</span>)}
                    </div>
                  )}
                </div>
              </div>

              {/* Media-kit snapshot */}
              <div className="rounded-3xl bg-black/35 p-5 text-white ring-1 ring-white/15 backdrop-blur-xl">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-white/70">Media kit</p>
                <div className="mt-3 grid grid-cols-2 gap-4">
                  <div>
                    <p className="font-(--font-display) text-3xl font-bold tabular-nums">{totalAudience > 0 ? formatCount(totalAudience) : '—'}</p>
                    <p className="text-sm text-white/75">total audience</p>
                  </div>
                  <div>
                    <p className="font-(--font-display) text-3xl font-bold tabular-nums">{creator.platforms.length}</p>
                    <p className="text-sm text-white/75">platform{creator.platforms.length === 1 ? '' : 's'}</p>
                  </div>
                </div>
                {creator.platforms.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {creator.platforms.map((platform) => (
                      <span key={platform.platform} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/15 px-3 text-sm font-semibold capitalize">
                        <PlatformIcon platform={platform.platform} />
                        {isValidStat(platform.audienceCount) ? formatCount(platform.audienceCount) : platformLabel(platform.platform)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          <div className="relative px-4 pb-10 sm:px-8">

            {(creator.creatorPreferences?.pauseBookings || shareMessage) && (
              <div className="relative space-y-2 pt-5">
                {creator.creatorPreferences?.pauseBookings && (
                  <p className="rounded-lg bg-surface-3 px-4 py-3 text-sm text-subtle">This creator is not accepting new bookings right now. You can still explore their page.</p>
                )}
                {shareMessage && <p role="status" className="break-all text-sm text-subtle">{shareMessage}</p>}
              </div>
            )}

            {/* Action bar */}
            <div className="relative flex flex-wrap items-center gap-3 py-7 sm:gap-4">
              {!creator.canRequest && (
                <p role="status" className="w-full rounded-xl bg-surface-3 px-4 py-3 text-sm text-subtle">
                  This creator is finishing their Yepper setup. Booking and quote requests will open once they accept their invite.
                </p>
              )}
              <button
                type="button"
                disabled={!creator.canRequest}
                onClick={() => scrollTo(activePlatformCanCheckout ? 'packages' : 'custom-quote-request')}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-coral px-6 text-[15px] font-bold text-on-inverse shadow-[0_10px_28px_rgba(232,71,43,0.4)] transition-transform hover:scale-[1.03] hover:bg-coral-dark active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100 sm:flex-none"
              >
                <BookIcon className="h-5 w-5" />
                {activePlatformCanCheckout ? 'Book a package' : 'Request a quote'}
              </button>
              <button type="button" onClick={() => setShareOpen(true)} aria-label="Share this page" title="Share" className="flex h-12 w-12 items-center justify-center rounded-full bg-glass text-main ring-1 ring-hairline transition-colors hover:bg-glass-strong">
                <ShareIcon />
              </button>
              {creator.platforms.length > 0 && (
                <div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto" role="group" aria-label="Choose a platform">
                  {creator.platforms.map((platform) => (
                    <button
                      key={platform.platform}
                      type="button"
                      aria-pressed={activePlatform?.platform === platform.platform}
                      onClick={() => { setActivePlatform(platform); setQuotePlatform(platform); }}
                      className="flex h-10 items-center gap-2 rounded-full bg-glass px-4 text-sm font-semibold text-main ring-1 ring-hairline transition-colors hover:bg-glass-strong aria-pressed:bg-main aria-pressed:text-background aria-pressed:ring-main"
                    >
                      <PlatformIcon platform={platform.platform} />
                      {platformLabel(platform.platform)}
                      {isValidStat(platform.audienceCount) && <span className="font-normal opacity-70">{formatCount(platform.audienceCount)}</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]">
              <div className="min-w-0 space-y-14">
                {/* Audience proof */}
                <section aria-labelledby="proof-heading">
                  <SectionHeading id="proof-heading" title="Audience" description={activePlatform ? `On ${platformLabel(activePlatform.platform)}` : undefined} />
                  {proofStats.length > 0 ? (
                    <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {proofStats.map((stat) => <ProofStat key={stat.label} {...stat} />)}
                    </div>
                  ) : (
                    <p className="mt-4 inline-flex rounded-full bg-surface-2 px-4 py-2 text-sm font-semibold text-subtle">New on Yepper</p>
                  )}
                  {audienceDetails && [
                    audienceDetails.ageRange,
                    audienceDetails.genderSplit,
                    audienceDetails.topCountries?.length > 0 ? audienceDetails.topCountries.join(', ') : '',
                    isValidStat(audienceDetails.monthlyReach) ? 'reach' : '',
                  ].some(Boolean) && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {audienceDetails.ageRange && <AudienceChip label={`Age ${audienceDetails.ageRange}`} />}
                      {audienceDetails.genderSplit && <AudienceChip label={audienceDetails.genderSplit} />}
                      {audienceDetails.topCountries?.length > 0 && <AudienceChip label={`Top countries: ${audienceDetails.topCountries.join(', ')}`} />}
                      {isValidStat(audienceDetails.monthlyReach) && <AudienceChip label={`${formatCount(audienceDetails.monthlyReach)} monthly reach`} />}
                      <span className="text-sm text-subtle">Self-reported</span>
                    </div>
                  )}
                </section>

                {/* Recent work gallery */}
                <section aria-labelledby="recent-heading">
                  <SectionHeading id="recent-heading" title="Recent work" description="Latest posts and how they performed" />
                  {visibleWork.length > 0 ? (
                    <>
                      <div className={`mt-5 grid gap-3 sm:gap-4 ${activePlatform?.platform === 'youtube' ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-4'}`}>
                        {visibleWork.map((video, index) => (
                          <a
                            key={`${video.url}-${index}`}
                            href={video.url || undefined}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open ${video.title || 'creator post'}${isValidStat(video.views) ? ` with ${formatCount(video.views)} views` : ''}`}
                            className="group block"
                          >
                            <span className={`relative block overflow-hidden rounded-2xl bg-surface-3 ring-1 ring-hairline ${activePlatform?.platform === 'youtube' ? 'aspect-video' : 'aspect-[4/5]'}`}>
                              {video.thumbnail && <Image src={video.thumbnail} alt="" fill unoptimized sizes="(max-width: 640px) 100vw, 360px" className="object-cover transition-transform duration-500 group-hover:scale-105" />}
                              <span className="absolute inset-0 bg-black/35" />
                              <span className="absolute left-1/2 top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 scale-90 items-center justify-center rounded-full bg-white/90 text-neutral-950 opacity-0 shadow-xl transition-all group-hover:scale-100 group-hover:opacity-100"><PlayGlyph /></span>
                              {isValidStat(video.views) && (
                                <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-xs font-bold text-white backdrop-blur">
                                  {formatCount(video.views)} views
                                </span>
                              )}
                            </span>
                            <span className="mt-2.5 block line-clamp-2 text-[15px] font-semibold leading-snug text-main">{video.title || 'Untitled post'}</span>
                            <span className="mt-0.5 block text-sm text-subtle">
                              {[video.publishedAt ? formatDate(video.publishedAt) : '', isValidStat(video.likes) ? `${formatCount(video.likes)} likes` : ''].filter(Boolean).join(' · ')}
                            </span>
                          </a>
                        ))}
                      </div>
                      {recentVideos.length > 6 && (
                        <button type="button" onClick={() => setShowAllWork((value) => !value)} className="mt-5 h-10 rounded-full bg-glass px-5 text-sm font-bold text-main ring-1 ring-hairline transition-colors hover:bg-glass-strong">
                          {showAllWork ? 'Show less' : `See all ${recentVideos.length}`}
                        </button>
                      )}
                    </>
                  ) : (
                    <p className="mt-3 text-[15px] text-subtle">Recent posts will appear here when available.</p>
                  )}
                </section>

                {/* Packages */}
                <section id="packages" className="scroll-mt-20" aria-labelledby="packages-heading">
                  <SectionHeading
                    id="packages-heading"
                    title="Work with me"
                    description={creator.acceptsPayments
                      ? 'Pick one or more packages. Yepper holds the payment until the post is live.'
                      : 'Choose a package to request. Payment becomes available after the creator is ready.'}
                  />

                  <div className="mt-5">
                    {visiblePackages.length ? (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {visiblePackages.map((item) => (
                          <PackageCard
                            key={item.code}
                            accent={brand.color}
                            platform={activePlatform!.platform}
                            name={item.name}
                            description={item.description || PACKAGE_DESCRIPTIONS[item.code] || 'Creator campaign placement on this platform.'}
                            leadTime={creator.packageSettings?.[item.code]?.leadTimeDays ?? 7}
                            price={item.monthlyPrice}
                            selected={selectedPackages.some((selection) => selection.platform === activePlatform!.platform && selection.code === item.code)}
                            disabled={!creator.canRequest}
                            onAction={() => togglePackageSelection(activePlatform!, item)}
                          />
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-3xl bg-glass p-5 text-[15px] text-subtle ring-1 ring-hairline">Packages for this platform are not listed yet. Request a custom quote to discuss a campaign.</p>
                    )}
                  </div>

                  {creator.monthlyPlans?.length > 0 && (
                    <div className="mt-10">
                      <h3 className="font-(--font-display) text-xl font-bold">Monthly plans</h3>
                      <p className="mt-1 text-sm text-subtle">3 months: 5% off · 6 months: 10% off, paid upfront</p>
                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        {creator.monthlyPlans.map((plan) => {
                          const months = planCommitments[plan.id] ?? 1;
                          const discount = months === 6 ? 0.1 : months === 3 ? 0.05 : 0;
                          const upfrontTotal = Math.round(plan.monthlyPrice * months * (1 - discount));
                          return (
                            <article key={plan.id} className="flex flex-col rounded-3xl bg-glass p-5 ring-1 ring-hairline transition-colors hover:bg-glass-strong">
                              <h4 className="text-lg font-bold">{plan.name}</h4>
                              <p className="mt-1 font-(--font-display) text-2xl font-bold tabular-nums">RWF {formatPrice(plan.monthlyPrice)}<span className="ml-1 font-sans text-sm font-medium text-subtle">/ month</span></p>
                              <ul className="mt-3 flex-1 space-y-1.5 text-[15px] text-subtle">
                                {plan.includedItems.map((item, index) => (
                                  <li key={`${plan.id}-${index}`} className="flex gap-2"><span className="text-coral-text" aria-hidden="true">✓</span>{item}</li>
                                ))}
                              </ul>
                              <div className="mt-4 flex gap-1 rounded-full bg-surface-3 p-1" role="group" aria-label={`Commitment for ${plan.name}`}>
                                {([1, 3, 6] as const).map((option) => (
                                  <button
                                    key={option}
                                    type="button"
                                    aria-pressed={months === option}
                                    onClick={() => setPlanCommitments((current) => ({ ...current, [plan.id]: option }))}
                                    className="h-8 flex-1 rounded-full text-sm font-semibold text-subtle transition-colors aria-pressed:bg-main aria-pressed:text-background"
                                  >
                                    {option} mo
                                  </button>
                                ))}
                              </div>
                              <p className="mt-2 text-sm font-semibold">{months} month{months === 1 ? '' : 's'} · RWF {formatPrice(upfrontTotal)} upfront</p>
                              <button
                                type="button"
                                disabled={!creator.canRequest}
                                onClick={() => {
                                  setBrief(`${plan.name} · ${months} month${months === 1 ? '' : 's'} · RWF ${formatPrice(upfrontTotal)} total${plan.includedItems.length ? ` · Includes: ${plan.includedItems.join(', ')}` : ''}`);
                                  scrollTo('custom-quote-request');
                                }}
                                className="mt-4 h-11 rounded-full bg-main text-sm font-bold text-background transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
                              >Request this plan</button>
                            </article>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {addOns.length > 0 && (
                    <div className="mt-10">
                      <h3 className="font-(--font-display) text-xl font-bold">Add-ons</h3>
                      <div className="mt-4 space-y-1">
                        {addOns.map(([key, addon]) => (
                          <AddOnCard
                            key={key}
                            addon={addon}
                            disabled={!creator.canRequest}
                            onRequest={() => {
                              setBrief(`${addonTitle(addon)}${addon.description ? ` · ${addon.description}` : ''}`);
                              scrollTo('custom-quote-request');
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </section>

                {/* About the creator */}
                <section aria-labelledby="about-heading">
                  <SectionHeading id="about-heading" title="About" />
                  <div className="mt-5 overflow-hidden rounded-3xl bg-glass ring-1 ring-hairline">
                    <div className="relative h-56 sm:h-72" style={{ backgroundColor: brand.color }}>
                      {aboutImage && <Image src={aboutImage} alt="" fill unoptimized sizes="(max-width: 1024px) 100vw, 900px" className="object-cover" />}
                      <div className="absolute inset-0 bg-black/35" />
                      <div className="absolute bottom-4 left-5 right-5 text-white">
                        <p className="flex items-center gap-2 font-(--font-display) text-2xl font-bold">{creator.name} {creator.platforms.length > 0 && <VerifiedMark />}</p>
                        {totalAudience > 0 && <p className="mt-1 text-[15px] text-white/85">{formatPrice(totalAudience)} people across {creator.platforms.length} platform{creator.platforms.length === 1 ? '' : 's'}</p>}
                      </div>
                    </div>
                    <div className="space-y-4 p-5">
                      <p className="max-w-3xl whitespace-pre-line text-[15px] leading-7 text-subtle">
                        {creator.bio || `${creator.name} creates content for an audience in ${creator.city || 'Kigali'} and beyond. Book a package and Yepper handles payment and proof of posting.`}
                      </p>
                      {creator.categories?.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {creator.categories.map((category) => <span key={category} className="rounded-full bg-surface-3 px-3 py-1.5 text-sm font-medium">{category}</span>)}
                        </div>
                      )}
                      {creator.platforms.some((platform) => platform.profileUrl) && (
                        <div className="flex flex-wrap gap-2">
                          {creator.platforms.filter((platform) => platform.profileUrl).map((platform) => (
                            <a key={platform.platform} href={platform.profileUrl!} target="_blank" rel="noopener noreferrer" className="flex h-9 items-center gap-2 rounded-full border border-border px-3 text-sm font-semibold capitalize transition-colors hover:border-main">
                              <PlatformIcon platform={platform.platform} /> {platformLabel(platform.platform)}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </section>
              </div>

              <aside className="space-y-4 lg:sticky lg:top-20">
                {selectedPackages.length > 0 && (
                  <div className="hidden lg:block">
                    <BookingSummary
                      estimate={estimatedTotal}
                      count={selectedPackages.length}
                      selectedPlatformCount={selectedPlatformCount}
                      quote={packageQuote}
                      loading={quoteLoading}
                      error={quoteError}
                      disabled={!creator.canRequest}
                      acceptsPayments={creator.acceptsPayments}
                      onContinue={continueBooking}
                    />
                  </div>
                )}
                {activeProfilePlatform && (!creator.acceptsPayments || activeProfilePlatform.platform === 'instagram') && (
                  <section id="custom-quote-request" className="scroll-mt-20 rounded-3xl bg-glass p-5 ring-1 ring-hairline sm:p-6">
                    <SectionHeading
                      title={creator.acceptsPayments && activeProfilePlatform.platform === 'instagram' ? 'Complete your Instagram booking' : 'Request a quote'}
                      description={creator.acceptsPayments && activeProfilePlatform.platform === 'instagram'
                        ? 'The package price is fixed. Continue to secure checkout to place your booking.'
                        : 'The creator replies with a price. You won’t pay until you accept it.'}
                      small
                    />
                    <form onSubmit={submitQuote} className="mt-4 space-y-3">
                      {!(creator.acceptsPayments && activeProfilePlatform.platform === 'instagram') && <Field label="Platform">
                        <select value={activeProfilePlatform.platform} onChange={(event) => {
                          const platform = creator.platforms.find((item) => item.platform === event.target.value) || null;
                          setQuotePlatform(platform);
                          if (platform) setActivePlatform(platform);
                        }} className={`${PAGE_INPUT_CLASS} capitalize`}>
                          {creator.platforms.map((platform) => <option key={platform.platform} value={platform.platform}>{platformLabel(platform.platform)}</option>)}
                        </select>
                      </Field>}
                      <Field label={<>Business name <span className="font-normal text-subtle">(optional)</span></>}>
                        <input value={businessName} onChange={(event) => setBusinessName(event.target.value)} maxLength={160} className={PAGE_INPUT_CLASS} />
                      </Field>
                      <Field label="Business location">
                        <input value={location} onChange={(event) => setLocation(event.target.value)} required maxLength={500} placeholder="Area and nearby landmark" className={PAGE_INPUT_CLASS} />
                      </Field>
                      <div className="block text-sm font-semibold text-main">
                        <span id="quote-phone-label">Phone number</span>
                        <CountryPhoneField
                          country={phoneCountry}
                          phoneNumber={contactPhone}
                          onCountryChange={setPhoneCountry}
                          onPhoneNumberChange={setContactPhone}
                        />
                      </div>
                      {/* Set by "Request this plan" / add-on buttons; sent as the brief. */}
                      {brief && (
                        <div className="flex items-start justify-between gap-3 rounded-2xl bg-coral/10 px-4 py-3 ring-1 ring-coral/30">
                          <p className="min-w-0 text-sm text-main"><span className="font-semibold">You&apos;re requesting:</span> {brief}</p>
                          <button type="button" onClick={() => setBrief('')} aria-label="Clear requested plan" className="shrink-0 text-sm font-semibold text-subtle hover:text-main">Clear</button>
                        </div>
                      )}
                      {message && <p role="status" className="rounded-md bg-surface-3 p-3 text-sm text-subtle">{message}</p>}
                      <button type="submit" disabled={submitting || !location.trim() || !creator.canRequest} className="h-12 w-full rounded-full bg-coral px-5 text-[15px] font-bold text-on-inverse transition-transform hover:scale-[1.02] hover:bg-coral-dark active:scale-[0.98] disabled:opacity-50 disabled:hover:scale-100">
                        {submitting ? (creator.acceptsPayments && activeProfilePlatform.platform === 'instagram' ? 'Starting checkout…' : 'Sending request…')
                          : creator.acceptsPayments && activeProfilePlatform.platform === 'instagram' ? 'Pay and book'
                            : authenticated ? 'Send quote request' : 'Continue'}
                      </button>
                    </form>
                  </section>
                )}

                <section className="rounded-3xl bg-glass p-5 ring-1 ring-hairline sm:p-6" aria-labelledby="how-heading">
                  <SectionHeading id="how-heading" title="How it works" small />
                  <ol className="mt-4 space-y-4">
                    <HowStep step={1} title="Choose a package" description="Pick the platform and the kind of post you want." />
                    <HowStep
                      step={2}
                      title={activePlatformCanCheckout ? 'Pay Yepper' : 'Send a request'}
                      description={activePlatformCanCheckout
                        ? 'Your money is held safely until the work is delivered.'
                        : 'The creator must be ready before payment can begin.'}
                    />
                    <HowStep
                      step={3}
                      title={creator.acceptsPayments ? 'Creator posts' : 'Pay when ready'}
                      description={creator.acceptsPayments
                        ? 'You get a proof report with the live link and results.'
                        : 'You’ll be able to pay once the creator accepts your request and is ready.'}
                    />
                  </ol>
                </section>
              </aside>
            </div>

            {/* Creator-acquisition footer */}
            <section className="relative mt-14 overflow-hidden rounded-xl px-6 py-8 sm:px-10" style={{ backgroundColor: '#E8472B' }}>
              <div className="relative flex flex-col gap-5 text-white sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-(--font-display) text-2xl font-bold sm:text-3xl">Have an audience? Get your own page.</p>
                  <p className="mt-1 text-[15px] text-white/85">Like {creator.name}, put one link in your bio and let brands book you.</p>
                </div>
                <Link href="/login" className="flex h-12 shrink-0 items-center justify-center rounded-full bg-white px-6 text-[15px] font-bold text-neutral-950 transition-transform hover:scale-[1.04]">Claim your page</Link>
              </div>
            </section>

            <footer className="mt-8 flex flex-col gap-2 border-t border-border pt-5 text-sm text-subtle sm:flex-row sm:items-center sm:justify-between">
              <p>Powered by <Link href="/" className="font-bold text-main hover:underline">Yepper</Link>, the direct advertising marketplace</p>
              <p className="flex gap-4">
                <Link href="/how-it-works" className="hover:text-main">How it works</Link>
                <Link href="/terms" className="hover:text-main">Terms</Link>
                <Link href="/privacy" className="hover:text-main">Privacy</Link>
              </p>
            </footer>
          </div>
        </div>
      </div>

      {shareOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShareOpen(false);
        }}>
          <section role="dialog" aria-modal="true" aria-labelledby="share-dialog-title" className="w-full max-w-sm overflow-hidden rounded-2xl bg-panel shadow-2xl">
            <div className="px-5 pb-4 pt-5" style={{ backgroundColor: `color-mix(in srgb, ${brand.color} 28%, var(--yp-panel-solid))` }}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 id="share-dialog-title" className="font-(--font-display) text-2xl font-bold">Share this page</h2>
                  <p className="mt-1 break-all text-sm text-subtle">{shareUrl.toString().replace(/^https?:\/\//, '').split('?')[0]}</p>
                </div>
                <button type="button" onClick={() => setShareOpen(false)} aria-label="Close share options" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/30 text-lg text-white">×</button>
              </div>
            </div>
            <div className="px-5 pb-5">
              <div className="flex flex-col items-center gap-2 rounded-xl bg-white p-4">
                <BrandedQrCode
                  value={shareUrl.toString()}
                  centerImage={creator.avatar}
                  centerLabel={creator.name}
                  size={208}
                  title={`QR code for ${creator.name}'s Yepper page`}
                />
                <p className="text-sm font-medium text-neutral-600">Scan to open the page</p>
              </div>
              <button type="button" onClick={() => void shareProfile()} className="mt-4 h-12 w-full rounded-full bg-coral px-4 text-[15px] font-bold text-on-inverse transition-transform hover:scale-[1.02]">Copy link</button>
              <a href={`https://wa.me/?text=${encodeURIComponent(shareUrl.toString())}`} target="_blank" rel="noopener noreferrer" className="mt-2 flex h-12 w-full items-center justify-center rounded-full border border-border px-4 text-[15px] font-bold transition-colors hover:border-main">Share on WhatsApp</a>
            </div>
          </section>
        </div>
      )}

      {selectedPackages.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 p-2 lg:hidden" style={{ paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom))' }}>
          <div className="rounded-lg shadow-[0_-8px_32px_rgba(0,0,0,0.4)]" style={{ backgroundColor: `color-mix(in srgb, ${brand.color} 30%, var(--yp-surface))` }}>
            <BookingSummary
              compact
              estimate={estimatedTotal}
              count={selectedPackages.length}
              selectedPlatformCount={selectedPlatformCount}
              quote={packageQuote}
              loading={quoteLoading}
              error={quoteError}
              disabled={!creator.canRequest}
              acceptsPayments={creator.acceptsPayments}
              onContinue={continueBooking}
            />
          </div>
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

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}

function ProofStat({ label, value, source }: { label: string; value: string; source: 'Connected' | 'Self-reported' }) {
  return (
    <article className="rounded-2xl bg-glass p-4 ring-1 ring-hairline">
      <p className="font-(--font-display) text-3xl font-bold leading-tight tabular-nums">{value}</p>
      <p className="mt-1 text-sm font-medium text-main">{label}</p>
      <p className="mt-1 flex items-center gap-1 text-xs text-subtle">
        {source === 'Connected' && <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />}
        {source === 'Connected' ? 'Live from platform' : source}
      </p>
    </article>
  );
}

function AudienceChip({ label }: { label: string }) {
  return <span className="rounded-full bg-glass px-3 py-1.5 text-sm text-main ring-1 ring-hairline">{label}</span>;
}

function PackageCard({ accent, platform, name, description, leadTime, price, selected, onAction, disabled = false }: {
  accent: string;
  platform: PublicCreatorPlatform['platform'];
  name: string;
  description: string;
  leadTime: number;
  price: number;
  selected: boolean;
  onAction: () => void;
  disabled?: boolean;
}) {
  // Ticket-style card: the "ad slot" motif, with a perforated tear line
  // between what you get and what it costs.
  return (
    <article className={`relative flex flex-col rounded-3xl transition-all ${selected ? 'bg-coral/10 ring-2 ring-coral' : 'bg-glass ring-1 ring-hairline hover:-translate-y-0.5 hover:bg-glass-strong'}`}>
      <div className="flex-1 p-5 pb-4">
        <div className="flex items-center justify-between gap-2">
          <p className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold capitalize" style={{ backgroundColor: `color-mix(in srgb, ${accent} 22%, transparent)` }}>
            <PlatformIcon platform={platform} /> {platformLabel(platform)}
          </p>
          <p className="text-sm text-subtle">Live in {leadTime} days</p>
        </div>
        <h4 className="mt-3 text-lg font-bold leading-snug">{name}</h4>
        <p className="mt-1 text-[15px] leading-relaxed text-subtle">{description}</p>
      </div>
      <div aria-hidden="true" className="relative mx-5 border-t-2 border-dashed border-hairline">
        <span className="absolute -left-8 -top-3 h-6 w-6 rounded-full bg-panel-solid" />
        <span className="absolute -right-8 -top-3 h-6 w-6 rounded-full bg-panel-solid" />
      </div>
      <div className="flex items-center justify-between gap-3 p-5 pt-4">
        <p className="font-(--font-display) text-2xl font-bold tabular-nums">RWF {formatPrice(price)}</p>
        <button
          type="button"
          disabled={disabled}
          onClick={onAction}
          aria-pressed={selected}
          aria-label={selected ? `Remove ${name}` : `Add ${name}`}
          className={`flex h-11 shrink-0 items-center gap-1.5 rounded-full px-5 text-sm font-bold transition-transform hover:scale-[1.03] active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100 ${selected ? 'bg-coral text-on-inverse' : 'bg-main text-background'}`}
        >
          {selected ? '✓ Added' : '+ Add'}
        </button>
      </div>
    </article>
  );
}

function AddOnCard({ addon, onRequest, disabled = false }: {
  addon: PublicCreatorPageData['addOns'][keyof PublicCreatorPageData['addOns']];
  onRequest: () => void;
  disabled?: boolean;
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
    <article className="flex items-center justify-between gap-4 rounded-2xl px-4 py-3.5 transition-colors hover:bg-glass">
      <div className="min-w-0">
        <h4 className="text-[15px] font-semibold">{addonTitle(addon)}</h4>
        {description && <p className="mt-0.5 text-sm text-subtle">{description}</p>}
        {promo && <p className="mt-0.5 text-sm text-subtle">{promo}</p>}
        {hours && <p className="mt-0.5 text-sm text-subtle">{hours}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <p className="text-sm font-semibold tabular-nums">{isValidStat(price) ? `RWF ${formatPrice(price)}` : 'On request'}</p>
        <button type="button" disabled={disabled} onClick={onRequest} className="h-9 rounded-full border border-subtle px-4 text-sm font-bold transition-colors hover:border-main disabled:cursor-not-allowed disabled:opacity-50">Request</button>
      </div>
    </article>
  );
}

function BookingSummary({ count, selectedPlatformCount, quote, loading, error, onContinue, estimate, compact = false, disabled = false, acceptsPayments }: {
  count: number;
  estimate: number;
  selectedPlatformCount: number;
  quote: PackageQuote | null;
  loading: boolean;
  error: string;
  onContinue: () => void;
  compact?: boolean;
  disabled?: boolean;
  acceptsPayments: boolean;
}) {
  return (
    <section aria-label="Selected packages" className={compact ? 'p-3' : 'rounded-3xl bg-glass p-5 ring-1 ring-hairline'}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-subtle">{count} {count === 1 ? 'package' : 'packages'} selected</p>
          <p className="font-(--font-display) text-2xl font-bold tabular-nums">
            {loading ? 'Calculating…' : quote ? `RWF ${formatPrice(quote.total)}` : estimate > 0 ? `≈ RWF ${formatPrice(estimate)}` : 'Total unavailable'}
          </p>
          {!loading && !quote && estimate > 0 && <p className="text-xs text-subtle">Estimate · exact total after you log in</p>}
        </div>
        {compact && (
          <button type="button" disabled={disabled} onClick={onContinue} className="h-12 shrink-0 rounded-full bg-coral px-6 text-[15px] font-bold text-on-inverse transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50">{acceptsPayments ? 'Continue to payment' : 'Send request'}</button>
        )}
      </div>
      {selectedPlatformCount >= 2 && quote?.bundled && quote.bundleDiscountRate > 0 && (
        <p className="mt-1 text-sm font-medium text-success">
          Includes {Math.round(quote.bundleDiscountRate * 100)}% cross-platform discount
        </p>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-coral-text">{error}</p>}
      {!compact && (
        <>
          <button
            type="button"
            disabled={disabled}
            onClick={onContinue}
            className="mt-4 h-12 w-full rounded-full bg-coral px-4 text-[15px] font-bold text-on-inverse transition-transform hover:scale-[1.02] hover:bg-coral-dark active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
          >
            {acceptsPayments ? 'Continue to payment' : 'Send request'}
          </button>
          <p className="mt-2 text-sm text-subtle">
            {acceptsPayments
              ? 'Continue opens booking for the first selected package; selected packages are booked separately.'
              : 'Your selected package details will be included with your request.'}
          </p>
        </>
      )}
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
  return <label className="block text-sm font-semibold text-main">{label}{children}</label>;
}

function SectionHeading({ id, title, description, small = false }: { id?: string; title: string; description?: string; small?: boolean }) {
  return (
    <div>
      <h2 id={id} className={`font-(--font-display) font-bold tracking-tight ${small ? 'text-xl' : 'text-2xl sm:text-3xl'}`}>{title}</h2>
      {description && <p className="mt-1 text-[15px] text-subtle">{description}</p>}
    </div>
  );
}

function HowStep({ step, title, description }: { step: number; title: string; description: string }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-3 font-(--font-display) text-base font-bold text-main">{step}</span>
      <div><h3 className="text-[15px] font-semibold">{title}</h3><p className="mt-0.5 text-sm text-subtle">{description}</p></div>
    </li>
  );
}

function BookIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className={`${className} fill-none stroke-current`} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1Z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /></svg>;
}

function PlayGlyph() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 fill-current"><path d="M7 4.5v15l12-7.5-12-7.5Z" /></svg>;
}

const PLATFORM_LABEL: Record<string, string> = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram' };
function platformLabel(platform: string) {
  return PLATFORM_LABEL[platform] ?? platform;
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
