'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircleIcon, PhotoIcon, XMarkIcon, ChevronLeftIcon } from "@/app/_components/shared/flaticon-icons";
import { ArrowRightIcon } from "@/app/_components/shared/flaticon-icons";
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
  sourceCreatorId,
  initialPackageCode,
  initialCommitmentMonths = 3,
}: {
  creator: PublicCreator | null;
  open: boolean;
  onClose: () => void;
  campaignSource?: string;
  sourceCreatorId?: string | null;
  initialPackageCode?: string | null;
  initialCommitmentMonths?: 1 | 3 | 6;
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
  const [customGoogleMapsLink, setCustomGoogleMapsLink] = useState('');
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
    setPackageLength(initialCommitmentMonths === 1 ? '1 month' : initialCommitmentMonths === 6 ? '6 months' : '3 months');
    if (creator.provider === 'tiktok') {
      setTikTokQuote(null);
      setTikTokPackageCode(initialPackageCode || '');
      setTikTokCommitmentMonths(initialCommitmentMonths);
      setTikTokReports([]);
      setTikTokMessage('');
      setCustomRequestMessage('');
      setCustomLocation('');
      setCustomGoogleMapsLink('');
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
  }, [open, creator, initialPackageCode, initialCommitmentMonths]);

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

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [open, onClose]);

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
      if (sourceCreatorId) formData.append('source_creator_id', sourceCreatorId);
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
          google_maps_link: customGoogleMapsLink || null,
          source_creator_id: sourceCreatorId,
          preferred_dates: customDates,
          brief: customBrief,
          destination_url: customDestination || null,
          business_name: tiktokBrandName || null,
          ...(campaignSource ? { campaign_source: campaignSource } : {}),
          ...(sourceCreatorId ? { source_creator_id: sourceCreatorId } : {}),
        }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json?.success) throw new Error(json?.message || 'Could not send this custom quote request');
      setCustomRequestMessage('Request sent. The creator will prepare a quote for you.');
      setCustomLocation('');
      setCustomGoogleMapsLink('');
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
      if (sourceCreatorId) formData.append('source_creator_id', sourceCreatorId);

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

  const isTikTok = creator.provider === 'tiktok';
  const displayName = isTikTok && creator.username ? `@${creator.username.replace(/^@+/, '')}` : creator.channelName || creator.name;
  const audience = isTikTok ? creator.followers ?? creator.subscribers ?? 0 : creator.subscribers ?? 0;
  const accent = drawerAccent(displayName);
  const oneMonthPlan = channelPackagePricing?.plans.find((plan) => plan.commitmentMonths === 1)
    ?? pricingRows.find((row) => row.commitmentMonths === 1)
    ?? null;
  const tiktokBlocked = !tiktokQuoteIsCurrent || !tiktokQuote?.remainingCapacity || !selectedTikTokPackage || !tiktokBrandName.trim()
    || (tiktokPackageCode === 'advertiser_image_post' && !tiktokCreative)
    || (!!tiktokCreative && tiktokCreative.size > 5 * 1024 * 1024)
    || (!!tiktokDestination.trim() && !/^https?:\/\//i.test(tiktokDestination.trim()))
    || tiktokBooking;
  const tiktokHint = !tiktokQuoteIsCurrent ? 'Loading prices…'
    : !tiktokQuote?.remainingCapacity ? 'No campaign slot available right now'
    : !tiktokBrandName.trim() ? 'Add your brand name to continue'
    : tiktokPackageCode === 'advertiser_image_post' && !tiktokCreative ? 'Upload the image to publish'
    : tiktokCreative && tiktokCreative.size > 5 * 1024 * 1024 ? 'Image must be 5 MB or smaller'
    : tiktokDestination.trim() && !/^https?:\/\//i.test(tiktokDestination.trim()) ? 'Link must start with https://'
    : 'One campaign slot available now';
  const youtubeHint = !selectedSlot ? 'Pick a position in the video'
    : !pendingFile ? 'Upload your ad image to continue'
    : campaignTotal === null ? 'Loading price…'
    : `${packageLength} · ${estimatedInsertions} insertion${estimatedInsertions === 1 ? '' : 's'}`;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={`Book ${displayName}`}>
      <button type="button" aria-label="Close booking" onClick={onClose} className="yp-fade-in absolute inset-0 cursor-default bg-black/60 backdrop-blur-sm" />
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

      <section className="yp-drawer-in relative mt-auto flex h-[94dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-panel-solid shadow-[0_0_80px_rgba(0,0,0,0.6)] ring-1 ring-hairline sm:mt-0 sm:h-full sm:max-w-[540px] sm:rounded-none sm:rounded-l-3xl">
        {/* Header */}
        <header className="relative shrink-0 overflow-hidden px-5 pb-5 pt-5 sm:px-7 sm:pt-6" style={{ backgroundImage: `linear-gradient(160deg, color-mix(in srgb, ${accent} 45%, transparent), transparent 85%)` }}>
          <span aria-hidden="true" className="mx-auto mb-4 block h-1.5 w-12 rounded-full bg-glass-strong sm:hidden" />
          <div className="flex items-start gap-3">
            {!isTikTok && step === 'configure' && (
              <button onClick={() => setStep('preview')} aria-label="Back" className="-ml-1 mt-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/25 text-[#fff] transition-colors hover:bg-black/40">
                <ChevronLeftIcon className="h-5 w-5" />
              </button>
            )}
            <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl ring-2 ring-[#fff]/20" style={{ backgroundColor: accent }}>
              {creator.avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={creator.avatar} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-xl font-bold text-[#fff]">{displayName.replace(/^@+/, '').charAt(0).toUpperCase() || 'Y'}</span>
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-subtle">{isTikTok ? 'Book a TikTok post' : 'Book a YouTube placement'}</p>
              <h2 className="mt-1 truncate font-(--font-display) text-2xl font-bold text-main">{displayName}</h2>
              <p className="mt-0.5 text-sm text-subtle">{audience.toLocaleString()} {isTikTok ? 'followers' : 'subscribers'}</p>
            </div>
            <button onClick={onClose} aria-label="Close" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/25 text-[#fff] transition-colors hover:bg-black/40">
              <XMarkIcon className="h-5 w-5" />
            </button>
          </div>

          {!isTikTok && (
            <ol className="mt-5 grid grid-cols-2 gap-2" aria-label="Booking steps">
              {(['preview', 'configure'] as const).map((value, index) => (
                <li key={value} className="flex flex-col gap-1.5">
                  <span className={`h-1 rounded-full ${step === value || (value === 'preview' && step === 'configure') ? 'bg-coral' : 'bg-glass-strong'}`} />
                  <span className={`text-xs font-semibold ${step === value ? 'text-main' : 'text-subtle'}`}>{index + 1}. {value === 'preview' ? 'How it works' : 'Set up your ad'}</span>
                </li>
              ))}
            </ol>
          )}
        </header>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 pb-8 pt-2 sm:px-7">
          {error && (
            <p role="alert" className="rounded-2xl bg-error/10 px-4 py-3 text-sm font-medium text-error ring-1 ring-error/30">
              We couldn&apos;t complete this booking. Check the details and try again.
            </p>
          )}
          {needsLogin && (
            <p role="alert" className="rounded-2xl bg-warning/10 px-4 py-3 text-sm font-medium text-warning ring-1 ring-warning/30">
              Log in to book this placement. <a href="/login" className="font-bold underline">Go to login</a>
            </p>
          )}

          {isTikTok ? (
            loading ? <DrawerSkeleton /> : (
              <>
                <div className="grid grid-cols-3 gap-2">
                  <Fact label="Followers" value={(creator.followers ?? creator.subscribers ?? 0).toLocaleString()} />
                  <Fact label="Posts / week" value={String(creator.tiktokProfile?.postsPerWeek ?? '—')} />
                  <Fact label="Sponsored / mo" value={String(creator.tiktokProfile?.sponsoredPostsPerMonth ?? '—')} />
                </div>

                <DrawerSection step={1} title="How long?" hint="Longer commitments are discounted and paid upfront.">
                  <div className="grid grid-cols-3 gap-1 rounded-full bg-glass p-1 ring-1 ring-hairline" role="radiogroup" aria-label="Commitment period">
                    {[{ months: 1, note: '' }, { months: 3, note: '−5%' }, { months: 6, note: '−10%' }].map((option) => (
                      <button
                        key={option.months}
                        type="button"
                        role="radio"
                        aria-checked={tiktokCommitmentMonths === option.months}
                        onClick={() => {
                          if (tiktokCommitmentMonths === option.months) return;
                          setTikTokQuote(null);
                          setTikTokQuoteError('');
                          setTikTokCommitmentMonths(option.months);
                        }}
                        className="h-10 rounded-full text-sm font-semibold text-subtle transition-colors aria-checked:bg-main aria-checked:text-background"
                      >
                        {option.months} mo {option.note && <span className="ml-1 text-xs opacity-80">{option.note}</span>}
                      </button>
                    ))}
                  </div>
                </DrawerSection>

                <DrawerSection step={2} title="Choose a package">
                  {!tiktokQuoteIsCurrent ? (
                    <p className="rounded-2xl bg-glass p-4 text-sm text-subtle ring-1 ring-hairline">
                      {tiktokQuoteError ? "We couldn't load current prices. Close and reopen to try again." : 'Calculating package prices…'}
                    </p>
                  ) : (
                    <div className="space-y-2" role="radiogroup" aria-label="Packages">
                      {tiktokQuote?.packages.map((item) => {
                        const active = tiktokPackageCode === item.code;
                        return (
                          <button
                            key={item.code}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => {
                              setTikTokPackageCode(item.code);
                              if (item.code !== 'advertiser_image_post') setTikTokCreative(null);
                            }}
                            className={`flex w-full items-start gap-3 rounded-2xl p-4 text-left transition-colors ${active ? 'bg-coral/10 ring-2 ring-coral' : 'bg-glass ring-1 ring-hairline hover:bg-glass-strong'}`}
                          >
                            <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${active ? 'border-coral bg-coral' : 'border-subtle'}`}>
                              {active && <span className="h-2 w-2 rounded-full bg-[#fff]" />}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-[15px] font-bold text-main">{item.name}</span>
                              <span className="mt-0.5 block text-sm text-subtle">{item.description}</span>
                            </span>
                            <span className="shrink-0 text-right">
                              <span className="block text-[15px] font-bold tabular-nums text-main">RWF {item.monthlyPrice.toLocaleString()}</span>
                              <span className="block text-xs text-subtle">per month</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </DrawerSection>

                <DrawerSection step={3} title="Campaign details">
                  <div className="space-y-3">
                    <DrawerField label="Brand name">
                      <input value={tiktokBrandName} onChange={(event) => setTikTokBrandName(event.target.value)} maxLength={160} placeholder="Your business or product" className={DRAWER_INPUT} />
                    </DrawerField>
                    {tiktokPackageCode === 'advertiser_image_post' && (
                      <DrawerField label="Image to publish" note="Required · max 5 MB">
                        <label className="mt-1.5 flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed border-hairline bg-glass px-4 py-4 text-sm text-subtle transition-colors hover:border-coral">
                          <PhotoIcon className="h-5 w-5 shrink-0" />
                          <span className="truncate">{tiktokCreative ? `${tiktokCreative.name} · ${(tiktokCreative.size / 1024 / 1024).toFixed(1)} MB` : 'Choose an image'}</span>
                          <input type="file" accept="image/*" onChange={(event) => setTikTokCreative(event.target.files?.[0] ?? null)} className="sr-only" />
                        </label>
                      </DrawerField>
                    )}
                    <DrawerField label="Brief for the creator" note="Optional">
                      <textarea value={tiktokBrief} onChange={(event) => setTikTokBrief(event.target.value)} maxLength={2000} rows={3} placeholder="Key message, required mention, or product details" className={`${DRAWER_INPUT} resize-y`} />
                    </DrawerField>
                    <DrawerField label="Link to promote" note="Optional · we track clicks">
                      <input type="url" value={tiktokDestination} onChange={(event) => setTikTokDestination(event.target.value)} placeholder="https://brand.example/product" className={DRAWER_INPUT} />
                    </DrawerField>
                  </div>
                </DrawerSection>

                {tiktokMessage && <p role="status" className="rounded-2xl bg-success/10 px-4 py-3 text-sm font-medium text-success ring-1 ring-success/30">{tiktokMessage}</p>}

                <details className="group rounded-2xl bg-glass ring-1 ring-hairline">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4">
                    <span>
                      <span className="block text-[15px] font-bold text-main">Need something custom?</span>
                      <span className="block text-sm text-subtle">Location visits, events, professional filming</span>
                    </span>
                    <ChevronLeftIcon className="h-4 w-4 shrink-0 -rotate-90 text-subtle transition-transform group-open:rotate-90" />
                  </summary>
                  <div className="space-y-3 border-t border-hairline px-4 pb-4 pt-4">
                    <DrawerField label="Service">
                      <select value={customServiceType} onChange={(event) => setCustomServiceType(event.target.value)} className={DRAWER_INPUT}>
                        <option value="brand_visit">Brand / business visit video</option>
                        <option value="business_location_filming">Business location filming</option>
                        <option value="professional_production">Professional production</option>
                        <option value="multi_location_shoot">Multi-location shoot</option>
                        <option value="prepared_product_demo">Prepared product demo</option>
                        <option value="event_coverage">Event coverage</option>
                        <option value="custom_campaign">Other custom campaign</option>
                      </select>
                    </DrawerField>
                    <DrawerField label="Business location">
                      <input value={customLocation} onChange={(event) => setCustomLocation(event.target.value)} maxLength={500} required placeholder="Area and nearby landmark" className={DRAWER_INPUT} />
                    </DrawerField>
                    <DrawerField label="Google Maps link" note="Optional">
                      <input type="url" value={customGoogleMapsLink} onChange={(event) => setCustomGoogleMapsLink(event.target.value)} placeholder="https://maps.google.com/..." className={DRAWER_INPUT} />
                    </DrawerField>
                    <DrawerField label="Preferred dates">
                      <input value={customDates} onChange={(event) => setCustomDates(event.target.value)} maxLength={300} required placeholder="Dates or date range" className={DRAWER_INPUT} />
                    </DrawerField>
                    <DrawerField label="What should they make?">
                      <textarea value={customBrief} onChange={(event) => setCustomBrief(event.target.value)} maxLength={3000} rows={3} required placeholder="Describe the deliverable and key details" className={`${DRAWER_INPUT} resize-y`} />
                    </DrawerField>
                    <DrawerField label="Link to promote" note="Optional">
                      <input type="url" value={customDestination} onChange={(event) => setCustomDestination(event.target.value)} placeholder="https://brand.example" className={DRAWER_INPUT} />
                    </DrawerField>
                    <p className="text-sm text-subtle">No payment until you accept the creator&apos;s quote.</p>
                    <button type="button" onClick={submitCustomQuoteRequest} disabled={!customLocation.trim() || !customDates.trim() || !customBrief.trim() || (!!customDestination.trim() && !/^https?:\/\//i.test(customDestination.trim())) || customRequesting} className="h-11 w-full rounded-full bg-main text-sm font-bold text-background transition-opacity disabled:cursor-not-allowed disabled:opacity-40">
                      {customRequesting ? 'Sending…' : 'Request a quote'}
                    </button>
                    {customRequestMessage && <p role="status" className="text-sm text-subtle">{customRequestMessage}</p>}
                  </div>
                </details>

                {tiktokReports.length > 0 && (
                  <details className="group rounded-2xl bg-glass ring-1 ring-hairline">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4">
                      <span className="text-[15px] font-bold text-main">Your campaigns with {displayName} <span className="ml-1 rounded-full bg-glass-strong px-2 py-0.5 text-xs text-subtle">{tiktokReports.length}</span></span>
                      <ChevronLeftIcon className="h-4 w-4 shrink-0 -rotate-90 text-subtle transition-transform group-open:rotate-90" />
                    </summary>
                    <div className="space-y-2 border-t border-hairline p-3">
                      {tiktokReports.map((report) => (
                        <div key={report.id} className="rounded-xl bg-glass p-3">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-bold text-main">{report.brandName}</p>
                            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${report.status === 'submitted' ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'}`}>{report.status === 'pending_post' ? 'Awaiting post' : report.status.replace('_', ' ')}</span>
                          </div>
                          <p className="mt-1 text-sm text-subtle">{report.views.toLocaleString()} views · {report.clicks.toLocaleString()} clicks · {report.likes.toLocaleString()} likes</p>
                          {report.videoUrl && <a href={report.videoUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-sm font-semibold text-main underline underline-offset-2">View post</a>}
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </>
            )
          ) : loading ? (
            <DrawerSkeleton />
          ) : step === 'preview' ? (
            <>
              <VideoPreviewPanel adImageUrl={null} position={previewPosition} showPosition={false} />
              <div>
                <h3 className="font-(--font-display) text-xl font-bold text-main">Your ad, inside their videos</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-subtle">
                  A <strong className="font-semibold text-main">squeezeback</strong> shrinks the video for a moment and shows your banner along the left and bottom edges. It&apos;s inserted automatically each time {displayName} posts.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Fact label="Format" value="Squeezeback" />
                {postingFrequency ? <Fact label="Posts" value={postingFrequency.label.replace(/^Posts\s*/i, '')} /> : <Fact label="Audience" value={audience.toLocaleString()} />}
                {tier && <Fact label="Channel tier" value={tier} />}
                <Fact label="Open slots" value={`${slots.filter((slot) => slot.status === 'open').length} of ${slots.length}`} />
              </div>
              <ul className="space-y-2.5 text-sm text-subtle">
                {['Pick where in the video your ad appears', 'Upload one image, and we handle the rest', 'Pay securely; the creator is paid once it runs'].map((line) => (
                  <li key={line} className="flex gap-2.5"><CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-success" />{line}</li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <DrawerSection step={1} title="How long?" hint="Longer commitments are discounted and paid upfront.">
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Campaign length">
                  {CAMPAIGN_PACKAGE_OPTIONS.map((option) => {
                    const plan = channelPackagePricing?.plans.find((item) => item.commitmentMonths === option.months)
                      ?? pricingRows.find((row) => row.commitmentMonths === option.months);
                    const isSelected = packageLength === option.value;
                    const base = oneMonthPlan?.monthlyPrice ?? plan?.monthlyPrice ?? 0;
                    const discount = base > 0 && plan ? Math.max(0, Math.round((1 - plan.monthlyPrice / base) * 100)) : 0;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => setPackageLength(option.value)}
                        className={`relative rounded-2xl p-3 text-left transition-colors ${isSelected ? 'bg-coral/10 ring-2 ring-coral' : 'bg-glass ring-1 ring-hairline hover:bg-glass-strong'}`}
                      >
                        {discount > 0 && <span className="absolute -top-2 right-2 rounded-full bg-success px-2 py-0.5 text-[11px] font-bold text-[#fff]">−{discount}%</span>}
                        <span className="block text-[15px] font-bold text-main">{option.value}</span>
                        <span className="mt-1 block text-xs tabular-nums text-subtle">{plan ? `RWF ${plan.monthlyPrice.toLocaleString('en-US')}/mo` : 'Loading…'}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-glass px-4 py-3 ring-1 ring-hairline">
                  <span>
                    <span className="block text-sm font-semibold text-main">Ad insertions</span>
                    <span className="block text-xs text-subtle">How many of their videos carry your ad</span>
                  </span>
                  <span className="flex items-center gap-1">
                    <button type="button" aria-label="Fewer insertions" onClick={() => setCampaignInsertionsByPackage((prev) => ({ ...prev, [packageLength]: Math.max(1, selectedPackageInsertions - 1) }))} className="flex h-9 w-9 items-center justify-center rounded-full bg-glass-strong text-lg font-bold text-main">−</button>
                    <input
                      type="number"
                      min={1}
                      max={100000}
                      aria-label="Ad insertions"
                      value={selectedPackageInsertions}
                      onChange={(event) => setCampaignInsertionsByPackage((prev) => ({ ...prev, [packageLength]: Math.max(1, Number(event.target.value) || 1) }))}
                      className="w-14 bg-transparent text-center text-base font-bold tabular-nums text-main outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <button type="button" aria-label="More insertions" onClick={() => setCampaignInsertionsByPackage((prev) => ({ ...prev, [packageLength]: selectedPackageInsertions + 1 }))} className="flex h-9 w-9 items-center justify-center rounded-full bg-glass-strong text-lg font-bold text-main">+</button>
                  </span>
                </div>
              </DrawerSection>

              <DrawerSection step={2} title="Where in the video?">
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Slot position">
                  {slots.map((slot) => {
                    const disabled = slot.status !== 'open';
                    const isActive = selectedSlot === slot.slotType;
                    return (
                      <button
                        key={slot.slotType}
                        type="button"
                        role="radio"
                        aria-checked={isActive}
                        disabled={disabled}
                        onClick={() => !disabled && setSelectedSlot(slot.slotType)}
                        className={`flex h-14 min-w-[4.5rem] flex-col items-center justify-center rounded-2xl px-3 text-sm font-bold transition-colors disabled:cursor-not-allowed ${
                          isActive ? 'bg-coral text-on-inverse' : disabled ? 'bg-glass text-subtle/60 line-through' : 'bg-glass text-main ring-1 ring-hairline hover:bg-glass-strong'
                        }`}
                      >
                        {slot.label}
                        <span className={`text-[11px] font-semibold ${isActive ? 'text-on-inverse/85' : disabled ? 'text-warning no-underline' : 'text-subtle'}`}>
                          {claimedJustNow === slot.slotType ? 'Booked ✓' : disabled ? 'Taken' : 'Open'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </DrawerSection>

              <DrawerSection step={3} title="Your ad image">
                <VideoPreviewPanel adImageUrl={pendingFileUrl} position={previewPosition} showPosition />
                <button
                  onClick={() => fileRef.current?.click()}
                  className={`mt-3 flex w-full items-center gap-3 rounded-2xl border-2 border-dashed px-4 py-4 text-left text-sm transition-colors ${pendingFile ? 'border-success/50 bg-success/5 text-main' : 'border-hairline bg-glass text-subtle hover:border-coral'}`}
                >
                  {pendingFile ? <CheckCircleIcon className="h-5 w-5 shrink-0 text-success" /> : <PhotoIcon className="h-5 w-5 shrink-0" />}
                  <span className="min-w-0 flex-1 truncate font-semibold">{pendingFile ? pendingFile.name : 'Upload your ad image'}</span>
                  <span className="shrink-0 text-xs font-semibold text-subtle">{pendingFile ? 'Change' : 'PNG or JPG'}</span>
                </button>
              </DrawerSection>
            </>
          )}
        </div>

        {/* Footer: the price and the one action that matters */}
        {!loading && (
          <footer className="shrink-0 border-t border-hairline bg-panel-solid px-5 py-4 sm:px-7" style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}>
            {isTikTok ? (
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-subtle">Total</p>
                  <p className="font-(--font-display) text-2xl font-bold tabular-nums text-main">{selectedTikTokPackage && tiktokQuoteIsCurrent ? `RWF ${selectedTikTokPackage.amount.toLocaleString()}` : '—'}</p>
                  <p className="truncate text-xs text-subtle">{tiktokHint}</p>
                </div>
                <button type="button" onClick={submitTikTokBooking} disabled={tiktokBlocked} className="h-12 shrink-0 rounded-full bg-coral px-6 text-[15px] font-bold text-on-inverse shadow-[0_10px_28px_rgba(232,71,43,0.35)] transition-transform hover:scale-[1.03] hover:bg-coral-dark active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none disabled:hover:scale-100">
                  {tiktokBooking ? (creator.acceptsPayments === false ? 'Sending…' : 'Starting checkout…') : creator.acceptsPayments === false ? 'Send request' : 'Book & pay'}
                </button>
              </div>
            ) : step === 'preview' ? (
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-subtle">Starting at</p>
                  <p className="font-(--font-display) text-2xl font-bold tabular-nums text-main">{oneMonthPlan ? `RWF ${oneMonthPlan.monthlyPrice.toLocaleString('en-US')}` : '—'}<span className="ml-1 font-sans text-sm font-medium text-subtle">/ month</span></p>
                </div>
                <button onClick={() => setStep('configure')} className="flex h-12 shrink-0 items-center gap-2 rounded-full bg-coral px-6 text-[15px] font-bold text-on-inverse shadow-[0_10px_28px_rgba(232,71,43,0.35)] transition-transform hover:scale-[1.03] hover:bg-coral-dark active:scale-[0.98]">
                  Set up ad <ArrowRightIcon className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-subtle">Total</p>
                  <p className="font-(--font-display) text-2xl font-bold tabular-nums text-main">{displayTotal !== null ? `RWF ${displayTotal.toLocaleString()}` : '—'}</p>
                  <p className="truncate text-xs text-subtle">{youtubeHint}</p>
                </div>
                <button
                  onClick={submitClaim}
                  disabled={!canSubmit || (!!selectedSlot && claimingSlot === selectedSlot)}
                  className="h-12 shrink-0 rounded-full bg-coral px-6 text-[15px] font-bold text-on-inverse shadow-[0_10px_28px_rgba(232,71,43,0.35)] transition-transform hover:scale-[1.03] hover:bg-coral-dark active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none disabled:hover:scale-100"
                >
                  {!!selectedSlot && claimingSlot === selectedSlot ? 'Processing…' : 'Book & pay'}
                </button>
              </div>
            )}
          </footer>
        )}
      </section>
    </div>
  );
}

const DRAWER_INPUT = 'mt-1.5 w-full rounded-xl bg-glass px-3.5 py-3 text-[15px] font-normal text-main outline-none ring-1 ring-hairline transition-shadow placeholder:text-subtle focus:ring-2 focus:ring-coral';

const DRAWER_ACCENTS = ['#E8472B', '#C69CF4', '#509BF5', '#1E9E74', '#E8B33C', '#E25D9A', '#4C5FD5', '#1A8FA3'];
function drawerAccent(seed: string) {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  return DRAWER_ACCENTS[hash % DRAWER_ACCENTS.length];
}

function DrawerSection({ step, title, hint, children }: { step: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex items-start gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-main text-sm font-bold text-background">{step}</span>
        <div className="min-w-0 pt-0.5">
          <h3 className="text-base font-bold text-main">{title}</h3>
          {hint && <p className="mt-0.5 text-sm text-subtle">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

function DrawerField({ label, note, children }: { label: string; note?: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm font-semibold text-main">
      {label} {note && <span className="font-normal text-subtle">· {note}</span>}
      {children}
    </label>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-glass px-3.5 py-3 ring-1 ring-hairline">
      <p className="text-xs font-medium text-subtle">{label}</p>
      <p className="mt-1 truncate text-[15px] font-bold capitalize text-main">{value}</p>
    </div>
  );
}

function DrawerSkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <div className="aspect-video animate-pulse rounded-2xl bg-glass" />
      <div className="grid grid-cols-2 gap-2">
        {[0, 1, 2, 3].map((index) => <div key={index} className="h-16 animate-pulse rounded-2xl bg-glass" />)}
      </div>
      <div className="h-24 animate-pulse rounded-2xl bg-glass" />
    </div>
  );
}
