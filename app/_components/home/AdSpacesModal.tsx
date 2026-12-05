'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircleIcon, PhotoIcon, XMarkIcon, ChevronLeftIcon } from "@/app/_components/shared/flaticon-icons";
import { PlayIcon, ArrowRightIcon } from "@/app/_components/shared/flaticon-icons";
import type { PublicCreator } from '@/app/_lib/public-home';
import { getToken } from '@/app/(adsense)/utils/token';

// The claim upload includes an image file and can land close to the Next.js
// API route proxy's ~4.5MB Vercel body cap, so go straight to the backend
// instead, same as the video upload in PostAdModal.tsx.
const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';

const CAMPAIGN_PACKAGE_OPTIONS = [
  { value: '1 month', months: 1, days: 30 },
  { value: '3 months', months: 3, days: 90 },
  { value: '6 months', months: 6, days: 180 },
] as const;

interface AdSlot {
  slotType: string;
  label: string;
  status: 'open' | 'claimed';
}

interface PricingRow {
  commitmentMonths: 1 | 3 | 6;
  monthlyPrice: number;
  totalPrice: number;
}

interface ChannelPackagePricing {
  tier: string;
  plans: PricingRow[];
}

interface TikTokPackageQuote {
  code: string;
  name: string;
  description: string;
  amount: number;
  monthlyPrice: number;
  commitmentMonths: number;
  commitmentDiscountRate: number;
  tier: string;
}

interface TikTokQuote {
  followers: number;
  tier: string;
  packageCode: string;
  amount: number;
  monthlyPrice: number;
  commitmentMonths: number;
  commitmentDiscountRate: number;
  packages: TikTokPackageQuote[];
  monthlyCapacity: number;
  remainingCapacity: number;
}

interface TikTokCampaignReport {
  id: number;
  brandName: string;
  amount: number;
  commitmentMonths: number;
  status: string;
  videoUrl: string | null;
  views: number;
  likes: number;
  comments: number;
  clicks: number;
  createdAt: string;
  postedAt: string | null;
}

// A fixed mock-video scene keeps real creator footage out of the ad purchase flow.
function VideoPreviewPanel({
  adImageUrl,
  position,
  showPosition,
}: {
  adImageUrl: string | null;
  position: number;
  showPosition: boolean;
}) {
  return (
    <div className="relative w-full aspect-video overflow-hidden rounded-lg bg-inverse">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/youtube-ad-preview/creator.png" alt="Illustrated video preview" className="absolute inset-0 h-full w-full object-contain" />

      <div className="absolute left-0 top-0 h-full w-[8%] overflow-hidden border-r border-border bg-white shadow-lg">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={adImageUrl || '/youtube-ad-preview/ad.png'} alt="Squeezeback placement preview" className="h-full w-full object-cover" />
      </div>
      <div className="absolute bottom-0 left-0 h-[14%] w-full overflow-hidden border-t border-border bg-white shadow-lg">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={adImageUrl || '/youtube-ad-preview/ad.png'} alt="" aria-hidden="true" className="h-full w-full object-cover" />
      </div>

      {showPosition && (
        <div className="absolute inset-x-4 bottom-3 h-8">
          <span
            className="absolute bottom-3 -translate-x-1/2 text-xs font-bold text-on-inverse"
            style={{ left: `${position}%` }}
          >
            {position}%
          </span>
          <span
            aria-hidden="true"
            className="absolute bottom-1 h-2.5 w-px bg-white"
            style={{ left: `${position}%` }}
          />
          <div className="absolute inset-x-0 bottom-0 h-1.5 rounded-full bg-white/45">
            <div className="h-full rounded-full bg-white" style={{ width: `${position}%` }} />
          </div>
        </div>
      )}
    </div>
  );
}

// Lets an advertiser book a creator's video-placement slot for 1, 3, or 6
// months, auto-fulfilling on future uploads up to the selected insertion
// count. Shown as a full-screen two-step flow: a preview
// step introducing the channel, then a configure step for the purchase
// itself. Price follows the creator's tier and commitment duration. The
// advertiser picks a Squeezeback slot and insertion count. Once booked, the
// slot is automatically offered to the creator next time they post a video
// through Yepper (see PostAdModal.tsx).
export default function AdSpacesModal({
  creator,
  open,
  onClose,
  campaignSource,
}: {
  creator: PublicCreator | null;
  open: boolean;
  onClose: () => void;
  campaignSource?: string;
}) {
  const [step, setStep] = useState<'preview' | 'configure'>('preview');

  const [slots, setSlots]       = useState<AdSlot[]>([]);
  const [tier, setTier]         = useState('');
  const [pricingRows, setPricingRows] = useState<PricingRow[]>([]);
  const [channelPackagePricing, setChannelPackagePricing] = useState<ChannelPackagePricing | null>(null);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');
  const [claimingSlot, setClaimingSlot] = useState<string | null>(null);
  const [needsLogin, setNeedsLogin]     = useState(false);
  const [claimedJustNow, setClaimedJustNow] = useState<string | null>(null);

  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const adSize = 'medium';
  const [packageLength, setPackageLength] = useState<'1 month' | '3 months' | '6 months'>('3 months');
  const [campaignInsertionsByPackage, setCampaignInsertionsByPackage] = useState<Record<'1 month' | '3 months' | '6 months', number>>({
    '1 month': 20,
    '3 months': 60,
    '6 months': 120,
  });
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingFileUrl, setPendingFileUrl] = useState<string | null>(null);
  const [postingFrequency, setPostingFrequency] = useState<{ label: string; averageDaysBetweenPosts: number; isEstimated: boolean; hasHistory: boolean; source?: 'measured' | 'stated' | 'none' } | null>(null);
  const [postingEstimate, setPostingEstimate] = useState<{ avgDaysBetweenPosts: number | null; source: 'measured' | 'stated' | 'none'; estimates: Record<number, number> | null } | null>(null);
  const [tiktokQuote, setTikTokQuote] = useState<TikTokQuote | null>(null);
  const [tiktokPackageCode, setTikTokPackageCode] = useState('');
  const [tiktokCommitmentMonths, setTikTokCommitmentMonths] = useState(1);
  const [tiktokQuoteError, setTikTokQuoteError] = useState('');
  const [tiktokReports, setTikTokReports] = useState<TikTokCampaignReport[]>([]);
  const [tiktokBrandName, setTikTokBrandName] = useState('');
  const [tiktokBrief, setTikTokBrief] = useState('');
  const [tiktokDestination, setTikTokDestination] = useState('');
  const [tiktokCreative, setTikTokCreative] = useState<File | null>(null);
  const [tiktokBooking, setTikTokBooking] = useState(false);
  const [tiktokMessage, setTikTokMessage] = useState('');
  const [customServiceType, setCustomServiceType] = useState('brand_visit');
  const [customLocation, setCustomLocation] = useState('');
  const [customLatitude, setCustomLatitude] = useState('');
  const [customLongitude, setCustomLongitude] = useState('');
  const [customDates, setCustomDates] = useState('');
  const [customBrief, setCustomBrief] = useState('');
  const [customDestination, setCustomDestination] = useState('');
  const [customRequesting, setCustomRequesting] = useState(false);
  const [customRequestMessage, setCustomRequestMessage] = useState('');

  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open || !creator) return;
    setStep('preview');
    setLoading(true);
    setError('');
    setNeedsLogin(false);
    setClaimedJustNow(null);
    setSelectedSlot(null);
    setPendingFile(null);
    setPendingFileUrl(null);
    setPackageLength('3 months');
    if (creator.provider === 'tiktok') {
      setTikTokQuote(null);
      setTikTokPackageCode('');
      setTikTokCommitmentMonths(1);
      setTikTokReports([]);
      setTikTokMessage('');
      setCustomRequestMessage('');
      setCustomLocation('');
      setCustomLatitude('');
      setCustomLongitude('');
      setCustomDates('');
      setCustomBrief('');
      setCustomDestination('');
      setTikTokCreative(null);
      setSlots([]);
      setPostingFrequency(null);
      setPostingEstimate(null);
      let cancelled = false;
      const token = getToken();
      const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
      fetch(`${BACKEND_URL}/api/social/tiktok/sponsorships/${creator.id}/reports`, { credentials: 'include', headers, cache: 'no-store' })
        .then((response) => response.json()).then((reportsJson) => {
        if (cancelled) return;
        if (reportsJson?.success) setTikTokReports(reportsJson.data || []);
      }).catch(() => {
        if (!cancelled) setError('Could not load TikTok campaign reports.');
      }).finally(() => {
        if (!cancelled) setLoading(false);
      });
      return () => { cancelled = true; };
    }
    fetch(`/api/social/youtube/ad-spaces/${creator.id}`, { credentials: 'include', cache: 'no-store' })
      .then((r) => r.json())
      .then((spacesJson) => {
        setSlots(spacesJson?.data?.slots ?? []);
        const firstOpenSlot = (spacesJson?.data?.slots ?? []).find((slot: AdSlot) => slot.status === 'open');
        setSelectedSlot(firstOpenSlot?.slotType ?? null);
        setTier(spacesJson?.data?.tier ?? '');
        setPricingRows(spacesJson?.data?.pricingRows ?? []);
        setChannelPackagePricing(spacesJson?.data?.channelPackagePricing ?? null);
        setPostingFrequency(spacesJson?.data?.postingFrequency ?? null);
        const estimate = spacesJson?.data?.postingEstimate ?? null;
        setPostingEstimate(estimate);
        if (estimate?.estimates) {
          setCampaignInsertionsByPackage((current) => ({
            ...current,
            '1 month': Number(estimate.estimates[30]) || current['1 month'],
            '3 months': Number(estimate.estimates[90]) || current['3 months'],
            '6 months': Number(estimate.estimates[180]) || current['6 months'],
          }));
        }
      })
      .catch(() => setError('Failed to load ad spaces.'))
      .finally(() => setLoading(false));
  }, [open, creator]);

  useEffect(() => {
    if (!open || creator?.provider !== 'tiktok') return;
    let cancelled = false;
    const token = getToken();
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
    fetch(
      `${BACKEND_URL}/api/social/tiktok/sponsorships/${creator.id}/quote?commitmentMonths=${tiktokCommitmentMonths}`,
      { credentials: 'include', headers, cache: 'no-store' },
    ).then((response) => response.json()).then((quoteJson) => {
      if (cancelled) return;
      if (!quoteJson?.success) {
        setTikTokQuoteError(quoteJson?.message || 'Could not load TikTok booking details.');
        setError(quoteJson?.message || 'Could not load TikTok booking details.');
        return;
      }
      setTikTokQuoteError('');
      setTikTokQuote(quoteJson.data);
      setTikTokPackageCode((current) => (
        quoteJson.data.packages.some((item: TikTokPackageQuote) => item.code === current)
          ? current
          : quoteJson.data.packageCode || quoteJson.data.packages?.[0]?.code || ''
      ));
    }).catch(() => {
      if (!cancelled) {
        setTikTokQuoteError('Could not load TikTok booking details.');
        setError('Could not load TikTok booking details.');
      }
    });
    return () => { cancelled = true; };
  }, [open, creator, tiktokCommitmentMonths]);

  // Build/revoke an object URL for the chosen ad image so the preview panel
  // can show it without re-reading the file on every render.
  useEffect(() => {
    if (!pendingFile) {
      setPendingFileUrl(null);
      return;
    }
    const url = URL.createObjectURL(pendingFile);
    setPendingFileUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingFile]);

  if (!open || !creator) return null;

  const commitmentMonths = CAMPAIGN_PACKAGE_OPTIONS.find((option) => option.value === packageLength)?.months ?? 3;
  const selectedPlan = channelPackagePricing?.plans.find((plan) => plan.commitmentMonths === commitmentMonths)
    ?? pricingRows.find((row) => row.commitmentMonths === commitmentMonths)
    ?? null;

  const submitTikTokBooking = async () => {
    const needsAdvertiserImage = tiktokPackageCode === 'advertiser_image_post';
    if (!creator || !tiktokQuote || !tiktokPackageCode || (needsAdvertiserImage && !tiktokCreative) || (tiktokCreative && tiktokCreative.size > 5 * 1024 * 1024) || tiktokBooking) return;
    setTikTokBooking(true);
    setTikTokMessage('');
    setError('');
    try {
      const token = getToken();
      const formData = new FormData();
      if (campaignSource) formData.append('campaign_source', campaignSource);
      if (needsAdvertiserImage && tiktokCreative) formData.append('image', tiktokCreative);
      formData.append('brandName', tiktokBrandName);
      formData.append('campaignBrief', tiktokBrief);
      formData.append('destinationUrl', tiktokDestination);
      formData.append('packageCode', tiktokPackageCode);
      formData.append('commitmentMonths', String(tiktokCommitmentMonths));
      const acceptsPayments = creator.acceptsPayments !== false;
      const response = await fetch(`${BACKEND_URL}/api/social/tiktok/sponsorships/${creator.id}${acceptsPayments ? '' : '/request'}`, {
        method: 'POST',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json?.success) throw new Error(json?.message || 'Could not book this TikTok promotion');
      if (json.requestSent) {
        setTikTokMessage('Request Sent. The Yepper team will follow up.');
        setTikTokBrandName('');
        setTikTokBrief('');
        setTikTokDestination('');
        setTikTokCreative(null);
        return;
      }
      if (json.data?.paymentUrl) {
        window.location.href = json.data.paymentUrl;
        return;
      }
      setTikTokMessage('Payment complete. The sponsored post is now in the creator’s dashboard.');
      setTikTokBrandName('');
      setTikTokBrief('');
      setTikTokDestination('');
      setTikTokCreative(null);
      const tokenHeader: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
      const [quoteJson, reportsJson] = await Promise.all([
        fetch(`${BACKEND_URL}/api/social/tiktok/sponsorships/${creator.id}/quote?commitmentMonths=${tiktokCommitmentMonths}`, { credentials: 'include', headers: tokenHeader, cache: 'no-store' }).then((result) => result.json()),
        fetch(`${BACKEND_URL}/api/social/tiktok/sponsorships/${creator.id}/reports`, { credentials: 'include', headers: tokenHeader, cache: 'no-store' }).then((result) => result.json()),
      ]);
      if (quoteJson?.success) {
        setTikTokQuote(quoteJson.data);
      }
      if (reportsJson?.success) setTikTokReports(reportsJson.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not book this TikTok promotion');
    } finally {
      setTikTokBooking(false);
    }
  };

  const submitCustomQuoteRequest = async () => {
    if (!creator || customRequesting) return;
    setCustomRequesting(true);
    setCustomRequestMessage('');
    try {
      const token = getToken();
      const response = await fetch(`${BACKEND_URL}/api/social/custom-quotes`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          creator_id: creator.id,
          platform: creator.provider,
          service_type: customServiceType,
          business_location: customLocation,
          location_latitude: customLatitude || null,
          location_longitude: customLongitude || null,
          preferred_dates: customDates,
          brief: customBrief,
          destination_url: customDestination || null,
          business_name: tiktokBrandName || null,
          ...(campaignSource ? { campaign_source: campaignSource } : {}),
        }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json?.success) throw new Error(json?.message || 'Could not send this custom quote request');
      setCustomRequestMessage('Request sent. The creator will prepare a quote for you.');
      setCustomLocation('');
      setCustomLatitude('');
      setCustomLongitude('');
      setCustomDates('');
      setCustomBrief('');
      setCustomDestination('');
    } catch (requestError) {
      setCustomRequestMessage(requestError instanceof Error ? requestError.message : 'Could not send this custom quote request');
    } finally {
      setCustomRequesting(false);
    }
  };

  const packageEstimateDays = { '1 month': 30, '3 months': 90, '6 months': 180 } as const;
  const getDefaultInsertionsForPackage = (length: '1 month' | '3 months' | '6 months') => {
    if (!postingEstimate || !postingEstimate.estimates) return 0;
    const days = packageEstimateDays[length];
    return Number(postingEstimate.estimates[days] ?? 0) || 0;
  };

  const selectedPackageInsertions = Math.max(
    1,
    Number(campaignInsertionsByPackage[packageLength] ?? getDefaultInsertionsForPackage(packageLength) ?? 0) || 0,
  );
  const estimatedInsertions = selectedPackageInsertions || 0;

  const campaignTotal = selectedPlan?.totalPrice ?? null;
  const selectedSlotPosition = selectedSlot ? Number.parseInt(selectedSlot.replace('pct', ''), 10) || 0 : 0;
  const canSubmit = !!(pendingFile && selectedSlot && campaignTotal !== null && estimatedInsertions > 0);
  const displayTotal = campaignTotal;

  const previewPosition = selectedSlot ? selectedSlotPosition : 45;
  const selectedTikTokPackage = tiktokQuote?.packages.find((item) => item.code === tiktokPackageCode) ?? null;
  const tiktokQuoteIsCurrent = tiktokQuote?.commitmentMonths === tiktokCommitmentMonths;

  const submitClaim = async () => {
    if (!pendingFile || !selectedSlot) return;
    const slotType = selectedSlot;
    setClaimingSlot(slotType);
    setError('');
    setNeedsLogin(false);

    try {
      const formData = new FormData();
      formData.append('image', pendingFile);
      formData.append('slotType', slotType);
      formData.append('adSize', adSize);
      formData.append('package_months', String(commitmentMonths));
      formData.append('total_insertions', String(Math.max(1, Math.round(estimatedInsertions))));
      if (campaignSource) formData.append('campaign_source', campaignSource);

      // The login cookie is SameSite=Lax and scoped to this site, not the
      // backend's; it won't ride along on this cross-origin request, so
      // send the same JWT explicitly via the non-httpOnly yepper_token cookie.
      const token = getToken();
      const endpoint = `${BACKEND_URL}/api/social/youtube/ad-spaces/${creator.id}/campaign/initiate`;
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: formData,
      });
      const json = await res.json().catch(() => ({}));

      if (res.status === 401) {
        setNeedsLogin(true);
      } else if (!json.success) {
        setError(json.message || 'Failed to start campaign');
      } else if (json.allPaid === true) {
        setSlots((prev) => prev.map((s) => (s.slotType === slotType ? { ...s, status: 'claimed' } : s)));
        setClaimedJustNow(slotType);
      } else if (json.paymentUrl) {
        // Do not mark the slot as claimed until the payment callback confirms a
        // successful transaction. The checkout remains pending until that point.
        window.location.href = json.paymentUrl;
      } else {
        setError('Payment could not be started.');
      }
    } catch {
      setError('Failed to start payment');
    } finally {
      setClaimingSlot(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-end overflow-hidden bg-inverse sm:items-stretch">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0] ?? null;
          e.target.value = '';
          setPendingFile(file);
        }}
      />

      <div className="relative h-[94dvh] w-full overflow-y-auto rounded-t-lg bg-(--color-surface-1) px-5 py-6 sm:h-full sm:max-w-[560px] sm:rounded-none sm:px-7 sm:py-8">
        {/* Header: channel identity, shared by both steps */}
        <div className="flex items-start justify-between gap-3 mb-8 sm:mb-10">
          <div className="flex items-center gap-3 min-w-0">
            {step === 'configure' && (
              <button
                onClick={() => setStep('preview')}
                className="shrink-0 p-1.5 rounded-full hover:bg-(--color-surface-2) -ml-1.5"
                aria-label="Back"
              >
                <ChevronLeftIcon className="w-5 h-5 text-(--color-muted)" />
              </button>
            )}
            {creator.avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={creator.avatar} alt="" className="w-12 h-12 rounded-full object-cover shrink-0" />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-(--color-surface-2) text-sm font-bold text-(--color-white)">
                {(creator.channelName || creator.username || creator.name).trim().replace(/^@+/, '').charAt(0).toUpperCase() || 'T'}
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold text-(--color-white) truncate">{creator.provider === 'tiktok' && creator.username ? `@${creator.username.replace(/^@+/, '')}` : creator.channelName || creator.name}</h2>
              <p className="text-sm text-(--color-muted)">
                {creator.provider === 'tiktok' ? creator.followers?.toLocaleString() ?? 0 : creator.subscribers?.toLocaleString() ?? 0} {creator.provider === 'tiktok' ? 'followers' : 'subscribers'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {creator.provider !== 'tiktok' && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src="/socials-icon/youtube-icon.png" alt="YouTube" className="h-5 w-5 object-contain" />
            )}
            <button onClick={onClose} className="p-1.5 rounded-full hover:bg-(--color-surface-2)">
              <XMarkIcon className="w-5 h-5 text-(--color-muted)" />
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="mb-4 rounded-lg bg-(--color-surface-3) px-3 py-2 text-sm text-error">
            We couldn't complete this booking. Check the details and try again.
          </p>
        )}
        {needsLogin && (
          <p role="alert" className="mb-4 rounded-lg bg-(--color-surface-3) px-3 py-2 text-sm text-warning">
            Log in to claim an ad space: <a href="/login" className="underline font-semibold">go to login</a>.
          </p>
        )}

        {creator.provider === 'tiktok' ? (
          loading ? <p className="text-sm text-(--color-muted)">Loading TikTok booking details…</p> : <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-lg bg-(--color-surface-2) p-4">
                <p className="text-xs font-medium text-(--color-muted)">Connected audience</p>
                <p className="mt-2 text-sm font-semibold text-(--color-white)">{creator.followers?.toLocaleString() ?? creator.subscribers?.toLocaleString() ?? 0} followers</p>
                <p className="mt-4 text-xs font-medium text-(--color-muted)">Total views</p>
                <p className="mt-2 text-sm font-semibold text-(--color-white)">{creator.totalViews.toLocaleString()}</p>
                <p className="mt-4 text-xs text-(--color-muted)">Audience figures are loaded from the connected TikTok account.</p>
              </div>
              <div className="rounded-lg bg-(--color-surface-2) p-4">
                <p className="text-xs font-medium text-(--color-muted)">Typical publishing pace</p>
                <p className="mt-2 text-2xl font-bold text-(--color-white)">{creator.tiktokProfile?.postsPerWeek ?? '—'}<span className="ml-1 text-sm font-medium text-(--color-muted)">posts / week</span></p>
                <p className="mt-4 text-xs font-medium text-(--color-muted)">Sponsored capacity</p>
                <p className="mt-2 text-2xl font-bold text-(--color-white)">{creator.tiktokProfile?.sponsoredPostsPerMonth ?? '—'}<span className="ml-1 text-sm font-medium text-(--color-muted)">posts / month</span></p>
              </div>
            </div>
            <p className="text-sm text-(--color-muted)">These figures are self-reported by the creator. Confirm the exact number of sponsored posts and dates with them before booking.</p>
            <div className="grid gap-5 border-t border-(--color-border) pt-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-base font-bold text-(--color-white)">Book a sponsored post</h3>
                </div>
                <p className="text-sm text-(--color-muted)">Choose a package and commitment period. Creator brief and destination URL are optional; if you add a destination, Yepper creates a bio link and tracks visits separately from video views.</p>
                <label className="block text-sm font-semibold text-(--color-white)">
                  Commitment period
                  <select
                    value={tiktokCommitmentMonths}
                    onChange={(event) => {
                      setTikTokQuote(null);
                      setTikTokQuoteError('');
                      setTikTokCommitmentMonths(Number(event.target.value));
                    }}
                    className="mt-1.5 w-full rounded-lg border border-(--color-border) bg-(--color-surface-2) px-3 py-2.5 text-sm font-normal text-(--color-white)"
                  >
                    <option value={1}>1 month · no discount</option>
                    <option value={3}>3 months · 5% off</option>
                    <option value={6}>6 months · 10% off</option>
                  </select>
                </label>
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold text-(--color-white)">Available packages</legend>
                  {!tiktokQuoteIsCurrent
                    ? <p className="text-sm text-(--color-muted)">{tiktokQuoteError ? "We couldn't load current prices. Close and reopen this package to try again." : 'Calculating package prices…'}</p>
                    : tiktokQuote?.packages.map((item) => (
                    <label key={item.code} className={`block cursor-pointer rounded-lg p-3 transition-colors duration-150 ${tiktokPackageCode === item.code ? 'bg-coral/10 ring-1 ring-coral' : 'bg-(--color-surface-2)'}`}>
                      <span className="flex min-w-0 items-start gap-2">
                        <input
                          type="radio"
                          name={`tiktok-package-${creator.id}`}
                          value={item.code}
                          checked={tiktokPackageCode === item.code}
                          onChange={() => {
                            setTikTokPackageCode(item.code);
                            if (item.code !== 'advertiser_image_post') setTikTokCreative(null);
                          }}
                          className="mt-0.5 shrink-0 accent-[#E8472B]"
                        />
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-(--color-white)">{item.name}</span>
                          <span className="mt-1 block text-sm text-(--color-muted)">{item.description}</span>
                        </span>
                      </span>
                      <span className="mt-2 block pl-6 text-sm font-semibold text-(--color-white) tabular-nums">
                        RWF {item.monthlyPrice.toLocaleString()} / month
                      </span>
                      <span className="mt-1 block pl-6 text-sm text-(--color-muted)">
                        {item.commitmentMonths === 1
                          ? '1 month · no discount'
                          : `${item.commitmentMonths} months · save ${Math.round(item.commitmentDiscountRate * 100)}%`}
                      </span>
                    </label>
                  ))}
                </fieldset>
                <label className="block text-sm font-semibold text-(--color-white)">
                  Brand name
                  <input value={tiktokBrandName} onChange={(event) => setTikTokBrandName(event.target.value)} maxLength={160} className="mt-1.5 w-full rounded-lg border border-(--color-border) bg-(--color-surface-2) px-3 py-2.5 text-sm font-normal" />
                </label>
                <label className="block text-sm font-semibold text-(--color-white)">
                  Creator brief <span className="font-normal text-(--color-muted)">(optional)</span>
                  <textarea value={tiktokBrief} onChange={(event) => setTikTokBrief(event.target.value)} maxLength={2000} rows={3} placeholder="Key message, required mention, or product details" className="mt-1.5 w-full resize-y rounded-lg border border-(--color-border) bg-(--color-surface-2) px-3 py-2.5 text-sm font-normal placeholder:text-(--color-muted)" />
                </label>
                {tiktokPackageCode === 'advertiser_image_post' && (
                  <div>
                    <label htmlFor="tiktok-advertiser-image" className="mb-1.5 block text-xs font-semibold text-(--color-white)">Image to publish</label>
                    <input
                      id="tiktok-advertiser-image"
                      type="file"
                      accept="image/*"
                      onChange={(event) => setTikTokCreative(event.target.files?.[0] ?? null)}
                      className="block w-full cursor-pointer rounded-lg border border-(--color-border) bg-(--color-surface-2) text-xs text-(--color-muted) file:mr-3 file:border-0 file:bg-(--color-surface-3) file:px-3 file:py-2.5 file:text-xs file:font-semibold file:text-(--color-white)"
                    />
                    <p className="mt-1 text-xs text-(--color-muted)">{tiktokCreative ? `${tiktokCreative.name} · ${(tiktokCreative.size / 1024 / 1024).toFixed(1)} MB` : 'Required for this package. Image limit: 5 MB.'}</p>
                  </div>
                )}
                <label className="block text-sm font-semibold text-(--color-white)">
                  Destination URL <span className="font-normal text-(--color-muted)">(optional)</span>
                  <input type="url" value={tiktokDestination} onChange={(event) => setTikTokDestination(event.target.value)} placeholder="https://brand.example/product" className="mt-1.5 w-full rounded-lg border border-(--color-border) bg-(--color-surface-2) px-3 py-2.5 text-sm font-normal placeholder:text-(--color-muted)" />
                </label>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-(--color-muted)">{tiktokQuote?.remainingCapacity ? 'One campaign slot available now' : 'No campaign slot available now'}</span>
                  <button type="button" onClick={submitTikTokBooking} disabled={!tiktokQuoteIsCurrent || !tiktokQuote?.remainingCapacity || !selectedTikTokPackage || !tiktokBrandName.trim() || (tiktokPackageCode === 'advertiser_image_post' && !tiktokCreative) || (!!tiktokCreative && tiktokCreative.size > 5 * 1024 * 1024) || (!!tiktokDestination.trim() && !/^https?:\/\//i.test(tiktokDestination.trim())) || tiktokBooking} className="rounded-lg bg-coral px-4 py-2.5 text-sm font-semibold text-on-inverse transition-colors duration-150 hover:bg-coral-dark disabled:cursor-not-allowed disabled:opacity-40">
                    {tiktokBooking ? (creator.acceptsPayments === false ? 'Sending request…' : 'Starting checkout…') : creator.acceptsPayments === false ? 'Send booking request' : `Book · ${selectedTikTokPackage?.amount.toLocaleString() ?? '—'} RWF`}
                  </button>
                </div>
                {tiktokMessage && <p role="status" className="text-sm text-success">{tiktokMessage}</p>}
              </div>
              <div className="space-y-3 border-t border-(--color-border) pt-5">
                <h3 className="text-base font-bold text-(--color-white)">Request a custom production quote</h3>
                <p className="text-sm text-(--color-muted)">For location visits, professional filming, events, and other services not covered by fixed packages. The creator will send a quote for your approval.</p>
                <label className="block text-sm font-semibold text-(--color-white)">
                  Service
                  <select value={customServiceType} onChange={(event) => setCustomServiceType(event.target.value)} className="mt-1.5 w-full rounded-lg border border-(--color-border) bg-(--color-surface-2) px-3 py-2.5 text-sm font-normal">
                    <option value="brand_visit">Brand / business visit video</option>
                    <option value="business_location_filming">Business location filming</option>
                    <option value="professional_production">Professional production</option>
                    <option value="multi_location_shoot">Multi-location shoot</option>
                    <option value="prepared_product_demo">Prepared product demo</option>
                    <option value="event_coverage">Event coverage</option>
                    <option value="custom_campaign">Other custom campaign</option>
                  </select>
                </label>
                <label className="block text-sm font-semibold text-(--color-white)">
                  Business location
                  <input value={customLocation} onChange={(event) => setCustomLocation(event.target.value)} maxLength={500} required placeholder="Address, venue, or area" className="mt-1.5 w-full rounded-lg border border-(--color-border) bg-(--color-surface-2) px-3 py-2.5 text-sm font-normal placeholder:text-(--color-muted)" />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-sm font-semibold text-(--color-white)">
                    Latitude <span className="font-normal text-(--color-muted)">(optional)</span>
                    <input type="number" min="-90" max="90" step="any" value={customLatitude} onChange={(event) => setCustomLatitude(event.target.value)} placeholder="e.g. -1.95" className="mt-1.5 w-full rounded-lg border border-(--color-border) bg-(--color-surface-2) px-3 py-2.5 text-sm font-normal" />
                  </label>
                  <label className="block text-sm font-semibold text-(--color-white)">
                    Longitude <span className="font-normal text-(--color-muted)">(optional)</span>
                    <input type="number" min="-180" max="180" step="any" value={customLongitude} onChange={(event) => setCustomLongitude(event.target.value)} placeholder="e.g. 30.06" className="mt-1.5 w-full rounded-lg border border-(--color-border) bg-(--color-surface-2) px-3 py-2.5 text-sm font-normal" />
                  </label>
                </div>
                <label className="block text-sm font-semibold text-(--color-white)">
                  Preferred dates
                  <input value={customDates} onChange={(event) => setCustomDates(event.target.value)} maxLength={300} required placeholder="Dates or date range" className="mt-1.5 w-full rounded-lg border border-(--color-border) bg-(--color-surface-2) px-3 py-2.5 text-sm font-normal placeholder:text-(--color-muted)" />
                </label>
                <label className="block text-sm font-semibold text-(--color-white)">
                  Campaign brief
                  <textarea value={customBrief} onChange={(event) => setCustomBrief(event.target.value)} maxLength={3000} rows={3} required placeholder="Describe the requested deliverable and key details" className="mt-1.5 w-full resize-y rounded-lg border border-(--color-border) bg-(--color-surface-2) px-3 py-2.5 text-sm font-normal placeholder:text-(--color-muted)" />
                </label>
                <label className="block text-sm font-semibold text-(--color-white)">
                  Destination URL <span className="font-normal text-(--color-muted)">(optional)</span>
                  <input type="url" value={customDestination} onChange={(event) => setCustomDestination(event.target.value)} placeholder="https://brand.example" className="mt-1.5 w-full rounded-lg border border-(--color-border) bg-(--color-surface-2) px-3 py-2.5 text-sm font-normal placeholder:text-(--color-muted)" />
                </label>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-(--color-muted)">No payment is taken until you accept the creator&apos;s quote.</p>
                  <button type="button" onClick={submitCustomQuoteRequest} disabled={!customLocation.trim() || !customDates.trim() || !customBrief.trim() || (!!customLatitude !== !!customLongitude) || (!!customDestination.trim() && !/^https?:\/\//i.test(customDestination.trim())) || customRequesting} className="rounded-lg border border-(--color-border) px-4 py-2.5 text-sm font-semibold text-(--color-white) disabled:cursor-not-allowed disabled:opacity-40">
                    {customRequesting ? 'Sending…' : 'Request quote'}
                  </button>
                </div>
                {customRequestMessage && <p role="status" className="text-sm text-(--color-muted)">{customRequestMessage}</p>}
              </div>
              <div className="space-y-2">
                <h3 className="text-base font-bold text-(--color-white)">Your TikTok campaigns</h3>
                {tiktokReports.length === 0 ? <p className="text-xs text-(--color-muted)">Your paid campaigns and their results will appear here.</p> : tiktokReports.map((report) => (
                  <div key={report.id} className="rounded-lg bg-(--color-surface-2) p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold text-(--color-white)">{report.brandName}</p>
                      <span className={`rounded-full px-2 py-1 text-xs font-semibold ${
                        report.status === 'submitted'
                          ? 'bg-(--color-success)/10 text-(--color-success)'
                          : 'bg-(--color-warning)/10 text-(--color-warning)'
                      }`}>{report.status === 'pending_post' ? 'Awaiting post' : report.status.replace('_', ' ')}</span>
                    </div>
                    <p className="mt-1 text-xs text-(--color-muted)">{report.commitmentMonths} month{report.commitmentMonths === 1 ? '' : 's'} · {report.amount.toLocaleString()} RWF total</p>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-(--color-muted)">
                      <span>{report.views.toLocaleString()} video views</span>
                      <span>{report.clicks.toLocaleString()} link clicks</span>
                      <span>{report.likes.toLocaleString()} likes</span>
                    </div>
                    {report.videoUrl && <a href={report.videoUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm font-semibold text-(--color-white) underline underline-offset-2">View TikTok post</a>}
                  </div>
                ))}
              </div>
            </div>
            <p className="text-xs text-(--color-muted)">Pricing uses the approved TikTok creator-tier package rate. TikTok views come from its Display API; tracked URL opens are clicks, not impressions.</p>
          </div>
        ) : loading ? (
          <div className="flex-1 grid sm:grid-cols-2 gap-6">
            <div className="aspect-video rounded-2xl bg-(--color-surface-2) animate-pulse" />
            <div className="space-y-3">
              {[1, 2].map((i) => <div key={i} className="h-16 rounded-xl bg-(--color-surface-2) animate-pulse" />)}
            </div>
          </div>
        ) : step === 'preview' ? (
          <div>
            <div className="grid sm:grid-cols-2 gap-6 sm:gap-8">
              <VideoPreviewPanel adImageUrl={null} position={previewPosition} showPosition={false} />

              <div className="space-y-3">
                <div className="rounded-lg bg-(--color-surface-2) px-4 py-3.5">
                  <p className="text-xs font-medium text-(--color-muted)">Ad format</p>
                  <p className="text-sm font-bold text-(--color-white) mt-1">Squeezeback</p>
                  <p className="text-xs text-(--color-muted) mt-1">A banner across the left edge and bottom of the video.</p>
                </div>

                {postingFrequency && (
                  <div className="rounded-lg bg-(--color-surface-2) px-4 py-3.5">
                    <p className="text-xs font-medium text-(--color-muted)">Posting frequency</p>
                    <p className="text-sm font-bold text-(--color-white) mt-1">{postingFrequency.label}</p>
                  </div>
                )}

                {tier && (
                  <div className="rounded-lg bg-(--color-surface-2) px-4 py-3.5 flex items-center justify-between">
                    <p className="text-xs font-medium text-(--color-muted)">Pricing tier</p>
                    <span className="rounded-full bg-(--color-surface-3) px-2 py-1 text-xs font-semibold text-(--color-white)">{tier}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-8 flex items-end justify-between gap-4 border-t border-(--color-border) pt-6">
              <div>
                <h3 className="text-xl sm:text-2xl font-extrabold text-(--color-white)">Advertise on {creator.channelName || creator.name}</h3>
                <p className="text-sm text-(--color-muted) mt-1 max-w-md">
                  Claim a placement slot: your ad gets inserted automatically the next time they post a video.
                </p>
              </div>
              <button
                onClick={() => setStep('configure')}
                className="shrink-0 flex items-center gap-1.5 px-5 py-3 rounded-lg bg-coral hover:bg-coral-dark text-sm font-bold text-on-inverse focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral"
              >
                Continue
                <ArrowRightIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="grid sm:grid-cols-2 gap-6 sm:gap-8">
              {/* Controls */}
              <div className="space-y-5">
                <div>
                  <p className="text-xs font-bold text-(--color-white) uppercase tracking-wide mb-1">Squeezeback commitment</p>
                  <p className="text-xs text-(--color-muted) mb-3">Commitment discounts apply only when you commit and pay upfront.</p>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {CAMPAIGN_PACKAGE_OPTIONS.map((option) => {
                      const plan = channelPackagePricing?.plans.find((item) => item.commitmentMonths === option.months);
                      const isSelected = packageLength === option.value;
                      const defaultCount = getDefaultInsertionsForPackage(option.value);
                      const value = Number(campaignInsertionsByPackage[option.value] ?? defaultCount) || defaultCount || 0;
                      const oneMonthPrice = channelPackagePricing?.plans.find((item) => item.commitmentMonths === 1)?.monthlyPrice ?? plan?.monthlyPrice ?? 0;
                      const discountPercent = oneMonthPrice > 0 && plan
                        ? Math.max(0, Math.round((1 - plan.monthlyPrice / oneMonthPrice) * 100))
                        : 0;
                      return (
                        <div
                          key={option.value}
                          className={`rounded-lg p-2.5 transition-colors duration-150 ${isSelected ? 'bg-coral/10 text-on-inverse ring-1 ring-coral' : 'bg-(--color-surface-2) text-on-inverse'}`}
                        >
                          <button
                            type="button"
                            onClick={() => setPackageLength(option.value)}
                            className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral"
                          >
                            <span className="block text-sm font-bold">{option.value}</span>
                            <span className="mt-1 block text-xs text-(--color-muted)">
                              {plan
                                ? option.months === 1
                                  ? 'One month · no discount'
                                  : `RWF ${plan.monthlyPrice.toLocaleString('en-US')} / month`
                                : 'Loading price…'}
                            </span>
                            <span className="mt-1 block text-xs font-semibold text-(--color-muted)">
                              {plan && option.months > 1 ? `${option.months} months · save ${discountPercent}%` : ''}
                            </span>
                          </button>
                          <div className="mt-2 flex items-center justify-between gap-1.5">
                            <label htmlFor={`campaign-insertions-${option.months}`} className="text-xs text-(--color-muted)">Insertions</label>
                            <input
                              id={`campaign-insertions-${option.months}`}
                              type="number"
                              min={1}
                              max={100000}
                              value={value}
                              onFocus={() => setPackageLength(option.value)}
                              onChange={(event) => {
                                const nextValue = Number(event.target.value) || 0;
                                setCampaignInsertionsByPackage((previous) => ({
                                  ...previous,
                                  [option.value]: Math.max(1, nextValue),
                                }));
                                setPackageLength(option.value);
                              }}
                              className="w-16 rounded border border-(--color-border) bg-(--color-surface-1) px-1.5 py-1 text-right text-xs font-bold text-on-inverse"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-bold text-(--color-white) uppercase tracking-wide mb-2">Slot position</p>
                  <div className="flex flex-wrap gap-2">
                    {slots.map((slot) => {
                      const disabled = slot.status !== 'open';
                      const isActive = selectedSlot === slot.slotType;
                      return (
                        <button
                          key={slot.slotType}
                          type="button"
                          disabled={disabled}
                          onClick={() => !disabled && setSelectedSlot(slot.slotType)}
                          className={`flex min-w-[4.25rem] flex-col items-center rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors duration-150 ${
                            isActive ? 'bg-coral text-on-inverse' : 'bg-(--color-surface-2) text-(--color-white)'
                          } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral disabled:cursor-not-allowed`}
                        >
                          {slot.label}
                          <span className={`mt-1 rounded-full bg-(--color-surface-3) px-2 py-0.5 text-xs font-medium ${
                            disabled ? 'text-warning' : 'text-muted'
                          }`}>
                            {disabled ? 'Claimed' : 'Open'}
                            {claimedJustNow === slot.slotType && (
                              <CheckCircleIcon className="ml-1 inline-block h-3.5 w-3.5 text-success" />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

              </div>

              {/* Preview */}
              <div className="space-y-4">
                <VideoPreviewPanel adImageUrl={pendingFileUrl} position={previewPosition} showPosition />

                <button
                  onClick={() => fileRef.current?.click()}
                  className="w-full flex items-center gap-2 p-3 rounded-xl border border-dashed border-(--color-border) bg-(--color-surface-2) text-sm text-(--color-muted) hover:bg-(--color-surface-3)"
                >
                  <PhotoIcon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{pendingFile ? pendingFile.name : 'Choose image of your ad'}</span>
                </button>
              </div>
            </div>

            <div className="mt-8 flex items-end justify-between gap-4 border-t border-(--color-border) pt-6">
              <button
                onClick={submitClaim}
                disabled={!canSubmit || (!!selectedSlot && claimingSlot === selectedSlot)}
                className="ml-auto shrink-0 px-8 py-3.5 rounded-lg bg-coral hover:bg-coral-dark text-sm font-bold text-on-inverse focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral disabled:opacity-50"
              >
                {!!selectedSlot && claimingSlot === selectedSlot
                  ? 'Processing…'
                  : `Start Squeezeback Campaign · ${displayTotal?.toLocaleString() ?? '—'} RWF`}
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
